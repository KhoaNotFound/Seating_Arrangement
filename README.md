# Xếp chỗ ngồi phòng thi

Web app xếp chỗ ngồi cho học sinh trong phòng thi/kiểm tra, theo **số báo danh**, hoặc theo **số thứ tự** khi chưa có SBD.

**Dùng trực tuyến:** https://khoanotfound.github.io/Seating_Arrangement/

## Chức năng (bản demo)

- **Nhập danh sách:** file Excel (.xlsx, .xls), .ods, .csv, hoặc dán thẳng từ Excel. Tự nhận cột STT, SBD, Họ và tên (kể cả tách Họ đệm / Tên hoặc ô gộp), Ngày sinh, Lớp. Có file mẫu và dữ liệu thử.
- **Bố trí phòng:** kích thước phòng tính bằng số hàng bàn × số dãy (cột) bàn, số bàn sử dụng, số chỗ mỗi bàn (có nút tự tính số hàng theo sĩ số).
- **8 kiểu điền chỗ:** lần lượt theo dãy dọc / hàng ngang (ziczac hoặc cùng chiều) và 4 kiểu giãn cách để hạn chế nhìn bài: ô cờ, cách dãy, cách hàng, theo đường chéo.
- **Bàn nhiều chỗ:** kiểu lần lượt ngồi kín bàn rồi sang bàn sau; kiểu giãn cách áp dụng trên từng chỗ ngồi, nên ô cờ và cách dãy cho mỗi bàn một người trước, hai bạn cùng bàn không có SBD liền nhau. Hình xem trước đánh số theo từng chỗ.
- **Giao diện:** trên máy tính, cột thiết lập bên trái tự cuộn, khung sơ đồ đứng yên; lăn chuột trên sơ đồ để phóng to/thu nhỏ quanh đúng điểm đang trỏ, kéo chuột để di chuyển sơ đồ (có nút −, +, "Vừa khung"). Trên điện thoại, trang chia 3 màn hình (Danh sách, Bố trí, Sơ đồ) chuyển bằng thanh tab ở đáy; đổi chỗ bằng cách chạm.
- **Tự điền thông tin phòng thi:** đọc kỳ kiểm tra, hội đồng/trường, phòng, môn, ngày, buổi từ các dòng đầu file (phía trên bảng), điền sẵn vào mục 2 để giáo viên xem lại.
- **Thứ tự điền chỗ có hình minh hoạ:** mỗi lựa chọn (dãy dọc/hàng ngang, ziczac/cùng chiều, góc bắt đầu) có sơ đồ thu nhỏ tô màu; khung "Xem trước phòng của bạn" vẽ đúng số hàng × dãy, cửa vào, bàn giám thị và đánh số thứ tự từng bàn.
- **Cách xếp:** theo SBD, STT, tên, thứ tự trong file hoặc ngẫu nhiên. Điền theo dãy dọc hoặc hàng ngang (thẳng hoặc ziczac), bắt đầu từ góc tuỳ chọn.
- **Đánh dấu** cửa vào, bàn giám thị 1, vị trí ngồi của giám thị 2.
- **Chỉnh sửa thủ công** (nút bật/tắt): sửa, thêm, xoá thí sinh trước khi xếp; đổi chỗ (bấm hoặc kéo thả), đưa ra/vào chỗ, sửa thông tin sau khi xếp.
- **Xuất file:** PNG, PDF, Word (theo mẫu "Sơ đồ bố trí chỗ ngồi học sinh", A4), Excel, hoặc in trực tiếp.
- Giao diện tiếng Việt, mặc định sáng, có chế độ tối, chữ to, chỉnh được cỡ chữ.

## Quyền riêng tư

Mọi xử lý diễn ra trong trình duyệt. Danh sách học sinh **không được gửi đi và không được lưu lại** (không có máy chủ, không có cơ sở dữ liệu), nên tải lại trang là danh sách mất. Trình duyệt chỉ nhớ thiết lập phòng và giao diện.

## Phát triển

```bash
npm install
npm run dev      # chạy thử tại http://localhost:5173
npm test         # kiểm thử thuật toán xếp chỗ và đọc danh sách
npm run build    # đóng gói vào dist/
```

Mỗi lần push lên nhánh `main`, GitHub Actions ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) chạy kiểm thử, build và deploy lên GitHub Pages. Pull request chỉ chạy kiểm thử và build.

## Cấu trúc

| Tệp | Nội dung |
| --- | --- |
| `src/arrange.js` | Thuật toán sắp xếp và điền chỗ |
| `src/parse-table.js` | Nhận diện cột, chuyển bảng thành danh sách thí sinh |
| `src/read-file.js` | Đọc file Excel/CSV, tạo file mẫu |
| `src/render.js` | Vẽ sơ đồ và bảng danh sách |
| `src/export.js` | Xuất PNG, PDF, Word, Excel |
| `src/main.js` | Giao diện, chế độ chỉnh sửa thủ công |
