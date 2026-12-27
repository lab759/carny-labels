import { defineFacet, Translations } from '@earendil-works/pi-roam/v1';
import { DraftIcon, thingPage, type ThingViewProps } from '@earendil-works/pi-roam/v1/web';
import { Label, LabelView, messages } from './contract.ts';
export default defineFacet((_, self) => {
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
      },
    ],
  });
  self.contribute(Translations, messages.translations);
});
function Studio({ held }: ThingViewProps<typeof Label, ['snapshot']>) {
  return <pre>{held.data.snapshot.source}</pre>;
}
