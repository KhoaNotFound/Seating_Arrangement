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

/** Thứ tự dãy dọc ziczac (cột chẵn đi xuống, cột lẻ đi lên) trên các ô thoả `keep`. */
function colSnake(rows, cols, keep = () => true, colList = null) {
  const seq = [];
  (colList || [...Array(cols).keys()]).forEach((c, i) => {
    for (let k = 0; k < rows; k++) {
      const r = i % 2 === 1 ? rows - 1 - k : k;
      if (keep(r, c)) seq.push({ r, c, reverseSeats: false });
    }
  });
  return seq;
}
function rowSnake(rows, cols, rowList, offset = 0) {
  const seq = [];
  rowList.forEach((r, i) => {
    const rev = (i + offset) % 2 === 1;
    for (let k = 0; k < cols; k++) seq.push({ r, c: rev ? cols - 1 - k : k, reverseSeats: rev });
  });
  return seq;
}
const range = (n) => [...Array(n).keys()];
/** Đánh dấu đợt 2 của kiểu giãn cách: các bàn chỉ dùng khi đợt 1 đã kín. */
const later = (seq) => seq.map((d) => ({ ...d, phase: 2 }));

/**
 * Thứ tự các bàn được điền.
 * Hàng r = 0 là hàng đầu (gần bảng), cột c = 0 là cột bên trái khi nhìn sơ đồ.
 * fillOrder:
 *   'row' | 'row-snake' | 'col' | 'col-snake'  — lần lượt theo hàng/dãy;
 *   'checker'  — ô cờ: các bàn xen kẽ trước, rồi mới tới các bàn còn lại;
 *   'skip-col' — cách dãy: dãy 1, 3, 5… trước, rồi dãy 2, 4, 6…;
 *   'skip-row' — cách hàng: hàng 1, 3, 5… trước, rồi hàng 2, 4, 6…;
 *   'diagonal' — theo đường chéo, đi ziczac.
 * Với các kiểu giãn cách, phòng dư bàn thì thí sinh ngồi cách nhau; phòng đầy thì hai người
 * ngồi sát nhau phần lớn có SBD cách xa nhau.
 * startCorner: 'front-left' | 'front-right' | 'back-left' | 'back-right'
 * Trả về [{ r, c, reverseSeats, phase? }] (phase = 2: đợt 2 của kiểu giãn cách), chỉ gồm `deskCount` bàn đầu tiên.
 */
export function deskSequence({ rows, cols, deskCount, fillOrder = 'col-snake', startCorner = 'front-left' }) {
  let seq = [];
  if (fillOrder === 'row' || fillOrder === 'row-snake') {
    for (let r = 0; r < rows; r++) {
      const rev = fillOrder === 'row-snake' && r % 2 === 1;
      for (let k = 0; k < cols; k++) seq.push({ r, c: rev ? cols - 1 - k : k, reverseSeats: rev });
    }
  } else if (fillOrder === 'checker') {
    seq = [...colSnake(rows, cols, (r, c) => (r + c) % 2 === 0), ...later(colSnake(rows, cols, (r, c) => (r + c) % 2 === 1))];
  } else if (fillOrder === 'skip-col') {
    const even = range(cols).filter((c) => c % 2 === 0);
    const odd = range(cols).filter((c) => c % 2 === 1);
    seq = [...colSnake(rows, cols, undefined, even), ...later(colSnake(rows, cols, undefined, odd))];
  } else if (fillOrder === 'skip-row') {
    const evenRows = range(rows).filter((r) => r % 2 === 0);
    seq = [...rowSnake(rows, cols, evenRows), ...later(rowSnake(rows, cols, range(rows).filter((r) => r % 2 === 1), evenRows.length))];
  } else if (fillOrder === 'diagonal') {
    for (let d = 0; d <= rows + cols - 2; d++) {
      const cells = [];
      for (let r = 0; r < rows; r++) {
        const c = d - r;
        if (c >= 0 && c < cols) cells.push({ r, c, reverseSeats: false });
      }
      seq.push(...(d % 2 === 0 ? cells.reverse() : cells));
    }
  } else {
    for (let c = 0; c < cols; c++) {
      const rev = fillOrder === 'col-snake' && c % 2 === 1;
      for (let k = 0; k < rows; k++) seq.push({ r: rev ? rows - 1 - k : k, c, reverseSeats: false });
    }
  }
  const flipV = startCorner.startsWith('back');
  const flipH = startCorner.endsWith('right');
  const mapped = seq.map(({ r, c, reverseSeats, phase }) => ({
    r: flipV ? rows - 1 - r : r,
    c: flipH ? cols - 1 - c : c,
    reverseSeats: flipH ? !reverseSeats : reverseSeats,
    ...(phase ? { phase } : {}),
  }));
  const n = Math.max(0, Math.min(deskCount ?? rows * cols, rows * cols));
  return mapped.slice(0, n);
}

export const SPACED_ORDERS = ['checker', 'skip-col', 'skip-row', 'diagonal'];

/**
 * Thứ tự từng chỗ ngồi (thứ tự thí sinh được xếp vào).
 * - Kiểu lần lượt: ngồi kín bàn này rồi mới sang bàn sau.
 * - Kiểu giãn cách với bàn nhiều chỗ: áp dụng kiểu đó trên lưới chỗ ngồi (mỗi bàn tách thành
 *   seatsPerDesk cột nhỏ), nên ô cờ / cách dãy cho mỗi bàn một người trước, hai bạn cùng bàn
 *   không có SBD liền nhau.
 * Trả về { desks, seats }: desks như deskSequence; seats = [{ desk, s, r, c, phase? }]
 * (desk = chỉ số trong desks, s = vị trí chỗ trong bàn tính từ trái sang).
 */
export function seatSequence({ rows, cols, deskCount, seatsPerDesk = 1, fillOrder, startCorner }) {
  const spd = clampInt(seatsPerDesk, 1, 4);
  const desks = deskSequence({ rows, cols, deskCount, fillOrder, startCorner });
  const seats = [];
  if (spd === 1 || !SPACED_ORDERS.includes(fillOrder)) {
    desks.forEach((d, k) => {
      for (let s = 0; s < spd; s++) {
        seats.push({ desk: k, s: d.reverseSeats ? spd - 1 - s : s, r: d.r, c: d.c, ...(d.phase ? { phase: d.phase } : {}) });
      }
    });
    return { desks, seats };
  }
  const used = new Map(desks.map((d, k) => [`${d.r}-${d.c}`, k]));
  const grid = deskSequence({ rows, cols: cols * spd, deskCount: rows * cols * spd, fillOrder, startCorner });
  for (const g of grid) {
    const c = Math.floor(g.c / spd);
    const k = used.get(`${g.r}-${c}`);
    if (k !== undefined) seats.push({ desk: k, s: g.c % spd, r: g.r, c, ...(g.phase ? { phase: g.phase } : {}) });
  }
  return { desks, seats };
}

/** Các kiểu điền theo dãy dọc: điền kín dãy này mới sang dãy sau, nên có thể chia đều sĩ số cho các dãy. */
export const BALANCE_ORDERS = ['col', 'col-snake'];

/**
 * Chia đều `count` thí sinh cho các dãy: mỗi dãy chỉ nhận phần của mình (dãy được điền trước nhận phần dư),
 * thay vì điền kín dãy đầu rồi để dãy cuối trống nhiều.
 * Trong mỗi dãy, thí sinh ngồi dồn về phía bắt đầu (phía bảng nếu bắt đầu từ bàn đầu), nên dãy đi ngược
 * chiều (ziczac) bắt đầu từ hàng cuối có người chứ không phải cuối phòng; chỗ trống luôn dồn về cùng một phía.
 * seats: thứ tự chỗ từ seatSequence. Trả về các chỗ được dùng, giữ nguyên thứ tự điền.
 */
export function balanceSeats(seats, count, { rows, startCorner = 'front-left' } = {}) {
  if (count >= seats.length) return seats;
  const byCol = new Map();
  seats.forEach((st, k) => {
    if (!byCol.has(st.c)) byCol.set(st.c, []);
    byCol.get(st.c).push(k);
  });
  // Chia lần lượt từng người cho các dãy theo thứ tự điền, bỏ qua dãy đã đầy.
  const cols = [...byCol.keys()];
  const quota = new Map(cols.map((c) => [c, 0]));
  let left = count;
  while (left > 0) {
    for (const c of cols) {
      if (left > 0 && quota.get(c) < byCol.get(c).length) {
        quota.set(c, quota.get(c) + 1);
        left--;
      }
    }
  }
  const fromBack = startCorner.startsWith('back');
  const dist = (st) => (fromBack ? rows - 1 - st.r : st.r);
  const keep = new Set();
  for (const c of cols) {
    // Các chỗ gần phía bắt đầu nhất; cùng hàng thì chỗ được điền trước.
    const pick = byCol
      .get(c)
      .slice()
      .sort((a, b) => dist(seats[a]) - dist(seats[b]) || a - b)
      .slice(0, quota.get(c));
    pick.forEach((k) => keep.add(k));
  }
  return seats.filter((_, k) => keep.has(k));
}

/** Các chỗ sẽ có người, theo thứ tự điền (đã chia đều cho các dãy nếu bật và áp dụng được). */
export function usedSeats(seats, count, { rows, fillOrder, startCorner, balanceCols = true }) {
  if (!balanceCols || !BALANCE_ORDERS.includes(fillOrder)) return seats;
  return balanceSeats(seats, count, { rows, startCorner });
}

/**
 * Xếp thí sinh vào chỗ.
 * Trả về { desks, overflow, sortKey }:
 *  desks: [{ no, r, c, seats: [student|null] }] theo thứ tự bàn (no = số bàn, bắt đầu từ 1)
 *  overflow: thí sinh không còn chỗ.
 */
export function arrange(students, cfg) {
  const rows = clampInt(cfg.rows, 1, 30);
  const cols = clampInt(cfg.cols, 1, 20);
  const seatsPerDesk = clampInt(cfg.seatsPerDesk, 1, 4);
  const deskCount = clampInt(cfg.deskCount ?? rows * cols, 0, rows * cols);
  const sortKey = resolveSortKey(students, cfg.sortKey);
  const sorted = sortStudents(students, sortKey, cfg.seed);
  const { desks: seq, seats } = seatSequence({ rows, cols, deskCount, seatsPerDesk, fillOrder: cfg.fillOrder, startCorner: cfg.startCorner });

  const desks = seq.map(({ r, c }, k) => ({ no: k + 1, r, c, seats: new Array(seatsPerDesk).fill(null) }));
  const fill = usedSeats(seats, sorted.length, { rows, fillOrder: cfg.fillOrder, startCorner: cfg.startCorner, balanceCols: cfg.balanceCols });
  let i = 0;
  for (const st of fill) {
    if (i >= sorted.length) break;
    desks[st.desk].seats[st.s] = sorted[i++];
  }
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
