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
  const g = suggestLayout({ studentCount: 24, seatsPerDesk: 2, roomLength: 9, roomWidth: 7 });
  assert.ok(g.rows * g.cols >= 12);
  assert.equal(g.deskCount, 12);
});
