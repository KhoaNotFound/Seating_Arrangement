import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifySheets, folderNames, safeName, zipName, roomConfig, capacity, cleanSize } from '../src/batch.js';

const header = ['Số TT', 'SBD', 'Phòng KT', 'Họ và tên học sinh', 'Lớp'];
const roomRows = (room, n, start = 6001) => [
  ['TRƯỜNG THCS NÚI CẤM ( TRƯỜNG CHÍNH)', '', '', '', ''],
  ['BUỔI SÁNG', '', '', 'Phòng KT : ' + room, ''],
  header,
  ...Array.from({ length: n }, (_, i) => [String(i + 1), String(start + i), room, `Học Sinh ${i + 1}`, room.split('-')[0]]),
];

test('phân loại trang: phòng thi, danh sách tổng hợp, trang trống, trang ẩn', () => {
  const sheets = [
    { name: 'DS6', rows: [...roomRows('6A1-TC', 2), ['3', '6036', '6A2-TC', 'Học Sinh 3', '6A2']], red: new Set() },
    { name: '6A1', rows: roomRows('6A1-TC', 35), red: new Set() },
    { name: 'Tổng hợp', rows: [...roomRows('6A1-TC', 1), ['2', '6036', '6A2-TC', 'Học Sinh 2', '6A2']], red: new Set() },
    { name: 'Trống', rows: [], red: new Set() },
    { name: 'XL4Poppy', rows: [['x']], red: new Set(), hidden: true },
    { name: 'DS7', rows: roomRows('7A1-TC', 3), red: new Set() },
  ];
  const r = classifySheets(sheets);
  assert.deepEqual(
    r.map((x) => [x.name, x.isRoom, x.reason ?? '', x.roomName]),
    [
      ['DS6', false, 'summary', ''],
      ['6A1', true, '', '6A1-TC'],
      ['Tổng hợp', false, 'summary', ''],
      ['Trống', false, 'empty', ''],
      ['XL4Poppy', false, 'hidden', ''],
      ['DS7', false, 'summary', ''], // tên "DS…" luôn là danh sách tổng hợp
    ],
  );
  assert.equal(r[1].students.length, 35);
  assert.equal(r[1].meta.session, 'Sáng');
});

test('phòng lấy theo tiêu đề, không có thì theo cột Phòng KT, rồi tên trang', () => {
  const noTitle = [header, ['1', '7001', '7A7-PH2', 'An', '7A7']];
  const noRoom = [['Số TT', 'SBD', 'Họ và tên học sinh'], ['1', '7001', 'An']];
  const r = classifySheets([
    { name: '7A7', rows: noTitle, red: new Set() },
    { name: '7A8', rows: noRoom, red: new Set() },
  ]);
  assert.deepEqual(r.map((x) => x.roomName), ['7A7-PH2', '7A8']);
});

test('tên thư mục an toàn và không trùng', () => {
  assert.equal(safeName('6A1/TC: "Sáng"?'), '6A1_TC_ _Sáng__');
  assert.equal(safeName('  . '), 'Trang');
  assert.deepEqual(folderNames(['6A1', '6a1', 'DS6', '']), ['6A1', '6a1 (2)', 'DS6', 'Trang 4']);
});

test('tên file ZIP có môn và tên file danh sách, không dấu', () => {
  assert.equal(zipName('Ngữ văn', 'THCSNC_DSHS DỰ KT  HKI (TC).xls'), 'So_do_cho_ngoi_Ngu_van_THCSNC_DSHS_DU_KT_HKI_TC.zip');
});

test('thiết lập từng phòng: kích thước riêng, tên phòng và buổi của trang, môn chung', () => {
  const cfg = { subject: 'Toán', examDate: '2027-01-05', session: '', school: 'Trường', examName: 'Cuối kỳ I', rows: 7, cols: 3, seatsPerDesk: 2, fillOrder: 'col' };
  const room = { roomName: '9A1-TC', meta: { session: 'Sáng' } };
  const rc = roomConfig(cfg, room, { rows: 8, cols: 3, seatsPerDesk: 2 });
  assert.equal(rc.rows, 8);
  assert.equal(rc.deskCount, 24);
  assert.equal(rc.roomName, '9A1-TC');
  assert.equal(rc.session, 'Sáng');
  assert.equal(rc.subject, 'Toán');
  assert.equal(capacity({ rows: 7, cols: 3, seatsPerDesk: 2 }), 42);
  assert.deepEqual(cleanSize({ rows: 99, cols: 0, seatsPerDesk: 'x' }), { rows: 30, cols: 1, seatsPerDesk: 1 });
});
