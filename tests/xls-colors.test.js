import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redCellsFromBiff, isRed } from '../src/xls-colors.js';

/** Dựng một bản ghi BIFF: kiểu (2 byte), độ dài (2 byte), dữ liệu. */
function rec(type, bytes) {
  return [type & 0xff, type >> 8, bytes.length & 0xff, bytes.length >> 8, ...bytes];
}
const u16 = (v) => [v & 0xff, v >> 8];
const u32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, v >>> 24];
const bof = (dt) => rec(0x0809, [...u16(0x0600), ...u16(dt), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const eof = () => rec(0x000a, []);
const font = (icv) => rec(0x0031, [0, 0, 0, 0, ...u16(icv), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const xf = (ifnt) => rec(0x00e0, [...u16(ifnt), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
const labelSst = (row, col, ixfe) => rec(0x00fd, [...u16(row), ...u16(col), ...u16(ixfe), ...u32(0)]);
function boundsheet(offset, name, hidden = 0) {
  const chars = [...name].map((ch) => ch.charCodeAt(0));
  return rec(0x0085, [...u32(offset), hidden, 0, chars.length, 0, ...chars]);
}

/**
 * Sổ tính gồm 2 trang: "6A1" có ô (7,3) chữ đỏ và ô (8,3) chữ đen; "DS" có ô (0,0) chữ đỏ sẫm.
 * Font 0..3 mặc định, font 4 không tồn tại, nên XF trỏ tới font 5 là phần tử thứ 5 (chỉ số 4) của danh sách.
 */
function buildWorkbook({ password = false } = {}) {
  const fonts = [font(0x7fff), font(0x7fff), font(0x7fff), font(0x7fff), font(10), font(0x10)];
  const xfs = [xf(0), xf(5), xf(6)]; // XF 0: chữ tự động, XF 1: đỏ (chỉ số 10), XF 2: đỏ sẫm (chỉ số 16)
  const head = [...bof(0x0005), ...(password ? rec(0x002f, [0, 0]) : []), ...fonts.flat(), ...xfs.flat()];
  const sheetsLen = boundsheet(0, '6A1').length + boundsheet(0, 'DS').length;
  const globalsLen = head.length + sheetsLen + eof().length;
  const sheet1 = [...bof(0x0010), ...labelSst(7, 3, 1), ...labelSst(8, 3, 0), ...eof()];
  const sheet2 = [...bof(0x0010), ...labelSst(0, 0, 2), ...eof()];
  const globals = [...head, ...boundsheet(globalsLen, '6A1'), ...boundsheet(globalsLen + sheet1.length, 'DS'), ...eof()];
  return new Uint8Array([...globals, ...sheet1, ...sheet2]);
}

test('nhận ra ô chữ đỏ theo từng trang tính', () => {
  const red = redCellsFromBiff(buildWorkbook());
  assert.deepEqual([...red.get('6A1')], ['7:3']);
  assert.deepEqual([...red.get('DS')], ['0:0']);
});

test('file có mật khẩu hoặc không phải BIFF8: không đọc màu', () => {
  assert.equal(redCellsFromBiff(buildWorkbook({ password: true })).size, 0);
  assert.equal(redCellsFromBiff(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])).size, 0);
});

test('màu nào được coi là đỏ', () => {
  assert.equal(isRed(0xff0000), true);
  assert.equal(isRed(0x800000), true);
  assert.equal(isRed(0x000000), false);
  assert.equal(isRed(0xff6600), false); // cam
  assert.equal(isRed(0xff99cc), false); // hồng nhạt
  assert.equal(isRed(null), false);
});
