> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Khối "Kết luận" và thư viện phép kiểm

Module: `src/02n-checks.js`, `renderChecksBlock()` trong `src/04-tabs.js`, mục `### Kết luận` của ticket (`src/02j-summary.js`).
Spec: `docs/superpowers/specs/2026-09-16-ket-luan-truoc-design.md`.

**Khối "Kết luận" đứng đầu Tổng quan: kết luận trước, bằng chứng sau.** Sinh ra từ feedback thật
`autoId=5963565` ("không thể sử dụng ứng dụng", home không render feature nào): tool chỉ cho manh mối
(`AppFeatureUpdater timeout ×12`, `abTesting 40000 ×25`) còn root cause — **`m.mservice.io` 0/102 request
có phản hồi (131 timeout) và `miniapp-version.momocdn.net` fail 11/12 lần, trong khi `auth.momo.vn` /
`api.momo.vn` / MQTT trả lời trong <1s, ở cả 11 lần mở app suốt 12 ngày** — phải tự viết JS gom theo host
mới thấy. API widget CNS, themes và features của home đều nằm trên hai host chết đó (cái nào quyết định feature
grid thì CHƯA XÁC MINH). Bốn lý do tool không tự thấy, đều đo được: nó đếm
chứ không so sánh; xếp theo số lần thì nhiễu đứng đầu (`AUTHEN AppVarz` 2640 lần, có ở mọi phiên, còn
`get cornerstone server failed` xuất hiện 1 lần); nó không biết điểm mù của mình (bản app đó không ghi
`ResponsePayload` cho call thành công mà tool báo `84/103 HTTP bất thường` toàn "no res"); và 12 mục ngang
hàng không có điểm bắt đầu. Spec: `docs/superpowers/specs/2026-09-16-ket-luan-truoc-design.md`.

- **`src/02n-checks.js` là thư viện phép kiểm**: mỗi phép kiểm là hàm thuần `(data, phiên) → {status:
  fail|ok|unknown, text, lines, rank} | null`, chạy một lần trong `attachInsights` → `data.checks`. `null` =
  không áp dụng (im); `unknown` = muốn nói mà log không đủ dữ liệu (điểm mù) — hai thứ khác nhau. Phiên
  gửi feedback = phiên cuối. **Luật thêm phép kiểm: chỉ thêm khi đã tìm ra một bug thật bằng đúng đường
  đó**, kèm số đo trên chính log đó trong comment. Không viết "phòng khi". Mỗi lần đi tìm bug bằng tay mà
  thành công thì đường đó thành một phép kiểm — tool sâu dần thay vì rộng dần.
- **Câu chữ CHỈ QUAN SÁT**, cùng luật với ticket: "m.mservice.io 0/6 có phản hồi" là quan sát, "DNS bị
  chặn" là suy đoán. Có phép thử quét chữ "nguyên nhân". Mỗi dòng ✗ kết thúc bằng bằng chứng (số, host,
  mốc giờ, `[N dòng]` = `data-lines` vào thanh duyệt), không kết thúc bằng lời khuyên cho user — QC và dev
  mở tool để tìm root cause, không để trả lời user.
- **`hostStats` đếm cả timeout ghi ở module khác**: `NotificationRepository`, `home: fetchXbanner`,
  `AppFeatureUpdater` tự ghi `Request timeout has expired [url=…]` cho request của mình mà không có dòng
  `RequestPayload` nào — trên log trên 113 dòng như vậy so với 18 dòng ở `[Module: HTTP]`. Host "chết" =
  0 phản hồi tốt và ≥ 2 timeout; host "sống" = có phản hồi tốt, HOẶC (trên log không ghi response thành
  công) ≥ 3 request mà không timeout nào — thiếu vế sau thì trên log đó host nào cũng "0 phản hồi".
- **Tự nhận điểm mù trước khi đếm** (`computeHttpStats`, tính trên CẢ LOG trong `analyzeLog`, truyền
  xuống `deriveStats` cả khi đang lọc): ≥ 20 request mà 0 response thành công → "không thấy response"
  không còn là bất thường (`isBadHttpCall(call, httpStats)`), hàng HTTP hiện `no res` mờ thay vì màu chờ,
  và khối kết luận có dòng `?` nói ra. Ngược lại, response `--error:` (timeout của ktor, không có status
  lẫn errorCode) nay là bất thường và hàng HTTP ghi `timeout` — bản cũ ghi `?` và không đếm.
- **"Lỗi nổi bật" và tab Vấn đề xếp theo ĐỘ HIẾM** (`rankGroupsByRarity`): có trong phiên gửi feedback →
  có ở ít phiên (log một phiên thì bỏ tiêu chí này) → gần lúc gửi → nhiều lần. Nhóm có ở mọi phiên không
  bị xoá, chỉ tụt xuống và mang nhãn mờ "có ở N/N phiên". Trả về mảng MỚI cùng object nên
  `data-group="indexOf"` vẫn đúng.
- **Khối luôn đọc `lensState.data`**, không đổi theo bộ lọc (đang lọc thì có dòng chữ mờ nói ra). Đã dính:
  phép thử cũ đòi "5.13.1" biến mất khỏi cả tab khi lọc vào bản mới — nay dòng ✗ "Đổi giữa log: Bản app
  5.13.1 → 5.15.0" cố ý còn.
- **`formatClock(ts, data)` — tham số thứ hai có lý do**: `runChecks` chạy trong `attachInsights`, TRƯỚC
  khi `scanLog` gán `lensState.data`, nên đọc cờ `multiDay` qua biến toàn cục là đọc cờ của log cũ. Đã
  dính: dòng ✗ trên log hai ngày in `07:35:24` không có ngày. Có phép thử.
- **Tổng quan không còn câu hướng dẫn nào** (`.fll-hint` = 0, có phép thử): hướng dẫn của mục nằm trong
  `data-tip` của tiêu đề (`secTitle(title, badge, tone, tip)`). Hai chỗ từng dùng `.fll-hint` làm *tiêu đề
  phụ* (danh sách giá trị đổi, miniapp đổi bản) đổi sang `.fll-subh` — đó là thông tin, không phải hướng
  dẫn. Băng "log bị nối đôi" vẫn giữ trên thẻ thống kê vì nó mang nút "bỏ khối lặp"; ghi chú "timestamp
  lùi" thì thành dòng `?`.
- **Ticket có mục `### Kết luận`** ngay sau phần môi trường: chỉ ✗ và ?, không ✓ (✓ là để loại trừ trên
  panel). Phép thử cũ tìm dòng đầu chứa "cinema" trong ticket phải đổi sang tìm dòng có `×` — mục Kết luận
  đứng trước cũng nhắc tới app đó.
- Chi phí (node, log ghép 10 470 dòng / 18 phiên / 12 ngày): `runChecks` **7.4ms** (host-reach chạy
  `hostStats` thêm một lần cho mỗi phiên khác), `rankGroupsByRarity` **0.24ms** trên 54 nhóm. **CHƯA ĐO
  trên trang admin thật** — cần reload extension.
- Ngưỡng `auth-refresh` (không thấy `setTokenAvailable` trong phiên) **CHƯA XÁC MINH** trên diện rộng: mới
  một log, refresh xong sau 0.5s.

- **Dòng đầu khối là NÚT, và không dùng chữ "phiên" trần.** Người mới không biết "phiên" là gì, nên dòng đầu
  ghi "Lần mở app cuối — lúc user gửi feedback · …" (tooltip mới giải thích một phiên = một lần mở app). Cả
  dòng mang `data-act="focusSession"` + `data-aim="firstIndex"` như chip phiên: rê chuột thì mũi tên chỉ lên
  chỗ lần mở app bắt đầu trên minimap, bấm thì `focusSession()` (05-boot) lọc theo lần đó VÀ phóng minimap
  vào đúng khoảng (`getVisibleTimeRange()` đã cắt về startTs/endTs của phiên). Bấm lại không chồng nấc phóng
  to: cùng khoảng thì giữ nấc đang đứng. `renderMinimap()` chỉ gọi khi có `lensState.el.map` — harness test
  không có minimap. Đo trên demo: bấm → thanh bộ lọc "Phiên 3 · 221/1745", minimap về 07:35:00 → 07:35:34,
  log cuộn tới dòng mở app, thanh dưới 1/221.
- Phần chip cửa sổ + nút Copy ticket từng là khối `.fll-focus` riêng ngay dưới khối kết luận — hai khối nền
  giống nhau chồng lên nhau đọc ra là thừa (người dùng chỉ ra), nay là `.fll-verdict-act` bên trong khối.
- **Mọi dòng ✗ phải bấm được tới dòng log — và hai phép kiểm từng không.** Người dùng bắt trên log production:
  "1 lỗi miniapp tự báo" và "Đổi giữa log" hiện "1 dòng" mà bấm không đi đâu. `checkLinesOf` gom `row.lines`
  trong khi hàng của 02m/02i gọi là `indices` → `[undefined]` (length 1, `join` ra rỗng). Nay gom
  `lines || indices` và lọc chỉ giữ số nguyên. Cùng lúc **"Bản app 5.15.0 → 5.13.1" ngược chiều**: danh sách
  của 02i xếp theo số lần, mũi tên "→" phải theo thời gian → xếp lại theo dòng gặp đầu (`indices[0]`).
- **Bấm dòng = tới dòng log; link "mục ›" = mở mục nói kỹ hơn.** Kết quả phép kiểm có thể mang
  `section: "<tab>:<tên mục>"` (host-reach / pending-at-shot / no-success-response → `iss:Call HTTP`,
  miniapp-error → `iss:Lỗi miniapp báo về`, app-changed → `sum:Máy & môi trường`); renderer vẽ `<a
  data-act="gotoSection">` TRONG dòng nên `closest('[data-act]')` bắt nó trước `data-lines` của dòng. Action
  `gotoSection` đổi tab, `revealElement` mục (mặc định thu lại) rồi `scrollIntoView` — cùng cách với
  `gotoHttp`. Đo trên demo: bấm "mục ›" của host-reach → tab Vấn đề, mục Call HTTP mở, nằm sát mép trên thân.
- **Khối có nhãn "Kết luận"** (cùng kiểu `.fll-detail-h` với "Chi tiết"), tooltip giải nghĩa ✗ ? ✓ — trước đó
  khối không có tên, người mới không biết đang nhìn cái gì (người dùng chỉ ra).
- **`cns-portal` (từng tên `home-layout`) chỉ nói API có phản hồi hay không — KHÔNG nói "home không có layout".**
  Bản đầu viết đúng câu đó, suy từ tên module trong log (`[Method: CORNERSTONE] get cornerstone server failed`).
  Người dùng đọc code app và bác bỏ: `cornerstone-portal-api/v1/home` (`CornerstoneRepository.initPortal`) chỉ
  nuôi khối widget CNS trên home (`CornerStoneViewModel.blocks`), feature grid đi đường `HomeBodyViewModel`;
  và `GetCornerstoneUseCase.initPortal` là cache-first — có cache thì hiện cache, gọi API làm mới ở nền. Log
  không ghi có cache hay không, nên câu chữ chỉ còn: API này timeout/không phản hồi lúc nào, user gửi feedback
  lúc request còn treo hay không. Bài học đúng luật đầu CLAUDE.md: tên module trong log không phải bằng chứng
  về hành vi của app — muốn nói "X không hiện" thì phải đọc code app hoặc có dòng log nói thẳng.
- **Không phép kiểm nào được đặc cách một API.** `cns-portal` (trước nữa là `home-layout`) đã bỏ hẳn: 6 API
  cùng timeout mà chỉ một cái được nêu tên là tuỳ tiện, và lý do nêu tên (tưởng là layout home) đã đổ. Thay
  bằng hai thứ chung: (1) `host-reach` mang `detail` = danh sách đường dẫn timeout trên host chết
  (`hostStats` gom `paths`, `checkListPaths` in tối đa 4 + "+N", bỏ dấu "/" đầu cho gọn); (2) phép kiểm
  **`pending-at-shot`**: lúc user CHỤP MÀN, request nào đang chờ chưa có phản hồi, sau đó ra sao — áp cho mọi
  API. Mốc chụp màn là event `feature_app_platform … action=user_screenshot` (`checkShotTs`); không có event
  thì phép kiểm trả null (không biết user chụp lúc nào ≠ "không treo"). *Bug đã dính:* mệnh đề "khi request
  còn treo" của bản cũ so với `lastTs` (cuối log) nên chưa bao giờ đúng — trên log thật user chụp lúc
  09:32:32, log kết thúc 09:33:18, lúc chụp có 4 request đang chờ và sau đó đều timeout. `detail` đi vào
  ticket dưới dạng `_(…)_` cuối dòng — ticket là chỗ tên API cần nhất.

- **Phép kiểm `env-stale` (dòng ?)**: trường máy & môi trường có trong log mà phiên gửi feedback không có
  dòng nào → giá trị panel hiện là của phiên trước. Bug thật: log `5973339`, múi giờ cũ 1h14m dắt người đọc
  đi soi sai hướng hai vòng. Log một phiên thì im. Chi tiết: `may-va-moi-truong.md`.
