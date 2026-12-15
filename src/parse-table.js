// Chuyển bảng 2 chiều (từ Excel/CSV/văn bản dán vào) thành danh sách thí sinh.

export function normalize(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

// Mỗi trường: danh sách tiêu đề cột được nhận diện (đã chuẩn hoá, so khớp nguyên cụm), tiếng Việt và tiếng Anh.
const HEADER_ALIASES = {
  stt: ['stt', 'tt', 'so tt', 'so thu tu', 'thu tu', 'no', 'number', 'list no', 'order'],
  sbd: ['sbd', 'so bao danh', 'so bd', 'ma du thi', 'ma thi sinh', 'ma ts', 'ma hs', 'ma hoc sinh', 'candidate no', 'candidate number', 'candidate id', 'exam no', 'exam number', 'registration no', 'student id'],
  name: ['ho va ten', 'ho ten', 'ho va ten thi sinh', 'ho ten thi sinh', 'ho va ten hoc sinh', 'ho ten hoc sinh', 'full name', 'name', 'student name', 'candidate name'],
  last: ['ho', 'ho dem', 'ho va dem', 'ho va ten dem', 'ho lot', 'ho chu dem'],
  first: ['ten'],
  dob: ['ngay sinh', 'ns', 'ngay thang nam sinh', 'sinh ngay', 'dob', 'date of birth', 'birth date', 'birthday'],
  cls: ['lop', 'lop hoc', 'class'],
  gender: ['gioi tinh', 'gt', 'phai', 'nam nu', 'gender', 'sex'],
  note: ['ghi chu', 'note', 'notes'],
  room: ['phong', 'phong kt', 'phong thi', 'phong kiem tra', 'phong so', 'room', 'exam room'],
};

function matchField(cell) {
  const n = normalize(cell);
  if (!n) return null;
  for (const [field, aliases] of Object.entries(HEADER_ALIASES)) {
    if (aliases.includes(n)) return field;
  }
  return null;
}

function cellText(v) {
  if (v === undefined || v === null) return '';
  return String(v).replace(/\s+/g, ' ').trim();
}

/** Tìm dòng tiêu đề trong 20 dòng đầu: dòng có cột họ tên (hoặc họ + tên) và nhiều cột nhận diện nhất. */
function findHeader(rows) {
  let best = null;
  const limit = Math.min(rows.length, 20);
  for (let i = 0; i < limit; i++) {
    const map = {};
    (rows[i] || []).forEach((cell, j) => {
      const f = matchField(cell);
      if (f && map[f] === undefined) map[f] = j;
    });
    const hasName = map.name !== undefined || map.first !== undefined;
    const score = Object.keys(map).length;
    if (hasName && (!best || score > best.score)) best = { row: i, map, score };
  }
  return best;
}

/** Khi không có tiêu đề: cột có nhiều chữ nhất là họ tên, cột số trước nó là STT/SBD. */
function guessColumns(rows) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const textScore = new Array(width).fill(0);
  const numScore = new Array(width).fill(0);
  for (const r of rows) {
    for (let j = 0; j < width; j++) {
      const t = cellText(r[j]);
      if (!t) continue;
      if (/^[A-Za-z]{0,4}\d+$/.test(t)) numScore[j]++;
      else if (/[^\d\W]/u.test(t) && t.includes(' ')) textScore[j]++;
    }
  }
  const nameCol = textScore.indexOf(Math.max(...textScore));
  const map = {};
  if (nameCol >= 0 && textScore[nameCol] > 0) map.name = nameCol;
  const numCols = [];
  for (let j = 0; j < width; j++) if (j !== nameCol && numScore[j] >= rows.length / 2) numCols.push(j);
  if (numCols.length >= 2) {
    map.stt = numCols[0];
    map.sbd = numCols[1];
  } else if (numCols.length === 1) {
    // Một cột số duy nhất: nếu là 1,2,3... liên tiếp thì đó là STT, ngược lại là SBD.
    const vals = rows.map((r) => Number(cellText(r[numCols[0]]))).filter(Number.isFinite);
    const sequential = vals.length > 1 && vals.every((v, k) => k === 0 || v === vals[k - 1] + 1) && vals[0] <= 1;
    map[sequential ? 'stt' : 'sbd'] = numCols[0];
  }
  return map;
}

/** Ghi chú cho biết học sinh đã bỏ học (không phân biệt hoa thường, có dấu hay không). */
export function isDropoutNote(note) {
  return /\bbo hoc\b/.test(normalize(note));
}

/**
 * @param {Array<Array<any>>} rows bảng dữ liệu
 * @param {{ red?: Set<string> }} [opts] red: các ô chữ đỏ "hàng:cột" (theo chỉ số trong rows).
 *   Học sinh có ô họ tên tô đỏ, hoặc ghi chú "bỏ học", được đánh dấu dropout.
 * @returns {{ students: Array, header: boolean, columns: object }}
 */
export function parseTable(rows, opts = {}) {
  const clean = (rows || []).map((r) => (Array.isArray(r) ? r.map(cellText) : []));
  const header = findHeader(clean);
  let map;
  let start;
  if (header) {
    map = { ...header.map };
    start = header.row + 1;
    // "Họ và tên" gộp ô qua 2 cột (họ đệm | tên): cột kế bên không có tiêu đề và chỉ chứa một từ.
    if (map.name !== undefined && map.first === undefined) {
      const j = map.name;
      const nextHeader = cellText(clean[header.row][j + 1]);
      const sample = clean.slice(start).filter((r) => cellText(r[j]));
      const singleWord = sample.filter((r) => /^\S+$/.test(cellText(r[j + 1]))).length;
      const nextUsed = Object.values(map).includes(j + 1);
      if (!nextHeader && !nextUsed && sample.length && singleWord >= sample.length * 0.8) {
        delete map.name;
        map.last = j;
        map.first = j + 1;
      }
    }
  } else {
    const nonEmpty = clean.filter((r) => r.some(Boolean));
    map = guessColumns(nonEmpty);
    start = 0;
  }

  const get = (r, f) => (map[f] === undefined ? '' : cellText(r[map[f]]));
  const red = opts.red;
  const nameCols = ['name', 'last', 'first'].map((f) => map[f]).filter((c) => c !== undefined);
  const redName = (i) => Boolean(red && red.size && nameCols.some((c) => red.has(`${i}:${c}`)));
  const students = [];
  for (let i = start; i < clean.length; i++) {
    const r = clean[i];
    let name = get(r, 'name');
    if (!name && (map.last !== undefined || map.first !== undefined)) {
      name = [get(r, 'last'), get(r, 'first')].filter(Boolean).join(' ');
    }
    const sbd = get(r, 'sbd');
    // Bỏ dòng trống, dòng tiêu đề lặp lại, dòng ghi chú cuối danh sách.
    if (!name && !sbd) continue;
    if (header && matchField(name) === 'name') continue;
    if (!name && !/\d/.test(sbd)) continue;
    const note = get(r, 'note');
    students.push({
      idx: students.length,
      stt: get(r, 'stt'),
      sbd,
      name,
      dob: get(r, 'dob'),
      cls: get(r, 'cls'),
      gender: get(r, 'gender'),
      note,
      room: get(r, 'room'),
      dropout: isDropoutNote(note) || redName(i),
    });
  }
  return { students, header: Boolean(header), headerRow: header ? header.row : -1, columns: map };
}

/** Văn bản dán vào: mỗi dòng một thí sinh, các cột cách nhau bằng Tab, dấu ; hoặc dấu phẩy. */
export function textToRows(text) {
  const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
  const sep = lines.some((l) => l.includes('\t')) ? '\t' : lines.some((l) => l.includes(';')) ? ';' : lines.some((l) => l.includes(',')) ? ',' : null;
  return lines.map((l) => (sep ? l.split(sep) : [l]));
}
