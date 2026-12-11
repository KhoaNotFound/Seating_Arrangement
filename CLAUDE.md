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
- do danh sách phòng thi mỗi trường khác nhau về cấu trúc tổ chứ file mặc dù cùng là file excel hay csv, nhưng nếu code cứng thì sẽ không kham nổi, nên dự định sẽ chèn thêm 1 api model gemini vào và dựng các harness để sinh ra bộ quy tắc để chuẩn với cách xếp lịch
- các gemini api có sẵn để có thể chuyển đổi khi hết token:
 + AIzaSyDSIux5kNI6Um6NlA2Wur9Y2WHoESldh2k
 + AIzaSyDpNunDBa4jU9zRfzUF1Vsm5V4VuJnuATw
 + AIzaSyBVzH2N02I5TrF8dHFbC1qhOLK5fdcmppU
 + AIzaSyAleY1ZMwZr39OZyweDhAFhhLQ4_MYFGxI
 + AIzaSyBuMZurcuPz2x5YkGCLJbhsn1ALDqBbGqI