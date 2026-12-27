import {
  editor,
  Server,
  PersonId,
  arr,
  type IdOf,
  int,
  method,
  obj,
  opt,
  bool,
  str,
  viewer,
} from '@earendil-works/pi-roam/v1';
import { labelsPlugin } from './plugin.ts';
import { messages } from './messages.ts';
export { messages };
export const LabelView = labelsPlugin.view('studio');
export const Source = str({ max: 2 * 1024 * 1024 });
export const Revision = int({ min: 0 });
export const Snapshot = obj({
  queued: opt(bool()),
  revision: Revision,
  source: Source,
  proof: str({ max: 160000 }),
});
const key = str({ max: 80 });
const roll = { device: key, color: key };
const station = obj({ ...roll, id: key, name: str({ max: 48 }), mode: key, ready: bool() });
const ticket = obj({
  ...roll,
  copies: int({ min: 1, max: 100 }),
  density: int({ min: 0, max: 15 }),
  bitmaps: arr(str({ max: 12800 }), { min: 1, max: 100 }),
});
const live = method(
  obj({
    op: key,
    id: opt(key),
    secret: opt(key),
    job: opt(key),
    station: opt(station),
    ticket: opt(ticket),
  }),
  obj({
    stations: opt(arr(station)),
    job: opt(key),
    state: opt(key),
    ticket: opt(ticket),
    error: opt(str()),
  }),
);
const studioMethods = {
  live,
  save: method(obj({ revision: Revision, source: Source }), Revision),
  queue: method(obj({ revision: Revision, queued: bool() })),
  proof: method(obj({ revision: Revision, png: str({ max: 160000 }) })),
};
const entryName = str({ min: 1, max: 160 });
const folder = str({ max: 64 });
const meta = { id: key, name: entryName, folder, device: key };
export const PersonalData = obj({ entries: arr(obj({ ...meta, snapshot: Snapshot })) });
export const Personal = labelsPlugin.remote('personal', {
  version: 1,
  params: { id: key },
  hostAddress: () => Server(),
  admission: obj({ person: PersonId }),
  state: {
    list: arr(obj({ ...meta, revision: Revision, queued: bool() })),
    current: arr(Snapshot, { max: 1 }),
  },
  methods: {
    ...studioMethods,
    create: method(obj({ name: entryName, folder, source: Source }), key),
    organize: method(obj({ name: entryName, folder, revision: Revision })),
    remove: method(obj({ revision: Revision })),
  },
  ticks: { write: { gives: ['save', 'proof', 'queue', 'live', 'create', 'organize', 'remove'] } },
});
export const Label = labelsPlugin.thing('label', {
  version: 1,
  make: { atLeast: editor },
  input: obj({ source: opt(Source) }),
  state: { snapshot: Snapshot },
  methods: studioMethods,
  ticks: {
    read: { label: messages.message('read'), gives: ['snapshot'], atLeast: viewer },
    write: {
      label: messages.message('write'),
      gives: ['read', 'save', 'proof', 'queue', 'live'],
      atLeast: editor,
    },
  },
});
export type LabelId = IdOf<typeof Label>;
export const LabelId = str<LabelId>();
export const LibraryApp = labelsPlugin.app('library');
export const AllLabels = labelsPlugin.selection('all', {
  kinds: [Label],
  depth: 'everything',
  sort: [{ by: 'madeAt', dir: 'desc' }],
});

// A project has at most one index. Its labels remain ordinary, independently
// permissioned things in their originating conversations.
export const Manager = labelsPlugin.thing('manager', {
  version: 1,
  override: true,
  appliesOnlyBelow: true,
  make: { atLeast: editor },
  ticks: { read: { label: messages.message('read'), gives: [], atLeast: viewer } },
});
export const ManagerView = labelsPlugin.view('manager');
