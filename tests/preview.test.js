import test from 'node:test';
import assert from 'node:assert/strict';
import { orderSvg } from '../src/preview.js';

test('hình xem trước đánh số từng chỗ của các bàn sử dụng', () => {
  const svg = orderSvg({ rows: 3, cols: 4, deskCount: 10, fillOrder: 'col-snake', startCorner: 'front-left', seatsPerDesk: 2 });
  assert.equal((svg.match(/class="pv-num"/g) || []).length, 20); // 10 bàn × 2 chỗ
  assert.equal((svg.match(/class="pv-empty"/g) || []).length, 2);
  assert.ok(!svg.includes('NaN'));
});

test('ziczac chỉ có bước liền kề, cùng chiều có bước quay lại', () => {
  const snake = orderSvg({ rows: 3, cols: 3, fillOrder: 'col-snake', startCorner: 'back-right', mini: true });
  assert.ok(!snake.includes('pv-jump'));
  const straight = orderSvg({ rows: 3, cols: 3, fillOrder: 'row', startCorner: 'front-left', mini: true });
  assert.equal((straight.match(/class="pv-jump"/g) || []).length, 2);
});

test('hình xem trước theo sĩ số: chỉ đánh số chỗ có người khi chia đều dãy', () => {
  const svg = orderSvg({ rows: 7, cols: 3, deskCount: 21, fillOrder: 'col-snake', startCorner: 'front-left', seatsPerDesk: 2, count: 33 });
  assert.equal((svg.match(/class="pv-num"/g) || []).length, 33);
  assert.equal((svg.match(/class="pv-empty"/g) || []).length, 3); // hàng 7 của cả 3 dãy
});
