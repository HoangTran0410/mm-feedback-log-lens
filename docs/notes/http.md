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
