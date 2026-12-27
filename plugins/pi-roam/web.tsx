import { ProjectLabels } from './manager.tsx';
import { Library, Tile, ManageLabel, SaveCopy } from './library.tsx';
import { homePart } from '@earendil-works/pi-roam/v1/web/home';
import { labelsPlugin } from './plugin.ts';
import { defineFacet, Translations } from '@earendil-works/pi-roam/v1';
import {
  appView,
  DraftIcon,
  thingPage,
  type ThingViewProps,
  useTargetNames,
} from '@earendil-works/pi-roam/v1/web';
import { thingMention } from '@earendil-works/pi-roam/v1/web/mentions';
import { Editor } from './editor.tsx';
import { LibraryApp, Label, LabelView, Manager, ManagerView, messages } from './contract.ts';

export default defineFacet((_, self) => {
  appView(self, {
    id: LibraryApp,
    title: messages.message('title'),
    icon: DraftIcon,
    component: Library,
    route: { parse: (segments) => ({ value: undefined, inner: segments }), format: () => [] },
  });
  homePart(self, { slot: 'tile', part: labelsPlugin.id('tile'), component: Tile });
  thingPage(self, Manager, {
    title: messages.message('manager'),
    icon: DraftIcon,
    face: { share: false },
    views: [
      {
        id: ManagerView,
        title: messages.message('manager'),
        area: 'main',
        component: ProjectLabels,
        read: [],
      },
    ],
  });
  thingPage(self, Label, {
    title: messages.message('label'),
    icon: DraftIcon,
    views: [
      {
        id: LabelView,
        title: messages.message('title'),
        area: 'main',
        component: Studio,
        read: ['snapshot'],
        keepMounted: true,
      },
    ],
  });
  thingMention(self, Label, { title: messages.message('label'), icon: DraftIcon });
  self.contribute(Translations, messages.translations);
});
type Props = ThingViewProps<typeof Label, ['snapshot']>;
function Studio({ held, thing, workspace }: Props) {
  const names = useTargetNames({ things: [thing], at: workspace });
  return (
    <Editor
      key={thing}
      snapshot={held.data.snapshot}
      write={held.can.write}
      actions={
        <>
          <ManageLabel workspace={workspace} id={thing} />
          <SaveCopy
            source={held.data.snapshot.source}
            name={names.things.get(thing)?.name ?? 'Label'}
          />
        </>
      }
    />
  );
}
