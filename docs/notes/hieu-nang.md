> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Ghi chú hiệu năng

Module: `src/03c-filter.js` (đánh dấu dòng), `src/03g-panel.js` (kéo), `src/01-analyzer.js` (chữ ký).

| Thao tác | Thời gian |
|---|---|
| Khởi động (parse + dựng hết) | ~150ms |
| Bấm `n` sang dòng kế | 0.6ms |
| Áp thêm một điều kiện lọc | ~10ms |
| Áp điều kiện lọc đầu tiên | ~63ms |
| Xoá tất cả bộ lọc | ~250ms |

Hai con số cuối **không phải chi phí của tool**: đo tách bạch thì việc ghi class chỉ tốn **0.1ms**,
229ms còn lại là trình duyệt layout lại 4085 dòng của bảng log — trang admin không dùng virtual scroll,
mọi dòng đều nằm thật trong DOM và cao 174378px.

**Trong lúc kéo, KHÔNG đụng vào thuộc tính kế thừa trên `<body>`.** `user-select` là thuộc tính kế
thừa, nên `document.body.style.userSelect = 'none'` bắt trình duyệt tính lại style cho **toàn bộ tài
liệu**. Đo trên trang admin thật (9363 dòng log, 40 537 node): bật mất **213.7ms**, trả lại mất
**176.5ms**. Chặn bôi đen bằng cách nuốt sự kiện `selectstart` trong lúc kéo thì tốn 0.

Cách cái lỗi này lộ ra đáng nhớ hơn con số: giữa cú kéo hoàn toàn mượt (p50 **16.7ms**), lúc không kéo
thì **181 khung liên tiếp không rớt cái nào** — chỉ có đúng **một** khung khựng ngay sau `mousedown` và
đúng một khung nữa ngay sau `mouseup`, mỗi cái ~216ms. Nhìn vào chỉ thấy "kéo panel bị giật". Phép thử
tách bạch: `panel.classList.add('fll-dragging')` chỉ tốn **1.3ms**, và số node TRONG panel không ảnh
hưởng gì (4406 node so với 400 node cho ra cùng một con số) — nên đừng đi tối ưu nhầm chỗ đó. Phép thử
quyết định là đặt sẵn `userSelect='none'` TRƯỚC khi kéo: cú khựng lúc `mousedown` biến mất, chỉ còn cú
lúc `mouseup` (chỗ trả lại `''`).

**Kéo di chuyển panel** dùng `transform: translate3d()` rồi mới chốt thành `left/top` lúc thả tay,
và gom `mousemove` lại một lần cập nhật mỗi khung hình. Lý do: ghi `left/top` mỗi nhịp chuột thì
trình duyệt phải layout + vẽ lại vùng panel (kèm bóng mờ bán kính 70px) đè lên bảng log 4085 dòng,
không dùng được compositor.

Số đo thì cần nói rõ, vì hai lần đo cho hai kết quả khác nhau:

| | p95 | max |
|---|---|---|
| Lúc **máy đang tải nặng** (đang build iOS) — `left/top` | 20.8ms | 49.7ms |
| Lúc **máy đang tải nặng** — `transform` | 14.6ms | 18.1ms |
| Lúc **máy rảnh** — `left/top` | 14.3ms | 16.6ms |
| Lúc **máy rảnh** — `transform` | 15.4ms | 17.3ms |

Nghĩa là: máy rảnh thì **hai cách không phân biệt được**, cả hai đều 0 khung hình rớt.
Khác biệt chỉ lộ ra khi máy hết headroom — đúng lúc người dùng thấy giật.
Giữ `transform` vì nó làm ít việc hơn hẳn mỗi khung hình chứ không phải vì đo được nhanh hơn lúc bình thường.
Đo riêng còn cho thấy **bóng mờ gần như vô can** (đổi transform mà giữ bóng lớn: p95 14.3ms) —
việc thay bóng lúc kéo chỉ là phụ.

Những chỗ đã tối ưu, đừng vô tình làm ngược lại:

- **Đánh dấu theo phía ÍT hơn.** Chi phí lọc nằm gần như hoàn toàn ở *số lần chạm class của dòng*,
  không phải ở layout. Đo trên trang admin thật với **10 362 dòng**:

  | thao tác | thời gian |
  |---|---|
  | 10k `classList.add` | **7 025ms** |
  | bật `.fll-filtering` khi cả 10k dòng đều mang `.fll-keep` | 224ms |
  | 83 `classList.add` | **5ms** |
  | tắt lọc, hiện lại toàn bộ | 13ms |

  10k lần chạm class đắt gấp **1 400 lần** 83 lần chạm. Vì thế lọc hẹp (vài chục dòng khớp) thì gắn
  `.fll-keep` cho dòng **được giữ**; lọc rộng thì đảo lại, gắn `.fll-drop` cho dòng **bị loại** và bật
  `.fll-dropping`. Số lần chạm luôn là `min(giữ, loại)`.

  Lọc theo **phiên app** là ca bắt buộc phải có cách đảo này: một phiên có thể chiếm 10 279 / 10 362
  dòng. Trước khi sửa, chọn phiên đó làm trang **đứng hình 7,1 giây**; sau khi sửa còn **dưới 300ms**.
- `entry.isKept` phải luôn khớp class thật trên DOM, kể cả lúc không lọc — nhờ vậy lần lọc sau
  chỉ ghi đúng phần chênh lệch. Guard `entry.isMarked !== wanted` là thiết yếu chứ không phải tối ưu
  vụn: đo cho thấy gọi `classList.remove` lên cả 10 362 dòng (dù chỉ 83 dòng thật sự mang class) vẫn
  tốn **6 484ms** — trình duyệt tính tiền theo lần chạm, không theo số dòng đổi thật.
- **Chữ ký chỉ tính cho dòng ERROR/WARNING.** Tính cho cả 4085 dòng nghĩa là chạy 7 lượt `replace`
  trên những dòng payload HTTP dài 10KB mà không ai dùng tới — riêng việc này chiếm gần nửa thời gian khởi động.
- `buildCorrelations` và `extractDurations` **sàng bằng `indexOf` trước khi chạy regex**.
- `jumpToIndex` nhớ dòng vừa highlight, không quét lại cả mảng để gỡ class.
- Tab Vấn đề vẽ 50 nhóm một lô (`ISSUE_PAGE_SIZE`), còn lại bấm "Hiện thêm".
- Vẽ lại tab Lọc **không** được tự quét lại: dùng `getFilterResult()` đọc kết quả đã tính.

Đã thử `content-visibility: auto` trên các dòng — giảm thời gian xoá lọc từ 229ms xuống 46ms,
nhưng **loại bỏ**: nó làm `scrollHeight` sai (174378 → 82001) và nhảy dòng trượt mục tiêu,
tức là hỏng đúng chức năng cốt lõi để đổi lấy tốc độ.

Một lưu ý nữa: chạy lại cả file (reload extension lúc tab đang mở) sinh một thế hệ closure mới.
Thế hệ cũ vẫn còn listener và interval, sẽ thao tác lên panel của thế hệ mới.
`disposePreviousInstance()` (qua `window.__feedbackLogLens`) dọn việc đó.
