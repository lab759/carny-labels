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
import { CarnyPane } from './pane.tsx';
import { Editor, editorButton } from './editor.tsx';
import { Manager, Personal, Label, LibraryApp, AllLabels, type LabelId } from './contract.ts';
import { design, serialize, templates, parseLabel } from './generated/core/index.ts';
import { logo, proof } from './generated/studio.js';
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
function Preview({ png }: { png: string }) {
  return (
    <div className="mat">
      {png ? <img alt="" src={'data:image/png;base64,' + png} /> : <small>No proof yet</small>}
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
    <button className="preset" onClick={select}>
      <Preview png={png} />
      {name}
    </button>
  );
}
export function ManageLabel({
  workspace,
  id,
  themed = false,
}: {
  workspace: WorkspaceId;
  id: LabelId;
  themed?: boolean;
}) {
  const links = useLinks();
  return (
    <a
      className="origin"
      style={themed ? undefined : editorButton}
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
      <a className="proof" href={links.href({ kind: 'thing', workspace, thing: id })}>
        <Preview png={s?.proof ?? ''} />
        <strong>{name}</strong>
        {s?.queued && <strong>Queued for print review · r{s.revision}</strong>}
        <small>
          {p?.device} · {p?.rows?.length || 1} label(s)
        </small>
      </a>
      <div className="actions">
        <ManageLabel themed workspace={workspace} id={id} />
        {s && <SaveCopy themed source={s.source} name={name} />}
      </div>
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
          placeholder="Optional label name"
          maxLength={150}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <select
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
      <div className="presets">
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
  return (
    <CarnyPane>
      <header>
        <h1>
          <img src={logo} alt="Carny Labels" />
        </h1>
      </header>
      <Shelf workspace={workspace} open={open} />
    </CarnyPane>
  );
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
    <div className="body shelf">
      <ProjectPicker />
      <Gallery open={open} />
      <input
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <h2>My library · {filtered.length}</h2>
        <select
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
        <div className="cards">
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
        <button onClick={() => show(limit + 12)}>More personal labels</button>
      )}
      <h2>Pi Roam labels · this place and below</h2>
      <small>
        These live outside My library. Saving a private copy leaves the original in place. Manage
        label opens its move and delete controls.
      </small>
      {labels.kind === 'ready' ? (
        <>
          <div className="cards">
            {rows.map((row) => (
              <article key={row.row}>
                <Saved workspace={row.parent} id={row.row as LabelId} name={row.name} />
                <small style={{ display: 'block' }}>
                  Saved in:{' '}
                  {root.kind === 'ready' && row.parent === root.held.data.info.workspace
                    ? 'Global'
                    : names.workspaces.get(row.parent)?.name}
                </small>
              </article>
            ))}
            {!rows.length && 'No labels here yet.'}
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            {offset > 0 && <button onClick={() => setOffset(offset - 8)}>Previous</button>}
            {offset + 8 < shared.length ? (
              <button onClick={() => setOffset(offset + 8)}>Next</button>
            ) : (
              labels.moreAfter && (
                <button onClick={() => action.run((ctx) => labels.more(ctx))}>Load more</button>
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
  );
}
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
        style={themed ? undefined : editorButton}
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
          style={themed ? undefined : editorButton}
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
  const write = hold.kind === 'ready' ? hold.held.can.write : undefined;
  const action = useAction(write);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState('');
  const cancel = () => {
    setDraft(null);
    setError('');
  };
  async function saveName() {
    const name = draft?.trim();
    if (!name || !item || !write || action.pending) return;
    if (name === item.name) return cancel();
    const result = await action.run((ctx) =>
      write.organize({ name, folder: item.folder, revision: item.revision }, ctx),
    );
    if (result.kind === 'done') cancel();
    else if (result.kind === 'failed') setError(result.error);
  }
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'auto' }}>
      <div
        style={{
          padding: '6px 12px',
          background: '#f5f8f8',
          color: '#203638',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        {draft !== null && write && item ? (
          <form
            style={{ display: 'flex', alignItems: 'center', gap: 6, width: '100%', minWidth: 0 }}
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !action.pending) {
                e.preventDefault();
                cancel();
              }
            }}
          >
            <input
              aria-label="Label name"
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              maxLength={160}
              value={draft}
              disabled={action.pending}
              onChange={(e) => setDraft(e.target.value)}
              style={{
                flex: 1,
                minWidth: 0,
                height: 32,
                boxSizing: 'border-box',
                fontSize: 16,
                padding: '0 9px',
                border: '1px solid #007972',
                borderRadius: 9,
                background: 'white',
                color: '#203638',
              }}
            />
            <button
              type="submit"
              disabled={!draft.trim() || action.pending}
              style={{
                ...editorButton,
                color: 'white',
                background: '#007972',
                opacity: !draft.trim() || action.pending ? 0.5 : 1,
              }}
            >
              Save
            </button>
            <button type="button" disabled={action.pending} style={editorButton} onClick={cancel}>
              Cancel
            </button>
          </form>
        ) : (
          <>
            <button style={editorButton} onClick={back}>
              ‹ My library
            </button>
            {item && write ? (
              <button
                aria-label="Rename label"
                title="Rename label"
                onClick={() => setDraft(item.name)}
                style={{
                  ...editorButton,
                  minWidth: 0,
                  gap: 8,
                  background: 'transparent',
                  borderColor: 'transparent',
                }}
              >
                <strong style={{ overflow: 'hidden', textOverflow: 'ellipsis', color: '#203638' }}>
                  {item.name}
                </strong>
                <svg
                  width="16"
                  height="16"
                  style={{ flexShrink: 0 }}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4" />
                </svg>
              </button>
            ) : (
              <strong>{item?.name}</strong>
            )}
          </>
        )}
      </div>
      {error && (
        <div role="alert" style={{ color: '#a52a35', background: '#fff0ee', padding: 8 }}>
          {error}
        </div>
      )}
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
    <article>
      <button className="proof" onClick={() => open(id)}>
        <Preview png={snapshot?.proof ?? ''} />
        <strong>{name}</strong>
        <small>
          {device} · {folder || 'Unfiled'}
        </small>
        {queued && <strong>Queued for print review · r{revision}</strong>}
      </button>
      {write && snapshot && (
        <fieldset className={mode ? 'edit' : 'actions'} disabled={action.pending}>
          {!mode && (
            <>
              <button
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
              <button onClick={() => set('chat')}>Open in conversation</button>
              <button
                className="danger"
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
                maxLength={160}
                aria-label="Label name"
                value={editName}
                onChange={(e) => rename(e.target.value)}
              />
              <input
                maxLength={64}
                aria-label="Folder"
                placeholder="Folder (optional)"
                value={editFolder}
                onChange={(e) => move(e.target.value)}
              />
              <button
                className="primary"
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
                className="danger"
                onClick={() => action.run((ctx) => write.remove({ revision: expected }, ctx))}
              >
                Confirm delete
              </button>
            </div>
          )}
          {mode === 'chat' && <CopyToChat key={revision} name={name} source={snapshot.source} />}
          {mode && <button onClick={() => set('')}>Cancel</button>}
        </fieldset>
      )}
      <div role="alert">{action.error}</div>
    </article>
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
        style={{ width: '100%' }}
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
        className="primary"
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
      <summary>Project label managers</summary>
      <p style={{ fontSize: 13, marginBlock: 8 }}>
        One optional manager per project. It lists existing labels without copying them.
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <select
          aria-label="Choose project"
          style={{ maxWidth: '100%' }}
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
      <a className="primary" href={links.href({ kind: 'thing', workspace, thing: row.thing })}>
        Open manager
      </a>
    );
  if (!mayMake(place.held.data.makes, Manager))
    return <small>Manager not available with your access.</small>;
  return (
    <>
      <button
        className="primary"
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
