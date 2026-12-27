export type Box = { x: number; y: number; width: number; height: number };

// Layer indices increase from the back to the front. Move each contiguous run
// by one place without reversing its items or moving a pinned run through it.
export function layerOrder(count: number, selected: number[], direction: 1 | -1, extreme = false) {
  const order = Array.from({ length: count }, (_, i) => i);
  const active = new Set(selected);
  if (extreme)
    return order.sort((a, b) => direction * (Number(active.has(a)) - Number(active.has(b))));
  for (let i = direction === 1 ? count - 2 : 1; i >= 0 && i < count; i -= direction) {
    const j = i + direction;
    if (active.has(order[i]!) && !active.has(order[j]!))
      [order[i], order[j]] = [order[j]!, order[i]!];
  }
  return order;
}

export function rotatedBox(box: Box, angle: number): Box {
  const radians = (angle * Math.PI) / 180,
    c = Math.abs(Math.cos(radians)),
    s = Math.abs(Math.sin(radians));
  return { ...box, width: box.width * c + box.height * s, height: box.width * s + box.height * c };
}

export function enclosingBox(boxes: Box[]): Box {
  const left = Math.min(...boxes.map((b) => b.x - b.width / 2)),
    right = Math.max(...boxes.map((b) => b.x + b.width / 2));
  const top = Math.min(...boxes.map((b) => b.y - b.height / 2)),
    bottom = Math.max(...boxes.map((b) => b.y + b.height / 2));
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: right - left,
    height: bottom - top,
  };
}

// -1: leading edge, 0: center, 1: trailing edge. In label mode a selection
// moves as one unit; selection mode aligns the individual objects to each other.
export function align(boxes: Box[], axis: 'x' | 'y', edge: -1 | 0 | 1, label?: Box) {
  const group = enclosingBox(boxes),
    size = axis === 'x' ? 'width' : 'height';
  const anchor = (box: Box) => box[axis] + (edge * box[size]) / 2;
  return boxes.map((box) => box[axis] + anchor(label ?? group) - anchor(label ? group : box));
}

// Treat each group as one stacking and layout unit. Indices run back to front.
export function units(items: { group?: number }[]) {
  const groups = new Map<number, number[]>();
  items.forEach((item, i) => {
    const key = item.group ?? -i - 1;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  });
  return [...groups.values()];
}

export function distribute(boxes: Box[], axis: 'x' | 'y') {
  const size = axis === 'x' ? 'width' : 'height';
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[a]![axis] - boxes[b]![axis]);
  const result = boxes.map((b) => b[axis]);
  if (order.length < 3) return result;
  const first = boxes[order[0]!]!,
    last = boxes[order.at(-1)!]!;
  let cursor = first[axis] - first[size] / 2;
  const gap =
    (last[axis] + last[size] / 2 - cursor - boxes.reduce((sum, b) => sum + b[size], 0)) /
    (order.length - 1);
  for (const i of order) {
    const b = boxes[i]!;
    result[i] = cursor + b[size] / 2;
    cursor += b[size] + gap;
  }
  return result;
}
