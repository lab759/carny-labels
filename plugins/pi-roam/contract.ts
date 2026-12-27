import {
  editor,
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
export const Label = labelsPlugin.thing('label', {
  version: 1,
  make: { atLeast: editor },
  input: obj({ source: opt(Source) }),
  state: { snapshot: Snapshot },
  methods: {
    save: method(obj({ revision: Revision, source: Source }), Revision),
    queue: method(obj({ revision: Revision, queued: bool() })),
    proof: method(obj({ revision: Revision, png: str({ max: 160000 }) })),
  },
  ticks: {
    read: { label: messages.message('read'), gives: ['snapshot'], atLeast: viewer },
    write: {
      label: messages.message('write'),
      gives: ['read', 'save', 'proof', 'queue'],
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
