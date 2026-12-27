import { computed, ref, shallowReactive } from 'vue';
import { addLabels, getLabel, updateLabel } from './storage';

// Older library entries can lack IDs and type hints. The editor adds those on
// open; that bookkeeping alone isn't an edit to the design.
function designContent(data) {
  return JSON.stringify(data, (key, value) => (key === 'id' || key === 'type' ? undefined : value));
}

// History tracks editing sessions, not database IDs. Saving as a copy redirects
// subsequent edits (including undo) to the copy, never back to the original.
export function useSavedDesign(payload, persistDraft) {
  let next = 2;
  const sessions = ref({ P21: 1, PM220: 2 });
  const targets = shallowReactive(new Map());
  const session = computed(() => sessions.value[payload.value.device]);
  const active = computed(() => targets.get(session.value));
  const saving = ref(false);
  const dirty = computed(
    () => !active.value || active.value.content !== designContent(payload.value),
  );
  const savedIds = computed(() =>
    Object.fromEntries(
      Object.entries(sessions.value).map(([device, key]) => [device, targets.get(key)?.id]),
    ),
  );
  function link(key, id, name, data) {
    const record = { id, name, snapshot: JSON.stringify(data), content: designContent(data) };
    for (const [other, target] of targets) if (target.id === id) targets.set(other, record);
    targets.set(key, record);
  }
  function start(data, id, name) {
    sessions.value[data.device] = ++next;
    if (id) link(next, id, name, data);
  }
  async function reconnect(ids = {}) {
    for (const [device, id] of Object.entries(ids)) {
      const key = sessions.value[device];
      const entry = await getLabel(id);
      if (entry?.payload.device === device && !targets.has(key))
        link(key, id, entry.name, entry.payload);
    }
  }
  function renamed(id, name) {
    for (const [key, target] of targets)
      if (target.id === id) targets.set(key, { ...target, name });
  }
  function removed(id) {
    for (const [key, target] of targets) if (target.id === id) targets.delete(key);
  }
  async function save(name) {
    if (saving.value) return;
    const key = session.value;
    const target = active.value;
    const data = JSON.parse(JSON.stringify(payload.value));
    saving.value = true;
    try {
      if (name) {
        void navigator.storage?.persist?.().catch(() => false);
        const id = await addLabels([{ name, payload: data }]);
        link(key, id, name, data);
      } else {
        await updateLabel(target.id, { payload: data, expected: target.snapshot });
        link(key, target.id, target.name, data);
      }
      await persistDraft();
    } finally {
      saving.value = false;
    }
  }
  return { sessions, active, saving, dirty, savedIds, start, reconnect, renamed, removed, save };
}
