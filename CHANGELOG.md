# Có gì mới

Viết cho NGƯỜI DÙNG tool, không phải cho người sửa code: mỗi dòng nói thấy gì mới trên panel. `build.sh`
nhúng vài ngày gần nhất vào bản build, panel hiện chúng khi bấm vào giờ build ở đầu panel. Thêm mục mới
lên TRÊN CÙNG, dưới một dòng `## YYYY-MM-DD`; mỗi mục là một dòng `- `.

## 2026-10-15

- Số trên tab **Vấn đề** giờ là tổng các mục lỗi bên dưới (nhóm ERROR + lỗi Grafana trace + lỗi miniapp báo về + nhóm call BE fail); rê chuột vào số để xem tách từng phần. Trước nó chỉ đếm nhóm ERROR nên log có traceFail mà không có dòng ERROR vẫn ra 0. Mục **Nhóm theo chữ ký** ghi rõ số nhóm ERROR, ví dụ "9 ERROR · 210 nhóm".

## 2026-10-14

- **Copy hướng dẫn cho AI** hỏi gửi cho ai: **Agent có skill** (Claude Code, Codex — prompt ngắn, kèm cách lấy file log và cài skill) hoặc **Chatbot / trình duyệt** (ChatGPT, Gemini, Claude in Chrome — prompt tự đủ như trước). Nhớ lựa chọn lần trước.
- **Skill cho Claude Code** (`feedback-log-lens`): cùng bộ lệnh với panel, chạy trên file log tải từ trang — AI đọc được cả log mà không cần trình duyệt, không bị giới hạn độ dài. Cài: `/plugin marketplace add HoangTran0410/mm-feedback-log-lens`.
- Số dòng AI nhắc tới giờ khớp đúng số dòng trên trang (trước lệch 1: AI nói dòng 4954 thì trên trang là 4955).
- Prompt **Copy hướng dẫn cho AI** ngắn còn khoảng một nửa (~5.000 ký tự), dán thẳng vào khung chat được.
- Kết quả trả cho AI gọn hơn hẳn: mỗi câu trả lời có giới hạn ký tự (ô Chạy lệnh AI tối đa ~8000 cho cả lượt, đủ dán thẳng vào chat), dòng log bỏ phần ngày/múi giờ lặp lại, tìm kiếm chỉ hiện đoạn quanh chỗ khớp và gom các dòng lặp thành một hàng. AI lọc được theo luồng `[Flow: …]`.
- Sửa bộ nhớ trống trên iPhone gần đầy: trước ghi "trống 3733/238 GB", nay ra đúng "trống 3.6/238 GB".
- Sửa ghép request/response HTTP khi log ghi response trước request vài dòng: trước đây call bị ghép với response của lần gọi sau (có cặp lệch 37 phút) và Kết luận báo oan "request không bao giờ có phản hồi". Câu đó nay ghi "không thấy phản hồi trong log".
- Bấm **Copy hướng dẫn cho AI** thì hỏi **mô tả lỗi** (dán từ QC / ticket), hoặc copy không kèm mô tả: prompt mang theo mô tả đó và cả câu user viết lúc gửi feedback, để AI tìm đúng lỗi thay vì liệt kê mọi lỗi trong log. Ô nhớ riêng cho từng feedback.
- Nút **Copy hướng dẫn cho AI** đứng đầu Tổng quan, là nút chính của panel (nút copy tóm tắt ticket lùi về làm nút nhỏ trong khối Kết luận): dán vào một AI agent có công cụ trình duyệt đang mở trang này, nó hỏi thẳng kết quả phân tích của panel (kết luận, nhóm lỗi, call hỏng, diễn biến, truy vết feature, tìm dòng) thay vì tự đọc cả bảng log, rồi chỉ lại đúng dòng bằng chứng trên panel kèm permalink. Prompt mang theo link feedback và kết quả phân tích lúc copy, nên dán cho cả AI không mở được trang (Claude Code, ChatGPT web): nó sẽ đưa lệnh để bạn dán vào nút **▶ Chạy lệnh AI** ngay bên cạnh; bấm chạy là kết quả tự vào clipboard, dán lại cho AI — không cần mở Console.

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
