import { computed, ref, onUnmounted } from 'vue';
import { width, height } from './labels';
import { rotatedBox, enclosingBox } from './arrange';
import { toLocal } from './split';

// Keep gesture coordinates local to the editable panel, even when rotated.
export function usePointerSelection(p, root, emit, snap) {
  const marquee = ref(null);
  let press, timer;
  function box(i) {
    const o = p.doc.items[i];
    return rotatedBox({ x: o.x, y: o.y, width: width(o), height: height(o) }, o.angle);
  }
  const bounds = computed(() =>
    p.selection.length > 1 ? enclosingBox(p.selection.map(box)) : null,
  );
  function style(b) {
    return {
      left: (b.x - b.width / 2) * p.zoom + 'px',
      top: (b.y - b.height / 2) * p.zoom + 'px',
      width: b.width * p.zoom + 'px',
      height: b.height * p.zoom + 'px',
    };
  }
  function point(e, r) {
    const [x, y] = toLocal(
      e.clientX - r.left - r.width / 2,
      e.clientY - r.top - r.height / 2,
      p.turn,
    );
    return [
      Math.max(0, Math.min(p.w, p.w / 2 + x / p.zoom)),
      Math.max(0, Math.min(p.h, p.h / 2 + y / p.zoom)),
    ];
  }
  function reset() {
    clearTimeout(timer);
    press = null;
    marquee.value = null;
  }
  onUnmounted(reset);
  function begin(e, i) {
    if (!e.isPrimary || e.button !== 0) return;
    reset();
    const r = root.value.getBoundingClientRect();
    const touch = e.pointerType !== 'mouse';
    press = {
      i,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      r,
      touch,
      additive: e.shiftKey || e.ctrlKey || e.metaKey,
      mode: p.multi,
      origin: point(e, r),
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    if (touch && i >= 0 && !p.multi) {
      timer = setTimeout(() => {
        press.held = true;
        emit('hold', i);
        navigator.vibrate?.(15);
      }, 450);
    }
  }
  function move(e) {
    if (!press || press.id !== e.pointerId) return false;
    const g = press;
    if (!g.moved) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < (g.touch ? 7 : 3)) return true;
      clearTimeout(timer);
      g.moved = true;
      if (g.i >= 0) {
        if (!p.selection.includes(g.i)) emit(g.mode ? 'toggle' : 'select', g.i);
        // Selection updates are batched by Vue. Resolve the first frame from
        // the document, rather than waiting on the updated props.
        const item = p.doc.items[g.i];
        g.objectOrigin = { x: item.x, y: item.y };
        const unit = item.group
          ? p.doc.items.flatMap((o, i) => (o.group === item.group ? [i] : []))
          : [g.i];
        g.indices = p.selection.includes(g.i)
          ? [...p.selection]
          : g.mode
            ? [...p.selection, ...unit]
            : unit;
      }
    }
    const dx = e.clientX - g.x,
      dy = e.clientY - g.y;
    if (g.i < 0 && (!g.touch || g.mode)) {
      const [x, y] = point(e, g.r),
        [a, b] = g.origin;
      marquee.value = {
        x: (x + a) / 2,
        y: (y + b) / 2,
        width: Math.abs(x - a),
        height: Math.abs(y - b),
      };
    } else {
      if (g.i < 0) emit('pan', -dx, -dy);
      else if (g.indices.length === 1) {
        const [x, y] = toLocal(dx / p.zoom, dy / p.zoom, p.turn);
        emit('change', g.i, {
          x: snap(g.objectOrigin.x + x, p.w / 2),
          y: snap(g.objectOrigin.y + y, p.h / 2),
        });
        return true;
      } else emit('shift', g.indices, ...toLocal(dx / p.zoom, dy / p.zoom, p.turn));
      g.x = e.clientX;
      g.y = e.clientY;
    }
    return true;
  }
  function end(e) {
    if (!press || press.id !== e.pointerId) return;
    const g = press,
      area = marquee.value;
    reset();
    if (g.moved && g.i >= 0) emit('commit');
    if (e.type === 'pointercancel') return;
    if (area) {
      const hits = p.doc.items.flatMap((item, i) => {
        if (item.locked) return [];
        const b = box(i);
        return Math.abs(area.x - b.x) * 2 <= area.width + b.width &&
          Math.abs(area.y - b.y) * 2 <= area.height + b.height
          ? [i]
          : [];
      });
      emit('marquee', hits, g.additive || g.mode);
    } else if (!g.moved && !g.held) {
      if (g.i < 0) emit('select', -1);
      else if (g.mode) emit('toggle', g.i);
      else emit('select', g.i);
    }
  }
  return { bounds, marquee, style, begin, move, end, reset };
}
