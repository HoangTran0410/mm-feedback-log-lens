# Feedback Log Lens

Một panel đọc log ngay trên trang xem feedback nội bộ (`adminapp.momocdn.net`). Trang gốc chỉ có ô tìm
theo chữ, nên mỗi lần điều tra một feedback là cuộn tay qua vài nghìn dòng. Tool này gắn thêm một panel
đọc chính bảng log đang hiển thị: gom các dòng lỗi giống nhau thành nhóm, dựng lại dòng thời gian của
phiên, và lọc tại chỗ mà không rời trang.

> Công cụ cá nhân, không phải sản phẩm chính thức của tổ chức nào. Nó chỉ đọc DOM sẵn có trên trang —
> không gọi API, không gửi dữ liệu đi đâu. Repo này **không** chứa log thật hay dữ liệu người dùng:
> mọi ví dụ trong code, test và ảnh chụp đều là dữ liệu bịa.

Muốn giới thiệu cho team khác: [docs/gioi-thieu.md](docs/gioi-thieu.md) — một tin nhắn ngắn dán thẳng
vào Google Chat. Chi tiết từng phép đo thì nằm trong [CLAUDE.md](CLAUDE.md).

## Cài

**Không cần cài gì**: trang WebAdmin đã nhúng sẵn `extension/lens.js`. Mở một feedback, đợi bảng log
render xong là có pill ở góc dưới phải — bấm để mở panel.

Chỉ khi muốn chạy bản mới hơn bản trang đang chở (đang sửa tool chẳng hạn) thì mới cần bản extension:

1. `chrome://extensions` (Brave: `brave://extensions`) → bật **Developer mode**
2. **Load unpacked** → chọn thư mục `extension/`

Lúc đó hai bản cùng sống: bản của trang chạy ở page world, bản extension ở isolated world. Chúng không
thấy `window` của nhau nên việc nhường quyền đi qua `data-fll-owner` trên thẻ `html`, và nhãn đó mang
theo **hạng**: bản extension hạng 2, bản nhúng trong trang hạng 1 — **hạng cao luôn thắng bất kể bản
nào nạp trước**, bản thua tự gỡ panel và dừng hẳn trong vòng một nhịp watcher. Nên cứ `./build.sh` rồi
bấm reload extension là thấy bản mới, không cần trang gỡ bản cũ ra. Xem [CLAUDE.md](CLAUDE.md).

Giờ build nằm ở đầu panel; có chấm là có bản mới — bấm vào xem có gì mới.

Phím tắt: `Alt+L` mở lại panel đã đóng, `n` / `p` đi tới lui giữa các dòng đang duyệt, `Esc` thu panel về pill.

## Nhìn thử

Ảnh chụp trên log **bịa** do `test/demo-log.js` sinh ra.

Panel mở đầu bằng **kết luận** trên phiên user gửi feedback: mỗi dòng ✗ là một điều quan sát được kèm
bằng chứng bấm vào là tới (host nào không trả lời trong khi host khác trả lời, API widget của home có timeout
không, config có phải đi đường dự phòng, có crash không…), dòng ? là thứ log này không trả lời được, và
mọi ✓ gộp thành một dòng để loại trừ. Mọi thứ khác nằm dưới "Chi tiết", thu sẵn, badge nói trong đó
có gì. Log trải nhiều ngày thì mọi mốc giờ mang ngày, minimap có thước ngày.

<img src="docs/tong-quan.png" width="480" alt="Panel với khối kết luận ở đầu, dưới là thẻ thống kê và những mục đang thu gọn">

Rê chuột lên một hàng bất kỳ thì có mũi tên chỉ lên đúng vị trí của nó trên minimap, kèm vạch đánh dấu
mọi dòng mà hàng đó đại diện — thấy ngay chúng rải đều hay dồn vào một chỗ.

<img src="docs/mui-ten-minimap.png" width="480" alt="Mũi tên nối từ một hàng trong panel lên vị trí tương ứng trên minimap">

Dòng thời gian ghép chung thao tác của user, màn hình hiện ra, khoảng app đứng im và lỗi nổ ra, sắp
theo thời gian thật chứ không theo thứ tự dòng trong file.

<img src="docs/dien-bien.png" width="480" alt="Danh sách các mốc sự kiện nằm trên một đường thời gian, kèm chip lọc theo loại mốc">

Lọc thì thu hết mục lại vẫn biết mình đang lọc gì, vì badge của mỗi mục chính là trạng thái bộ lọc.
Bộ lọc đang bật copy ra link được, gửi cho người khác mở lên là thấy đúng thứ mình đang thấy.

<img src="docs/loc.png" width="480" alt="Tab lọc với vài điều kiện đang bật, badge tô màu accent">

## Dùng

Panel chia thành vài tab, mỗi tab trả lời một câu hỏi khi điều tra: chuyện gì đã xảy ra và lúc nào,
thật sự có mấy loại lỗi khác nhau, máy đó lúc ấy chạy với cấu hình nào, và muốn nhìn hẹp lại thì lọc.

Hai thứ hay dùng nhất khi đã tìm ra vấn đề:

- **Copy tóm tắt cho ticket** — ra một khối markdown dán thẳng vào Jira: máy và bản app, các dòng
  kết luận ✗ / ?, các nhóm lỗi kèm giờ, call HTTP bất thường, các bước cuối trước lúc gửi feedback, và
  cả một mục nói rõ những gì log này **không** trả lời được. Khối đó cố ý chỉ liệt kê điều quan sát
  được kèm giờ, không xếp hạng nguyên nhân.
- **Copy link** — permalink mang theo bộ lọc, tab đang mở và dòng đang đứng, nên người nhận mở ra thấy
  đúng lát cắt đó chứ không phải cả log.

## Cho AI agent dùng

Một AI agent có công cụ trình duyệt (Claude in Chrome, chrome-devtools-mcp, Playwright MCP…) đang mở
trang feedback thì hỏi thẳng được kết quả phân tích của panel, không phải tự đọc cả bảng log. Bấm
**Copy hướng dẫn cho AI** ở đầu tab Tổng quan — nó hỏi mô tả lỗi của QC (có nút copy không kèm mô tả; không có mục tiêu thì
AI sẽ đi liệt kê mọi lỗi trong log) — rồi dán cho agent — bản hướng dẫn kèm sẵn đoạn JS để gọi
và danh sách lệnh. Trên trang có sẵn hàm `fll` (gõ được cả trong console):

```js
await fll({ cmd: 'overview' })            // kết luận ✗ / ?, số liệu, khối ticket
await fll({ cmd: 'lines', at: 1684 })     // đọc nguyên văn quanh một dòng bằng chứng
await fll({ cmd: 'trace', q: 'vn.momo.travel' })
await fll({ cmd: 'show', line: 1684 })    // chỉ dòng đó trên panel cho người xem, trả permalink
```

Còn lại: `groups`, `http`, `timeline`, `search`, `help`. AI không mở được trang (Claude Code không có
công cụ trình duyệt, ChatGPT web — trang cần đăng nhập và mạng nội bộ) vẫn dùng được: prompt đã mang link và
kết quả phân tích lúc copy, và dặn nó đưa lệnh JSON để bạn dán vào nút **▶ Chạy lệnh AI** cạnh nút copy — chạy xong kết quả tự vào
clipboard, dán lại cho AI. Ô đó chỉ nhận lệnh JSON, không chạy code. Tool vẫn không gọi API và không gửi dữ liệu đi
đâu; thứ agent đọc được thì đi tới nhà cung cấp của agent đó, y như khi nó tự đọc trang. Giao thức và
những gì đã đo: [docs/notes/ai-agent.md](docs/notes/ai-agent.md).

### Skill cho Claude Code (đọc file log, không cần trình duyệt)

Cùng engine của panel, chạy bằng node trên **file log** tải từ nút tải log của trang — không giới hạn độ dài
kết quả như khi đi qua công cụ trình duyệt. Cài một lần trong Claude Code:

```
/plugin marketplace add HoangTran0410/mm-feedback-log-lens
/plugin install feedback-log-lens@mm-feedback-log-lens
```

Cập nhật: `/plugin marketplace update mm-feedback-log-lens`.

**Codex** (cùng định dạng skill, thư mục skill cá nhân là `~/.agents/skills/`). Cài / cập nhật:

```sh
git clone --depth 1 https://github.com/HoangTran0410/mm-feedback-log-lens /tmp/fll-skill && \
  mkdir -p ~/.agents/skills && rm -rf ~/.agents/skills/feedback-log-lens && \
  cp -R /tmp/fll-skill/plugin/skills/feedback-log-lens ~/.agents/skills/ && rm -rf /tmp/fll-skill
```
 Dùng: đưa agent file log + mô tả lỗi, skill tự
bật (hoặc gọi `/feedback-log-lens:feedback-log-lens`). Không dùng Claude Code thì chạy tay được:

```sh
node plugin/skills/feedback-log-lens/scripts/fll.js <file-log> '{"cmd":"snapshot"}' '{"cmd":"trace","q":"vn.momo.platform"}'
```

`scripts/fll.js` do `./build.sh` sinh từ `extension/lens.js` (`tools/skill-cli.js`) — đừng sửa tay.

## Sửa repo này

```sh
./build.sh
```

Nối `src/*.js` thành một IIFE, kiểm cú pháp, kiểm kiểu, chạy bộ test (`node test/run.js`), rồi xuất
hai file:

| | |
|---|---|
| `extension/lens.js` | bản đọc được — extension nạp bản này, test chạy trên nó |
| `extension/lens.min.js` | bản rút gọn — **đây là bản gửi cho WebAdmin** |

Bản rút gọn nhỏ hơn 58% (gzip −57%). Bước này không bắt buộc: máy không có `esbuild` thì build báo rồi
đi tiếp. Không có dependency lúc chạy, không có bước biên dịch.

Kiến trúc, các ràng buộc bất biến, những phép đo đã làm và các kết luận từng sai rồi mới sửa lại đều
nằm trong [CLAUDE.md](CLAUDE.md) — đọc file đó trước khi sửa.


## saved on webadmin
app/appx/feedback/mm_feedback_log_lens_min.js