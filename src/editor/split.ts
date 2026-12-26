export type Split = 'horizontal' | 'vertical';
export function panel(width: number, height: number, split?: Split) {
  return {
    width: split === 'vertical' ? width / 2 : width,
    height: split === 'horizontal' ? height / 2 : height,
  };
}

// Keep a single set of editable items. Moving the layout between formats is
// reversible for centered artwork. Limit expansion if the user used extra space.
export function resizePanel(
  items: { x: number; y: number; size: number }[],
  width: number,
  height: number,
  from?: Split,
  to?: Split,
) {
  if (from === to) return;
  const a = panel(width, height, from),
    b = panel(width, height, to);
  let scale = (from ? 2 : 1) / (to ? 2 : 1);
  for (const item of items) {
    const dx = Math.abs(item.x - a.width / 2),
      dy = Math.abs(item.y - a.height / 2);
    if (dx) scale = Math.min(scale, b.width / (2 * dx));
    if (dy) scale = Math.min(scale, b.height / (2 * dy));
  }
  for (const item of items) {
    item.x = b.width / 2 + (item.x - a.width / 2) * scale;
    item.y = b.height / 2 + (item.y - a.height / 2) * scale;
    item.size *= scale;
  }
}

// Convert a screen vector back into document coordinates; never mutate artwork
// or feed orientation when rotating the view.
export function toLocal(x: number, y: number, turn: number) {
  switch (turn) {
    case 1:
      return [y, -x] as const;
    case 2:
      return [-x, -y] as const;
    case 3:
      return [-y, x] as const;
    default:
      return [x, y] as const;
  }
}
export function viewSplit(split: Split | undefined, turn: number) {
  if (!split || turn % 2 === 0) return split;
  return split === 'horizontal' ? 'vertical' : 'horizontal';
}
