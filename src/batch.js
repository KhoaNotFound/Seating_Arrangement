// Tải toàn bộ sơ đồ của file đang mở cho một môn: mỗi trang tính một thư mục trong file ZIP,
// trang là phòng thi thì có sơ đồ PDF bên trong, trang khác (danh sách tổng hợp, trang trống, trang rác)
// để thư mục trống. Danh sách học sinh chỉ xử lý trong trình duyệt.
import { parseTable, normalize } from './parse-table.js';
import { extractMeta } from './meta.js';
import { arrange, clampInt } from './arrange.js';
import { t } from './i18n.js';

/** Trang tổng hợp theo tên ("DS", "DS6", "DS 7"...). */
const SUMMARY_NAME = /^ds\s*\d*$/i;

/**
 * Phân loại các trang tính của file.
 * Trả về [{ name, rows, students, meta, roomName, isRoom, reason }]:
 *  isRoom: trang là danh sách một phòng thi; reason (khi không phải): 'hidden' | 'empty' | 'summary'.
 */
export function classifySheets(sheets) {
  return sheets.map((sheet) => {
    const base = { name: sheet.name, rows: sheet.rows, students: [], meta: {}, roomName: '', isRoom: false };
    if (sheet.hidden) return { ...base, reason: 'hidden' };
    const { students, headerRow } = parseTable(sheet.rows, { red: sheet.red });
    if (!students.length) return { ...base, reason: 'empty' };
    const meta = extractMeta(sheet.rows, headerRow);
    const rooms = new Set(students.map((s) => normalize(s.room)).filter(Boolean));
    const info = { ...base, students, meta };
    // Danh sách cả khối: tên "DS…", hoặc học sinh thuộc nhiều phòng khác nhau.
    if (SUMMARY_NAME.test(sheet.name.trim()) || rooms.size > 1) return { ...info, reason: 'summary' };
    const roomCol = students.find((s) => s.room)?.room || '';
    return { ...info, isRoom: true, roomName: meta.roomName || roomCol || sheet.name.trim() };
  });
}

/** Tên thư mục / tệp an toàn trên Windows, macOS: bỏ ký tự cấm, khoảng trắng và dấu chấm ở cuối. */
export function safeName(name, fallback = 'Trang') {
  const s = String(name ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '');
  return s || fallback;
}

/** Tên thư mục cho từng trang, không trùng nhau (Windows không phân biệt hoa thường). */
export function folderNames(names) {
  const used = new Set();
  return names.map((n, i) => {
    let name = safeName(n, `${t('batch.sheet')} ${i + 1}`);
    let k = 2;
    while (used.has(name.toLowerCase())) name = `${safeName(n)} (${k++})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** Kích thước một phòng: { rows, cols, seatsPerDesk }, đã giới hạn trong khoảng hợp lệ. */
export function cleanSize(size) {
  return {
    rows: clampInt(size?.rows, 1, 30),
    cols: clampInt(size?.cols, 1, 20),
    seatsPerDesk: clampInt(size?.seatsPerDesk, 1, 4),
  };
}

export function capacity(size) {
  const s = cleanSize(size);
  return s.rows * s.cols * s.seatsPerDesk;
}

/**
 * Thiết lập để vẽ sơ đồ của một phòng: lấy cách xếp, cửa, giám thị, hiển thị từ thiết lập chung;
 * kích thước từ bảng phòng; tên phòng, buổi, hội đồng từ đầu trang tính của phòng đó; môn và ngày từ mục chung.
 */
export function roomConfig(cfg, room, size) {
  const s = cleanSize(size);
  return {
    ...cfg,
    ...s,
    deskCount: s.rows * s.cols,
    roomName: room.roomName,
    session: room.meta.session || cfg.session,
    school: room.meta.school || cfg.school,
    examName: room.meta.examName || cfg.examName,
  };
}

/** Bỏ dấu tiếng Việt, giữ chữ hoa/thường, nối các từ bằng dấu gạch dưới. */
function plain(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/** Tên file ZIP: có tên môn và tên file danh sách. */
export function zipName(subject, fileName) {
  const clean = plain;
  const parts = [t('file.base'), subject, String(fileName || '').replace(/\.[^.]+$/, '')].map(clean).filter(Boolean);
  return `${parts.join('_')}.zip`;
}

/**
 * Tạo file ZIP.
 * rooms: kết quả classifySheets; sizes(room) -> kích thước; layoutFor(room) -> sơ đồ đã chỉnh tay hoặc null;
 * host: phần tử .chart nằm ngoài màn hình để vẽ từng sơ đồ; onProgress(done, total, roomName).
 */
export async function buildZip({ rooms, cfg, sizes, layoutFor, host, onProgress, render }) {
  const [{ zipSync }, ex] = await Promise.all([import('fflate'), import('./export.js')]);
  const folders = folderNames(rooms.map((r) => r.name));
  const files = {};
  const targets = rooms.filter((r) => r.isRoom);
  let done = 0;
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    files[`${folders[i]}/`] = new Uint8Array(0);
    if (!room.isRoom) continue;
    onProgress?.(done, targets.length, room.roomName);
    const rc = roomConfig(cfg, room, sizes(room));
    const layout = layoutFor(room) || arrange(room.students, rc);
    render(host, layout, rc);
    const bytes = await ex.chartPdfBytes(host, { warm: done === 0 });
    files[`${folders[i]}/${ex.fileBase(rc)}.pdf`] = new Uint8Array(bytes);
    done++;
  }
  onProgress?.(done, targets.length, '');
  // PDF đã nén sẵn: lưu thẳng vào ZIP cho nhanh.
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' });
}
