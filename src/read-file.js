// Đọc file danh sách (xlsx, xls, ods, csv, txt) thành bảng 2 chiều. Mọi xử lý diễn ra trong trình duyệt.
import * as XLSX from 'xlsx';
import { t } from './i18n.js';
import { redCellsFromBiff } from './xls-colors.js';

function formatDate({ d, m, y }) {
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function sheetToRows(ws) {
  if (!ws || !ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const rows = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })];
      if (!cell) {
        row.push('');
        continue;
      }
      if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
        const p = XLSX.SSF.parse_date_code(cell.v);
        row.push(p ? formatDate(p) : String(cell.w ?? cell.v));
      } else if (cell.t === 'n') {
        // Giữ số 0 đầu của SBD nếu ô có định dạng hiển thị (ví dụ 000123).
        row.push(cell.w && /^\d+$/.test(cell.w) ? cell.w : String(cell.v));
      } else {
        row.push(String(cell.w ?? cell.v ?? ''));
      }
    }
    rows.push(row);
  }
  return rows;
}

/** Các ô chữ đỏ của file .xls: Map<tên trang tính, Set<"hàng:cột">>. Định dạng khác hoặc lỗi: Map rỗng. */
function redCellsOf(buf) {
  try {
    const cfb = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const entry = XLSX.CFB.find(cfb, 'Workbook');
    return entry ? redCellsFromBiff(new Uint8Array(entry.content)) : new Map();
  } catch {
    return new Map();
  }
}

/** Đổi toạ độ ô đỏ về toạ độ trong bảng `rows` (bảng bắt đầu từ góc trên-trái của vùng dữ liệu). */
function shiftCells(cells, ws) {
  const out = new Set();
  if (!cells || !ws || !ws['!ref']) return out;
  const { s } = XLSX.utils.decode_range(ws['!ref']);
  for (const key of cells) {
    const [r, c] = key.split(':').map(Number);
    out.add(`${r - s.r}:${c - s.c}`);
  }
  return out;
}

/**
 * Trả về danh sách trang tính: [{ name, rows, red, hidden }]
 * red: Set<"hàng:cột"> các ô chữ đỏ (theo chỉ số trong rows), chỉ có với file .xls.
 * hidden: trang tính bị ẩn trong file.
 */
export async function readFile(file) {
  const isText = /\.(csv|txt|tsv)$/i.test(file.name);
  let wb;
  let red = new Map();
  if (isText) {
    const text = await file.text();
    wb = XLSX.read(text.replace(/^﻿/, ''), { type: 'string', raw: true });
  } else {
    const buf = await file.arrayBuffer();
    wb = XLSX.read(buf, { type: 'array', cellNF: true }); // cellNF: giữ định dạng ô để nhận ra ô ngày tháng
    if (/\.xls$/i.test(file.name)) red = redCellsOf(buf);
  }
  const meta = wb.Workbook?.Sheets || [];
  return wb.SheetNames.map((name, i) => ({
    name,
    rows: sheetToRows(wb.Sheets[name]),
    red: shiftCells(red.get(name), wb.Sheets[name]),
    hidden: Boolean(meta[i]?.Hidden),
  }));
}

/** File mẫu để giáo viên điền danh sách. */
export function downloadTemplate() {
  const head = t('tpl.rows');
  const rows = [
    ...head,
    [1, '010001', 'Nguyễn Văn An', '12/03/2009', '10A1', ''],
    [2, '010002', 'Trần Thị Bình', '05/07/2009', '10A2', ''],
    [3, '010003', 'Lê Hoàng Cường', '21/11/2009', '10A1', ''],
  ];
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [{ wch: 6 }, { wch: 10 }, { wch: 28 }, { wch: 12 }, { wch: 8 }, { wch: 16 }];
  // Cột SBD là văn bản để không mất số 0 đầu.
  for (let r = head.length; r < rows.length; r++) {
    const ref = XLSX.utils.encode_cell({ r, c: 1 });
    ws[ref] = { t: 's', v: rows[r][1] };
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, t('sheet.list'));
  XLSX.writeFile(wb, t('tpl.file'));
}
