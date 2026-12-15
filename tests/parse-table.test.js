import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTable, textToRows } from '../src/parse-table.js';

test('nhận diện tiêu đề nằm dưới phần tiêu đề văn bản', () => {
  const rows = [
    ['SỞ GD&ĐT', '', ''],
    ['DANH SÁCH THÍ SINH', '', ''],
    ['STT', 'Số báo danh', 'Họ và tên', 'Ngày sinh'],
    ['1', '010001', 'Nguyễn Văn An', '12/03/2009'],
    ['2', '010002', 'Trần Thị Bình', '05/07/2009'],
    ['', '', '', ''],
    ['Danh sách có 2 thí sinh', '', ''],
  ];
  const { students, header } = parseTable(rows);
  assert.equal(header, true);
  assert.equal(students.length, 2);
  assert.deepEqual(students[1], { idx: 1, stt: '2', sbd: '010002', name: 'Trần Thị Bình', dob: '05/07/2009', cls: '', gender: '', note: '' });
});

test('ghép cột Họ đệm + Tên', () => {
  const { students } = parseTable([['TT', 'Họ đệm', 'Tên'], ['1', 'Lê Hoàng', 'Cường']]);
  assert.equal(students[0].name, 'Lê Hoàng Cường');
  assert.equal(students[0].stt, '1');
});

test('ô "Họ và tên" gộp qua 2 cột', () => {
  const { students } = parseTable([
    ['STT', 'SBD', 'Họ và tên', '', 'Lớp'],
    ['1', '0101', 'Nguyễn Văn', 'An', '10A1'],
    ['2', '0102', 'Trần Thị', 'Bình', '10A2'],
  ]);
  assert.deepEqual(students.map((s) => s.name), ['Nguyễn Văn An', 'Trần Thị Bình']);
  assert.equal(students[0].cls, '10A1');
});

test('không có tiêu đề: đoán cột họ tên và STT', () => {
  const { students } = parseTable(textToRows('1\tNguyễn Văn An\n2\tTrần Thị Bình\n3\tLê Văn C'));
  assert.equal(students.length, 3);
  assert.equal(students[2].stt, '3');
  assert.equal(students[2].name, 'Lê Văn C');
});

test('chỉ dán tên, mỗi dòng một người', () => {
  const { students } = parseTable(textToRows('Nguyễn Văn An\nTrần Thị Bình'));
  assert.deepEqual(students.map((s) => s.name), ['Nguyễn Văn An', 'Trần Thị Bình']);
});

test('nhận tiêu đề cột tiếng Anh (file mẫu bản tiếng Anh)', () => {
  const rows = [
    ['................ SECONDARY SCHOOL'],
    ['EXAM ROOM CANDIDATE LIST'],
    ['Room: 01', '', 'Subject: Literature', '', 'Date: 04/01/2027'],
    [],
    ['No.', 'Candidate No.', 'Full name', 'Date of birth', 'Class', 'Note'],
    ['1', '010001', 'Nguyen Van An', '12/03/2009', '10A1', ''],
    ['2', '010002', 'Tran Thi Binh', '05/07/2009', '10A2', ''],
  ];
  const { students, header } = parseTable(rows);
  assert.equal(header, true);
  assert.equal(students.length, 2);
  assert.deepEqual(
    { stt: students[1].stt, sbd: students[1].sbd, name: students[1].name, dob: students[1].dob, cls: students[1].cls },
    { stt: '2', sbd: '010002', name: 'Tran Thi Binh', dob: '05/07/2009', cls: '10A2' },
  );
});
