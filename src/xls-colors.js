// Đọc màu chữ của các ô trong file Excel: .xls (BIFF8) và .xlsx (Office Open XML).
// Thư viện xlsx bản cộng đồng không trả về màu chữ, nên đọc thẳng dữ liệu gốc của file.
// Chỉ dùng để nhận ra học sinh bị tô đỏ (bỏ học) trong danh sách.

// Bảng màu mặc định của Excel cho chỉ số 8..63 (có thể bị bản ghi PALETTE thay).
const DEFAULT_PALETTE = [
  0x000000, 0xffffff, 0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff,
  0x800000, 0x008000, 0x000080, 0x808000, 0x800080, 0x008080, 0xc0c0c0, 0x808080,
  0x9999ff, 0x993366, 0xffffcc, 0xccffff, 0x660066, 0xff8080, 0x0066cc, 0xccccff,
  0x000080, 0xff00ff, 0xffff00, 0x00ffff, 0x800080, 0x800000, 0x008080, 0x0000ff,
  0x00ccff, 0xccffff, 0xccffcc, 0xffff99, 0x99ccff, 0xff99cc, 0xcc99ff, 0xffcc99,
  0x3366ff, 0x33cccc, 0x99cc00, 0xffcc00, 0xff9900, 0xff6600, 0x666699, 0x969696,
  0x003366, 0x339966, 0x003300, 0x333300, 0x993300, 0x993366, 0x333399, 0x333333,
];
// Chỉ số 0..7: bảng màu EGA cố định.
const EGA = [0x000000, 0xffffff, 0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff];

const BOF = 0x0809;
const EOF = 0x000a;
const FILEPASS = 0x002f;
const BOUNDSHEET = 0x0085;
const FONT = 0x0031;
const XF = 0x00e0;
const PALETTE = 0x0092;
const MULRK = 0x00bd;
// Các bản ghi ô mở đầu bằng (hàng, cột, chỉ số XF).
const CELL_RECORDS = new Set([0x00fd, 0x0204, 0x00d6, 0x0203, 0x027e, 0x0006, 0x0205, 0x0201]);

/** Màu đỏ: kênh đỏ mạnh, xanh lá và xanh dương yếu (đỏ tươi, đỏ sẫm, nâu đỏ). */
export function isRed(rgb) {
  if (rgb == null) return false;
  const r = (rgb >> 16) & 0xff;
  const g = (rgb >> 8) & 0xff;
  const b = rgb & 0xff;
  return r >= 0x80 && g < 0x50 && b < 0x50;
}

/**
 * workbookStream: nội dung luồng "Workbook" của file .xls (Uint8Array).
 * Trả về Map<tên trang tính, Set<"hàng:cột">> gồm các ô chữ đỏ (chỉ số tính từ 0, theo vị trí thật trong trang).
 * File không phải BIFF8 hoặc có mật khẩu: trả về Map rỗng.
 */
export function redCellsFromBiff(workbookStream) {
  const b = workbookStream;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const u16 = (p) => dv.getUint16(p, true);
  const u32 = (p) => dv.getUint32(p, true);
  const result = new Map();
  if (b.length < 8 || u16(0) !== BOF || u16(4) !== 0x0600) return result;

  const fonts = [];
  const xfs = [];
  const palette = DEFAULT_PALETTE.slice();
  const sheetAt = new Map(); // vị trí bản ghi BOF của trang tính -> tên
  let current = null;
  let p = 0;
  while (p + 4 <= b.length) {
    const type = u16(p);
    const len = u16(p + 2);
    const d = p + 4;
    if (d + len > b.length) break;
    if (type === FILEPASS) return new Map();
    if (type === FONT && len >= 6) fonts.push(u16(d + 4));
    else if (type === XF && len >= 2) xfs.push(u16(d));
    else if (type === PALETTE && len >= 2) {
      const n = Math.min(u16(d), 56);
      for (let i = 0; i < n; i++) palette[i] = (b[d + 2 + i * 4] << 16) | (b[d + 3 + i * 4] << 8) | b[d + 4 + i * 4];
    } else if (type === BOUNDSHEET && len >= 8) {
      const cch = b[d + 6];
      const wide = b[d + 7] & 1;
      const raw = b.subarray(d + 8, d + 8 + cch * (wide ? 2 : 1));
      const name = wide ? new TextDecoder('utf-16le').decode(raw) : String.fromCharCode(...raw);
      sheetAt.set(u32(d), name);
    } else if (type === BOF) {
      if (sheetAt.has(p)) current = sheetAt.get(p);
    } else if (type === EOF) {
      // Hết một trang tính (biểu đồ nhúng có cặp BOF/EOF riêng nhưng không chứa ô dữ liệu).
    } else if (current !== null && (CELL_RECORDS.has(type) || type === MULRK) && len >= 6) {
      const row = u16(d);
      const col = u16(d + 2);
      const mark = (c, ixfe) => {
        if (isRed(colorOf(ixfe))) {
          if (!result.has(current)) result.set(current, new Set());
          result.get(current).add(`${row}:${c}`);
        }
      };
      if (type === MULRK) {
        const count = (len - 6) / 6;
        for (let i = 0; i < count; i++) mark(col + i, u16(d + 4 + i * 6));
      } else mark(col, u16(d + 4));
    }
    p = d + len;
  }
  return result;

  function colorOf(ixfe) {
    const ifnt = xfs[ixfe];
    if (ifnt === undefined) return null;
    // Chỉ số font 4 không tồn tại trong BIFF: từ 5 trở đi lùi 1.
    const icv = fonts[ifnt >= 4 ? ifnt - 1 : ifnt];
    if (icv === undefined) return null;
    if (icv < 8) return EGA[icv];
    if (icv < 64) return palette[icv - 8];
    return null; // màu tự động / màu hệ thống
  }
}

const XML_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function xmlText(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return XML_ENTITIES[e] ?? m;
  });
}
/** Giá trị thuộc tính `name` trong thẻ mở `tag` (bỏ qua tiền tố namespace, ví dụ r:id). */
function attr(tag, name) {
  const m = new RegExp(`\\s(?:[\\w-]+:)?${name}="([^"]*)"`).exec(tag);
  return m ? xmlText(m[1]) : undefined;
}
function colIndex(letters) {
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}
/** Ghép đường dẫn đích của quan hệ (tương đối với thư mục xl/ hoặc tuyệt đối) thành đường dẫn trong gói. */
function resolveTarget(target) {
  if (target.startsWith('/')) return target.slice(1);
  const parts = ['xl'];
  for (const p of target.split('/')) {
    if (p === '..') parts.pop();
    else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

/**
 * readText(path): nội dung văn bản của một tệp trong gói .xlsx (ví dụ "xl/styles.xml"), '' nếu không có.
 * Trả về Map<tên trang tính, Set<"hàng:cột">> gồm các ô có chữ đỏ (chỉ số tính từ 0).
 * Màu theo chủ đề (theme) không được xét.
 */
export function redCellsFromXlsx(readText) {
  const result = new Map();
  const styles = readText('xl/styles.xml');
  const fontsXml = /<fonts\b[^>]*>([\s\S]*?)<\/fonts>/.exec(styles)?.[1] || '';
  const fontRed = (fontsXml.match(/<font\b[^>]*\/>|<font\b[^>]*>[\s\S]*?<\/font>/g) || []).map((f) => {
    const color = /<color\b[^>]*>/.exec(f)?.[0];
    if (!color) return false;
    const rgb = attr(color, 'rgb');
    if (rgb) return isRed(parseInt(rgb.slice(-6), 16));
    const indexed = attr(color, 'indexed');
    if (indexed !== undefined) {
      const i = Number(indexed);
      return isRed(i < 8 ? EGA[i] : i < 64 ? DEFAULT_PALETTE[i - 8] : null);
    }
    return false;
  });
  if (!fontRed.some(Boolean)) return result;
  const xfsXml = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1] || '';
  const xfRed = (xfsXml.match(/<xf\b[^>]*>/g) || []).map((xf) => Boolean(fontRed[Number(attr(xf, 'fontId') ?? 0)]));

  const rels = new Map();
  for (const rel of readText('xl/_rels/workbook.xml.rels').match(/<Relationship\b[^>]*>/g) || []) {
    rels.set(attr(rel, 'Id'), resolveTarget(attr(rel, 'Target') || ''));
  }
  for (const sheet of readText('xl/workbook.xml').match(/<sheet\b[^>]*>/g) || []) {
    const name = attr(sheet, 'name');
    const path = rels.get(attr(sheet, 'id'));
    if (!name || !path) continue;
    const cells = new Set();
    for (const c of readText(path).match(/<c\b[^>]*>/g) || []) {
      const s = attr(c, 's');
      const ref = /^([A-Z]+)(\d+)$/.exec(attr(c, 'r') || '');
      if (s === undefined || !ref || !xfRed[Number(s)]) continue;
      cells.add(`${Number(ref[2]) - 1}:${colIndex(ref[1])}`);
    }
    if (cells.size) result.set(name, cells);
  }
  return result;
}
