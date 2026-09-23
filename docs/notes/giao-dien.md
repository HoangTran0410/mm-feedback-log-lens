> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Quy tắc giao diện

Module: `src/02f-theme.js` (CSS), `src/04-tabs.js`, `src/03f-minimap.js`, `src/03h-aim.js`, `src/03i-sections.js`, `src/03j-tooltip.js`, `src/03k-xray.js`, `src/04-sheet.js`.

**Badge của mục nằm NGOÀI khoá nhớ trạng thái.** `collapsifySections()` lấy `data-sec` làm khoá; nếu
lấy `textContent` thì badge lọt vào khoá, mà badge đổi theo từng log — mở một mục ở log này, sang log
khác lại thấy đóng. Mọi tiêu đề mục phải đi qua `secTitle(title, badge, tone, tip)`.

**Chữ hướng dẫn trên giao diện: một câu.** Giải thích dài để trong chú giải của chính phần tử nó nói
về. Panel chỉ rộng 480px, mỗi câu thừa đẩy nội dung thật xuống dưới màn.

**Thêm thứ dùng chung cho MỌI mục thì làm bằng một lượt quét sau khi vẽ, đừng sửa từng renderer.**
Đã trả giá đúng ba lần và cả ba lần cách này đều thắng: mục đóng/mở được (`collapsifySections`), ô
tìm nhanh trong từng mục (`addSectionSearch`), và cắt bớt hàng thừa của mục dài (`capSectionRows`). Đối chứng: mỗi ô tìm kiểu cũ (`#fll-q`, `#fll-httpq`,
`#fll-modq`, `#fll-tlq`) phải sửa ở **hai file** — một trường `tabUiState`, một nhánh trong
`handleLensInput`, một thẻ `<input>`, một id container. Nhân lên ~20 mục là ~80 chỗ sửa, và mỗi mục
thêm sau này lại phải nhớ làm theo.

Hai cái bẫy của cách này, đều đã gặp: (1) hàng của một mục **không phải lúc nào cũng là con trực tiếp**
của thân mục — nhiều danh sách bọc trong đúng một thẻ (`.fll-rank`, `.fll-lvkey`), đếm con trực tiếp ra
1 nên ô tìm không bao giờ được chèn; (2) mục nào **đã có ô tìm riêng** (tìm trên toàn bộ dữ liệu, không
chỉ trang đang hiện) thì phải bỏ qua, đừng chèn chồng.

**Cắt bớt hàng phải làm SAU khi vẽ, không cắt trong renderer.** Cắt trong renderer thì tổng bị mất
luôn: `extractDurations` từng cắt còn 80 hàng **trước khi trả về**, nên badge của mục ghi "80" trong
khi log có 160 con số — mà chữ ngay dưới lại ghi "**Mọi** con số thời lượng". Nay renderer trả về đủ,
`capSectionRows` giấu phần thừa (`SECTION_MAX_ROWS = 12`) và thêm nút "Hiện thêm". Nhờ vậy badge là
tổng thật, và ô tìm nhanh vẫn chạm tới được phần bị giấu (chúng nằm trong DOM, chỉ đang `hidden`) —
gõ đúng tên một hàng bị cắt vẫn ra kết quả. Mục **tự quản lý phân trang** (danh sách nhóm lỗi, danh
sách mốc) thì bỏ qua, đừng cắt chồng lên phân trang của nó. Đo trong Chrome trên trang demo: bung
476 hàng bị cắt mất **2.9ms**.

**Chú giải dùng `data-tip`, KHÔNG dùng `title`.** Độ trễ trước khi hiện `title=""` do hệ điều hành
quyết định — không CSS hay JS nào đổi được. Panel này có tới 120 chỗ mang chú giải, nên lướt chuột qua
là tooltip của trình duyệt nhảy liên tục và che mất giao diện phía sau. `src/03j-tooltip.js` tự vẽ:
chờ 600ms, rộng tối đa 300px, đặt lệch xuống dưới - sang phải con trỏ (hướng người dùng vừa rời khỏi),
lật lên trên khi sát đáy màn. Có một phép thử quét HTML của cả năm tab và bắt lỗi nếu còn sót `title=`.

Panel từng bị rối vì mấy thói quen dưới đây, sửa rồi thì giữ:

- **Mỗi lúc chỉ một thứ màu accent.** Thanh bộ lọc là thứ duy nhất được tô hồng, vì nó là cảnh báo
  "dữ liệu đang bị cắt". Khối lấy nét và mọi card khác dùng nền trung tính. Ba khối hồng chồng nhau
  thì accent không còn nghĩa gì.
- **Không nói lại điều thanh bộ lọc đã nói.** Từng có băng "Mọi số dưới đây tính trên N dòng" ngay
  dưới thanh đã ghi "hiện N/4085" — bỏ, vì mỗi stat card đã tự hiện `scope/tổng`.
- **Tiêu đề mục dính lại khi cuộn (`position:sticky`).** Tab Lọc có 8 mục, tab Diễn biến vẽ 80 mốc một
  lô — cuộn một lát là không còn biết đang đọc mục nào. Ba điều kiện để sticky không vỡ, đều nằm trong
  `.fll-sec`: nền phải **đục và tràn hết chiều rộng** (kéo bằng `margin` ngang âm 16px đúng bằng padding
  của `.fll-body` rồi `padding` bù lại), nếu không thì nội dung trôi qua ngay dưới chữ; `top` phải là **số
  âm đúng bằng `padding-top` của `.fll-body`** (`calc(var(--pad-y) * -1)`); và `z-index:3` đủ đè lên nội
  dung nhưng vẫn nằm dưới `.fll-sheet` (`z-index:8`) nên tấm trượt không bị đâm xuyên.

  Chỗ `top` là chỗ dễ đoán sai nhất, nên đo thẳng trong Chrome trên một trang test dùng đúng bộ CSS này:

  | `top` | Hở giữa tiêu đề đã dính và mép trên `.fll-body` | Bị `overflow` cắt? |
  |---|---|---|
  | `0` | **13.9px** — đúng bằng `padding-top:14px`, nội dung vẫn trôi qua bên trên | không |
  | `calc(var(--pad-y) * -1)` | **0px** | **không** |

  Tức offset của sticky tính từ **content box**, không phải padding box. Số âm cũng không bị cắt vì nó chỉ
  nhô đúng tới mép padding box — chính là chỗ `overflow` bắt đầu clip. Hai số này lấy chung từ `--pad-y`
  / `--pad-x` nên đổi padding của `.fll-body` là tiêu đề tự theo, không phải sửa hai nơi.
- **Từng không kẻ đường ngang, nay có** — vì lý do cũ đã hết hiệu lực. Nguyên tắc cũ là "tab Lọc có 8 mục,
  8 vạch kẻ biến nó thành súp vạch", đúng khi tiêu đề trong suốt và vạch trôi nổi giữa nội dung. Nay vạch
  gắn liền dải nền của chính tiêu đề nên nó đọc ra là *mép dưới của một dải*, không phải một vạch riêng.
  Dấu đầu mục vẫn là thanh dọc ngắn màu accent.
- **Tương phản chữ tiêu đề.** Từng là `#7f7793`, chỉ đạt **4.31:1** trên nền panel (dưới ngưỡng WCAG AA
  4.5:1) ở cỡ 10px in hoa nên đọc được mà không nhảy ra được. Nay `#d5cfe2` ở 11px, đạt **10.53:1** ngay
  cả trên chỗ đậm nhất của dải nền.
- **Hướng dẫn dài để trong `title`, không để giữa form.** Cách dùng minimap nằm ở tooltip của minimap,
  trong form chỉ còn một dòng ngắn.
- **Chip hết dòng khớp thì làm mờ (`.fll-chip.dim`), không xoá.** Vẫn bấm được để nới rộng.
- **Đọc xuyên qua panel: KHÔNG đặt `opacity` lên chính `.fll-panel`.** Panel rộng 480px đè lên đuôi của
  những dòng log dài, nên trong lúc chuột ở trên bảng log thì nó mờ đi (`.fll-xray`). Nhưng `opacity`
  gộp cả cây con thành MỘT lớp — con không bao giờ sáng hơn cha, mà minimap lại đúng là thứ cần nhìn rõ
  lúc đó. Cách làm: nền panel chuyển sang màu **có alpha** (`background:rgba(...)`, bỏ luôn bóng mờ 70px
  vì vùng tối quanh panel cũng che chữ), rồi mờ **từng đứa con** và chừa `.fll-map` cùng `.fll-maplbl`
  ra. Có phép thử đọc thẳng `PANEL_CSS` để bắt ai đó gom lại thành `opacity` trên panel.
- **Mốc bật xuyên thấu là "chuột đang trên bảng log", không phải "chuột rời khỏi panel".** Chuột nằm
  ngoài panel gần như suốt thời gian, lấy mốc đó thì mờ là trạng thái mặc định và panel nhấp nháy mỗi
  lần chuột đi ngang.
- **Rê chuột trên bảng log chỉ vị trí dòng đó lên minimap.** Dùng lại `updateMinimapCursor()` sẵn có,
  không vẽ mũi tên SVG: `.fll-panel` có `overflow:hidden` nên đường kẻ từ trang vào panel bị cắt ngay
  mép, muốn vẽ thật thì phải bê cả lớp `.fll-aim` ra ngoài `#fll-root`. Mà mũi tên trong panel có giá
  trị vì một hàng đại diện cho NHIỀU dòng (nhóm lỗi 22 dòng → 22 vạch); một dòng log trên trang chỉ ứng
  với đúng một điểm, nên cái vạch đã nói đủ.
  Dòng không có giờ riêng thì lấy `windowTs` (giờ thừa hưởng của dòng trên nó) — không thì rê vào giữa
  một stack trace là vạch tắt ngóm. Tra `phần tử → entry` bằng `WeakMap` dựng lại mỗi lần quét.

  Đo trên trang demo (1431 dòng, Chrome, có ép tính lại style+layout ngay trong phép đo): bật lớp xuyên
  thấu **1.69ms** (max 2.90), tắt **1.67ms**; quét chuột qua 300 dòng hết **28.6ms** — tức **0.095ms
  mỗi dòng**, và **0.097ms** khi KHÔNG bật xuyên thấu, tức phần xuyên thấu không thêm chi phí cho mỗi
  dòng. **CHƯA XÁC MINH** trên trang admin thật (10k dòng): chi phí duy nhất chưa đo được là raster lại
  dải log nằm dưới panel khi panel hết đục.

  *Bẫy khi đo:* tab chạy nền thì **transition không chạy**, `getComputedStyle` trả về giá trị ĐẦU của
  thuộc tính đang chuyển — đo ra "CSS không ăn" trong khi rule vẫn đúng. Tắt `transition` rồi mới đọc.
- **"Có khoảng đang chọn trên minimap" phải hỏi `getVisibleTimeRange()`, đừng hỏi `timeFrom/timeTo`.**
  Lọc theo **phiên app** cũng thu khoảng đang xem về đúng phiên đó (hàm trên cắt theo `startTs/endTs`
  của phiên) mà không đụng tới hai trường kia. Hậu quả của việc hỏi nhầm: minimap vẫn tô mờ hai bên
  đúng phiên nhưng **không hiện nút "phóng to"**, nên cách duy nhất để phóng vào một phiên là tự kéo
  tay lại đúng khoảng mà chính tool vừa tô sẵn. Phần tô và cái nút phải trả lời cùng một câu hỏi:
  `hasSelectedTimeRange()`.
- **Hàng ứng với NHIỀU dòng log thì dùng `data-lines`, đừng dùng `data-jump`.** `data-jump` nhảy tới
  một dòng và thanh dưới không có gì để duyệt. Hàng "Khoảng lặng" là ca kinh điển: nó có hai dòng
  (dòng dừng lại và dòng mở lại), chữ trên hàng là của dòng ĐẦU mà cú bấm lại nhảy tới dòng CUỐI, và
  đầu kia không có đường nào mở ra. Nay nó đưa cả hai vào thanh duyệt (`data-lines` + `data-label`):
  bấm là tới dòng dừng lại, bấm `n` là sang dòng mở lại.
- **Hàng trong "Máy & môi trường" trỏ tới dòng bằng CHỈ SỐ, đừng nhét cả danh sách dòng vào thuộc
  tính.** `data-env="<thứ tự trường>:<thứ tự giá trị>"` (và `data-envapp` cho miniapp) tra ngược vào
  `view.environment.watched`, vì một giá trị có thể ứng với hàng nghìn dòng — viết hết ra HTML là mỗi
  hàng nặng cả chục KB. Chỉ số dòng được gom sẵn lúc quét (`envBump` nhớ luôn `entry.domIndex`) chứ
  không quét lại lúc rê chuột: rê chuột bắn liên tục, mà quét lại là đi qua cả vạn dòng mỗi lần. Đo
  trên log demo: rê vào "Asia/Bangkok" ra **35 vạch** nằm đúng nửa sau timeline, bấm vào ra
  `1/35 · Múi giờ: Asia/Bangkok` trong thanh duyệt.
- **Thử mũi tên bằng sự kiện giả thì phải cuộn hàng vào TRONG panel và đổi phần tử đang trỏ trước.**
  `drawAim()` cố ý không vẽ khi hàng nằm ngoài panel hoặc bị minimap che, còn `handleLensHover()` bỏ
  qua khi rê lại đúng phần tử cũ (`hit === lensState.aimEl`). Bắn `mouseover` hai lần vào cùng một
  hàng, hoặc vào hàng đang nằm dưới đáy panel, sẽ ra "aim không bật" — đã mất công đi tìm bug không
  tồn tại đúng một lần vì chuyện này.
- **`data-aim` = "trỏ tới dòng này, nhưng bấm vào thì làm việc khác".** Nó từng tồn tại chỉ để phục vụ
  hàng khoảng lặng (hồi đó bấm vào chỉ tới được một đầu), rồi bị bỏ khi hàng đó chuyển sang
  `data-lines`. Nay nó quay lại với nghĩa khác hẳn: **chip phiên app** bấm vào là LỌC, nhưng rê chuột
  vẫn phải chỉ ra được chỗ phiên đó bắt đầu trên minimap. Vì vậy `data-aim` nằm trong `AIM_SELECTOR`
  nhưng **không** nằm trong danh sách của `handleLensClick` — thêm vào đó là cú bấm biến thành lệnh
  nhảy dòng và mất luôn bộ lọc.
- **Vùng phóng to phải tự lùi khi khoảng đang chọn rơi ra ngoài nó.** Phóng vào phiên 1 rồi bấm sang
  phiên 2: minimap vẫn vẽ khung cũ nên phần tô nằm ngoài khung và biến mất sạch — người dùng thấy
  "chọn phiên 2 mà chẳng có gì được chọn", không có dấu hiệu nào nói rằng phải lùi phóng to ra mới
  thấy. `releaseZoomOutsideRange()` lùi từng nấc theo đúng ngăn xếp phóng to (nấc ngoài mà đã thấy
  được khoảng mới thì dừng ngay ở đó). Điều kiện là **không giao nhau**, cố ý KHÔNG phải "không chứa
  trọn": chứa trọn thì bỏ hết bộ lọc (khoảng = cả log) cũng làm bung sạch phóng to, tức là bộ lọc lại
  điều khiển cái nhìn — đúng thứ mà hai trạng thái này cố ý tách ra. Hàm này đặt TRƯỚC mọi guard DOM
  trong `updateMinimapRange()`: nó sửa trạng thái chứ không phải phần vẽ.
- **Nút "phóng to" không được đổi chiều cao dòng nhãn minimap.** Nó hiện/ẩn theo việc có khoảng đang
  chọn hay không; đo trong Chrome: dòng nhãn cao **15.22px** khi không có nút, **18.50px** khi có, tức
  mỗi lần bấm là cả phần dưới panel bị đẩy rồi tụt 3.28px. Nay nút cao cố định 18.5px (không suy ra từ
  `line-height` thừa hưởng) và `.fll-maplbl` có `min-height` đúng bằng đó — đo lại sau khi sửa: 18.31
  so với 18.32px. Đổi cỡ chữ cả bộ thì đo lại hai số này.
- **Bốn ô tìm, bốn timer riêng, hai mức chờ khác nhau.** `#fll-re` (lọc nội dung) chờ 180ms vì nó kéo
  theo cả lượt quét 4085 dòng; `#fll-q`, `#fll-modq` và `#fll-httpq` chờ 120ms vì chỉ vẽ lại một mảnh
  (`#fll-httpq` quét cả payload của mọi request, vẫn chỉ thay `#fll-http-list`).
  Dùng chung một biến timer là sai: gõ ô này sẽ huỷ mất cập nhật đang chờ của ô kia.
  Timer phải được dọn trong `disposeSelf` và `detachLens`, không thì nó bắn lên panel đã bị gỡ.
- **Tấm trượt payload bắt đầu ngay dưới minimap, không phủ lên nó.** `.fll-sheet` từng đặt cứng
  `top:52px` (dưới header) nên nó che luôn minimap — mà lúc đọc payload lại chính là lúc cần biết
  "dòng này nằm chỗ nào trong log" nhất. Nay `openSheet()` đo `lensState.el.body.offsetTop` rồi gán,
  vì phần trên panel không cố định chiều cao: thanh bộ lọc lúc hiện lúc ẩn. `refreshFilterBar()` gọi
  lại phép đo đó **sau khi** đã đổ nội dung vào thanh — đo lúc thanh còn rỗng thì ra chiều cao sai.
- **Lớp mũi tên (`.fll-aim`) phải nằm TRÊN tấm trượt.** Đường kẻ đi *từ trong* tấm trượt (`z-index:8`)
  *ra tới* minimap nằm ngoài nó, nên lớp SVG để `z-index:9` và `pointer-events:none`. SVG không đặt
  `viewBox`: không có viewBox thì một đơn vị SVG = một px CSS, nên toạ độ lấy từ
  `getBoundingClientRect()` dùng thẳng được, khỏi quy đổi.
  Mũi tên vẽ **bên trong** mép dưới minimap chứ không thò xuống dưới: bản đầu để nó chạm mép dưới rồi
  thò xuống 8px, đúng chỗ dòng nhãn giờ cao ~14px — thấy khi chụp màn hình.
- **Thanh tab phải vừa bề ngang mặc định — đo lại mỗi lần đổi cỡ chữ.** Hồi còn bảy tab, đo trên panel
  480px: `gap:3px` + padding ngang 7px cần **507px** trong khi chỗ chỉ có **478px** — tab cuối bị cắt
  mất chữ mà không có dấu hiệu gì là còn cuộn được; `gap:2px` + padding 5px lại còn **473px**. Nay còn
  năm tab và cỡ chữ đã tăng 1.12×: đo lại trong Chrome ra đúng **478/478**, vẫn vừa khít. Vẫn giữ
  `overflow-x:auto` cho trường hợp người dùng kéo panel hẹp hơn.
- **Cỡ chữ trong `PANEL_CSS` là px cứng ở ~70 chỗ, muốn đổi thì nhân đều cả bộ.** Lần gần nhất nhân
  1.12× và làm tròn về 0.5px (13px → 14.5px, 10.5px → 12px, 21px → 23.5px) để giữ nguyên tỉ lệ thiết
  kế. `line-height` đều không đơn vị nên tự theo; chỉ hai chỗ có hộp cố định phải sửa tay là
  `.fll-ev-ic` (vòng tròn quanh biểu tượng) và thanh tab.
- **Badge phải nằm NGOÀI khoá nhớ trạng thái.** `collapsifySections()` lấy `data-sec` làm khoá, không
  lấy `textContent` — trong `textContent` có cả badge (`"Phiên app9 phiên"`), mà badge đổi theo từng
  log, lấy nó vào khoá thì mở một mục ở log này, sang log khác lại thấy đóng. Mọi tiêu đề mục đi qua
  `secTitle(title, badge, tone)`, không viết tay `<div class="fll-sec">` nữa.
- **`hide()` của tab phải đọc data ĐẦY ĐỦ, không phải view đang lọc.** Lọc xuống còn 3 dòng thì trong
  tập đó không còn dòng cấu hình nào, và tab Cấu hình **biến mất giữa chừng** — thấy khi chụp màn hình.
  Tab có hay không là tính chất của cả log; nội dung bên trong mới chạy theo bộ lọc.
- **Lề trên của mục chuyển từ `.fll-sec` sang khối bao ngoài.** `collapsifySections()` bọc mỗi mục vào
  một `.fll-secw` sau khi vẽ, nên `.fll-sec` luôn là con đầu tiên của khối — rule
  `.fll-sec:first-child{margin-top:0}` sẽ ăn mất lề của **mọi** mục. Lề 22px nay nằm ở `.fll-secw`.
- **Tô màu JSON: quét token trước, escape từng mảnh sau.** Escape cả chuỗi rồi mới tô sẽ ăn luôn thẻ
  `<i>`; tô trước escape sau thì thẻ biến thành chữ hiển thị. Xem `highlightJson()` trong `src/04-sheet.js`.
- **Đổi bộ lọc thì vẽ lại cả tab, đừng vá từng phần tử.** Ô "Tìm trong nội dung" từng chỉ cập nhật
  thanh bộ lọc và `#fll-count` để khỏi mất con trỏ — hậu quả là chip đếm, danh sách Gom theo ID và
  nút Lưu mẫu đều đứng ở trạng thái cũ, người dùng thấy "1 bộ lọc đang bật" mà phần Mẫu vẫn bảo
  chưa có điều kiện nào. Dùng `renderTabPreservingFocus()`: vẽ lại hết rồi trả lại tiêu điểm,
  vị trí con trỏ và vị trí cuộn. Giá trị người dùng đang gõ dở phải nằm trong `tabUiState`
  (`templateName`, `issueQuery`, `moduleQuery`) chứ không phải chỉ trong DOM, nếu không vẽ lại là bay.

**Thanh bộ lọc và minimap nằm TRÊN thanh tab, không phải dưới.** Thứ tự khung panel (`mountPanel`): tiêu đề →
`.fll-bar` (bộ lọc đang bật) → `.fll-mapdays` + `.fll-map` + `.fll-maplbl` → `.fll-tabs` → `.fll-body`. Lý do:
bộ lọc và minimap là TRẠNG THÁI của cả log ("đang nhìn lát nào"), tab chỉ đổi cách nhìn lát đó — trạng thái
đứng trên, tab dính sát thân mà nó điều khiển; thanh bộ lọc (thứ duy nhất mang accent) lên sát đầu thì cảnh báo
"dữ liệu đang bị cắt" nổi hơn. Đánh đổi: bật bộ lọc lần đầu / xoá hết thì thanh tab dịch xuống/lên thay vì
minimap dịch — hiếm. `.fll-bar` có `margin-bottom:4px` + minimap `margin-top:10px` = **14px** (đo): từng dính
sát nhau, người dùng chỉ ra. Tấm trượt payload vẫn đo `body.offsetTop` nên tự nằm dưới tab, không phủ minimap.

**Header: phụ đề luôn MỘT dòng, chip giờ build nằm trên dòng tiêu đề.** Bản đầu đặt chip giờ build ở hàng nút
bên phải: nó giành bề ngang của phụ đề, phụ đề xuống hai dòng và chấm báo đè lên chữ (người dùng chụp màn
báo lại trên log 22/09 → 23/09). Nay: chip nằm ngay sau chữ "Feedback Log Lens" (dòng đó còn thừa chỗ);
phụ đề `nowrap` + `ellipsis`, khối chữ có `min-width:0` để co được trong flex; log nhiều ngày thì phụ đề
bỏ năm và "(N ngày)" (thước ngày trên minimap đã nói), bản đầy đủ nằm trong `data-tip` của phụ đề. Đo trên
trang demo, panel 480px: ở 12.5px / gap 10px phụ đề cần 356px mà chỉ có 341px; ở 12px / gap 8px cần 344px,
có 344px, header cao 69px. Log thật có số dòng 4 chữ số và "N lần xuống nền" thì phần đuôi có thể vẫn bị
cắt bằng "…" — chú giải còn đủ. Bộ kéo panel bỏ qua cả `.fll-ver` (không thì nhấn chip là bắt đầu kéo).
