> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Call HTTP: ghép request/response, timeout, tracker

Module: `src/01-analyzer.js` (`buildHttpCalls`, `computeHttpStats`, `isBadHttpCall`), `src/02c-journey.js` (`ops_receive_be`).

**Ghép request/response HTTP theo THỨ TỰ DÒNG, không theo trục thời gian — và phải chừa một dòng lùi.**
Logger ghi theo lô nên dòng `ResponsePayload` có thể nằm **trước** dòng `RequestPayload` của chính nó.
Đo trên ba log thật: **0 / 3 / 16** cặp nằm ngược, và mọi cặp ngược quan sát được đều lệch **đúng một
dòng** (Δdòng = -1, Δts = 0 hoặc -2ms) — hai dòng ra trong cùng một lần flush. Vì vậy
`HTTP_PAIR_LOOKAHEAD = 1`. Bản cũ ghép response với request đứng trước nó nên hỏng cả hai đầu: request
thật bị báo "không có response" (vào `badHttpCalls`, vào thẻ "HTTP bất thường", vào ticket) rồi chính
response đó lại sinh thêm một hàng "call ma". Đo trên log production: 94 dòng request và 94 dòng
response mà ra **104 call, 10 cái báo thiếu response**; sau khi sửa còn đúng **94 call, 0 thiếu**.
Ba log thật sau khi sửa: 58 / 67 / 94 call, cả ba đều 0 cái thiếu response.

Đã **thử và bỏ** cách ghép theo trục thời gian: trục thời gian nhiễu hơn nhiều — trên log uat1 có một
cặp nằm đúng thứ tự dòng mà timestamp lệch **ngược 728ms**, chặn theo `ts` là xẻ đôi cặp đó. **CHƯA XÁC
MINH** giả định "một URL trả về theo đúng thứ tự gọi": dòng HTTP chỉ có `[Method:]` và `[URL:]`, không
có trường nào nối hai đầu.

**Cặp ngược xa hơn một dòng — `HTTP_PAIR_LOOKAHEAD = 1` là SAI trên log 34064.** Ngày 2026-10-14, dev dùng
ChatGPT với prompt của Lens; ChatGPT đọc dòng gốc rồi bảo kết luận "3 request không bao giờ có phản hồi" là
sai — và nó đúng. Đo cấu trúc (chỉ số dòng, URL, REQ/RES, không payload) trên log production autoId=34064:
**6 cặp response đứng trước request của chính nó 2–4 dòng** (515/518, 2107/2111, 2460/2464, 6231/6233,
7346/7348, 7439/7443), chen giữa là dòng MoMoTracker, Δts 0–10ms (7439 → 7443: response sớm hơn 10ms). Cửa sổ
một dòng biến mỗi response đó thành mồ côi, rồi FIFO trượt dây chuyền trên cả URL: request 518 ghép với response
2068 (~2 phút sau), `/bank/ekyc/face` 3598 ghép với 7439 (**37 phút** sau); request cuối mỗi chuỗi thành "không
có phản hồi" và phép kiểm `pending-at-shot` báo sai 3 call. Ba log đo trước đây chỉ có cặp lệch đúng một dòng.

Sửa bằng một lượt riêng `takeReversedPairs` trước FIFO, không nới `HTTP_PAIR_LOOKAHEAD`: nới ra thì response mồ
côi đầu log (fixture "mocoi") cướp request kế tiếp vốn có response riêng ngay sau. Lượt riêng chỉ nhận cặp ngược
(≤ 8 dòng, |Δts| ≤ 1s) khi dòng cùng URL kế tiếp sau request KHÔNG phải response của nó theo thứ tự thường —
trừ khi response đó lại mở đầu một cặp ngược khác (chuỗi 2107/2111 → 2460/2464). Phép thử tái hiện đúng hình
dạng này bằng dữ liệu bịa; hỏng trên code cũ (7 call thay vì 6 cho một URL), qua trên code mới. **CHƯA XÁC MINH**:
chạy lại trên chính log 34064 sau khi sửa; và ngưỡng 8 dòng / 1s rộng hơn số đo (4 dòng / 10ms) có chủ ý.

Câu chữ phép kiểm đổi từ "không bao giờ có phản hồi" thành "không thấy phản hồi trong log": nó là kết quả của
phép ghép, mà phép ghép đã từng sai.

**Vì sao `ops_receive_be` khử trùng theo `trace_id`.** `MAPInterceptor.kt` ghi sự kiện này ở hai chỗ:
trong `invokeOnCompletion` khi request kết thúc có exception (`status=fail`, `error_code=HTTP-<mã>-<tên
lớp exception>`), và trong response interceptor ở đường bình thường. Nhưng log trùng cả ở
`status=success`, nên hai chỗ đó không giải thích hết.

Bằng chứng quyết định nằm ở `miniapp_track_timestamp` — mốc `now` tính riêng trong mỗi lần chạy khối
tracking. Trên một log thật: 140 `trace_id` xuất hiện hơn một lần, nhưng **chỉ 6 cặp có cùng
`miniapp_track_timestamp`**; 134 cặp còn lại lệch nhau vài ms. Tức không phải một lần chạy bị ghi log
đôi, mà là **khối tracking response chạy hai lần cho cùng một request**. `trace_id` thì lấy từ attribute
của request nên vẫn là một — vì vậy khử trùng theo nó là đúng.

*Chưa xác minh:* vì sao khối đó chạy hai lần (interceptor đăng ký trùng, hay client cài plugin hai lần).

**`momo_proxy_to_http_duration: null` không phải đo hỏng.** `MAPInterceptor.kt:132-136`:

```kotlin
val maxApiToHttpDuration = maxApiStartTime?.let { it.toLongOrNull()?.let { s -> now - s } }
logger.d("momo_proxy_to_http_duration: $maxApiToHttpDuration ms (proxy_start: $maxApiStartTime, ...)")
```

`null` khi attribute `MAX_API_START_TIME` không có — tức **call không đi qua maxAPI proxy**. Trên log thử
115/168 dòng là `null`, nghĩa là phần lớn call gọi thẳng chứ không qua proxy. Lưu ý dòng này dùng
`logger.d`, mà trên bản production chỉ `d()` bị nuốt — nên `[Module: MAPTiming]` chỉ có ở log máy nội bộ.
