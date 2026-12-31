# Ao cá

Một trang tĩnh, mở `index.html` là chạy. Nước, cá, núi, thác và bốn bức tranh đều được vẽ bằng code. `anh/` chỉ có ảnh chia sẻ và biểu tượng, `am-thanh/` là bản thu thật.

- Tranh nằm trong `PAINT`, mỗi bức một hàm.
- Chỗ đặt núi, đá, sen, thác nằm trong `place()`.
- Có hai loại cá, đen và đỏ: chọn con chính ở nút **Chỉnh cá**, đổi sắc đỏ ở `RED`.
- Da cá vẽ trong `koiSkin()`, thác chảy bằng shader `pFalls`.
- Ao luôn chuyển động. `gentle` (máy xin giảm chuyển động) bỏ sét, tàn lửa, cuộn trượt, thị sai và hiệu ứng hiện chữ; `calm` là khi người xem bấm nút dừng.
- Cá lớn chỉ tránh đá và đầu trang (`round_()`, `stones`), còn chữ thì nó bơi xuyên qua. Ở Tứ bình cá mờ đi (`hang`).
- Chữ, tranh, sen nhòe như mực: `pTear` ghi chỗ nào đang bị cuốn, `pInk`, `pArt`, `pObj` kéo và rửa nét theo đó, `pDye` lấy mực vừa rời ra làm khói. Độ loang của từng bức nằm trong `INKY`. Tựa đề luôn giữ hình chữ để đọc được, chỉ mềm viền và nhả khói (`wash`), còn chữ nhỏ là chữ thường, không nhòe.
- Mở trang bằng bút lông: `opening()` là nhịp thời gian, `pOpen` là tờ giấy trắng và vệt mực, bút vẽ trong `PAINT.but()`. Chỉ chạy khi vào từ đầu trang, chạm hoặc cuộn thì nhanh hơn, không máy nào phải chờ quá 11 giây.
- Ánh nước: `pool` và `web` trong `pTop`.
- Bắt đầu bơi: `swim()` cuộn đều tới cuối, `halt()` dừng khi có người chạm. Trong lúc bơi chữ tự ẩn (`setMute(true,true)`, lớp `boi`), bốn bức tranh vẫn còn; dừng hoặc tới cuối trang thì chữ hiện lại. Bấm nút Aa thì chữ hiện mà trang vẫn bơi.
- Tiếng: bật sẵn, kêu từ lần chạm, bấm hoặc gõ phím đầu tiên vì trình duyệt chặn trước đó. Nút loa góc trái (`#loa`) tắt hết, lựa chọn nhớ trong `ao-tieng`. `hum()` chỉnh nước, mưa, chim, dế theo từng cảnh.
- Pháo hoa mực: `firework(n, giãn cách, lời chúc)`, shader `pHoa`, bóng soi dưới nước. Tự bắn lúc giao thừa theo giờ máy khách (đếm ngược mười giây cuối), một loạt ngắn khi khách mở trang từ 18 giờ ngày 31/12 đến hết 1/1, và mỗi khi bấm Bắn pháo hoa ở Liên hệ.
- Đàn trên mặt nước: chạm vào ao gảy một nốt đàn tranh (`pluck()`), trái trầm phải cao, ba con cá gần nhất quẫy theo. Vẫn thả mồi như cũ.
- Hoa đăng: nút Thả hoa đăng ở Liên hệ và trong lúc ngắm ao. `release(chữ)` thả đèn, `float_()` cho đèn trôi rồi tan sau bốn phút. Điều ước chỉ nằm trong trang đang mở, không gửi, không lưu.
- Chỉ ngắm ao: `gaze()` cho một ngày trôi qua trong 400 giây (`HOURS` là giờ và bảng màu), cứ vài nhịp có một việc nhỏ xảy ra. `gz.plan` xếp lại thuyền, nhạn cho mỗi ngày.
- Âm thanh: `makeSound()` phát bản thu trong `am-thanh/`, chỉ tải khi người xem bấm **Bật tiếng**. Câu đàn nằm trong `PHRASES`. Nguồn và giấy phép ở `am-thanh/nguon.txt`, đừng xoá vì tiếng mưa bắt buộc ghi công.
- Ẩn chữ: nút `#mute`, lớp `mute` trên `body`.
- Tốc độ: nhiễu lấy từ một tấm nướng sẵn (`nz`), tranh vẽ trong worker (`studio_`), máy chậm thì bước xuống thang `RUNGS`: tám mức, mỗi mức nhẹ hơn (`lite`) hoặc mềm nét hơn (`quality`). Mức đang dùng nhớ trong `localStorage` (`ao-nhe`). Máy rất yếu chạy đều 30 khung hình một giây.
- Cánh hoa và tàn lửa: `flurry()`. Gạt bèo: `hand` trong `update()`. Mây: `PAINT.may()`.
- Nét mực theo chuột: `pen` trong `update()`, tan nhanh hay chậm ở `pDye`. Mực thấm vào cá: `tear` và `run` trong `pKoi`, `pKoiUp`.
- Đoạn thác kể tích cá chép vượt Vũ Môn: `climb()` đưa cá lên ba bậc theo cuộn trang, `turn()` là lúc hóa rồng.
- Rồng gầm: `anh/rong-gam.webp` là một tờ gồm các phần rời lấy từ một bức tranh cổ CC0 (thân, bờm, mây, hai vuốt) và đầu kiểu phương Tây tô bằng nét cọ (sọ, hàm, lưỡi; sừng, gai và nanh dài uốn từ nét vuốt thật trong tranh), nguồn ở `anh/nguon.txt`, chỉ tải khi cuộn gần tới thác. Khung hình vẽ xong được chép vào một tấm ảnh, `pXe` xé tấm đó ra (bốn vết cào, rồi lỗ rách có mép giấy cuộn, rồi đường vàng liền lại), `pRoar` vẽ rồng chui qua lỗ. `rip(t)` là nhịp xé, `pose(t)` là nhịp diễn: chồm tới gầm, táp thêm một cú rồi rụt về; `breathe()` lo sóng, mực dạt và sét; shader `pRoar` xoay từng khớp, uốn thân, thổi bờm, phun hơi. Tiếng ở `am-thanh/rong-gam.mp3`, trình duyệt chỉ cho phát sau khi khách đã bấm vào trang. Tiếng xé giấy tạo ngay trong trình duyệt. Gầm một lần lúc hóa rồng, mỗi khi chạm vào rồng, khi bấm Gọi rồng ở phần Liên hệ, và khi nhấn giữ trên mặt nước khoảng một giây rồi thả (`summon()`): rồng xé đúng chỗ đó.
- Vẽ ra cá: giữ chuột và quẹt một nét trên mặt ao, thả tay thì `hatch()` biến nét đó thành thân cá. Tối đa bốn con vẽ tay (hai trên điện thoại và máy yếu), con cũ nhất mờ đi. Trên điện thoại, quẹt tay là để cuộn nên chỉ vẽ được trong chế độ ngắm ao.
- Rồng gầm, các chế độ khác: Máy xin giảm chuyển động vẫn thấy rồng gầm nhưng không có sét và không rung màn hình; bấm dừng thì chỉ hiện hình tĩnh.
- Cá mờ hay rõ: chỉnh `clear` trong `DEF`, hoặc kéo thanh **Độ rõ** ở nút **Chỉnh cá**.

Vercel tự deploy khi `main` thay đổi (`vercel.json`).
