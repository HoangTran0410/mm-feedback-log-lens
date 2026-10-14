> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Widget RN, lần gửi feedback trước, truy vết feature

Module: `src/02p-widgets.js`, `src/02q-trace.js`, `renderWidgetSection` / `renderTraceSection` /
`renderAfterSubmitChip` trong `src/04-tabs.js`, phép kiểm `prior-feedback` trong `src/02n-checks.js`.

Cả ba sinh ra từ cùng một feedback thật (`autoId=5973289`, `5973339`): "widget international_widget của
vn.momo.travel không hiện trên Home". Trả lời bằng tay mất ~8 lệnh grep và hai vòng đi lạc.

## Widget RN

Số đo trên log 5973339 (iOS, 9713 dòng):

- Dòng container widget: 250, tag `[appId][featureCode][][IOSRNWidgetContainerViewModel@hash]` hoặc
  `[BaseContainerView][appId][featureCode][][RNWidgetAppContainerView]`. 8 `@hash`, 4 là `[null][null][null]`
  (bỏ). Mỗi `@hash` = một lần mount.
- `onRenderedState done!` 16 dòng; `onContentSizeChanged processed … nextSize: (-1xH)` cho chiều cao;
  `Timeout waiting EVENT_ON_JS_LAYOUT` 6 dòng (gồm cả container màn hình `IOSRNContainerViewModel`).
- **Không đếm `onContentSizeChanged dropped (invalid payload)`** (46 dòng): sự kiện kích thước phát cho mọi
  widget, cùng một mili giây 1 widget "received" còn các widget khác "dropped". Đếm nó là báo lỗi oan.
- Tracker `feature_miniapp_load` + `miniapp_type=widget_react_native` là nguồn chung hai nền tảng (KMP); trên
  Android **CHƯA XÁC MINH** vì chưa có log Android thật. Container Android chưa đọc.
- Kết quả trên log đó: cornerstone_widget 4 lần nạp / render xong 6 / js 323ms / cao 373 / 2 lần chờ layout
  JS quá hạn; trans_result_widget_bank 3 lần chờ quá hạn. "Chờ quá hạn" có ảnh hưởng gì tới user thì
  **CHƯA XÁC MINH** — panel chỉ đếm.

## Lần gửi feedback trước

Chính thao tác gửi để lại dòng `MiniAppErrorContext … report error with params: {… extraData={"issueType":
"feedback"} … issueSuggestLabel=…}`. Log 5973289 có 1 dòng (của nó, dòng gần cuối); log 5973339 có 2 — 10:04:37
(chính là 5973289) và 10:48:25. Tức log gửi sau chứa TRỌN log gửi trước. Luật: dòng gửi CUỐI là của feedback
đang xem, các dòng trước là lần gửi trước. `issueDesc` (chữ user gõ, có thể là tên thật) KHÔNG lên panel hay
ticket — có phép thử. Từ 2026-10-14 nó được đọc (qua `parseKeyValueMap`, giữ dấu phẩy) nhưng CHỈ đi vào prompt
cho AI và `fll({cmd:'overview'})`, theo yêu cầu của người dùng tool: thiếu nó thì AI không biết user kêu gì. Khối lỗi miniapp (02m) vốn đã không đếm dòng này (errorCode rỗng).

## Truy vết feature

Chạy trên CẢ LOG. Phân tầng theo thứ tự: tracker (có `event:`) → HTTP → container widget (tag widget) →
container màn hình → bundle (module trong `TRACE_BUNDLE_MODULES` hoặc chữ "predownload") → khác. Năm tầng
chính luôn hiện kể cả 0 dòng — "0" là câu trả lời.

Đo trên log 5973339: `vn.momo.travel` 143 dòng (bundle 103, tracker 32, container widget **0**), 9–14ms;
`international_widget` **0 dòng**; `cornerstone_widget` 180 dòng.

**Đếm "lỗi" bằng cụm từ nói ra là lỗi, không bằng chữ "timeout" trơn.** Bản đầu dùng `/timeout/i` và
`/\btimeout\b/i`: bắt cả tên hàm `handleTimeoutRamLoading`, tham số `timeoutRequest=5000` và
`with timeOut: 5000` — 14/14 "lỗi" của cornerstone_widget và 8/16 của vn.momo.travel là báo oan. Nay chỉ
`error` (từ), `fail/failed/failure`, `timeout has expired`, `timed out`, `Timeout waiting`, `exception`, hoặc
mức ERROR: còn 2 (đúng 2 dòng Timeout waiting) và 8 (đúng 8 dòng B07).

Thử tay bản rút gọn trên trang demo: mục thu gọn sẵn như mọi mục; gõ thì badge cập nhật ngay (chỉ danh
sách được vẽ lại nên badge phải tự sửa trong `handleLensInput`); "international_widget" ra câu "Log không
nhắc tới … ở dòng nào"; chip "sau lần gửi trước" lọc còn 245/1808 dòng.
