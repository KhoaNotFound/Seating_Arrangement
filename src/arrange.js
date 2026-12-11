// Thuật toán xếp chỗ ngồi: sắp xếp thí sinh rồi điền lần lượt vào các chỗ theo thứ tự đã chọn.

const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' });

/** Tên gọi (từ cuối cùng) của họ tên, dùng khi xếp theo tên. */
function givenName(full) {
  const parts = String(full || '').trim().split(/\s+/);
  return parts[parts.length - 1] || '';
}

function compareEmptyLast(x, y) {
  const ex = x === undefined || x === null || x === '';
  const ey = y === undefined || y === null || y === '';
  if (ex && ey) return 0;
  if (ex) return 1;
  if (ey) return -1;
  return collator.compare(String(x), String(y));
}

/** Bộ sinh số ngẫu nhiên có hạt giống, để "Xáo lại" cho kết quả lặp lại được. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 'auto': dùng số báo danh nếu danh sách có SBD, nếu không thì dùng số thứ tự,
 * nếu cũng không có STT thì giữ nguyên thứ tự trong file.
 */
export function resolveSortKey(students, key) {
  if (key && key !== 'auto') return key;
  if (students.some((s) => s.sbd)) return 'sbd';
  if (students.some((s) => s.stt)) return 'stt';
  return 'original';
}

export function sortStudents(students, key, seed = 1) {
  const list = students.slice();
  const byIdx = (a, b) => a.idx - b.idx;
  switch (key) {
    case 'sbd':
      return list.sort((a, b) => compareEmptyLast(a.sbd, b.sbd) || byIdx(a, b));
    case 'stt':
      return list.sort((a, b) => compareEmptyLast(a.stt, b.stt) || byIdx(a, b));
    case 'name':
      return list.sort(
        (a, b) =>
          collator.compare(givenName(a.name), givenName(b.name)) ||
          collator.compare(a.name || '', b.name || '') ||
          byIdx(a, b),
      );
    case 'random': {
      list.sort(byIdx);
      const rnd = mulberry32(seed);
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    }
    default:
      return list.sort(byIdx);
  }
}

/**
 * Thứ tự các bàn được điền.
 * Hàng r = 0 là hàng đầu (gần bảng), cột c = 0 là cột bên trái khi nhìn sơ đồ.
 * fillOrder: 'row' | 'row-snake' | 'col' | 'col-snake'
 * startCorner: 'front-left' | 'front-right' | 'back-left' | 'back-right'
 * Trả về [{ r, c, reverseSeats }], chỉ gồm `deskCount` bàn đầu tiên.
 */
export function deskSequence({ rows, cols, deskCount, fillOrder = 'col-snake', startCorner = 'front-left' }) {
  const seq = [];
  if (fillOrder === 'row' || fillOrder === 'row-snake') {
    for (let r = 0; r < rows; r++) {
      const rev = fillOrder === 'row-snake' && r % 2 === 1;
      for (let k = 0; k < cols; k++) seq.push({ r, c: rev ? cols - 1 - k : k, reverseSeats: rev });
    }
  } else {
    for (let c = 0; c < cols; c++) {
      const rev = fillOrder === 'col-snake' && c % 2 === 1;
      for (let k = 0; k < rows; k++) seq.push({ r: rev ? rows - 1 - k : k, c, reverseSeats: false });
    }
  }
  const flipV = startCorner.startsWith('back');
  const flipH = startCorner.endsWith('right');
  const mapped = seq.map(({ r, c, reverseSeats }) => ({
    r: flipV ? rows - 1 - r : r,
    c: flipH ? cols - 1 - c : c,
    reverseSeats: flipH ? !reverseSeats : reverseSeats,
  }));
  const n = Math.max(0, Math.min(deskCount ?? rows * cols, rows * cols));
  return mapped.slice(0, n);
}

/**
 * Xếp thí sinh vào chỗ.
 * Trả về { desks, overflow, sortKey }:
 *  desks: [{ no, r, c, seats: [student|null] }] theo thứ tự điền (no = số bàn, bắt đầu từ 1)
 *  overflow: thí sinh không còn chỗ.
 */
export function arrange(students, cfg) {
  const rows = clampInt(cfg.rows, 1, 30);
  const cols = clampInt(cfg.cols, 1, 20);
  const seatsPerDesk = clampInt(cfg.seatsPerDesk, 1, 4);
  const deskCount = clampInt(cfg.deskCount ?? rows * cols, 0, rows * cols);
  const sortKey = resolveSortKey(students, cfg.sortKey);
  const sorted = sortStudents(students, sortKey, cfg.seed);
  const seq = deskSequence({ rows, cols, deskCount, fillOrder: cfg.fillOrder, startCorner: cfg.startCorner });

  let i = 0;
  const desks = seq.map(({ r, c, reverseSeats }, k) => {
    const seats = new Array(seatsPerDesk).fill(null);
    for (let s = 0; s < seatsPerDesk; s++) {
      const pos = reverseSeats ? seatsPerDesk - 1 - s : s;
      seats[pos] = i < sorted.length ? sorted[i++] : null;
    }
    return { no: k + 1, r, c, seats };
  });
  return { desks, overflow: sorted.slice(i), sortKey, rows, cols, seatsPerDesk };
}

/** Giữ số dãy (cột) bàn, tính số hàng và số bàn vừa đủ cho sĩ số. */
export function suggestLayout({ studentCount, seatsPerDesk, cols }) {
  const spd = clampInt(seatsPerDesk, 1, 4);
  const c = clampInt(cols, 1, 20);
  const needed = Math.max(1, Math.ceil(studentCount / spd));
  return { rows: Math.ceil(needed / c), cols: c, deskCount: needed };
}

export function clampInt(v, min, max) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}
