// Đọc file danh sách (xlsx, xls, ods, csv, txt) thành bảng 2 chiều. Mọi xử lý diễn ra trong trình duyệt.
import * as XLSX from 'xlsx';
import { t } from './i18n.js';
import { redCellsFromBiff, redCellsFromXlsx } from './xls-colors.js';

function formatDate({ d, m, y }) {
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

function cellValue(cell) {
  if (cell.t === 'n' && cell.z && XLSX.SSF.is_date(cell.z)) {
    const p = XLSX.SSF.parse_date_code(cell.v);
    return p ? formatDate(p) : String(cell.w ?? cell.v);
  }
  // Giữ số 0 đầu của SBD nếu ô có định dạng hiển thị (ví dụ 000123).
  if (cell.t === 'n') return cell.w && /^\d+$/.test(cell.w) ? cell.w : String(cell.v);
  return String(cell.w ?? cell.v ?? '');
}

/**
 * Bảng 2 chiều bắt đầu từ góc trên-trái của vùng dữ liệu khai báo (!ref).
 * Chỉ đi tới ô cuối cùng thật sự có nội dung: nhiều file khai vùng tới cả triệu dòng
 * (ví dụ A1:IW1048576 khi định dạng cả cột), duyệt hết vùng đó sẽ treo trình duyệt.
 */
function sheetToRows(ws) {
  if (!ws || !ws['!ref']) return [];
  const { s } = XLSX.utils.decode_range(ws['!ref']);
  const cells = [];
  let maxR = -1;
  let maxC = -1;
  for (const addr of Object.keys(ws)) {
    if (addr[0] === '!') continue;
    const cell = ws[addr];
    const v = cell ? cellValue(cell) : '';
    if (!v.trim()) continue;
    const { r, c } = XLSX.utils.decode_cell(addr);
    if (r < s.r || c < s.c) continue;
    cells.push([r - s.r, c - s.c, v]);
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  if (maxR < 0) return [];
  const rows = Array.from({ length: maxR - s.r + 1 }, () => new Array(maxC - s.c + 1).fill(''));
  for (const [r, c, v] of cells) rows[r][c] = v;
  return rows;
}

/** Các ô chữ đỏ của file .xls hoặc .xlsx: Map<tên trang tính, Set<"hàng:cột">>. Định dạng khác hoặc lỗi: Map rỗng. */
function redCellsOf(buf, xlsx) {
  try {
    const container = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    if (xlsx) {
      const decoder = new TextDecoder();
      return redCellsFromXlsx((path) => {
        const entry = XLSX.CFB.find(container, `/${path}`);
        return entry ? decoder.decode(entry.content) : '';
      });
    }
    const entry = XLSX.CFB.find(container, 'Workbook');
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
 * red: Set<"hàng:cột"> các ô chữ đỏ (theo chỉ số trong rows), chỉ có với file .xls và .xlsx.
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
    if (/\.xls$/i.test(file.name)) red = redCellsOf(buf, false);
    else if (/\.xls[xm]$/i.test(file.name)) red = redCellsOf(buf, true);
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
