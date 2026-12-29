# Ao cá

Một trang tĩnh, mở `index.html` là chạy. Nước, cá, núi, thác và bốn bức tranh đều được vẽ bằng code, không dùng ảnh.

- Tranh nằm trong `PAINT`, mỗi bức một hàm.
- Chỗ đặt núi, đá, sen, thác nằm trong `place()`.
- Có hai loại cá, đen và đỏ: chọn con chính ở nút **Chỉnh cá**, đổi sắc đỏ ở `RED`.
- Da cá vẽ trong `koiSkin()`, thác chảy bằng shader `pFalls`.
- Ao luôn chuyển động. `gentle` (máy xin giảm chuyển động) chỉ bỏ sét, cuộn trượt và thị sai; `calm` là khi người xem bấm nút dừng.
- Cá lớn tránh chữ: `round_()`, khung chữ của mỗi cảnh là `s.words`.
- Ánh nước: `pool` và `web` trong `pTop`.
- Bắt đầu bơi: `swim()` cuộn đều tới cuối, `halt()` dừng khi có người chạm.
- Chỉ ngắm ao: `gaze()` cho một ngày trôi qua trong 400 giây (`HOURS` là giờ và bảng màu), cứ vài nhịp có một việc nhỏ xảy ra. `makeSound()` tạo tiếng nước, mưa, dế và đàn, chỉ kêu khi người xem bật.
- Cánh hoa và tàn lửa: `flurry()`. Gạt bèo: `hand` trong `update()`. Mây: `PAINT.may()`.
- Nét mực theo chuột: `pen` trong `update()`, tan nhanh hay chậm ở `pDye`.
- Đoạn thác kể tích cá chép vượt Vũ Môn: `climb()` đưa cá lên ba bậc theo cuộn trang, `turn()` là lúc hóa rồng.
- Cá mờ hay rõ: chỉnh `clear` trong `DEF`, hoặc kéo thanh **Độ rõ** ở nút **Chỉnh cá**.

Vercel tự deploy khi `main` thay đổi (`vercel.json`).
