// Dữ liệu thử (tên giả, sắp lộn xộn) để xem trước sơ đồ.
const NAMES = [
  'Nguyễn Văn An', 'Trần Thị Bích', 'Lê Hoàng Cường', 'Phạm Minh Đức', 'Hoàng Thu Hà', 'Vũ Quốc Huy',
  'Đặng Ngọc Lan', 'Bùi Thanh Long', 'Đỗ Khánh Linh', 'Hồ Gia Minh', 'Ngô Bảo Ngọc', 'Dương Tuấn Phong',
  'Lý Mỹ Quyên', 'Trịnh Đức Sơn', 'Mai Phương Thảo', 'Phan Văn Thắng', 'Võ Hoài Thu', 'Đinh Công Trí',
  'Tạ Thị Uyên', 'Lương Quang Vinh', 'Châu Ngọc Xuân', 'Cao Hải Yến', 'Kiều Anh Tuấn', 'Lâm Nhật Nam',
];
const ORDER = [5, 12, 1, 20, 8, 15, 3, 22, 10, 17, 0, 24, 7, 14, 2, 19, 11, 6, 23, 9, 16, 4, 21, 13];

export const SAMPLE_ROWS = [
  ['TRƯỜNG THCS HOA SEN (DỮ LIỆU THỬ)'],
  ['DANH SÁCH THÍ SINH PHÒNG THI'],
  ['KỲ KIỂM TRA CUỐI KỲ I, NĂM HỌC 2026-2027'],
  ['Phòng thi: 01', '', 'Môn: Ngữ văn', '', 'Ngày thi: 04/01/2027'],
  [],
  ['STT', 'SBD', 'Họ và tên', 'Ngày sinh', 'Lớp'],
  ...ORDER.slice(0, NAMES.length).map((k, i) => [
    String(i + 1),
    `0100${String(k + 1).padStart(2, '0')}`,
    NAMES[i],
    `${String((i % 28) + 1).padStart(2, '0')}/${String((i % 12) + 1).padStart(2, '0')}/2009`,
    `10A${(i % 4) + 1}`,
  ]),
];
