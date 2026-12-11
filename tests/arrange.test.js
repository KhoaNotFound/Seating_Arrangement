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
