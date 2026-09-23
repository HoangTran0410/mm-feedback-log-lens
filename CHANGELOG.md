# Có gì mới

Viết cho NGƯỜI DÙNG tool, không phải cho người sửa code: mỗi dòng nói thấy gì mới trên panel. `build.sh`
nhúng vài ngày gần nhất vào bản build, panel hiện chúng khi bấm vào giờ build ở đầu panel. Thêm mục mới
lên TRÊN CÙNG, dưới một dòng `## YYYY-MM-DD`; mỗi mục là một dòng `- `.

## 2026-09-23

- Mục **Home** ở Tổng quan: user đang ở màn Home nào (LiteHome / Home cũ / Home user mới), số lượt vào Home, block đã hiện, widget DTMM, call cornerstone `/v1/home` kèm `trace_id` để nhờ BE tra.
- Trường máy & môi trường không có trong phiên gửi feedback (vd múi giờ) giờ bị đánh dấu là giá trị cũ, kèm giờ thấy lần cuối.
- Sửa bộ nhớ máy iOS: trước ghi "244014 GB", nay ra đúng GB.
- Giờ build ở đầu panel, bấm vào xem có gì mới; có bản mới thì hiện chấm báo.
- **Truy vết feature** (đầu tab Lọc): gõ appId hoặc featureCode, xem nó đi qua bundle, container widget, container màn hình, tracker, HTTP tới đâu — và tầng nào không có dòng nào.
- Mục **Widget RN** ở Tổng quan: mỗi widget nạp mấy lần, render xong chưa, JS render bao lâu, cao bao nhiêu, lỗi tracker, lần chờ layout JS quá hạn.
- Log chứa lần gửi feedback trước (tester gửi lại) thì Kết luận nói ra, kèm chip "sau lần gửi trước" để chỉ xem phần mới.

## 2026-09-16

- Khối **Kết luận** đứng đầu Tổng quan: điều quan sát được ở phiên gửi feedback, bấm là tới bằng chứng.
- Log trải nhiều ngày thì mọi mốc giờ mang ngày, minimap có thước ngày.
- RAM và bộ nhớ trống của máy, đọc từ dòng DeviceInfo.

## 2026-09-11

- Mục **MiniApp** riêng, có đường đi bản build của từng miniapp (vd 3420 → 3449 → 3494).
- Mục **Lỗi miniapp báo về**: lỗi do chính miniapp gửi lên, kèm mã và câu lỗi.
- Mục **Mọi mã lỗi**; ô tìm regex tự gom các giá trị bắt được.
- Rê chuột trên bảng log thì vạch vị trí lên minimap; panel trong suốt để đọc xuyên qua.
- Bản extension luôn thắng bản nhúng sẵn trong trang.
