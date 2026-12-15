https://github.com/KhoaNotFound/Seating_Arrangement.git
thiết kế 1 web app 
deploy trên github page, có ci-cd
yêu cầu chung: xếp chỗ ngồi cho học sinh theo cách hình dựa vào số báo danh hoặc số thứ tự học sinh khi chưa có danh sách số báo danh, điều chỉnh được theo số lượng bàn, kích thước phòng, số hàng, số cột, ngôn ngữ tiếng việt
- giao diện mặc định sáng, có thể chuyển đổi sáng tối
- font chữ gạch chân, cỡ chữ to
- input: file danh sách học sinh của môn đó tại phòng thi đó (danh sách phòng thi)
- output: sơ đồ chỗ ngồi hiển thị thẳng trên web, có thể xuất ra png, word, pdf,... có đánh dấu vị trí cửa vào và bàn giáo viên
- không lưu dữ liệu học sinh
- cho phép tự chỉnh sửa trước và sau khi chạy sắp xếp, tạo 1 nút "chỉnh sửa thủ công" để bật tắt chế độ chỉnh sửa
- không dùng Gemini, không dùng API key: app làm nội bộ cho THCS Núi Cấm (trường chính + 2 phân hiệu), file danh sách phòng thi cùng một mẫu nên đọc theo quy tắc cố định, mọi xử lý trong trình duyệt
