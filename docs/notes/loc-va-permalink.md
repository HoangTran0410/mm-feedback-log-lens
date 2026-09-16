> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Bộ lọc, cửa sổ thời gian, permalink

Module: `src/03c-filter.js`, `src/03d-permalink.js`, `src/03e-filterbar.js`, `src/05-boot.js` (`hide()` của tab).

**Cửa sổ thời gian: nhớ preset, đừng suy ngược từ hai mốc.** `setTimeWindowPreset` kẹp `timeFrom` về
`firstTs`, nên trên log **ngắn hơn preset** thì hiệu `timeTo - timeFrom` không còn bằng preset — chip
tắt và nhãn đổi thành hai mốc giờ tuyệt đối. Ba log thật dài 291s / 572s / 234s nên preset "5 phút
cuối" hỏng ở **cả ba**. Nay `filter.windowPreset` được nhớ riêng.

Cùng một trường đó xử lý nốt việc **đổi feedback trong SPA**: `timeFrom/timeTo` là mốc tuyệt đối, bấm
sang log khác là chúng vô nghĩa. Đo được: log 1 bật "2 phút cuối" rồi sang log 2 → **0/7107 dòng** lọt,
chip ghi một khoảng giờ không tồn tại trong log 2. `retargetTimeWindow()` tính lại preset theo `lastTs`
mới; còn khoảng tự kéo tay thì không đoán được ý người dùng nên chỉ giữ khi còn giao với log mới.

**Permalink phải mang đủ thứ người gửi đang THẤY, không riêng bộ điều kiện lọc.** Link từng chỉ chở
levels / modules / text / phiên / cửa sổ thời gian, nên cùng một link mà hai bên nhìn hai thứ khác nhau.
Đo bằng round-trip thật trên trang demo (log bịa, 1431 dòng, Chrome):

- **`hideOthers`** (chip "Ẩn dòng không khớp", bấm tắt được) không được ghi và `applyFilterPayload` lại
  gán cứng `true`: người gửi đang xem **cả 1431 dòng** với panel tính theo ERROR, người nhận mở đúng
  link đó thấy bảng log xén còn **53 dòng**. Vắng khoá `h` = bật, nên link cũ vẫn đọc đúng.
- **Danh sách dòng khớp**: `setMatches([mộtDòng])` làm thanh dưới ghi `1/1` và `n`/`p` chết, trong khi
  người gửi đang ở `3/53`. Nay giữ cả tập khớp và chỉ đặt con trỏ vào dòng của link (`setMatches` có
  tham số `startPos`) — đo lại: hai bên đều `3/53`, bấm `n` ra `4/53`. Không có điều kiện nào thì
  `visible` là cả log, lúc đó "duyệt kết quả" vô nghĩa: giữ nguyên cách cũ, chỉ nhảy tới dòng đó.
- **Không đoán preset từ khoảng kéo tay.** Nhánh cũ `|to - lastTs| < 1000` biến khoảng kéo tay thành
  "N cuối": nhãn người gửi `10:59:35 → 11:00:14` thành `39.5 giây cuối` bên người nhận, và tệ hơn,
  `windowPreset` khác `null` kéo theo `retargetTimeWindow()` tự tính lại cửa sổ khi sang log khác —
  một hành vi người gửi không hề chọn. Cùng lý do với luật ngay trên: kéo tay thì không đoán.
- **Trạng thái trong tab** (ô tìm, chip loại mốc, chip chỉ-call-hỏng), **ngưỡng khoảng lặng** và **vùng
  phóng to minimap** vào `payload.u` / `.g` / `.z` của permalink, **không** vào `serializeFilter()`:
  mẫu bộ lọc là bộ điều kiện dùng lại được ở feedback khác, mấy thứ kia là "đang xem lát nào của log
  này". Ngưỡng khoảng lặng đi vào `buildGaps` nên phải đặt trước rồi `scanLog()` lại — không gọi
  `rescan()`, vì `startLens` gọi `applyPermalinkFromHash` giữa `scanLog` và `mountPanel`.

Danh sách tắt tiếng chữ ký cố ý **không** vào link: nó nằm ở `localStorage` của từng người, chở cờ
"đang xem nhóm đã tắt tiếng" sang máy khác thì cờ đó chẳng trỏ vào gì.

**CHƯA XÁC MINH:** `applyPermalinkFromHash()` chạy trong **mọi** lần `startLens()`, kể cả lần watcher
gắn lại sau khi đổi feedback, mà không chỗ nào xoá `location.hash`. Nếu router của trang admin giữ
nguyên hash khi đổi route thì bộ lọc của feedback cũ sẽ được áp lại cho feedback mới — đúng thứ mà
`detachLens()` cố ý dọn. Phải bấm thử trên trang thật mới biết router có giữ hash không.

**"Gom theo ID": lọc DANH SÁCH, không cắt CHUỖI.** `buildCorrelations` cố ý đọc `data.entries` chứ
không đọc view — xem một `cmdId` đi qua mấy lớp mà thiếu mất vài lớp là đúng thứ làm người đọc kết luận
sai. Nhưng "không cắt chuỗi" khác "không cắt danh sách": mục này từng liệt kê MỌI ID của cả log ngay cả
khi đang bật cửa sổ thời gian, trong khi mọi mục xung quanh đều theo bộ lọc, và không có một dòng chữ
nào nói ra. Nay danh sách chỉ giữ ID còn ít nhất một dòng trong tập đang xem, badge ghi `N/tổng`, chữ
nói rõ là bấm vào vẫn mở trọn chuỗi.

**`hide()` của tab đọc data ĐẦY ĐỦ, không phải view đang lọc.** Lọc hẹp lại thì tab tự ẩn sẽ biến mất
giữa chừng. Tab có hay không là tính chất của cả log; nội dung bên trong mới chạy theo bộ lọc.

Luật đó áp cho cả **câu chữ**: "log này không có X" là khẳng định về CẢ LOG nên chỉ được đọc
`lensState.data`. Lọc còn ERROR xong tab Cấu hình từng in "Log này không có dòng cấu hình nào đọc được"
trong khi cả log có 34 khoá. Khi data có mà view rỗng thì đổi hẳn câu (`emptyBecauseOfFilter()`): nói
rõ là do bộ lọc, kèm số của cả log và một nút bỏ lọc.

**Mục "Máy & môi trường" chạy theo bộ lọc như mọi mục khác — nó là mục CUỐI CÙNG còn đọc thẳng
`lensState.data`.** Lọc vào đúng một phiên app thì "bản app" phải là bản của phiên đó. Đo trên log
production 9609 dòng: cả log có hai bản (người dùng nâng cấp giữa chừng), đọc theo cả log thì panel ghi
bản **hay gặp nhất** — tức bản CŨ — trong khi feedback được gửi từ bản mới. Lọc hết dòng request thì
mục không được im lặng biến mất: `emptyBecauseOfFilter()` nói rõ là do bộ lọc và kèm nút bỏ lọc, đúng
luật "log này không có X" ở trên. Hai phép thử khoá cả hai đầu.

**Lọc TRƯỚC rồi mới chuyển tab, không được làm ngược lại.** `switchTab()` vẽ tab ngay lập tức, còn
`renderFilterTab()` thì đọc `getFilterResult()` — tức kết quả ĐÃ tính. Vẽ trước khi lọc thì tab Lọc
hiện ra với mục "Mức độ: ERROR" nhưng "Kết quả" vẫn là số của cả log, và nó đứng nguyên như vậy cho tới
lần vẽ sau. Đo trên log production: bấm thẻ ERROR (56/9609 dòng) xong tab Lọc vẫn ghi **9609/9609**, cả
danh sách module lẫn "Gom theo ID" cũng là của cả log. Bốn chỗ từng sai: `filterByLevel`,
`filterByModule`, nhánh `data-event` và `filterFeature`. `applyFilter()` không tự vẽ lại tab nên đổi thứ
tự không tốn thêm lần vẽ nào. `setSession` vốn đã đúng (lọc xong mới `renderTab()`).
