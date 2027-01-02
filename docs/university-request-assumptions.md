# Bảng đối chiếu giả định (không gửi kèm)

Ba câu có thể buộc đổi mô hình dữ liệu: **DT7, DT13, KT1**. Nên hỏi trước nhất; các câu còn lại chủ yếu đổi cấu hình.

Mã nguồn: R = "Questions for the university" và C = xung đột 1-13 trong `academic-rules-catalogue.md`; L = `legal-obligations.md`; B = `blackboard-original-lifecycle.md` (đều ở nhánh `research/` cùng tên); D = các giả định trong ADR 0013, theo thứ tự; # = issue. Câu B9 (ai duyệt bản lưu thử) nằm ở M2 của phụ lục 2. N1-N9 lấy từ `docs/research/public-sources.md`.

| Câu | Đang giả định | Nếu sai thì sửa | Nguồn |
| --- | --- | --- | --- |
| DT1 | Chưa thấy quy chế thay 719 | Bộ quy tắc mẫu cho khóa 2026 | R1 |
| DT2 | Khóa 2026 tạm theo TT 56 | Gán bộ quy tắc theo khóa | R2 |
| DT3 | 1342 là lớp quy định ở giữa từ khóa 2022 | Bộ quy tắc mẫu | R3 |
| DT4 | Không áp dụng ngược | Bộ quy tắc khóa 2021-2025 | R4 |
| DT5 | Theo bản tiếng Việt | Bộ quy tắc mẫu | R5, khác biệt Việt/Anh |
| DT6 | TT 56 tạm thời, có nhãn giả định | Thang điểm, làm tròn, bảng điểm | C1 C2 C3 C4 C5, #19 |
| DT7 | Trọng số giống nhau cho mọi sinh viên trong học phần mở | **Mô hình dữ liệu**: trọng số phải gắn thêm với bộ quy tắc | D3, C1 |
| DT8 | Giảng viên công bố; trường chọn được đơn vị kiểm tra | Cấu hình quy trình | #19 |
| DT9 | Lưu mọi lần học, kết quả được suy ra | Quy tắc chọn điểm | C13, #19 |
| DT10 | Mỗi khóa theo quy chế của mình | Ngoài MVP (xét tốt nghiệp) | C11 |
| DT11 | Theo quy chế từng khóa; cán bộ xem lại danh sách | Quy tắc cảnh báo | C6 C7 R11 |
| DT12 | Chưa có giả định | Loại đơn | R9 |
| DT13 | Chọn cùng lớp, không tính phí riêng | **Mô hình dữ liệu**: phần lớp cần đăng ký và khoản phí riêng | D1 |
| DT14 | Chưa có số | Mục tiêu tải, thử tải plugin | #34, sương mù trên bản đồ |
| DT15 | Mã gắn với quá trình học một chương trình, có thể đổi | Nhập dữ liệu, ghép hồ sơ | D5 |
| DT16 | Cấu hình theo trường và khoa | Quy tắc tín chỉ | R6 C9 |
| DT17 | Ba loại quan hệ riêng, định nghĩa chung | Quy tắc đăng ký | R7 |
| DT18 | Cấu hình được | Lịch học kỳ | C10 |
| DT19 | Chưa biết, không tự điền | Thời khóa biểu, tệp ICS | #34 |
| DT20 | Chưa có giả định | Bảng điểm | R10 |
| DT21 | Chưa có giả định | Quy tắc cấm thi | R8 |
| DT22 | 11 vai trò, trường tự gán đơn vị | Cấu hình vai trò | #19 |
| KT1 | Thí sinh của nhiều bài thi khác nhau ngồi chung một ca | **Mô hình dữ liệu**: bài thi và ca thi | D2 |
| KT2 | Giảng viên tổ chức | Quyền của cán bộ khảo thí | D4 |
| KT3 | Chưa có giả định | Nội dung thông báo thi | C12 |
| KT4 | Chưa có giả định | Loại đơn | R9 |
| KT5 | Cấu hình nơi nhận từng loại đơn | Cấu hình đơn | #20 |
| KH1 | Một vai trò cho cả hai | Có thể phải tách vai trò | #20 |
| KH2 | Cấu hình nơi nhận | Cấu hình đơn | #20 |
| TC1 | Quy tắc phí riêng, chỉ đề xuất khoản thu | Bộ quy tắc học phí | #19 |
| TC2 | Cổng thanh toán giả lập | Bộ nối thanh toán sau MVP | #34 |
| TC3 | Hóa đơn điện tử qua nhà cung cấp có phép; ngoài MVP | Bộ nối hóa đơn | L7 |
| TC4 | Chưa có giả định | Bộ quy tắc học phí | R10 |
| TC5 | Nợ phí chỉ là khóa (hold), tách khỏi cảnh báo | Quy tắc cảnh báo | C8 |
| CN1 | Trường tự vận hành, bản 3900.13 (suy luận) | Thời hạn lưu dữ liệu: nếu là dịch vụ của hãng thì các mốc ngày 2027 áp dụng đầy đủ | B1 B2 |
| CN2 | Microsoft (chủ dự án cho biết) | Đăng nhập, tích hợp Microsoft 365 | #34, #22, #39 |
| CN3 | Chưa biết | Nhập dữ liệu, công cụ chuyển đổi | #34 |
| CN4 | Chưa biết | Kế hoạch lưu trữ | B3 B4 |
| CN5 | Chủ yếu Original | Phạm vi chuyển đổi | B5 B6 |
| CN6 | Chưa biết | Kế hoạch lưu trữ | B7 |
| CN7 | Chưa biết | Phạm vi chuyển đổi | B8 |
| CN8 | Dữ liệu ở Việt Nam | Cài đặt | L6 |
| CN9 | Thiết kế theo cấp độ 3 | Hồ sơ an toàn trước khi vận hành | L2 L3 |
| CN10 | Chưa biết; không tự dò quét | Mức gấp của chuyển đổi | B10 |
| PC1 | Trường là chủ quản | Hợp đồng, hồ sơ cấp độ | L1 |
| PC2 | Áp dụng đầy đủ quy định dữ liệu cá nhân | Hồ sơ tác động | L4 |
| PC3 | Chưa biết | Hồ sơ tác động | L5 |
| PC4 | Thời hạn theo từng loại hồ sơ, cấu hình được | Chính sách lưu trữ | L8 B6 |
| PC5 | Tích hợp nước ngoài tắt sẵn | Hồ sơ chuyển dữ liệu | L9 |
| PC6 | Không công bố danh sách có tên | Chức năng công bố | L10 |
| PC7 | Chưa có giả định | Loại đơn, lưu trữ | L11 |
