# Ao cá

Một trang tĩnh, mở `index.html` là chạy. Nước, cá, núi, thác và bốn bức tranh đều được vẽ bằng code, không dùng ảnh.

- Tranh nằm trong `PAINT`, mỗi bức một hàm.
- Chỗ đặt núi, đá, sen, thác nằm trong `place()`.
- Màu cá: danh sách `DYE`, hoặc bấm Mực, Son, Vàng, Chàm ở nút **Chỉnh cá**.
- Đoạn thác kể tích cá chép vượt Vũ Môn: `climb()` đưa cá lên ba bậc theo cuộn trang, `turn()` là lúc hóa rồng.
- Cá mờ hay rõ: chỉnh `clear` trong `DEF`, hoặc kéo thanh **Độ rõ** ở nút **Chỉnh cá**.

Vercel tự deploy khi `main` thay đổi (`vercel.json`).
