import test from 'node:test';
import assert from 'node:assert/strict';
import { extractMeta } from '../src/meta.js';
import { parseTable } from '../src/parse-table.js';

test('đầu file kiểu quốc hiệu, thông tin nằm chung một ô', () => {
  const rows = [
    ['PHÒNG GD&ĐT HUYỆN TỊNH BIÊN', '', '', 'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM'],
    ['TRƯỜNG THCS HOA SEN', '', '', 'Độc lập - Tự do - Hạnh phúc'],
    ['DANH SÁCH THÍ SINH PHÒNG THI'],
    ['KỲ KIỂM TRA CUỐI KỲ I, NĂM HỌC 2026-2027'],
    ['Phòng thi: 05    Môn: Ngữ văn    Ngày thi: 4/1/2027    Buổi: sáng'],
    [],
    ['STT', 'SBD', 'Họ và tên', 'Ngày sinh'],
    [1, '010001', 'Nguyễn Văn An', '01/02/2012'],
  ];
  const { headerRow } = parseTable(rows);
  assert.equal(headerRow, 6);
  assert.deepEqual(extractMeta(rows, headerRow), {
    examName: 'CUỐI KỲ I, NĂM HỌC 2026-2027',
    school: 'TRƯỜNG THCS HOA SEN',
    roomName: '05',
    subject: 'Ngữ văn',
    examDate: '04/01/2027',
    session: 'Sáng',
  });
});

test('nhãn và giá trị ở hai ô riêng, năm học ở dòng riêng, có hội đồng thi', () => {
  const rows = [
    ['Hội đồng coi kiểm tra:', 'Trường THCS Hoa Sen'],
    ['KIỂM TRA GIỮA KỲ II'],
    ['Năm học 2026 - 2027'],
    ['Phòng kiểm tra số', '12', 'Môn kiểm tra:', 'Toán', 'Ngày kiểm tra:', '15/03/2027'],
    ['STT', 'SBD', 'Họ và tên'],
  ];
  const m = extractMeta(rows, 4);
  assert.equal(m.school, 'Trường THCS Hoa Sen');
  assert.equal(m.examName, 'GIỮA KỲ II, Năm học 2026 - 2027');
  assert.equal(m.roomName, '12');
  assert.equal(m.subject, 'Toán');
  assert.equal(m.examDate, '15/03/2027');
});

test('không nhận nhầm "PHÒNG GD&ĐT", tiêu đề "PHÒNG THI" không có số, hay chữ "chuyên môn"', () => {
  const rows = [
    ['PHÒNG GIÁO DỤC VÀ ĐÀO TẠO'],
    ['DANH SÁCH PHÒNG THI KỲ THI'],
    ['Tổ chuyên môn Toán'],
    ['STT', 'Họ và tên'],
  ];
  assert.deepEqual(extractMeta(rows, 3), {});
});

test('buổi thi ở ô bên cạnh, năm học có dấu hai chấm', () => {
  const rows = [['Kỳ kiểm tra: Giữa kỳ II'], ['Năm học: 2026-2027'], ['Buổi thi:', 'Chiều'], ['STT', 'Họ và tên']];
  const m = extractMeta(rows, 3);
  assert.equal(m.session, 'Chiều');
  assert.equal(m.examName, 'Giữa kỳ II, Năm học 2026-2027');
});

test('mã phòng có dấu cách quanh gạch nối ("8A3 -TC") vẫn là một mã; "BUỔI CHIỀU" đứng riêng là buổi', () => {
  const rows = [['BUỔI CHIỀU', '', 'Phòng KT: 8A3 -TC'], ['STT', 'SBD', 'Họ và tên']];
  const m = extractMeta(rows, 1);
  assert.equal(m.roomName, '8A3-TC');
  assert.equal(m.session, 'Chiều');
  assert.equal(extractMeta([['Phòng KT : 6A1-TC'], ['STT', 'Họ và tên']], 1).roomName, '6A1-TC');
  assert.equal(extractMeta([['Phòng thi: 12  Môn: Toán'], ['STT', 'Họ và tên']], 1).roomName, '12');
});
