import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, deskSequence, resolveSortKey, sortStudents, suggestLayout } from '../src/arrange.js';

const mk = (arr) => arr.map((s, idx) => ({ idx, stt: '', sbd: '', name: '', ...s }));

test('tự chọn SBD khi có, ngược lại dùng STT', () => {
  assert.equal(resolveSortKey(mk([{ sbd: '01' }]), 'auto'), 'sbd');
  assert.equal(resolveSortKey(mk([{ stt: '1' }]), 'auto'), 'stt');
  assert.equal(resolveSortKey(mk([{ name: 'A' }]), 'auto'), 'original');
});

test('sắp xếp SBD theo số, giữ số 0 đầu, thiếu SBD xếp cuối', () => {
  const s = mk([{ sbd: '010010' }, { sbd: '' }, { sbd: '010002' }, { sbd: '010001' }]);
  assert.deepEqual(sortStudents(s, 'sbd').map((x) => x.sbd), ['010001', '010002', '010010', '']);
});

test('STT 2 đứng trước STT 10', () => {
  const s = mk([{ stt: '10' }, { stt: '2' }, { stt: '1' }]);
  assert.deepEqual(sortStudents(s, 'stt').map((x) => x.stt), ['1', '2', '10']);
});

test('xếp theo tên dùng từ cuối của họ tên', () => {
  const s = mk([{ name: 'Nguyễn Văn Bình' }, { name: 'Trần An' }]);
  assert.deepEqual(sortStudents(s, 'name').map((x) => x.name), ['Trần An', 'Nguyễn Văn Bình']);
});

test('ngẫu nhiên lặp lại được theo hạt giống', () => {
  const s = mk(Array.from({ length: 20 }, (_, i) => ({ stt: String(i + 1) })));
  const a = sortStudents(s, 'random', 7).map((x) => x.stt);
  assert.deepEqual(sortStudents(s, 'random', 7).map((x) => x.stt), a);
  assert.equal(new Set(a).size, 20);
});

test('thứ tự điền theo cột ziczac từ góc trước-trái', () => {
  const seq = deskSequence({ rows: 2, cols: 2, fillOrder: 'col-snake', startCorner: 'front-left' });
  assert.deepEqual(seq.map(({ r, c }) => [r, c]), [[0, 0], [1, 0], [1, 1], [0, 1]]);
});

test('thứ tự điền theo hàng, bắt đầu góc trước-phải', () => {
  const seq = deskSequence({ rows: 2, cols: 3, fillOrder: 'row', startCorner: 'front-right' });
  assert.deepEqual(seq.map(({ r, c }) => [r, c]), [[0, 2], [0, 1], [0, 0], [1, 2], [1, 1], [1, 0]]);
  assert.ok(seq.every((d) => d.reverseSeats));
});

test('xếp đủ chỗ, báo thí sinh thừa', () => {
  const s = mk(Array.from({ length: 9 }, (_, i) => ({ sbd: String(i + 1).padStart(3, '0') })));
  const res = arrange(s, { rows: 2, cols: 2, seatsPerDesk: 2, fillOrder: 'row', startCorner: 'front-left', sortKey: 'auto' });
  assert.equal(res.desks.length, 4);
  assert.deepEqual(res.desks[0].seats.map((x) => x.sbd), ['001', '002']);
  assert.deepEqual(res.overflow.map((x) => x.sbd), ['009']);
});

test('giới hạn số bàn sử dụng', () => {
  const s = mk([{ sbd: '1' }, { sbd: '2' }, { sbd: '3' }]);
  const res = arrange(s, { rows: 3, cols: 3, deskCount: 2, seatsPerDesk: 1, fillOrder: 'row', startCorner: 'front-left' });
  assert.equal(res.desks.length, 2);
  assert.equal(res.overflow.length, 1);
});

test('gợi ý bố trí đủ chỗ', () => {
  const g = suggestLayout({ studentCount: 25, seatsPerDesk: 2, cols: 4 });
  assert.equal(g.cols, 4);
  assert.equal(g.rows, 4);
  assert.equal(g.deskCount, 13);
});

test('các kiểu giãn cách đi qua đủ mọi bàn, mỗi bàn một lần', () => {
  for (const fillOrder of ['checker', 'skip-col', 'skip-row', 'diagonal']) {
    for (const startCorner of ['front-left', 'back-right']) {
      const seq = deskSequence({ rows: 5, cols: 4, fillOrder, startCorner });
      assert.equal(seq.length, 20, fillOrder);
      assert.equal(new Set(seq.map((d) => `${d.r}-${d.c}`)).size, 20, fillOrder);
    }
  }
});

test('ô cờ: nửa đầu không có hai bàn sát nhau theo hàng hoặc dãy', () => {
  const seq = deskSequence({ rows: 6, cols: 6, deskCount: 18, fillOrder: 'checker', startCorner: 'front-left' });
  const used = new Set(seq.map((d) => `${d.r}-${d.c}`));
  assert.deepEqual(seq[0], { r: 0, c: 0, reverseSeats: false });
  for (const { r, c } of seq) {
    assert.ok(!used.has(`${r + 1}-${c}`) && !used.has(`${r}-${c + 1}`));
  }
});

test('cách dãy và cách hàng: dãy/hàng lẻ (1, 3, 5…) được điền trước', () => {
  const sc = deskSequence({ rows: 3, cols: 5, fillOrder: 'skip-col', startCorner: 'front-left' });
  assert.deepEqual([...new Set(sc.map((d) => d.c))], [0, 2, 4, 1, 3]);
  const sr = deskSequence({ rows: 5, cols: 3, fillOrder: 'skip-row', startCorner: 'front-left' });
  assert.deepEqual([...new Set(sr.map((d) => d.r))], [0, 2, 4, 1, 3]);
});

test('đường chéo: mỗi bước sang bàn kề bên hoặc kề chéo', () => {
  const seq = deskSequence({ rows: 4, cols: 5, fillOrder: 'diagonal', startCorner: 'front-left' });
  for (let k = 1; k < seq.length; k++) {
    assert.equal(Math.max(Math.abs(seq[k].r - seq[k - 1].r), Math.abs(seq[k].c - seq[k - 1].c)), 1);
  }
});

test('bàn 2 chỗ, ô cờ / cách dãy: đợt 1 mỗi bàn một người, bạn cùng bàn không liền SBD', () => {
  const mk = (n) => Array.from({ length: n }, (_, i) => ({ idx: i, sbd: String(i + 1).padStart(3, '0'), name: `HS ${i + 1}` }));
  for (const fillOrder of ['checker', 'skip-col']) {
    const res = arrange(mk(12), { rows: 3, cols: 4, seatsPerDesk: 2, fillOrder, startCorner: 'front-left' });
    assert.equal(res.overflow.length, 0);
    for (const d of res.desks) assert.equal(d.seats.filter(Boolean).length, 1, fillOrder); // 12 người / 12 bàn
    const full = arrange(mk(24), { rows: 3, cols: 4, seatsPerDesk: 2, fillOrder, startCorner: 'front-left' });
    for (const d of full.desks) {
      const [a, b] = d.seats.map((x) => Number(x.sbd));
      assert.ok(Math.abs(a - b) > 1, `${fillOrder}: bàn ${d.no} có ${a} và ${b}`);
    }
  }
});

test('bàn 2 chỗ, kiểu lần lượt: ngồi kín bàn rồi mới sang bàn sau', () => {
  const s = Array.from({ length: 4 }, (_, i) => ({ idx: i, sbd: String(i + 1), name: `HS ${i + 1}` }));
  const res = arrange(s, { rows: 2, cols: 2, seatsPerDesk: 2, fillOrder: 'col-snake', startCorner: 'front-left' });
  assert.deepEqual(res.desks[0].seats.map((x) => x.sbd), ['1', '2']);
});

// ---- Chia đều thí sinh cho các dãy (kiểu dãy dọc) ----
const people = (n) => Array.from({ length: n }, (_, i) => ({ idx: i, sbd: String(9001 + i), name: `HS ${i + 1}` }));
const perCol = (layout) => {
  const count = new Array(layout.cols).fill(0);
  layout.desks.forEach((d) => d.seats.forEach((st) => st && count[d.c]++));
  return count;
};
const room = { rows: 7, cols: 3, seatsPerDesk: 2, sortKey: 'sbd', startCorner: 'front-left' };

test('dãy dọc: chia đều sĩ số cho 3 dãy, dãy đầu nhận phần dư', () => {
  assert.deepEqual(perCol(arrange(people(33), { ...room, fillOrder: 'col' })), [11, 11, 11]);
  assert.deepEqual(perCol(arrange(people(34), { ...room, fillOrder: 'col' })), [12, 11, 11]);
  assert.deepEqual(perCol(arrange(people(35), { ...room, fillOrder: 'col-snake' })), [12, 12, 11]);
});

test('tắt chia đều: điền kín dãy trước như cũ', () => {
  assert.deepEqual(perCol(arrange(people(33), { ...room, fillOrder: 'col', balanceCols: false })), [14, 14, 5]);
});

test('dãy dọc ziczac: dãy đi lên bắt đầu từ hàng cuối có người, các hàng cuối phòng để trống', () => {
  const layout = arrange(people(33), { ...room, fillOrder: 'col-snake' });
  // 11 chỗ mỗi dãy = 6 bàn: hàng 1–6 có người, hàng 7 trống ở cả 3 dãy.
  const lastRow = layout.desks.filter((d) => d.r === 6);
  assert.ok(lastRow.every((d) => d.seats.every((st) => st === null)));
  const col2 = layout.desks.filter((d) => d.c === 1 && d.seats.some(Boolean));
  const sbdAt = (r) => col2.find((d) => d.r === r).seats.filter(Boolean).map((s) => s.sbd);
  // Dãy 2 tiếp nối dãy 1 (9001–9011) từ hàng 6 đi lên hàng 1.
  assert.deepEqual(sbdAt(5), ['9012']);
  assert.deepEqual(sbdAt(0), ['9021', '9022']);
});

test('dãy dọc cùng chiều: mỗi dãy điền từ trên xuống, SBD liên tục giữa các dãy', () => {
  const layout = arrange(people(33), { ...room, fillOrder: 'col' });
  const col = (c) =>
    layout.desks
      .filter((d) => d.c === c)
      .sort((a, b) => a.r - b.r)
      .flatMap((d) => d.seats.filter(Boolean).map((s) => s.sbd));
  assert.equal(col(0)[0], '9001');
  assert.equal(col(1)[0], '9012');
  assert.equal(col(2)[0], '9023');
  assert.equal(col(2).at(-1), '9033');
});

test('bắt đầu từ cuối phòng: thí sinh dồn về phía cuối, hàng đầu trống', () => {
  const layout = arrange(people(33), { ...room, fillOrder: 'col', startCorner: 'back-left' });
  assert.ok(layout.desks.filter((d) => d.r === 0).every((d) => d.seats.every((st) => st === null)));
  assert.deepEqual(perCol(layout), [11, 11, 11]);
});

test('dãy có ít bàn hơn: dãy đó nhận tối đa sức chứa, phần còn lại chia cho các dãy khác', () => {
  // 18 bàn: dãy 3 chỉ có 4 bàn (8 chỗ).
  const layout = arrange(people(33), { ...room, fillOrder: 'col', deskCount: 18 });
  assert.deepEqual(perCol(layout), [13, 12, 8]);
  assert.equal(layout.overflow.length, 0);
});

test('phòng đủ hoặc thiếu chỗ: không đổi so với điền kín', () => {
  const full = arrange(people(42), { ...room, fillOrder: 'col-snake' });
  const plain = arrange(people(42), { ...room, fillOrder: 'col-snake', balanceCols: false });
  assert.deepEqual(full.desks.map((d) => d.seats.map((s) => s?.sbd)), plain.desks.map((d) => d.seats.map((s) => s?.sbd)));
  assert.equal(arrange(people(45), { ...room, fillOrder: 'col' }).overflow.length, 3);
});

test('kiểu hàng ngang và giãn cách không bị ảnh hưởng', () => {
  for (const fillOrder of ['row', 'row-snake', 'checker', 'skip-col', 'skip-row', 'diagonal']) {
    const a = arrange(people(20), { ...room, fillOrder });
    const b = arrange(people(20), { ...room, fillOrder, balanceCols: false });
    assert.deepEqual(a.desks.map((d) => d.seats.map((s) => s?.sbd)), b.desks.map((d) => d.seats.map((s) => s?.sbd)), fillOrder);
  }
});
