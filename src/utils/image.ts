// Flatten transparency on white paper before computing perceived brightness.
export function convertToGreyscaleByLuminance(data: ImageDataArray) {
  for (let i = 0; i < data.length; i += 4) {
    const luma = data[i]! * 0.2126 + data[i + 1]! * 0.7152 + data[i + 2]! * 0.0722;
    data[i] = data[i + 1] = data[i + 2] = Math.round(255 + ((luma - 255) * data[i + 3]!) / 255);
    data[i + 3] = 255;
  }
  return data;
}

// Atkinson diffusion. Keep fractional errors and never wrap across scan lines.
export function ditherWithAtkinson(
  data: ImageDataArray,
  width: number,
  drawColour = false,
  threshold = 128,
) {
  if (!Number.isInteger(width) || width <= 0 || data.length % (width * 4))
    throw new Error('Invalid image dimensions');
  const n = data.length / 4;
  const errors = new Float32Array(n);
  for (let c = 0; c < (drawColour ? 3 : 1); c++) {
    errors.fill(0);
    function add(i: number, e: number) {
      if (i < n) errors[i] = errors[i]! + e;
    }
    for (let i = 0; i < n; i++) {
      const x = i % width;
      const v = data[i * 4 + c]! + errors[i]!;
      const level = v < threshold ? 0 : 255;
      data[i * 4 + c] = level;
      if (!drawColour) data[i * 4 + 1] = data[i * 4 + 2] = level;
      const e = (v - level) / 8;
      if (x + 1 < width) {
        add(i + 1, e);
        add(i + width + 1, e);
      }
      if (x + 2 < width) add(i + 2, e);
      if (x > 0) add(i + width - 1, e);
      add(i + width, e);
      add(i + 2 * width, e);
    }
  }
  return data;
}
