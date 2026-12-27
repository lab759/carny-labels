import { mayMake, PI_WORKSPACE, type WorkspaceId } from '@earendil-works/pi-roam/v1';
import {
  type AppProps,
  homePath,
  HostedView,
  useAction,
  useLinks,
  useMakeIn,
  useSelection,
  useThing,
  useWorkspace,
  useTargetNames,
} from '@earendil-works/pi-roam/v1/web';
import type { HomeTileProps } from '@earendil-works/pi-roam/v1/web/home';
import { useLayoutEffect, useState, useEffect, useMemo } from 'react';
import { Label, LibraryApp, AllLabels, type LabelId } from './contract.ts';
import { design, serialize, templates, parseLabel } from './generated/core/index.ts';
import { proof } from './generated/studio.js';
export function Tile({ onTile }: HomeTileProps) {
  useLayoutEffect(
    () =>
      onTile({
        title: 'Carny Labels',
        glyph: {
          columns: 5,
          cells: [
            [1, 0, 'blue'],
            [1, 1, 'blue'],
            [1, 2, 'blue'],
            [1, 3, 'blue'],
            [2, 0, 'blue'],
            [2, 2, 'coral'],
            [2, 4, 'cyan'],
            [3, 0, 'blue'],
            [3, 1, 'blue'],
            [3, 2, 'blue'],
            [3, 3, 'blue'],
          ],
        },
        path: homePath([], LibraryApp),
      }),
    [onTile],
  );
  return null;
}
const card = {
  display: 'grid',
  gap: 6,
  padding: 12,
  border: '1px solid #81999966',
  borderRadius: 12,
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
  textAlign: 'left' as const,
  minWidth: 0,
  overflowWrap: 'anywhere' as const,
};
const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill,minmax(min(180px,100%),1fr))',
  gap: 12,
};
function Preview({ png }: { png: string }) {
  return (
    <div
      style={{
        background: '#e7efef',
        padding: 10,
        borderRadius: 6,
        height: 92,
        display: 'grid',
        placeItems: 'center',
      }}
    >
      {png ? (
        <img
          style={{ maxHeight: 72, maxWidth: '100%' }}
          alt=""
          src={'data:image/png;base64,' + png}
        />
      ) : (
        <span style={{ color: '#38615f' }}>No proof yet</span>
      )}
    </div>
  );
}
function Preset({ source, name, select }: { source: string; name: string; select: () => void }) {
  const [png, set] = useState('');
  useEffect(() => {
    let alive = true;
    proof(source)
      .then((v) => {
        if (alive) set(v);
      })
      .catch(() => set(''));
    return () => {
      alive = false;
    };
  }, [source]);
  return (
    <button style={card} onClick={select}>
      <Preview png={png} />
      {name}
    </button>
  );
}
export function ManageLabel({ workspace, id }: { workspace: WorkspaceId; id: LabelId }) {
  const links = useLinks();
  return (
    <a
      style={{
        display: 'inline-block',
        fontSize: 12,
        textDecoration: 'underline',
        marginInline: 8,
      }}
      href={links.href({ kind: 'thing', workspace, thing: id }, { kind: 'settings' })}
    >
      Manage label
    </a>
  );
}
function Saved({ workspace, id, name }: { workspace: WorkspaceId; id: LabelId; name: string }) {
  const h = useThing(Label, workspace, id, ['snapshot']);
  const links = useLinks();
  const make = useMakeIn();
  const action = useAction();
  const s = h.kind === 'ready' ? h.held.data.snapshot : null;
  const p = s ? parseLabel(JSON.parse(s.source)) : undefined;
  async function reuse() {
    if (!p) return;
    const source = serialize({ device: p.device, doc: p.doc });
    const result = await action.run((ctx) =>
      make(workspace, Label, { name: (name + ' copy').slice(0, 160), input: { source } }, ctx),
    );
    if (result.kind === 'done') links.open({ kind: 'thing', workspace, thing: result.value.thing });
  }
  return (
    <>
      <a style={card} href={links.href({ kind: 'thing', workspace, thing: id })}>
        <Preview png={s?.proof ?? ''} />
        <strong>{name}</strong>
        {s?.queued && <strong>Queued for print review · r{s.revision}</strong>}
        <small>
          {p?.device} · {p?.rows?.length || 1} label(s)
        </small>
      </a>
      <ManageLabel workspace={workspace} id={id} />
      {p && (
        <button
          style={{ cursor: 'pointer', textDecoration: 'underline', fontSize: 12 }}
          disabled={action.pending}
          onClick={reuse}
        >
          Reuse without batch rows
        </button>
      )}
      <div role="alert">{action.error}</div>
    </>
  );
}
function preference() {
  try {
    return localStorage.getItem('carny.printer') === 'PM220' ? 'PM220' : 'P21';
  } catch {
    return 'P21';
  }
}
function Gallery({ workspace }: { workspace: WorkspaceId }) {
  const [device, setDevice] = useState(preference);
  const hold = useWorkspace(workspace, ['makes', 'info']);
  const action = useAction();
  const links = useLinks();
  const make = useMakeIn();
  const [name, setName] = useState('');
  const presets = useMemo(
    () =>
      templates.map(([title]) => {
        const p = design({ template: title, device });
        const source = serialize(p);
        const example =
          title === 'Numbered boxes' ? serialize({ ...p, rows: [{ id: '001' }] }) : source;
        return { title, source, example };
      }),
    [device],
  );
  if (hold.kind !== 'ready' || !mayMake(hold.held.data.makes, Label)) return null;
  async function create(template: string, source: string) {
    const result = await action.run((ctx) =>
      make(workspace, Label, { name: name.trim() || template, input: { source } }, ctx),
    );
    if (result.kind === 'done') links.open({ kind: 'thing', workspace, thing: result.value.thing });
  }
  return (
    <section>
      <h2>New from a template</h2>
      <small>
        {hold.held.data.info.parent === null ? (
          <strong>Saving to Global. New labels also appear in Pi Roam outside this app.</strong>
        ) : (
          <>
            Saving to <strong>{hold.held.data.info.name}</strong>.
          </>
        )}{' '}
        For a conversation-only label, ask in chat.
      </small>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBlock: 12 }}>
        <input
          style={card}
          placeholder="Optional label name"
          maxLength={150}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
          style={card}
          aria-label="Preferred printer"
          value={device}
          onChange={(e) => {
            setDevice(e.target.value);
            try {
              localStorage.setItem('carny.printer', e.target.value);
            } catch {
              /* session only */
            }
          }}
        >
          <option value="P21">P21 · 40 × 14 mm</option>
          <option value="PM220">PM220 · 30 × 40 mm</option>
        </select>
      </div>
      <div role="alert">{action.error}</div>
      <div style={grid}>
        {presets.map(({ title, example, source }) => (
          <Preset
            key={device + title}
            name={title}
            source={example}
            select={() => create(title, source)}
          />
        ))}
      </div>
    </section>
  );
}
export function Library({ focus, route, path }: AppProps) {
  const pi = useWorkspace(path.at(-1)?.workspace ?? PI_WORKSPACE, ['info']);
  if (pi.kind !== 'ready') return null;
  const workspace = pi.held.data.info.workspace;
  if (focus?.kind === 'thing')
    return (
      <HostedView
        target={focus}
        piece={route.inner}
        onPiece={(piece, how) =>
          how === 'push' ? route.go(undefined, piece) : route.replace(undefined, piece)
        }
      />
    );
  return <Shelf workspace={workspace} />;
}
function Shelf({ workspace }: { workspace: WorkspaceId }) {
  const root = useWorkspace(PI_WORKSPACE, ['info']);
  const labels = useSelection(AllLabels, { workspace });
  const action = useAction();
  const [offset, setOffset] = useState(0);
  const rows = labels.kind === 'ready' ? labels.rows.slice(offset, offset + 8) : [];
  const names = useTargetNames({ workspaces: rows.map((r) => r.parent) });
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 20 }}>
      <div style={{ maxWidth: 1050, margin: 'auto', display: 'grid', gap: 20 }}>
        <h1 style={{ fontWeight: 700, fontSize: 24 }}>Carny Labels</h1>
        <Gallery workspace={workspace} />
        <h2>Saved labels · this place and below</h2>
        {labels.kind === 'ready' ? (
          <>
            <div style={grid}>
              {rows.map((row) => (
                <div key={row.row}>
                  <Saved workspace={row.parent} id={row.row as LabelId} name={row.name} />
                  <small style={{ display: 'block' }}>
                    Saved in:{' '}
                    {root.kind === 'ready' && row.parent === root.held.data.info.workspace
                      ? 'Global'
                      : names.workspaces.get(row.parent)?.name}
                  </small>
                </div>
              ))}
              {!rows.length && 'No labels here yet.'}
            </div>
            <div style={{ display: 'flex', gap: 12 }}>
              {offset > 0 && (
                <button style={card} onClick={() => setOffset(offset - 8)}>
                  Previous
                </button>
              )}
              {offset + 8 < labels.rows.length ? (
                <button style={card} onClick={() => setOffset(offset + 8)}>
                  Next
                </button>
              ) : (
                labels.moreAfter && (
                  <button style={card} onClick={() => action.run((ctx) => labels.more(ctx))}>
                    Load more
                  </button>
                )
              )}
            </div>
          </>
        ) : labels.kind === 'failed' ? (
          labels.error
        ) : labels.kind === 'loading' ? (
          'Loading…'
        ) : (
          'Library unavailable'
        )}
      </div>
    </div>
  );
}
