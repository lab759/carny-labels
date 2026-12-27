import { LivePrinters } from './relay.ts';
import { defineFacet, bool, invalid, keyed, method, obj, str } from '@earendil-works/pi-roam/v1';
import { thingServer, serveSelections } from '@earendil-works/pi-roam/v1/server';
import { AllLabels, Label, LabelId, Revision, Snapshot, Source, messages } from './contract.ts';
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
export default defineFacet((host) => {
  const relay = new LivePrinters();
  serveSelections(host, [AllLabels]);
  host.serve(Store, (_, self) => {
    const labels = self.document(Labels);
    return {
      labels,
      save: async ({ id, source, revision }, ctx) => {
        let normalized: string;
        try {
          normalized = serialize(parseLabel(JSON.parse(source)));
          if (Buffer.byteLength(normalized) > 2 * 1024 * 1024) throw Error();
        } catch {
          throw refused();
        }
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
            const { device } = parseLabel(JSON.parse(draft.source));
            const { width, height } = profiles[device];
            const header = Buffer.from(png.slice(0, 32), 'base64');
            if (
              !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(png) ||
              header.length !== 24 ||
              header.readUInt32BE(16) !== width ||
              header.readUInt32BE(20) !== height
            )
              throw refused();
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
