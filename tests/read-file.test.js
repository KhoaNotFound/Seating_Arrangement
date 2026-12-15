import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { readFile } from '../src/read-file.js';

/** File .xlsx một hoặc nhiều trang; `dimension` (nếu có) thay vùng dữ liệu khai báo của trang đầu, như file thật bị định dạng cả cột. */
function xlsxFile(name, sheets, dimension) {
  const wb = XLSX.utils.book_new();
  for (const [sheetName, rows] of sheets) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), sheetName);
  let buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  if (dimension) {
    const zip = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const entry = XLSX.CFB.find(zip, '/xl/worksheets/sheet1.xml');
    const xml = new TextDecoder().decode(entry.content).replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="${dimension}"/>`);
    assert.ok(xml.includes(dimension));
    entry.content = new TextEncoder().encode(xml);
    buf = XLSX.CFB.write(zip, { type: 'array', fileType: 'zip' });
  }
  return new File([buf], name);
}

test('vùng dữ liệu khai báo tới cả triệu dòng: chỉ đọc tới ô cuối có nội dung', async () => {
  const rows = [
    ['Số TT', 'SBD', 'Họ và tên học sinh'],
    ['1', '6001', 'Nguyễn Văn An'],
    ['2', '6002', 'Trần Thị Bình'],
  ];
  const file = xlsxFile('ds.xlsx', [['6A1', rows]], 'A1:IW1048576');
  const started = Date.now();
  const [sheet] = await readFile(file);
  assert.ok(Date.now() - started < 2000, 'đọc quá lâu');
  assert.equal(sheet.rows.length, 3);
  assert.equal(sheet.rows[0].length, 3);
  assert.deepEqual(sheet.rows[2], ['2', '6002', 'Trần Thị Bình']);
});

test('giữ khoảng trống phía trước và giữa bảng', async () => {
  const [sheet] = await readFile(xlsxFile('ds.xlsx', [['6A1', [['Tiêu đề'], [], ['', 'SBD', 'Họ và tên'], ['', '6001', 'An']]]]));
  assert.deepEqual(sheet.rows, [
    ['Tiêu đề', '', ''],
    ['', '', ''],
    ['', 'SBD', 'Họ và tên'],
    ['', '6001', 'An'],
  ]);
});
