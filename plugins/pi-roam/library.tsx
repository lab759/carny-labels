import { mayMake, PI_WORKSPACE, type WorkspaceId } from '@earendil-works/pi-roam/v1';
import {
  type AppProps,
  homePath,
  HostedView,
  useAction,
  useHeld,
  useRolePlaces,
  useLinks,
  useMakeIn,
  useSelection,
  useThing,
  useThings,
  useWorkspace,
  useTargetNames,
} from '@earendil-works/pi-roam/v1/web';
import type { HomeTileProps } from '@earendil-works/pi-roam/v1/web/home';
import { useLayoutEffect, useState, useEffect, useMemo } from 'react';
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import { Editor } from './editor.tsx';
import { Manager, Personal, Label, LibraryApp, AllLabels, type LabelId } from './contract.ts';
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
export const card = {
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
export const grid = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill,minmax(min(180px,100%),1fr))',
  gap: 12,
};
export function Preview({ png }: { png: string }) {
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
  const s = h.kind === 'ready' ? h.held.data.snapshot : null;
  const p = s ? parseLabel(JSON.parse(s.source)) : undefined;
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
      {s && <SaveCopy source={s.source} name={name} />}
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
function Gallery({ open }: { open: (id: string) => void }) {
  const [device, setDevice] = useState(preference);
  const hold = useHeld(Personal, { id: '' }, []);
  const write = hold.kind === 'ready' ? hold.held.can.write : undefined;
  const action = useAction(write);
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
  if (!write) return null;
  async function create(template: string, source: string) {
    if (!write || action.pending) return;
    const result = await action.run((ctx) =>
      write.create({ name: name.trim() || template, source, folder: '' }, ctx),
    );
    if (result.kind === 'done') open(result.value);
  }
  return (
    <section>
      <h2>New from a template</h2>
      <small>Saved to My library · private to your Pi account, not listed in Global.</small>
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
  const open = (id: string) => route.go(undefined, ['personal', id]);
  if (route.inner[0] === 'personal' && route.inner[1])
    return (
      <PersonalEditor key={route.inner[1]} id={route.inner[1]} back={() => route.go(undefined)} />
    );
  return <Shelf workspace={workspace} open={open} />;
}
function Shelf({ workspace, open }: { workspace: WorkspaceId; open: (id: string) => void }) {
  const [query, search] = useState('');
  const [folder, choose] = useState('');
  const personal = useHeld(Personal, { id: '' }, ['list']);
  const entries = personal.kind === 'ready' ? personal.held.data.list : [];
  const folders = Array.from(new Set(entries.map((row) => row.folder).filter(Boolean))).sort();
  useEffect(() => {
    if (personal.kind === 'ready' && folder && !folders.includes(folder)) choose('');
  }, [personal.kind, folder, folders]);
  const match = (name: string) => name.toLowerCase().includes(query.trim().toLowerCase());
  const filtered = entries.filter(
    (row) =>
      (!folder || folder === row.folder) && match(row.name + ' ' + row.folder + ' ' + row.device),
  );
  const [limit, show] = useState(12);
  const root = useWorkspace(PI_WORKSPACE, ['info']);
  const labels = useSelection(AllLabels, { workspace });
  const action = useAction();
  const [offset, setOffset] = useState(0);
  const shared = labels.kind === 'ready' ? labels.rows.filter((row) => match(row.name)) : [];
  const rows = shared.slice(offset, offset + 8);
  const names = useTargetNames({ workspaces: rows.map((r) => r.parent) });
  return (
    <div style={{ height: '100%', overflow: 'auto', padding: 20 }}>
      <div style={{ maxWidth: 1050, margin: 'auto', display: 'grid', gap: 20 }}>
        <h1 style={{ fontWeight: 700, fontSize: 24 }}>Carny Labels</h1>
        <ProjectPicker />
        <Gallery open={open} />
        <input
          style={card}
          type="search"
          aria-label="Search labels"
          placeholder="Search labels…"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            setOffset(0);
            show(12);
          }}
        />
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <h2>My library · {filtered.length}</h2>
          <select
            style={card}
            aria-label="Filter by folder"
            value={folder}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">All folders</option>
            {folders.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </div>
        {personal.kind === 'ready' ? (
          <div style={grid}>
            {filtered.slice(0, limit).map((row) => (
              <PersonalCard key={row.id} {...row} open={open} />
            ))}
            {!filtered.length &&
              (entries.length
                ? 'No matching labels.'
                : 'Choose a template or save a copy from a conversation.')}
          </div>
        ) : personal.kind === 'failed' ? (
          personal.error
        ) : (
          'Loading library…'
        )}
        {filtered.length > limit && (
          <button style={card} onClick={() => show(limit + 12)}>
            More personal labels
          </button>
        )}
        <h2>Pi Roam labels · this place and below</h2>
        <small>
          These live outside My library. Saving a private copy leaves the original in place. Manage
          label opens its move and delete controls.
        </small>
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
              {offset + 8 < shared.length ? (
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
export const textButton = {
  cursor: 'pointer',
  textDecoration: 'underline',
  fontSize: 13,
  padding: 5,
  color: 'inherit',
};
export function SaveCopy({
  name,
  source,
  themed = false,
}: {
  name: string;
  source: string;
  themed?: boolean;
}) {
  const hold = useHeld(Personal, { id: '' }, []);
  const write = hold.kind === 'ready' ? hold.held.can.write : undefined;
  const action = useAction(write);
  const [saved, set] = useState('');
  if (!write) return null;
  const label = parseLabel(JSON.parse(source));
  return (
    <>
      <button
        style={themed ? undefined : textButton}
        disabled={action.pending || saved === source}
        onClick={async () => {
          const result = await action.run((ctx) => write.create({ name, source, folder: '' }, ctx));
          if (result.kind === 'done') set(source);
        }}
      >
        {saved === source ? 'Copy saved to My library' : 'Save to library'}
      </button>
      {!!label.rows?.length && (
        <button
          style={themed ? undefined : textButton}
          disabled={action.pending || saved === source}
          onClick={async () => {
            const result = await action.run((ctx) =>
              write.create(
                { name, folder: '', source: serialize({ device: label.device, doc: label.doc }) },
                ctx,
              ),
            );
            if (result.kind === 'done') set(source);
          }}
        >
          Save without batch rows
        </button>
      )}
      {action.error}
    </>
  );
}
function PersonalEditor({ id, back }: { id: string; back: () => void }) {
  const hold = useHeld(Personal, { id }, ['current', 'list']);
  const data = hold.kind === 'ready' ? hold.held.data : undefined;
  const snapshot = data?.current[0];
  const item = data?.list.find((row) => row.id === id);
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
      <div style={{ padding: '6px 12px' }}>
        <button style={textButton} onClick={back}>
          ‹ My library
        </button>{' '}
        <strong>{item?.name}</strong>
      </div>
      {hold.kind === 'ready' && snapshot ? (
        <Editor personal snapshot={snapshot} write={hold.held.can.write} />
      ) : hold.kind === 'failed' ? (
        hold.error
      ) : hold.kind === 'ready' ? (
        'Label not found in your library.'
      ) : (
        'Opening…'
      )}
    </div>
  );
}
type CardProps = {
  id: string;
  name: string;
  folder: string;
  device: string;
  revision: number;
  queued: boolean;
  open: (id: string) => void;
};
function PersonalCard({ id, name, folder, device, revision, queued, open }: CardProps) {
  const hold = useHeld(Personal, { id }, ['current']);
  const snapshot = hold.kind === 'ready' ? hold.held.data.current[0] : undefined;
  const write = hold.kind === 'ready' ? hold.held.can.write : undefined;
  const action = useAction(write);
  const [mode, set] = useState('');
  const [editName, rename] = useState(name),
    [editFolder, move] = useState(folder);
  const [expected, captureRevision] = useState(revision);
  return (
    <div>
      <button style={{ ...card, width: '100%' }} onClick={() => open(id)}>
        <Preview png={snapshot?.proof ?? ''} />
        <strong>{name}</strong>
        <small>
          {device} · {folder || 'Unfiled'}
        </small>
        {queued && <strong>Queued for print review · r{revision}</strong>}
      </button>
      {write && snapshot && (
        <fieldset
          style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
          disabled={action.pending}
        >
          {!mode && (
            <>
              <button
                style={textButton}
                onClick={() => {
                  rename(name);
                  move(folder);
                  captureRevision(revision);
                  set('edit');
                }}
              >
                Organise
              </button>
              <button
                style={textButton}
                onClick={async () => {
                  await action.run((ctx) =>
                    write.create(
                      { name: (name + ' copy').slice(0, 160), source: snapshot.source, folder },
                      ctx,
                    ),
                  );
                }}
              >
                Duplicate
              </button>
              <button style={textButton} onClick={() => set('chat')}>
                Open in conversation
              </button>
              <button
                style={textButton}
                onClick={() => {
                  captureRevision(revision);
                  set('delete');
                }}
              >
                Delete
              </button>
            </>
          )}
          {mode === 'edit' && (
            <div style={{ display: 'grid', gap: 5 }}>
              <input
                style={card}
                maxLength={160}
                aria-label="Label name"
                value={editName}
                onChange={(e) => rename(e.target.value)}
              />
              <input
                style={card}
                maxLength={64}
                aria-label="Folder"
                placeholder="Folder (optional)"
                value={editFolder}
                onChange={(e) => move(e.target.value)}
              />
              <button
                style={textButton}
                disabled={!editName.trim()}
                onClick={async () => {
                  const r = await action.run((ctx) =>
                    write.organize(
                      { revision: expected, name: editName.trim(), folder: editFolder.trim() },
                      ctx,
                    ),
                  );
                  if (r.kind === 'done') set('');
                }}
              >
                Save changes
              </button>
            </div>
          )}
          {mode === 'delete' && (
            <div>
              Delete “{name}” from My library on all your devices? This cannot be undone.{' '}
              <button
                style={textButton}
                onClick={() => action.run((ctx) => write.remove({ revision: expected }, ctx))}
              >
                Confirm delete
              </button>
            </div>
          )}
          {mode === 'chat' && <CopyToChat key={revision} name={name} source={snapshot.source} />}
          {mode && (
            <button style={textButton} onClick={() => set('')}>
              Cancel
            </button>
          )}
        </fieldset>
      )}
      <div role="alert">{action.error}</div>
    </div>
  );
}
const destinations = { makes: Label } as const;
function CopyToChat({ name, source }: { name: string; source: string }) {
  const [includeRows, include] = useState(false);
  const label = parseLabel(JSON.parse(source));
  const places = useRolePlaces(PI_WORKSPACE, destinations);
  const sessions =
    places.kind === 'ready' ? places.rows.filter((p) => p.kind === SessionWorkspace.name) : [];
  const [target, pick] = useState('');
  const selected = sessions.find((p) => p.workspace === target);
  const make = useMakeIn();
  const action = useAction();
  const links = useLinks();
  return (
    <div>
      <small>
        Creates an independent copy accessible to people and agents in that conversation.
      </small>
      {!!label.rows?.length && (
        <label style={{ display: 'block' }}>
          <input
            type="checkbox"
            checked={includeRows}
            onChange={(e) => include(e.target.checked)}
          />{' '}
          Include {label.rows.length} batch rows
        </label>
      )}
      <select
        style={{ ...card, width: '100%' }}
        aria-label="Conversation"
        value={target}
        onChange={(e) => pick(e.target.value)}
      >
        <option value="">Choose conversation…</option>
        {sessions.map((p) => (
          <option key={p.workspace} value={p.workspace}>
            {p.path.map((part) => part.name).join(' / ')}
          </option>
        ))}
      </select>
      {places.kind === 'ready' && !sessions.length && <small>No writable conversations.</small>}
      <button
        style={textButton}
        disabled={!selected || action.pending}
        onClick={async () => {
          if (!selected) return;
          const workspace = selected.workspace;
          const r = await action.run((ctx) =>
            make(
              workspace,
              Label,
              {
                name,
                input: {
                  source: includeRows
                    ? source
                    : serialize({ device: label.device, doc: label.doc }),
                },
              },
              ctx,
            ),
          );
          if (r.kind === 'done') links.open({ kind: 'thing', workspace, thing: r.value.thing });
        }}
      >
        Create conversation copy
      </button>
      {action.error}
    </div>
  );
}

const containers = { containers: true } as const;
function ProjectPicker() {
  const places = useRolePlaces(PI_WORKSPACE, containers);
  const [choice, choose] = useState('');
  if (places.kind !== 'ready') return null;
  const projects = places.rows.filter((p) => p.path.length > 1);
  if (!projects.length) return null;
  const selected = projects.find((p) => p.workspace === choice);
  return (
    <details>
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Project label managers</summary>
      <p style={{ fontSize: 13, marginBlock: 8 }}>
        One optional manager per project. It lists existing labels without copying them.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <select
          aria-label="Choose project"
          style={{ ...card, maxWidth: '100%' }}
          value={choice}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Choose project…</option>
          {projects.map((p) => (
            <option key={p.workspace} value={p.workspace}>
              {p.path
                .slice(1)
                .map((part) => part.name)
                .join(' / ')}
            </option>
          ))}
        </select>
        {selected && <ManagerLink key={selected.workspace} workspace={selected.workspace} />}
      </div>
    </details>
  );
}
function ManagerLink({ workspace }: { workspace: WorkspaceId }) {
  const hold = useThings(workspace, { kind: Manager, from: 'here' });
  const place = useWorkspace(workspace, ['makes']);
  const make = useMakeIn();
  const links = useLinks();
  const action = useAction();
  if (hold.kind !== 'ready' || place.kind !== 'ready') return <small>Checking project…</small>;
  const row = hold.rows[0];
  if (row)
    return (
      <a style={card} href={links.href({ kind: 'thing', workspace, thing: row.thing })}>
        Open manager
      </a>
    );
  if (!mayMake(place.held.data.makes, Manager))
    return <small>Manager not available with your access.</small>;
  return (
    <>
      <button
        style={card}
        disabled={action.pending}
        onClick={async () => {
          const r = await action.run((ctx) =>
            make(workspace, Manager, { name: 'Carny Labels', input: {} }, ctx),
          );
          if (r.kind === 'done') links.open({ kind: 'thing', workspace, thing: r.value.thing });
        }}
      >
        Add manager to project
      </button>
      <div role="alert">{action.error}</div>
    </>
  );
}
