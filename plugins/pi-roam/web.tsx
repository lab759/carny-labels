import { Library, Tile, ManageLabel } from './library.tsx';
import { homePart } from '@earendil-works/pi-roam/v1/web/home';
import { labelsPlugin } from './plugin.ts';
import { defineFacet, Translations } from '@earendil-works/pi-roam/v1';
import {
  appView,
  DraftIcon,
  thingPage,
  type ThingViewProps,
  useAction,
} from '@earendil-works/pi-roam/v1/web';
import { thingMention } from '@earendil-works/pi-roam/v1/web/mentions';
import { useLayoutEffect, useRef, useState, useEffect } from 'react';
import { LibraryApp, Label, LabelView, messages } from './contract.ts';
import { mountStudio, css, proof } from './generated/studio.js';
export default defineFacet((_, self) => {
  appView(self, {
    id: LibraryApp,
    title: messages.message('title'),
    icon: DraftIcon,
    component: Library,
  });
  homePart(self, { slot: 'tile', part: labelsPlugin.id('tile'), component: Tile });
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
function Studio(props: Props) {
  return <Editor key={props.thing} {...props} />;
}
function Editor({ held, workspace, thing }: Props) {
  const { snapshot } = held.data;
  const write = held.can.write;
  const { overlap } = useAction(held);
  const container = useRef<HTMLDivElement>(null);
  const studio = useRef<ReturnType<typeof mountStudio> | null>(null);
  const [reset, reload] = useState(0);
  const [state, status] = useState({ message: 'Saved', failed: false });
  const [preview, setPreview] = useState('');
  const current = useRef({ write, snapshot, overlap });
  useLayoutEffect(() => {
    current.current = { write, snapshot, overlap };
  });
  const writable = !!write;
  useLayoutEffect(() => {
    if (!writable) return;
    status({ message: 'Saved', failed: false });
    const editor = mountStudio(
      container.current!,
      current.current.snapshot,
      {
        async live(args) {
          const { write, overlap } = current.current;
          if (!write) throw Error('Read only');
          const result = await overlap((ctx) => write.live(args, ctx));
          if (result.kind === 'failed') throw Error(result.error);
          return result.value;
        },
        async write(source, revision) {
          const { write, overlap } = current.current;
          if (!write) throw Error('Read only');
          const result = await overlap((ctx) => write.save({ revision, source }, ctx));
          if (result.kind === 'failed') throw Error(result.error);
          return result.value;
        },
        status: (message, failed = false) => status({ message, failed }),
      },
      css,
    );
    studio.current = editor;
    return () => {
      studio.current = null;
      editor.destroy();
    };
  }, [writable, reset]);
  useLayoutEffect(() => {
    studio.current?.receive(snapshot);
  }, [snapshot]);
  useEffect(() => {
    setPreview(snapshot.proof);
    if (snapshot.proof) return;
    let cancel = false;
    const timer = setTimeout(async () => {
      try {
        const png = await proof(snapshot.source);
        if (cancel) return;
        setPreview(png);
        const { write, overlap } = current.current;
        if (write) await overlap((ctx) => write.proof({ png, revision: snapshot.revision }, ctx));
      } catch {
        /* An incomplete batch has no proof. Studio shows the validation message. */
      }
    }, 250);
    return () => {
      cancel = true;
      clearTimeout(timer);
    };
  }, [snapshot.revision, snapshot.proof, snapshot.source, writable]);
  if (!writable)
    return (
      <div>
        Read only · first label
        <br />
        {preview ? (
          <img alt="Monochrome proof" src={'data:image/png;base64,' + preview} />
        ) : (
          'Proof unavailable'
        )}
      </div>
    );
  return (
    // Coding tabs are flex columns with min-height, not a definite percentage height.
    <div
      data-carny-editor=""
      style={{ display: 'flex', flexDirection: 'column', flex: '1 0 0px', minHeight: 360 }}
    >
      <div role="status" style={{ fontSize: 12, padding: '4px 10px' }}>
        Carny Labels · r{snapshot.revision} · {state.message}
        {snapshot.proof && ' · Proof ready'}{' '}
        {!state.failed && state.message === 'Saved' && (
          <button
            style={{ cursor: 'pointer', textDecoration: 'underline', marginLeft: 8 }}
            onClick={async () => {
              const result = await overlap((ctx) =>
                write.queue({ revision: snapshot.revision, queued: !snapshot.queued }, ctx),
              );
              if (result.kind === 'failed') status({ message: result.error, failed: true });
            }}
          >
            {snapshot.queued ? 'Queued for review · clear' : 'Queue for print review'}
          </button>
        )}
        <ManageLabel workspace={workspace} id={thing} />
        {state.failed && (
          <button onClick={() => reload((v) => v + 1)}>Discard local edits & reload</button>
        )}
      </div>
      <div
        ref={container}
        style={{ flex: 1, minHeight: 0, containerType: 'size', overflow: 'hidden' }}
      />
    </div>
  );
}
