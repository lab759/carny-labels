import { mayMake, type WorkspaceId } from '@earendil-works/pi-roam/v1';
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import {
  type ThingViewProps,
  createPortal,
  useAction,
  useLinks,
  useMakeIn,
  useRolePlaces,
  useSelection,
  useThings,
  useThing,
  useWorkspace,
} from '@earendil-works/pi-roam/v1/web';
import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { AllLabels, Manager, Label, type LabelId } from './contract.ts';
import { SaveCopy } from './library.tsx';
import { logo, managerCss, proof as renderProof } from './generated/studio.js';

// Keep the manager's typography, controls and responsive breakpoints local to its pane.
function ManagerPane({ workspace }: { workspace: WorkspaceId }) {
  const host = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<ShadowRoot>();
  useLayoutEffect(() => {
    const element = host.current!;
    const shadow = element.shadowRoot ?? element.attachShadow({ mode: 'open' });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(managerCss);
    shadow.adoptedStyleSheets = [sheet];
    setRoot(shadow);
  }, []);
  return (
    <div
      ref={host}
      data-carny-manager=""
      style={{
        flex: '1 1 0',
        minHeight: 240,
        minWidth: 0,
        height: '100%',
        overflow: 'auto',
        containerType: 'inline-size',
      }}
    >
      {root && createPortal(<Index workspace={workspace} />, root)}
    </div>
  );
}
const paths = {
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
  chat: 'M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2Z M7 9h10M7 13h6',
  tag: 'M3 3h9l10 10-9 9L3 12Z M8 8h.1',
  arrow: 'M6 18 18 6 M7 6h11v11',
  down: 'm6 9 6 6 6-6',
  more: 'M5 12h.1M12 12h.1M19 12h.1',
};
function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="17"
      height="17"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 3.5 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

// Resolve the place the manager lives in, even if opened through a child.
export function ProjectLabels({ workspace, thing }: ThingViewProps<typeof Manager, []>) {
  const hold = useThings(workspace, { kind: Manager });
  if (hold.kind !== 'ready')
    return <p>{hold.kind === 'failed' ? hold.error : 'Opening project…'}</p>;
  const row = hold.rows.find((r) => r.thing === thing);
  return row ? <ManagerPane workspace={row.from ?? workspace} /> : <p>Manager unavailable.</p>;
}
const placeFilter = {} as const;
function Index({ workspace }: { workspace: WorkspaceId }) {
  const selection = useSelection(AllLabels, { workspace });
  const places = useRolePlaces(workspace, placeFilter);
  const links = useLinks();
  const action = useAction();
  const [query, search] = useState('');
  const [place, select] = useState('');
  const [device, filter] = useState('');
  const [devices, setDevices] = useState(new Map<LabelId, string>());
  const report = useCallback(
    (id: LabelId, printer: string) =>
      setDevices((old) => (old.get(id) === printer ? old : new Map(old).set(id, printer))),
    [],
  );
  if (selection.kind !== 'ready' || places.kind !== 'ready')
    return (
      <p>
        {selection.kind === 'failed'
          ? selection.error
          : places.kind === 'failed'
            ? places.error
            : 'Loading labels…'}
      </p>
    );
  const parents = new Map(places.rows.map((p) => [p.workspace, p]));
  const project = parents.get(workspace);
  const groups = new Map<WorkspaceId, (typeof selection.rows)[number][]>();
  for (const row of selection.rows) {
    const parent = parents.get(row.parent);
    if (!parent || (parent.kind !== SessionWorkspace.name && row.parent !== workspace)) continue;
    const items = groups.get(row.parent) ?? [];
    items.push(row);
    groups.set(row.parent, items);
  }
  const count = Array.from(groups.values()).reduce((sum, rows) => sum + rows.length, 0);
  const needle = query.trim().toLowerCase();
  const matches = Array.from(groups).flatMap(([id, items]) => {
    if (place && groups.has(place as WorkspaceId) && place !== id) return [];
    const name = parents.get(id)!.name;
    const rows = items.filter(
      (row) =>
        `${name} ${row.name}`.toLowerCase().includes(needle) &&
        (!device || devices.get(row.row as LabelId) === device),
    );
    return rows.length ? [{ id, name, rows }] : [];
  });
  return (
    <div className="manager">
      <header>
        <img src={logo} alt="Carny Labels" />
        <div className="identity">
          <small>{project?.name}</small>
          <h1>
            {count}
            {selection.moreAfter ? '+' : ''} project {count === 1 ? 'label' : 'labels'}
          </h1>
        </div>
      </header>
      <div className="body">
        <div className="filters">
          <label className="search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Search project labels"
              placeholder="Search labels or conversations"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <select
            aria-label="Filter by conversation"
            value={groups.has(place as WorkspaceId) ? place : ''}
            onChange={(e) => select(e.target.value)}
          >
            <option value="">All locations</option>
            {Array.from(groups, ([id, rows]) => (
              <option key={id} value={id}>
                {parents.get(id)!.name} ({rows.length})
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by printer"

            value={device}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All printers</option>
            <option>P21</option>
            <option>PM220</option>
          </select>
        </div>
        {device &&
          Array.from(groups.values())
            .flat()
            .map((row) => (
              <DeviceProbe
                key={row.row}
                id={row.row as LabelId}
                workspace={row.parent}
                report={report}
              />
            ))}
        {!matches.length && (
          <p className="empty">
            {count
              ? 'No matches in the loaded labels.'
              : 'No visible labels yet. Ask for a label in a project conversation.'}
          </p>
        )}
        {matches.map(({ id, name, rows }) => (
          <details className="group" open key={id}>
            <summary>
              <Icon name="down" />
              <Icon name={id === workspace ? 'tag' : 'chat'} />
              <span className="group-name" title={name}>
                {name}
              </span>
              <span className="count">{rows.length}</span>
              {id !== workspace && (
                <a
                  className="origin"
                  aria-label={`Open conversation: ${name}`}
                  title="Open conversation"
                  href={links.href({ kind: 'workspace', workspace: id }, { kind: 'default' })}
                >
                  <span>Open conversation</span>
                  <Icon name="arrow" />
                </a>
              )}
            </summary>
            <div className="cards">
              {rows.map((row) => (
                <LabelCard
                  key={row.row}
                  id={row.row as LabelId}
                  workspace={id}
                  name={row.name}
                  place={name}
                />
              ))}
            </div>
          </details>
        ))}
        {selection.moreAfter && (
          <button
            disabled={action.pending}
            onClick={() => action.run((ctx) => selection.more(ctx))}
          >
            Load more labels
          </button>
        )}
        <div role="alert">{action.error}</div>
        <footer>
          These are the original labels. Removing this manager keeps them in their conversations.
        </footer>
      </div>
    </div>
  );
}
// Only hold filtered-out designs when filtering by printer. Pi shares identical holds.
function DeviceProbe({
  workspace,
  id,
  report,
}: {
  workspace: WorkspaceId;
  id: LabelId;
  report: (id: LabelId, printer: string) => void;
}) {
  const hold = useThing(Label, workspace, id, ['snapshot']);
  const source = hold.kind === 'ready' ? hold.held.data.snapshot.source : undefined;
  useEffect(() => {
    if (source) report(id, JSON.parse(source).device);
  }, [id, report, source]);
  return null;
}
function Paper({ png, source }: { png: string; source: string }) {
  const [preview, set] = useState('');
  useEffect(() => {
    if (png) return;
    let active = true;
    set('');
    void renderProof(source)
      .then((value) => {
        if (active) set(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [png, source]);
  return (
    <div className="mat">
      {png || preview ? (
        <img alt="" src={'data:image/png;base64,' + (png || preview)} />
      ) : (
        <small>Preview unavailable</small>
      )}
    </div>
  );
}
function LabelCard({
  workspace,
  id,
  name,
  place,
}: {
  workspace: WorkspaceId;
  id: LabelId;
  name: string;
  place: string;
}) {
  const h = useThing(Label, workspace, id, ['snapshot']);
  const parent = useWorkspace(workspace, ['makes']);
  const links = useLinks(),
    make = useMakeIn();
  const action = useAction();
  const [mode, set] = useState<'rename' | 'delete' | 'duplicate' | ''>('');
  const [draft, change] = useState('');
  const [seen, capture] = useState(0);
  const ready = parent.kind === 'ready' ? parent.held : undefined;
  const rename = ready?.can.rename,
    move = ready?.can.move;
  if (h.kind !== 'ready')
    return <small>{h.kind === 'loading' ? 'Loading…' : 'Label unavailable'}</small>;
  const { source, revision, proof, queued } = h.held.data.snapshot;
  const data = JSON.parse(source);
  const target = { kind: 'thing', workspace, thing: id } as const;
  async function confirm() {
    if (action.pending || seen !== revision) return;
    if (mode === 'delete' && move) {
      await action.run((ctx) => move.removeThing({ thing: id }, ctx));
      return;
    }
    if (!draft.trim()) return;
    if (mode === 'rename' && rename) {
      const result = await action.run((ctx) =>
        rename.renameThing({ thing: id, name: draft.trim() }, ctx),
      );
      if (result.kind === 'done') set('');
    }
    if (mode === 'duplicate') {
      const result = await action.run((ctx) =>
        make(workspace, Label, { name: draft.trim(), input: { source } }, ctx),
      );
      if (result.kind === 'done') set('');
    }
  }
  function begin(next: typeof mode) {
    capture(revision);
    change(next === 'duplicate' ? `${name.slice(0, 154)} copy` : name);
    set(next);
  }
  return (
    <article>
      <a className="proof" href={links.href(target)}>
        <Paper png={proof} source={source} />
        <div className="title">
          <strong>{name}</strong>
          <span className="chip">{data.device}</span>
        </div>
        <small>
          {data.device === 'P21' ? '40 × 14' : '30 × 40'} mm · Revision {revision}
          {queued && <b>Queued</b>}
        </small>
      </a>
      {!mode ? (
        <div className="actions">
          <a className="primary" href={links.href(target)}>
            Open label
          </a>
          <SaveCopy themed name={name} source={source} />
          {(rename || move || (ready && mayMake(ready.data.makes, Label))) && (
            <details className="more">
              <summary aria-label="More actions" title="More actions">
                <Icon name="more" />
              </summary>
              <div className="secondary">
                {rename && <button onClick={() => begin('rename')}>Rename</button>}
                {ready && mayMake(ready.data.makes, Label) && (
                  <button onClick={() => begin('duplicate')}>Duplicate</button>
                )}
                {move && (
                  <button className="danger" onClick={() => begin('delete')}>
                    Delete
                  </button>
                )}
              </div>
            </details>
          )}
        </div>
      ) : (
        <div className="edit">
          {mode === 'delete' ? (
            <p>
              Permanently delete “{name}” from “{place}” for everyone? This cannot be undone.
            </p>
          ) : (
            <label>
              {mode === 'duplicate' ? 'Copy name' : 'Label name'}
              <input maxLength={160} value={draft} onChange={(e) => change(e.target.value)} />
            </label>
          )}
          {mode === 'duplicate' && (
            <small>Copies artwork and batch rows to this same location.</small>
          )}
          {seen !== revision && <small>Label changed. Cancel and review it again.</small>}
          <div>
            <button
              className={mode === 'delete' ? 'danger' : 'primary'}
              disabled={action.pending || seen !== revision || !draft.trim()}
              onClick={confirm}
            >
              {mode === 'delete'
                ? 'Confirm delete'
                : mode === 'duplicate'
                  ? 'Create copy'
                  : 'Save name'}
            </button>
            <button disabled={action.pending} onClick={() => set('')}>
              Cancel
            </button>
          </div>
        </div>
      )}
      <div role="alert">{action.error}</div>
    </article>
  );
}
