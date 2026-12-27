// Use the browser-independent matrix APIs (the worker has no canvas).
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
export function matrix(format, value) {
  if (!value.trim()) throw Error('Missing code data');
  if (format === 'QR') {
    const m = QRCode.create(value).modules;
    return {
      width: m.size + 8,
      height: m.size + 8,
      black: (x, y) =>
        x >= 4 && y >= 4 && x < m.size + 4 && y < m.size + 4 && !!m.get(y - 4, x - 4),
    };
  }
  if (!['CODE128', 'EAN13', 'UPC'].includes(format) || !/^[ -~]{1,80}$/.test(value))
    throw Error('Invalid barcode');
  const result = {};
  JsBarcode(result, value, { format, displayValue: false });
  const bars = result.encodings.map((e) => e.data).join('');
  return {
    width: bars.length + 24,
    height: 50,
    black: (x, y) => y >= 3 && y < 47 && bars[x - 12] === '1',
  };
}
