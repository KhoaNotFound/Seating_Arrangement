// Đọc thông tin kỳ kiểm tra từ các dòng đầu file (phía trên dòng tiêu đề bảng):
// tên kỳ kiểm tra, hội đồng/trường, phòng, môn, ngày, buổi. Không đọc phần danh sách học sinh.

const MARKS = /[̀-ͯ]/g;

/** Bỏ dấu và viết thường nhưng giữ nguyên độ dài chuỗi, để vị trí tìm được trùng với chuỗi gốc. */
function fold(s) {
  let out = '';
  for (const ch of s) {
    let b = ch.normalize('NFD').replace(MARKS, '');
    if (b === 'đ' || b === 'Đ') b = 'd';
    b = b.toLowerCase();
    // Mỗi ký tự gốc phải ứng với đúng một ký tự (ký tự ngoài BMP chiếm 2 đơn vị UTF-16).
    out += b.length === ch.length ? b : ch.length === 1 ? (b[0] || ' ') : ch;
  }
  return out;
}

const SEP = '  |  '; // nối các ô trong một dòng: nhãn ở ô này, giá trị ở ô kế bên vẫn đọc được
// Giá trị dừng ở: 2 dấu cách trở lên, dấu |, ;, tab, hoặc trước nhãn kế tiếp kiểu "Ngày thi:".
const STOP = /\s{2,}|\||;|\t|\s+(?:ngay|phong|buoi|mon|hoi dong|thoi gian|ca thi|diem thi)(?:\s+[a-z]+){0,2}\s*:/;

function valueAfter(orig, folded, from) {
  let i = from;
  while (i < folded.length && /[\s|:.\-–]/.test(folded[i])) i++;
  const m = STOP.exec(folded.slice(i));
  const end = m ? i + m.index : folded.length;
  return orig.slice(i, end).replace(/[\s,.;:\-–]+$/, '').trim();
}

function find(orig, folded, re) {
  const m = re.exec(folded);
  return m ? valueAfter(orig, folded, m.index + m[0].length) : '';
}

function formatDate(v) {
  const m = /(\d{1,2})\s*[/.\-]\s*(\d{1,2})\s*[/.\-]\s*(\d{2,4})/.exec(v);
  if (!m) return v;
  const yy = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${yy}`;
}

const cellText = (v) => (v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim());

/**
 * @param {Array<Array<any>>} rows bảng dữ liệu
 * @param {number} headerRow chỉ số dòng tiêu đề bảng (-1 nếu không có)
 * @returns {{ examName?, school?, roomName?, subject?, examDate?, session? }}
 */
export function extractMeta(rows, headerRow = -1) {
  const end = headerRow >= 0 ? headerRow : Math.min(rows.length, 6);
  const meta = {};
  let schoolLine = '';
  let yearText = '';

  for (let i = 0; i < end; i++) {
    const cells = (rows[i] || []).map(cellText).filter(Boolean);
    if (!cells.length) continue;
    const line = cells.join(SEP);
    const fl = fold(line);

    if (!meta.roomName) {
      const v = find(line, fl, /\bphong(?:\s+(?:thi|kiem tra|kt))?(?:\s+so)?\s*:|\bphong\s+(?:thi|kiem tra|kt)(?:\s+so)?(?=[\s|]+[a-z.]*\d)/);
      // "8A3 -TC", "8A3 - TC" vẫn là một mã phòng: bỏ dấu cách quanh gạch nối.
      const token = (/^[^\s,;]+(?:\s*[-–]\s*[^\s,;\-–]+)?/.exec(v)?.[0] || '').replace(/\s*([-–])\s*/g, '$1');
      if (/\d/.test(token)) meta.roomName = token;
    }
    if (!meta.subject) {
      const v = find(line, fl, /\bmon(?:\s+(?:thi|kiem tra|kt|hoc))?\s*:|\bmon\s+(?:thi|kiem tra)(?=[\s|]+[a-z])/);
      if (v && v.length <= 40) meta.subject = v;
    }
    if (!meta.examDate) {
      const v = find(line, fl, /\bngay(?:\s+(?:thi|kiem tra|kt))?\s*:|\bngay\s+(?:thi|kiem tra)(?=[\s|]+\d)/);
      if (v && /\d/.test(v)) meta.examDate = formatDate(v);
    }
    if (!meta.session) {
      const m = /\b(?:buoi|ca)(?:\s+thi)?[\s|:]*(sang|chieu|toi)\b/.exec(fl);
      if (m) {
        const at = m.index + m[0].length - m[1].length;
        const w = line.slice(at, at + m[1].length);
        meta.session = w[0].toUpperCase() + w.slice(1).toLowerCase();
      }
    }
    if (!meta.school) {
      const v = find(line, fl, /\bhoi dong(?:\s+(?:thi|coi thi|coi kiem tra|coi kt|kiem tra))?\s*:/);
      if (v) meta.school = v;
    }

    for (const cell of cells) {
      const fc = fold(cell);
      if (!schoolLine && /^truong\s+(?!hop)\S/.test(fc) && !fc.includes(':')) schoolLine = cell;
      if (!schoolLine && /^truong\s*:/.test(fc)) schoolLine = valueAfter(cell, fc, fc.indexOf(':') + 1);
      if (!meta.examName) {
        const m = /\bk[yi]\s+(?:thi|kiem tra)\b/.exec(fc) || /^(?:kiem tra|thi)\s+(?=(?:cuoi|giua)\s)/.exec(fc);
        if (m) {
          const v = cell.slice(m.index + m[0].length).replace(/^[\s:.\-–]+/, '').trim();
          if (v) meta.examName = v;
        }
      }
      if (!yearText) {
        const m = /\bnam hoc\s*:?\s*20\d\d\s*[-–]\s*20\d\d/.exec(fc);
        if (m) yearText = cell.slice(m.index, m.index + m[0].length).replace(/\s*:\s*/, ' ');
      }
    }
  }

  if (!meta.school && schoolLine) meta.school = schoolLine;
  // Năm học nằm ở dòng riêng thì ghép vào tên kỳ kiểm tra.
  if (meta.examName && yearText && !/20\d\d/.test(meta.examName)) meta.examName = `${meta.examName}, ${yearText}`;
  for (const k of Object.keys(meta)) if (!meta[k]) delete meta[k];
  return meta;
}
