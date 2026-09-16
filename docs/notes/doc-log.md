> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Đọc log: JSON nhiều dòng, mã lỗi, log nối đôi, tên bước, cấu hình

Module: `src/02b-payload.js`, `src/02k-errorcodes.js`, `src/02h-duplicate.js`, `src/02c-journey.js`, `src/02g-config.js`.

**JSON in ra nhiều dòng: nối lại CHỈ cho đường mở payload, tuyệt đối không nhập vào `entry.raw`.**
Trang admin in JSON nhiều dòng thì mỗi dòng vật lý là một `logRow` riêng — dòng mở khối có `{` mà không
bao giờ đóng trong chính nó, những dòng sau không có giờ, không có mức độ. Gặp thật trên log production
(một khối config dài từ dòng 2643 trở đi). `logicalPayloadText()` nối thêm các dòng tiếp nối cho tới khi
cân ngoặc; `entry.raw` giữ nguyên vì raw đi vào tìm kiếm, chữ ký lỗi, khoảng lặng, dò khối lặp — thêm
chữ của dòng khác vào đó là đổi mọi con số. Cùng lý do với `windowTs` không được nhập vào `ts`.

- **Dừng ở dòng có `ts` riêng.** Đó là một dòng log mới; khối chưa cân thì thà hiện phần đọc được còn
  hơn nuốt luôn dòng log sau vào khối.
- **Đếm ngoặc phải phân biệt trong/ngoài chuỗi**, nếu không thì một dấu ngoặc nằm trong giá trị text
  (`"url": "https://a/{id}"`) làm lệch độ sâu và khối không bao giờ cân.
- Đo trên trang demo: một response bị tách thành **15 dòng** nay mở ra đúng **240 B** JSON trọn vẹn,
  kết thúc ở `"message": "Thành công"`.

Đo trên chính khối JSON nhiều dòng đó, những cơ chế khác **không bị ảnh hưởng**: dòng tiếp nối không có
mức độ nên không lọt vào tỉ lệ mức độ hay nhóm chữ ký, không có `ts` nên không lọt vào khoảng lặng /
phiên app / minimap, và vẫn nằm trong cửa sổ thời gian nhờ `windowTs`. Hai chỗ **không** sửa: tìm một
chuỗi vắt qua hai dòng thì không ra (bộ lọc làm việc trên từng dòng, đổi chỗ này là đổi mọi con số), và
**CHƯA XÁC MINH** khối JSON lặp lại có làm bộ dò "log bị nối đôi" báo nhầm không.

**Mọi mã lỗi: đọc bằng MỘT regex trên text, không đi gom từ bốn cấu trúc đã parse.** Mã lỗi nằm rải ở
bốn nguồn viết theo bốn kiểu — `entry.http.errorCode` (payload HTTP), `error_code=` trong params của
MoMoTracker, `errorCode=` trong TraceParameter của Grafana, và `"errorCode": 413` nằm trong thân JSON
(kể cả khi thân đó bị tách ra nhiều dòng). Gom từ bốn cấu trúc thì phải nhớ bốn chỗ và sẽ quên chỗ thứ
năm; một regex trên chính dòng text bắt hết. Sàng bằng `indexOf` trước, cùng lý do với chữ ký lỗi.
**Mã 0 bị loại**: `ops_receive_be` ghi `error_code=0` cho mọi call thành công, để lẫn vào thì mã hay
gặp nhất trong log nào cũng là 0.

**"Giá trị bắt được": ô tìm regex tự gom, thay cho những mục trích xuất dựng sẵn.** Từng tính làm hẳn
mấy mục "mọi IP / mọi email / mọi URL". Bỏ, vì: phần lớn đã có nơi khác *kèm ngữ cảnh* (URL ở mục Call
HTTP có status và thời lượng, IP ở Máy & môi trường, ID ở Gom theo ID), một danh sách trần không gắn
với câu hỏi nào, và quét 7 regex trên 4085 dòng lúc khởi động là lặp lại đúng cái bẫy đã đo ở chữ ký
lỗi. Thay vào đó ô tìm regex — vốn đã là bộ trích xuất vạn năng — chỉ thiếu một bước: nó hiện ra DÒNG
chứ không hiện ra GIÁ TRỊ. Nay mẫu có nhóm bắt thì hiện thêm danh sách `giá trị → số lần`, bấm vào
duyệt được những dòng chứa nó. Không tốn gì lúc khởi động, không có mục nào nằm thường trực, và không
phải đoán trước loại nào đáng quét.

Ba chỗ dễ sai trong đó, đều có phép thử:
- **Mẫu khớp chuỗi RỖNG** (`(\d*)`) thì `lastIndex` không tiến và vòng lặp treo cứng trang. Phải tự
  cộng `lastIndex` khi `hit[0] === ''`.
- **Lấy nhóm đầu tiên CÓ giá trị, không phải `hit[1]`**: mẫu có nhánh (`a(x)|b(y)`) thì nhóm 1 rỗng khi
  nhánh sau khớp, lấy cứng `hit[1]` ra một danh sách toàn `undefined`.
- **Đếm số nhóm bắt bằng cách thêm một nhánh rỗng** (`new RegExp(source + '|').exec('')`) chứ đừng tự
  parse regex; mẫu hỏng thì trả 0 chứ không được ngã.

**Nhãn nguồn cấu hình không được suy đoán.** `src/02g-config.js` chỉ gán nguồn khi chính dòng log nói
ra (chữ `webadmin`, url CDN, tên lớp `ABTestingExpTag`...). Dòng không tự khai thì vào nhóm
`oth` = "Chưa rõ nguồn", tuyệt đối không gán bừa vào BE.

**Log có thể bị nối đôi — kiểm trước khi tin bất kỳ con số nào.** Một log feedback production thật
(`autoId=45490371`) dài 4222 dòng hoá ra là 2111 dòng đầu **lặp lại nguyên xi**: `md5` hai nửa bằng
nhau, chỗ nối ngay sau một dòng `LOGGER: END OF BATCH`. Đo bằng chính tool sau khi bỏ khối lặp: call
HTTP `104 → 53`, `ops_receive_be` `232 → 116`, mỗi nhóm lỗi `2 → 1` và `10 → 5`. Số **nhóm** thì không
đổi (chữ ký vẫn thế), chỉ số **lần** trong mỗi nhóm gấp đôi — nên nhìn danh sách nhóm sẽ không thấy gì
bất thường. `src/02h-duplicate.js` bỏ phiếu theo độ lệch giữa hai lần một dòng xuất hiện, rồi xác minh
bằng chuỗi liên tiếp dài nhất. Hai điều đã học khi làm:
- **Dòng ngắn phải trung tính**, không được cắt đứt chuỗi: coi dòng trống là cắt đứt thì khối 2111 dòng
  chỉ nhận ra được **491** dòng.
- **Không tự động bỏ khối lặp.** Báo trước, để người đọc bấm — khử nhầm một khối không lặp thì số liệu
  cũng sai, chỉ là sai theo hướng khác và lúc đó không còn dấu hiệu nào để nhận ra.
- **Chỉ dòng CÓ GIỜ RIÊNG mới được bỏ phiếu và mới tính là khớp.** Nội dung lặp không phải file lặp:
  app fetch config hai lần thì in ra hai khối JSON vài trăm dòng giống hệt nhau, mà dòng bên trong khối
  JSON không có giờ riêng. Log bị nối đôi thì ngược lại — chính những dòng CÓ giờ lặp lại nguyên xi
  (md5 hai nửa bằng nhau). Gặp thật: người dùng báo một log production bị cảnh báo lặp ngay chỗ khối
  JSON xuống dòng. Dựng lại đúng hình đó (khối config 300 dòng, in hai lần, cách nhau 30 dòng): bản cũ
  báo **"khối lặp 301 dòng, 91 dòng khớp"** — tức nói rằng cả file bị nối đôi và mọi con số đang đếm
  gấp đôi. Sau khi lọc theo `ts`: khối JSON hết phiếu, còn log nối đôi thật vẫn nhận ra (**92 dòng
  khớp**, gấp đôi ngưỡng 40). Đánh đổi đã biết: log nối đôi mà phần lặp *toàn* dòng không có giờ thì
  nay sẽ bị bỏ sót — thà sót còn hơn báo sai, vì cảnh báo này đi thẳng vào ticket.

**Đặt tên một bước hành trình: đi theo bậc, không lấy một trường duy nhất.** `pickJourneyLabel()`
lấy trường đầu tiên không rỗng theo thứ tự *"càng riêng cho bước này và càng giống thứ user nhìn thấy
thì càng ưu tiên"*: (1) chữ user thật sự đọc được — `title`, `button_name`; (2) tên thành phần do dev
đặt — `component_name`, `popup_name`, đuôi của `component_id`; (3) bối cảnh rộng hơn — `feature_code`,
`service_name`. Bậc 3 không bao giờ nên đứng một mình ở chỗ khác (một `feature_code` có hàng chục
popup), nhưng vẫn hơn chữ "popup" trơn. Lý do có luật này: trên log thật `title=null` khá thường, và
khi đó hai popup khác hẳn nhau bị gom thành một hàng `2× popup` — mất sạch cái để phân biệt.

**`momoClassDiscriminator` là tên màn chính xác — nhưng KHÔNG phải lúc nào cũng là tên màn.** Trên log
thật, hai màn cùng ghi `screen_name=result` mà là hai lớp khác hẳn
(`TransactionResultRevampScreenDisplayed` vs `TransactionResultWidgetDisplayed`) nên bị gom làm một
hàng. Nhưng ở một log khác, **64/64** dòng mang trường này đều là `PromotionEventParams` — lớp chứa
*tham số*, không phải tên màn; lấy bừa thì mọi màn đều bị đặt tên đó. `journeySurfaceName()` vì vậy chỉ
nhận lớp kết thúc bằng `Displayed` / `Interacted` / `Viewed`. Đo trên 10 đuôi lớp quan sát được ở hai
log: 7 cái khớp đều là tên bề mặt thật, 3 cái không khớp đều không phải. **CHƯA XÁC MINH** trên dải lớp
rộng hơn — mới có hai log mang trường này.
