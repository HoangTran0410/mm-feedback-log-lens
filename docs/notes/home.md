> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Mục Home

Module: `src/02o-home.js` (đọc), `renderHomeSection` trong `src/04-tabs.js` (vẽ), dòng "Home" trong
`src/02j-summary.js` (ticket).

**Vì sao có mục này.** App có ba màn Home, mỗi màn render một bộ block khác nhau. Feedback production
`autoId=5973289` và `5973339` hỏi "sao widget DTMM không hiện": mất hai vòng soi header múi giờ và response
`/v1/home`, trong khi cả 359 event `roothome_*` của log 5973339 đều ghi `home_version=redesign26` — LiteHome,
màn không có block DTMM. Mục Home đặt câu trả lời đó lên đầu.

**Giá trị `home_version`** lấy theo `LiteHomeUtil.getHomeVersion()` của app: `redesign26` = LiteHome,
`lite` = Home user mới, `current` = Home cũ. Giá trị lạ hiện nguyên văn. "LiteHome không có DTMM" là đọc
code app tĩnh (09/2026): iOS `Home.swift` rẽ sang `LiteHome.swift`, Android `HomeFragment.kt` rẽ sang
`LiteHomeScreen.kt`, cả hai không gọi `DTMMWidget`. Code app đổi thì câu trong chú giải phải đổi theo.

**Số đo trên log 5973339 (iOS, 9713 dòng):**

| Tín hiệu | Số dòng | Ghi chú |
|---|---|---|
| event `roothome_*` | 359 | 281 `component_impressed`, 51 `block_viewed`, 26 `screen_displayed`, 1 `component_clicked` |
| dòng khác cũng mang `home_version` | 21 | `service_component_*` — không phải event Home, không đếm |
| `key_load` khác nhau | 26 | một lượt vào Home = một key_load (xem dưới) |
| call `cornerstone-portal-api/v1/home` | 18 | call của CORNERSTONE trên Home; đúng 1 dòng response, và đó là response lỗi (`--error: null`) |
| `ops_receive_be` api=`CORNERSTONE_PORTAL_API_V1_HOME` | 1/18 | dòng duy nhất mang `trace_id` + `payload_sz` |

Response thành công của `/v1/home` không có trên log này, nên tool **không đọc được** BE có trả
`widget_miniapp` hay không. Hàng "Widget DTMM" chỉ nói có hay không có event
`roothome_block_viewed block=widget_miniapp`, và "không có" là khẳng định về CẢ LOG (đọc `lensState.data`).

**`key_load` = một lượt vào Home.** App sinh giá trị mới mỗi lần Home được focus
(`HomeBodyViewModel.onFocus` → `TrackingUtil.updateKeyLoad()`, đọc code tĩnh). Hàng "Lượt vào Home" trỏ
DÒNG ĐẦU của mỗi key_load. Bản đầu trỏ mọi event `roothome_*`: log 5973339 ghi "26 key_load" mà bấm vào ra
300 dòng (359 bị cắt ở `HOME_MAX_LINES`) — người dùng bắt được.

**Hàng bị chặn trần (`HOME_MAX_LINES = 300`) thì nhãn thanh duyệt ghi `300/N dòng đầu`.** Log 5973339:
hàng "Bản Home" có 359 event, trước đây bấm vào ra 300 mà không báo gì.

**`version` trong body `/v1/home` không phải cấu hình Home.** Đó là hằng số mặc định trong
`CornerstoneModel.kt` của app (`version = "0.1.14-rc-55.2"`, `api_version = "v2"`), request do
`CornerstoneRepository` gửi. Hiện là hàng con `version` dưới "Call cornerstone /v1/home". Bản đầu gọi nó là
"Cấu hình Home" — sai, người dùng bắt được.

**`roothome_screen_displayed` có hai dạng**: `type=open_app|back_from_screen` (13 + 5 dòng, chỉ 8 dòng
`open_app` mang `duration`), và dạng `block=discovery_zone` với `discovery_duration` (8 dòng) — dạng sau
không có `type` nên không vào hàng "Hiện Home".

**Quét 9713 dòng hết ~130ms** cho cả `analyzeLog + attachInsights` (node, bản đọc được); phần Home chỉ là
một lượt `forEach` thêm, chưa đo riêng.

Mọi hàng nằm trong MỘT khối `.fll-rank` (hàng phụ dùng class `sub`) — cùng lý do với mục MiniApp, xem
`giao-dien.md`. Thử tay bản rút gọn trên trang demo: mục có ô tìm nhanh, bấm "Bản Home" ra thanh duyệt
`1/24 home_version=redesign26`.
