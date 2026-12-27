import { mayMake, type WorkspaceId } from '@earendil-works/pi-roam/v1';
import { SessionWorkspace } from '@earendil-works/pi-roam/v1/sessions';
import {
  type ThingViewProps,
  useAction,
  useLinks,
  useMakeIn,
  useRolePlaces,
  useSelection,
  useThings,
  useThing,
  useWorkspace,
} from '@earendil-works/pi-roam/v1/web';
import { useState, useEffect, useCallback } from 'react';
import { AllLabels, Manager, Label, type LabelId } from './contract.ts';
import { card, grid, Preview, SaveCopy, textButton } from './library.tsx';

// Resolve the place the manager lives in, even if opened through a child.
export function ProjectLabels({ workspace, thing }: ThingViewProps<typeof Manager, []>) {
  const hold = useThings(workspace, { kind: Manager });
  if (hold.kind !== 'ready')
    return <p>{hold.kind === 'failed' ? hold.error : 'Opening project…'}</p>;
  const row = hold.rows.find((r) => r.thing === thing);
  return row ? <Index workspace={row.from ?? workspace} /> : <p>Manager unavailable.</p>;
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
    <div style={{ flex: '1 1 0', minHeight: 240, height: '100%', overflow: 'auto', padding: 18 }}>
      <div style={{ display: 'grid', gap: 18, maxWidth: 1100, margin: 'auto' }}>
        <header>
          <small>{project?.name} · Carny Labels</small>
          <h1 style={{ fontWeight: 700, fontSize: 23 }}>
            {count}
            {selection.moreAfter ? '+' : ''} project {count === 1 ? 'label' : 'labels'}
          </h1>
          <small>
            Live originals from this project and its conversations. Removing the manager keeps all
            labels.
          </small>
        </header>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <input
            style={{ ...card, flex: '1 1 180px' }}
            type="search"
            aria-label="Search project labels"
            placeholder="Search labels or conversations…"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            style={{ ...card, flex: '1 1 170px', maxWidth: '100%' }}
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
            style={card}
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
          <p>
            {count
              ? 'No matches in the loaded labels.'
              : 'No visible labels yet. Ask for a label in a project conversation.'}
          </p>
        )}
        {matches.map(({ id, name, rows }) => (
          <details open key={id}>
            <summary style={{ cursor: 'pointer', fontWeight: 600, overflowWrap: 'anywhere' }}>
              {name} · {rows.length}
            </summary>
            {id !== workspace && (
              <a
                style={textButton}
                href={links.href({ kind: 'workspace', workspace: id }, { kind: 'default' })}
              >
                Open conversation ↗
              </a>
            )}
            <div style={{ ...grid, marginTop: 10 }}>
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
            style={card}
            disabled={action.pending}
            onClick={() => action.run((ctx) => selection.more(ctx))}
          >
            Load more labels
          </button>
        )}
        <div role="alert">{action.error}</div>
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
    <article style={{ ...card, cursor: 'default', alignContent: 'start' }}>
      <a style={{ display: 'grid', gap: 6 }} href={links.href(target)}>
        <Preview png={proof} />
        <strong>{name}</strong>
        <small>
          {data.device} · r{revision}
          {queued ? ' · Queued' : ''}
        </small>
      </a>
      {!mode ? (
        <>
          <div>
            <a style={textButton} href={links.href(target)}>
              Open label
            </a>
            {rename && (
              <button style={textButton} onClick={() => begin('rename')}>
                Rename
              </button>
            )}
            {ready && mayMake(ready.data.makes, Label) && (
              <button style={textButton} onClick={() => begin('duplicate')}>
                Duplicate
              </button>
            )}
            {move && (
              <button style={textButton} onClick={() => begin('delete')}>
                Delete
              </button>
            )}
          </div>
          <SaveCopy name={name} source={source} />
        </>
      ) : (
        <>
          {mode === 'delete' ? (
            <p>
              Permanently delete “{name}” from “{place}” for everyone? This cannot be undone.
            </p>
          ) : (
            <label>
              {mode === 'duplicate' ? 'Copy name' : 'Label name'}
              <input
                style={{ ...card, width: '100%' }}
                maxLength={160}
                value={draft}
                onChange={(e) => change(e.target.value)}
              />
            </label>
          )}
          {mode === 'duplicate' && (
            <small>Copies artwork and batch rows to this same location.</small>
          )}
          {seen !== revision && <small>Label changed. Cancel and review it again.</small>}
          <div>
            <button
              style={textButton}
              disabled={action.pending || seen !== revision || !draft.trim()}
              onClick={confirm}
            >
              {mode === 'delete'
                ? 'Confirm delete'
                : mode === 'duplicate'
                  ? 'Create copy'
                  : 'Save name'}
            </button>
            <button style={textButton} disabled={action.pending} onClick={() => set('')}>
              Cancel
            </button>
          </div>
        </>
      )}
      <div role="alert">{action.error}</div>
    </article>
  );
}
