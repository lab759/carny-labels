type Shape = {
  shape: string;
  lockAspect?: boolean;
  size: number;
  aspect: number;
  angle: number;
  x: number;
  y: number;
};
const dimension = (n: number) => Math.round(Math.max(1, Math.min(512, n)) * 10) / 10;

export function proportionalWidth(width: number, aspect: number) {
  // Keep both dimensions in range without rounding the stored ratio.
  const min = Math.ceil(Math.max(1, aspect) * 10) / 10;
  const max = Math.floor(Math.min(512, 512 * aspect) * 10) / 10;
  return Math.max(min, Math.min(max, dimension(width)));
}

// Pointer displacement is in panel dots. The opposite edge/corner or line end stays put.
export function dragShape(
  o: Shape,
  [sx, sy]: [number, number],
  dx: number,
  dy: number,
  shift = false,
) {
  const radians = (o.angle * Math.PI) / 180;
  const c = Math.cos(radians),
    s = Math.sin(radians);
  const h = o.size / o.aspect;
  if (o.shape === 'line') {
    const vx = o.size * c + sx * dx,
      vy = o.size * s + sx * dy;
    const size = dimension(Math.hypot(vx, vy));
    const a = vx || vy ? Math.atan2(vy, vx) : radians;
    return {
      x: o.x + (sx * (size * Math.cos(a) - o.size * c)) / 2,
      y: o.y + (sx * (size * Math.sin(a) - o.size * s)) / 2,
      angle: (a * 180) / Math.PI,
      size,
      aspect: size / h,
    };
  }
  // Project onto the rotated axes, then transform the center shift back to panel space.
  const dw = sx * (dx * c + dy * s),
    dh = sy * (dy * c - dx * s);
  const locked = o.lockAspect || shift;
  // For a corner, project onto the original diagonal. Edges scale about the opposite midpoint.
  const delta = !sx
    ? dh * o.aspect
    : !sy
      ? dw
      : ((dw * o.size + dh * h) * o.size) / (o.size ** 2 + h ** 2);
  const size = locked ? proportionalWidth(o.size + delta, o.aspect) : dimension(o.size + dw);
  const nextH = locked ? size / o.aspect : sy ? dimension(h + dh) : h;
  const u = (sx * (size - o.size)) / 2,
    v = (sy * (nextH - h)) / 2;
  return {
    size,
    aspect: locked ? o.aspect : size / nextH,
    x: o.x + u * c - v * s,
    y: o.y + u * s + v * c,
  };
}
