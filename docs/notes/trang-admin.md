> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Trang admin: DOM, SPA, hai bản cùng chạy

Module: `src/05-boot.js`, `src/01-analyzer.js` (`ROW_SELECTOR`), `manifest.json`.

Đã kiểm trên DOM thật ngày 2026-09-08:

- Mỗi dòng log là `div[class*="logRow"]`, con thứ nhất là số dòng, con thứ hai là `span` chứa cả dòng
  text. Đo lại ngày **2026-09-11** trên một log production, ngay trên một dòng dài: hàng có đúng **2 ô**,
  ô thứ hai dài **633** ký tự trong khi cả hàng là **637** — chênh đúng 4 ký tự của ô số dòng. Tức
  `el.children[1]` vẫn là trọn dòng kể cả với dòng dài, không bị chia nhỏ.

  Từng viết một hàm `rowText()` nối hết các ô sau ô đầu để phòng trường hợp trang chia dòng thành
  nhiều ô, khi đi tìm nguyên nhân một dòng tìm-không-ra. Đã **bỏ** (revert) sau khi phép đo trên chứng
  minh giả thuyết đó sai: giữ lại thì chỉ là code phòng một chuyện chưa xảy ra, mà bản thân nó cũng có
  đường hỏng im lặng riêng — trang thêm một ô phụ (nút copy chẳng hạn) là chữ của ô đó bị dán thẳng
  vào `entry.raw`.
- Mức độ nằm ở class của `span` đó (`_error_`, `_warn_`, `_info_`; DEBUG không có class) — nhưng tool **parse level từ chính text**, nên đổi tên class cũng không sao.
- Toàn bộ ~4000 dòng nằm sẵn trong DOM, không virtual scroll.
- Log cuộn trong một div lồng bên trong, không phải window — `getLogScrollContainer()` tự dò.
- Trang không có CSP nên inline script chạy được.

Nếu trang bỏ `logRow` khỏi tên class thì sửa `ROW_SELECTOR` trong `src/01-analyzer.js`.

**WebAdmin là SPA React — content script chỉ chạy một lần lúc tải tài liệu.** Bấm từ danh sách sang
feedback detail không tải lại tài liệu, nên script không bao giờ chạy lại. Hai chỗ phải giữ đúng:

- `manifest.json` khớp **cả host** (`https://adminapp.momocdn.net/*`), không riêng trang detail.
  Nếu chỉ khớp `/utilities/feedback/*` mà người dùng vào trang khác trước rồi mới bấm sang feedback
  thì script chưa từng được inject lần nào.
- `startPageWatcher()` chạy **thường trú** (nhịp 1s), kể cả khi chưa gắn được: thấy bảng log thì gắn,
  bảng log biến mất thì `detachLens()`. Bản đầu dùng `waitForLogRows` poll 30 giây rồi bỏ cuộc —
  ngồi ở trang danh sách lâu hơn thế là mất luôn cơ hội gắn.

`detachLens()` phải trả bảng log về nguyên trạng (`setLogFilteringMode(false)` + gỡ `.fll-keep`)
**trước khi** bỏ `data`: SPA có thể dùng lại chính container đó cho feedback kế tiếp, còn sót class lọc
thì feedback mới chỉ hiện vài chục dòng trong khi panel báo "không có bộ lọc nào".
Bộ lọc cũng bị xoá khi rời trang — mang bộ lọc của feedback trước sang feedback sau là cùng một loại lỗi.
Riêng danh sách tắt tiếng thì giữ, vì đó là mục đích của nó.

**Trang admin tự gỡ node của tool khi nhận Escape.** Đã đo được: nhấn `Esc` lần đầu thì chính trang gọi
`removeChild` bỏ `#fll-root` khỏi `body` (không phải code trong đây — bẫy `Element.prototype.remove` không bắt được gì).
Vì vậy listener bàn phím gắn ở **capture phase trên `window`** và `stopPropagation()` những phím tool xử lý,
để trang không bao giờ nhìn thấy `Esc` lúc panel đang mở. Ngoài ra `rowCountWatcher` mỗi 2s có kiểm
`root.isConnected` và gắn lại nếu bị gỡ. Bỏ một trong hai chỗ đó là lỗi quay lại.

**Container có 4087 con nhưng chỉ 4085 dòng log** (2 div đệm). `rowCountWatcher` so số con để biết
người dùng đã đổi tab log chưa; nếu lấy giá trị khởi tạo từ một nguồn khác (`entries.length`) thì
nhịp đầu tiên tưởng log vừa đổi, rescan oan và xoá sạch trạng thái lọc trong khi DOM vẫn đang bị lọc.
Cả hai chỗ phải gọi chung `countLogRows()`.

**Còn một mốc dọn thứ hai đi qua DOM, không qua `window`.** Nếu có hai instance cùng sống thì có hai
`#fll-root`, và lưới an toàn `root.isConnected` của bên cũ sẽ dựng lại root của nó mỗi 2 giây. Nên
instance mới ghi tên mình vào `data-fll-owner` trên thẻ `html`; bên cũ đọc thấy tên khác thì tự rút lui.

Mốc này ra đời từ thời còn bản bookmarklet — bookmarklet chạy ở page world, extension ở isolated
world, hai bên không thấy `window` của nhau nên `window.__feedbackLogLens` không dọn chéo được. Bản
bookmarklet đã bỏ, nhưng **chưa xác minh** được reload extension lúc tab đang mở thì thế hệ cũ nằm ở
đâu, nên vẫn giữ mốc DOM này thay vì gỡ theo suy đoán.

**Và từ khi WebAdmin nhúng thẳng `extension/lens.js` vào trang, ca hai-world đó quay lại đúng như cũ**:
bản của trang chạy ở **page world**, bản extension (người đang sửa tool vẫn load unpacked) chạy ở
**isolated world**. Đây lại là lý do sống của `data-fll-owner`, không còn là di sản của bookmarklet.

**Quyền sở hữu có XẾP HẠNG, vì "ai chạy sau thì thắng" là sai cho ca này.** Trang chở một bản CỐ ĐỊNH,
còn người đang sửa tool cần bản mới của mình ăn trước — mà thứ tự nạp thì không kiểm soát được (bundle
của SPA hoàn toàn có thể chạy sau `document_idle`). Nhãn nay là `"<hạng>:<id>"`: bản extension hạng 2,
bản nhúng trong trang hạng 1, **hạng cao luôn thắng bất kể thứ tự**. Hạng bằng nhau thì vẫn theo luật
cũ (ai claim sau thì thắng) — đó là ca reload extension, thế hệ mới phải thay được thế hệ cũ. Nhãn kiểu
cũ (chưa có hạng) đọc ra hạng 0 nên bản mới luôn giành được, không kẹt lúc nâng cấp.

Ba chỗ phải giữ đúng, sai một cái là hỏng:
- **Bản thua đứng ngoài HẲN**: `startLens()` thất bại lúc claim thì không dựng panel, không quét 4000
  dòng, và tự dừng watcher của mình. Không thì nó cứ thử gắn lại mỗi nhịp trong khi đã có chủ khác.
- **Kiểm quyền ở ĐẦU `tickPageWatcher()`**, trước nhánh "chưa gắn được". Để sau thì bản bị vượt hạng mà
  chưa gắn vào trang nào sẽ không bao giờ đi tới chỗ kiểm.
- **Đọc `chrome` qua `globalThis`**, đừng viết thẳng tên biến: trình duyệt không có nó sẽ ném
  `ReferenceError` ngay lúc nạp file, mà đây là dòng chạy đầu tiên.

Đã đo (Chrome, page world thật, bằng cách chèn thẻ `<script>` vào trang): `typeof chrome` là `object`
nhưng **`chrome.runtime` là `undefined`** → hạng tính ra đúng 1. Và mô phỏng bản hạng 2 xuất hiện giữa
chừng: bản của trang **gỡ panel của mình trong vòng một nhịp watcher và không giành lại** ở các nhịp
sau. **CHƯA XÁC MINH:** chưa chạy thật một bản extension (isolated world) song song với bản nhúng trong
trang — nửa còn lại của phép thử là `chrome.runtime.id` CÓ giá trị trong content script, cái đó mới chỉ
dựa trên tài liệu của Chrome chứ chưa đo tại chỗ.

Ba chi tiết trong cơ chế đó, sai một cái là hỏng:

- **Nhận quyền trước, dọn sau.** Dọn trước rồi mới nhận thì có một khe hở để nhịp watcher bên cũ
  tưởng root của nó bị gỡ oan và dựng lại ngay.
- **Tự dọn chính mình, không dọn qua biến global.** `window[LENS_GLOBAL_KEY]` lúc đó đã trỏ tới
  instance mới, gọi `dispose()` trên đó là giết nhầm bên đang làm chủ (đã dính đúng bug này khi test).
  Cũng vì vậy phải gỡ `lensState.el.root` chứ không phải `getElementById(ROOT_ID)`.
- **Rút lui thì đừng đụng class trên bảng log.** `.fll-filtering` / `.fll-keep` lúc ấy là của chủ mới;
  dọn đi là xoá luôn bộ lọc người ta vừa áp. Đó là lý do `disposeSelf()` có tham số `shouldRestorePage`.

Mở bằng permalink thì **luôn bung panel**, kể cả bản extension (vốn mặc định thu gọn):
người nhận link mà chỉ thấy một cái pill trong khi bảng log đã bị lọc sẽ tưởng link không có tác dụng.
