# Khối "Kết luận trước" — thiết kế

Ngày: 2026-09-16. Trạng thái: **đã duyệt** (root cause là mục đích duy nhất), bắt đầu code.

## Vì sao

Dùng tool trên feedback thật `autoId=5963565` ("không thể sử dụng ứng dụng", home không render feature
nào). Tool cho manh mối (`AppFeatureUpdater timeout ×12`, `abTesting 40000 ×25`) nhưng không tìm ra;
người dùng phải tự viết JS gom theo host mới thấy: **`m.mservice.io` 0/102 request có phản hồi (131
timeout) và `miniapp-version.momocdn.net` 11/12 lần fail, trong khi `auth.momo.vn` / `api.momo.vn` /
MQTT trả lời trong <1s — ở cả 11 lần mở app suốt 12 ngày.** API widget CNS, themes và features của home đều
nằm trên hai domain chết đó (cái nào quyết định feature grid: CHƯA XÁC MINH, xem `docs/notes/ket-luan.md`).

Bốn lý do tool không tự thấy, đều đo được trên feedback đó:

1. **Đếm, không so sánh.** Mọi số là của cả log. Bug lộ ra khi so host với host, phiên với phiên.
2. **Xếp theo số lần thì nhiễu đứng đầu.** "Lỗi nổi bật" số 1 là `AUTHEN AppVarz` 2640 lần, vô nghĩa;
   dòng quyết định (`get cornerstone server failed`) xuất hiện 1 lần.
3. **Không biết điểm mù của mình.** Bản app này không ghi `ResponsePayload` cho call thành công; tool
   vẫn báo `84/103 HTTP bất thường` toàn "no res" — kể cả call có dữ liệu về. Một số sai đứng cạnh các
   số đúng thì người đọc mất niềm tin vào cả bảng.
4. **Mọi mục ngang hàng.** 12 mục ở Tổng quan, không có điểm bắt đầu. QC không biết đọc cái nào trước.

Thêm mục thứ 13 là loãng thêm. Cần đổi cấu trúc: **kết luận trước, bằng chứng sau.**

## Cái người dùng thấy

Panel mở ra, phía trên mọi mục hiện MỘT khối, tính trên **phiên user gửi feedback** và so với các phiên
còn lại. Với feedback trên:

```
PHIÊN GỬI FEEDBACK  16/09 09:32:21 → 09:33:18 · 57s · 806 dòng · lần mở app 11/11

✗  Mạng chết theo host: m.mservice.io 0/6 request có phản hồi (6 timeout 20s),
   miniapp-version.momocdn.net 0/1 — cùng lúc auth.momo.vn, api.momo.vn, MQTT
   trả lời trong <1s. Giống hệt 10 lần mở app trước (04/09 → 16/09).     [8 dòng]
   timeout: cornerstone-portal-api/v1/home, rigver-appversion/v1/features, +4
✗  Lúc user chụp màn (09:32:32) có 4 request đang chờ, sau đó 4 timeout.  [9 dòng]
   cornerstone-portal-api/v1/home, spiral-home-screen/v1/display-config/list, +2
✓  Đăng nhập OK (refresh token 09:32:23) · không crash · không lỗi miniapp báo về
?  Không đếm được "thiếu response": bản app này không ghi ResponsePayload
   cho call thành công.

▸ Chi tiết (12 mục)
```

Luật câu chữ, giữ nguyên luật ticket: **chỉ quan sát, không "nguyên nhân là X"**. "m.mservice.io 0/6 có
phản hồi" là quan sát; "DNS của user bị chặn" là suy đoán — không được viết lên panel.

Mỗi dòng có `[N dòng]` = `data-lines` đưa bằng chứng vào thanh duyệt (`n`/`p`), như hàng khoảng lặng.

## Ba cơ chế

### 1. Thư viện phép kiểm — `src/02n-checks.js`

```js
// Một phép kiểm = một hàm thuần: (data, session) → kết quả | null
// data:    lensState.data (CẢ LOG, không phải view — cùng luật với ticket)
// session: phiên gửi feedback (data.sessions[last]) — phép kiểm tự so với các phiên khác nếu cần
// kết quả: { status: 'fail' | 'ok' | 'unknown', text: 'một câu', lines: [domIndex…], rank: số }
// null:    phép kiểm không áp dụng cho log này (không nói gì cả — khác 'unknown' là "muốn nói mà không đủ dữ liệu")
const CHECKS = [
  { id: 'host-reach', run: checkHostReachability },
  …
];
```

Danh sách đầu tiên — mỗi cái là một đường đã tìm bug bằng tay thành công, ghi trong CLAUDE.md:

| id | ✗ khi | ✓ khi | ? khi | nguồn |
|---|---|---|---|---|
| `host-reach` | có host ≥ 3 request mà 0 phản hồi và ≥ 1 timeout, trong khi host khác có phản hồi | mọi host có phản hồi | không có request nào | dòng `[Method:]`, `Request timeout has expired [url=…]`, `sign request: POST url` |
| `pending-at-shot` (thay cho `home-layout`/`cns-portal` — không đặc cách API nào) | lúc user chụp màn (`user_screenshot`) có request đang chờ, sau đó timeout/không phản hồi | có chụp màn, không request nào treo | không có event chụp màn → null | `feature_app_platform action=user_screenshot`, dòng `[Method:]` |
| `config-fallback` | DynamicConfig "All attempts failed for endpoint 1" rồi "Successfully fetched from endpoint 2" | endpoint 1 OK | không có dòng DynamicConfig | `@@DynamicConfig ::` |
| `auth-refresh` | `refreshToken >> start` mà không có `setTokenAvailable` trong 30s (ngưỡng **CHƯA XÁC MINH**, mới thấy một log: 0.5s) | có | không có dòng AUTHEN | `[Module: AUTHEN]` |
| `miniapp-error` | có dòng `MiniAppErrorContext` add/report trong phiên | không có | — | đã có `02m` |
| `app-changed` | `env.changed` có `app_code` / `deviceid` / `device-name` | không | — | đã có `02i` |
| `duplicated-log` | `data.duplicate` | không | — | đã có `02h` |
| `crash` | có `FATAL` / `AndroidRuntime` / `SIGABRT` / ANR trong phiên | không | — | mới |
| `time-order` | `data.outOfOrder` > 0 | — | — | đã có |

**Luật thêm phép kiểm:** mỗi lần đi tìm bug bằng tay mà tìm ra, cái đường đó thành một phép kiểm, kèm
số đo trên chính log đó trong comment. Không viết phép kiểm "phòng khi" chưa gặp log nào.

Chi phí: mọi phép kiểm phải sàng bằng `indexOf` trước regex; ngân sách chung **< 30ms** trên 10k dòng
(đo và ghi lại như các module khác).

### 2. Xếp theo độ hiếm, không theo số lần

Áp cho "Lỗi nổi bật" và `err` trong Diễn biến. Điểm của một nhóm chữ ký:

1. Có mặt trong **phiên gửi feedback** → lên trước.
2. **Số phiên** nó xuất hiện: có ở mọi phiên = nền, tụt xuống đáy (thay cho 🔇 bấm tay — 🔇 vẫn giữ).
3. Khoảng cách từ lần cuối xuất hiện tới **lúc gửi feedback**: càng gần càng lên.
4. Cuối cùng mới tới số lần.

Log một phiên thì (2) không có nghĩa, chỉ còn (1)(3)(4). Nhóm bị hạ vì (2) hiện chữ mờ "có ở N/N
phiên" để người đọc biết vì sao nó không được nêu — không xoá.

### 3. Tự nhận điểm mù

Chạy TRƯỚC các phép kiểm, kết quả đi vào `data.blindSpots` (mở rộng `summaryBlindSpots()` hiện có):

- **`no-success-response`**: ≥ 20 dòng request mà 0 dòng `ResponsePayload` không phải lỗi → tắt tiêu chí
  "không tìm thấy response" trong `isBadHttpCall`, thẻ "HTTP bất thường" chỉ đếm timeout/status ≥ 400/
  errorCode ≠ 0, và khối kết luận có dòng `?` nói ra. Đo trên log trên: 99 request, 0 response thành công.
- Các điểm mù đã có (không Grafana, không tracker, đuôi phiên trước, log ngắn) hiện dạng `?` khi chúng
  chặn một phép kiểm cụ thể; còn lại giữ ở ticket như cũ.

## Bố cục

- Khối kết luận là con đầu của `.fll-body` ở tab Tổng quan, **không phải** một `.fll-sec` (không thu
  gọn được, không có badge, không đi qua `collapsifySections`).
- Thứ tự dòng: ✗ trước, rồi ?, rồi ✓ gộp thành một dòng. Tối đa 6 dòng; quá thì "… và N điều nữa".
- Thẻ thống kê (6 ô) và 12 mục hiện có xuống dưới một tiêu đề `Chi tiết` — vẫn là các `.fll-sec` như
  cũ, mặc định thu gọn. Thẻ "HTTP bất thường" đọc `isBadHttpCall` đã tự hiệu chỉnh.
- Khối lấy nét "User gửi lúc …" gộp vào dòng đầu của khối kết luận (đang trùng thông tin). Bốn chip cửa
  sổ thời gian và nút "Copy tóm tắt cho ticket" giữ nguyên, nằm ngay dưới khối kết luận.
- **Tổng quan không còn câu hướng dẫn nào** (`.fll-hint`); hướng dẫn vào tooltip của chính phần tử.
- Ticket: thêm mục `### Kết luận` ngay sau phần môi trường, chép đúng các dòng ✗ và ?, mỗi dòng kèm mốc
  giờ. Câu chữ vẫn là quan sát. Không thêm `[N dòng]` (ticket không bấm được).

## Lọc và phiên

Khối kết luận **luôn tính trên `lensState.data`** và trên phiên gửi feedback, không đổi theo bộ lọc —
cùng luật với ticket. Đang lọc thì một dòng chữ mờ ở đầu khối: "tính trên cả log, phiên cuối". Bấm một
dòng ✗ đưa bằng chứng vào thanh duyệt chứ không đổi bộ lọc.

Phiên gửi feedback = phiên có `lastTs`. Log có đuôi phiên trước và không có mốc khởi động nào → phiên đó
là `SESSION_ORPHAN_INDEX`, khối ghi "không có điểm bắt đầu trong file" thay cho "lần mở app K/N".

## Phép thử

- Mỗi phép kiểm: một fixture bịa tái tạo hình dạng đã đo (host chết / host sống; endpoint 1 fail rồi
  endpoint 2 OK; refresh token có/không `setTokenAvailable`), phép thử ✗ và ✓ và null.
- Xếp hạng: fixture 3 phiên, chữ ký A có ở 3/3, chữ ký B chỉ ở phiên cuối → B trước A dù A nhiều lần hơn.
- Điểm mù: fixture 25 request 0 response thành công → `badHttpCalls` không chứa call "no res".
- Ticket: mục Kết luận có ✗, không có chữ "nguyên nhân".
- Quét HTML khối: không `title=`, không `.fll-hint` trong Tổng quan.
- Hiệu năng: đo trên log 10k dòng như các module khác, ghi vào CLAUDE.md.

## Ngoài phạm vi (cố ý)

- Không gọi LLM. Log có PII; khối này phải chạy tại chỗ, tất định, giải thích được từng dòng.
- Không đoán nguyên nhân (DNS, VPN, ISP). Panel chỉ nói host nào chết, host nào sống.
- Không đổi 4 tab còn lại trong đợt này.

## Người dùng và mục đích (đã hỏi)

QC và dev mở tool để **tìm root cause**, không phải để trả lời user hay soạn ticket. Hệ quả cho câu chữ:
mỗi dòng ✗ kết thúc bằng **bằng chứng** (số, host, mốc giờ, `[N dòng]`), không kết thúc bằng lời khuyên
("bảo user thử 4G"). Dòng ✓ tồn tại để loại trừ: "đăng nhập OK, không crash" là thứ dev cần biết để
không đi tìm ở đó.
