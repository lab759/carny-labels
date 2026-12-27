import { LivePrinters } from './relay.ts';
import {
  allow,
  deny,
  constant,
  PersonId,
  opt,
  defineFacet,
  bool,
  invalid,
  keyed,
  method,
  obj,
  str,
} from '@earendil-works/pi-roam/v1';
import { thingServer, serveSelections } from '@earendil-works/pi-roam/v1/server';
import {
  Personal,
  PersonalData,
  AllLabels,
  Manager,
  Label,
  LabelId,
  Revision,
  Snapshot,
  Source,
  messages,
} from './contract.ts';
import { labelsPlugin } from './plugin.ts';
import { parseLabel, serialize, profiles } from './generated/core/index.ts';

const Store = labelsPlugin.local('store', {
  version: 1,
  params: {},
  members: {
    labels: keyed(Snapshot),
    save: method(obj({ id: LabelId, source: Source, revision: Revision }), Revision),
    queue: method(obj({ id: LabelId, revision: Revision, queued: bool() })),
    proof: method(obj({ id: LabelId, revision: Revision, png: str({ max: 160000 }) })),
    clear: method(obj({ id: LabelId })),
  },
});
const Labels = labelsPlugin.document('designs', {
  schema: Snapshot,
  version: 1,
  keyed: true,
  persist: true,
  checkpointWhen: (_, __, info) => info.deltasSinceBase >= 8,
  initial: () => ({
    revision: 0,
    source: '{"version":2,"device":"P21","doc":{"border":0,"items":[]}}',
    proof: '',
  }),
});
function checkRevision(actual: number, expected: number) {
  if (actual !== expected)
    throw invalid('args', 'Stale label revision', { message: messages.message('conflict') });
}
function refused() {
  return invalid('args', 'Invalid label or proof', { message: messages.message('invalid') });
}
function normalize(source: string) {
  let normalized: string;
  try {
    normalized = serialize(parseLabel(JSON.parse(source)));
    if (Buffer.byteLength(normalized) > 2 * 1024 * 1024) throw Error();
  } catch {
    throw refused();
  }
  return normalized;
}
function verifyProof(source: string, png: string) {
  const { device } = parseLabel(JSON.parse(source));
  const { width, height } = profiles[device];
  const header = Buffer.from(png.slice(0, 32), 'base64');
  if (
    !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(png) ||
    header.length !== 24 ||
    header.readUInt32BE(16) !== width ||
    header.readUInt32BE(20) !== height
  )
    throw refused();
}
// Only the server can choose the owner key. No personal record is a workspace thing.
const Shelves = labelsPlugin.document('shelves', {
  version: 1,
  keyed: true,
  persist: true,
  schema: PersonalData,
  initial: () => ({ entries: [] }),
  checkpointWhen: (_, __, info) => info.deltasSinceBase >= 16,
});
const ShelfStore = labelsPlugin.local('shelf-store', {
  version: 1,
  params: {},
  members: {
    shelves: keyed(PersonalData),
    change: method(
      obj({
        person: PersonId,
        id: str(),
        revision: Revision,
        op: str(),
        name: opt(str()),
        folder: opt(str()),
        source: opt(Source),
        queued: opt(bool()),
        png: opt(str()),
      }),
      Revision,
    ),
  },
});
export default defineFacet((host) => {
  const relay = new LivePrinters();
  host.serve(ShelfStore, (_, self) => {
    const shelves = self.document(Shelves);
    return {
      shelves,
      change: ({ person, id, revision, op, name, folder, source, queued, png }, ctx) => {
        const data = source === undefined ? undefined : normalize(source);
        return shelves.change(
          person,
          (draft) => {
            const entries = draft.entries;
            const index = entries.findIndex((item) => item.id === id);
            if (name !== undefined && !name.trim()) throw refused();
            if (op === 'create' && index < 0 && data && name) {
              entries.push({
                name: name.trim(),
                folder: folder?.trim() ?? '',
                id,
                device: JSON.parse(data).device,
                snapshot: { revision: 1, source: data, proof: '' },
              });
              return 1;
            }
            const item = entries[index];
            if (!item) throw refused();
            const value = item.snapshot;
            checkRevision(value.revision, revision);
            if (op === 'remove') {
              entries.splice(index, 1);
              return 0;
            }
            if (op === 'organize' && name) {
              item.name = name.trim();
              item.folder = folder?.trim() ?? '';
              return ++value.revision;
            }
            if (op === 'save' && data) {
              item.device = JSON.parse(data).device;
              value.source = data;
              value.proof = '';
              value.queued = false;
              return ++value.revision;
            }
            if (op === 'queue' && queued !== undefined) value.queued = queued;
            else if (op === 'proof' && png) {
              verifyProof(value.source, png);
              value.proof = png;
            } else throw refused();
            return value.revision;
          },
          ctx,
        );
      },
    };
  });
  host.serve(
    Personal,
    ({ id }, _, { person }, self) => {
      const store = self.get(ShelfStore, {});
      const shelf = store.shelves.at(person);
      return {
        list: self.derive([shelf], ([data]) =>
          data.entries
            .map(({ snapshot, name, folder, id, device }) => ({
              id,
              name,
              folder,
              device,
              revision: snapshot.revision,
              queued: !!snapshot.queued,
            }))
            .reverse(),
        ),
        current: self.derive([shelf], ([data]) => {
          const entry = data.entries.find((item) => item.id === id);
          return entry ? [entry.snapshot] : [];
        }),
        create: async (args, ctx) => {
          const key = crypto.randomUUID();
          await store.change({ ...args, person, id: key, revision: 0, op: 'create' }, ctx);
          return key;
        },
        save: (args, ctx) => store.change({ ...args, person, id, op: 'save' }, ctx),
        queue: async (args, ctx) => {
          await store.change({ ...args, person, id, op: 'queue' }, ctx);
          return null;
        },
        proof: async (args, ctx) => {
          await store.change({ ...args, person, id, op: 'proof' }, ctx);
          return null;
        },
        organize: async (args, ctx) => {
          await store.change({ ...args, person, id, op: 'organize' }, ctx);
          return null;
        },
        remove: async (args, ctx) => {
          await store.change({ ...args, person, id, op: 'remove' }, ctx);
          return null;
        },
        live: async (args) => {
          if (!shelf.value.entries.some((item) => item.id === id)) throw refused();
          const response = relay.handle({ person, label: `personal:${person}:${id}` }, args);
          if (args.op === 'submit' && response.job)
            setTimeout(() => relay.sweep(Date.now()), 91000).unref();
          return response;
        },
      };
    },
    {
      admit: (_, principal) =>
        constant(
          principal.kind === 'person'
            ? allow({ person: principal.person, granted: ['write'] })
            : deny('Personal library requires a person'),
        ),
    },
  );
  thingServer(host, Manager, { implement: () => ({}) });
  serveSelections(host, [AllLabels]);
  host.serve(Store, (_, self) => {
    const labels = self.document(Labels);
    return {
      labels,
      save: async ({ id, source, revision }, ctx) => {
        const normalized = normalize(source);
        return labels.change(
          id,
          (draft) => {
            checkRevision(draft.revision, revision);
            draft.source = normalized;
            draft.proof = '';
            draft.queued = false;
            return ++draft.revision;
          },
          ctx,
        );
      },
      queue: ({ id, revision, queued }, ctx) =>
        labels.change(
          id,
          (draft) => {
            checkRevision(draft.revision, revision);
            draft.queued = queued;
            return null;
          },
          ctx,
        ),
      proof: ({ id, revision, png }, ctx) =>
        labels.change(
          id,
          (draft) => {
            checkRevision(draft.revision, revision);
            verifyProof(draft.source, png);
            draft.proof = png;
            return null;
          },
          ctx,
        ),
      clear: ({ id }, ctx) =>
        self.tx(async (tx) => {
          await tx.retire(labels, id);
          return null;
        }, ctx),
    };
  });
  thingServer(host, Label, {
    implement: ({ thing, self, caller }) => {
      const store = self.get(Store, {});
      return {
        live: async (args) => {
          const response = relay.handle(
            { person: caller.kind === 'person' ? caller.person : '', label: thing },
            args,
          );
          if (args.op === 'submit' && response.job)
            setTimeout(() => relay.sweep(Date.now()), 91000).unref();
          return response;
        },
        snapshot: () => store.labels.at(thing),
        save: (args, ctx) => store.save({ ...args, id: thing }, ctx),
        queue: (args, ctx) => store.queue({ ...args, id: thing }, ctx),
        proof: (args, ctx) => store.proof({ ...args, id: thing }, ctx),
      };
    },
    making: async ({ thing, input }, ctx) => {
      if (input.source !== undefined)
        await (
          await ctx.get(Store, {})
        ).save({ id: thing, source: input.source, revision: 0 }, ctx);
    },
    deleted: async (thing, ctx) => {
      await (await ctx.get(Store, {})).clear({ id: thing }, ctx);
    },
  });
});
