> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên trang demo; chỗ nào
> chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module tương ứng, và ghi số đo
> mới vào đây chứ không vào CLAUDE.md.

# Cửa cho AI agent

Module: `src/04b-agent.js`, hai dòng gắn/gỡ listener trong `src/05-boot.js`, nút "Copy hướng dẫn cho AI"
(`renderAgentCta`, đầu tab Tổng quan, `src/04-tabs.js`).

## Vì sao là API trên trang chứ không phải một MCP server

Log chỉ tồn tại trong DOM của một trang đã đăng nhập; kết quả phân tích nằm trong closure của tool trên
chính trang đó. Agent nào đọc được trang thì đã có sẵn công cụ chạy JS (Claude in Chrome,
chrome-devtools-mcp, Playwright MCP) — tức phần "MCP" đã có, thứ còn thiếu chỉ là một chỗ để hỏi.

Một MCP server riêng phải kéo dữ liệu ra khỏi trang (WebSocket hoặc native messaging tới một tiến trình
trên máy): thêm quyền trong `manifest.json`, phá câu "không gửi dữ liệu đi đâu" của README, và bản nhúng
sẵn trong WebAdmin thì không làm được. Nếu sau này vẫn cần, nó chỉ là một lớp mỏng gọi lại đúng các lệnh ở
đây — `agentAnswer(query)` là hàm thuần nhận object, trả object.

## Giao thức

1. Agent ghi câu hỏi (JSON) vào `data-fll-ask` trên thẻ `html`, xoá `data-fll-reply`.
2. Agent bắn `new Event('fll:ask')` trên `document`.
3. Bản đang giữ quyền (`isLensOwner()`) ghi trả lời (JSON) vào `data-fll-reply`, rồi bắn `fll:reply`.

Đi qua thuộc tính chứ không qua `window` hay `CustomEvent.detail`: bản extension chạy ở isolated world, JS
của agent ở page world không thấy biến nào của nó. Cùng lý do, cùng cách với `data-fll-owner`.

Chỉ bản giữ quyền trả lời: hai bản cùng nghe một sự kiện mà cùng trả lời thì ghi đè lên nhau bằng hai kết
quả phân tích khác bản build.

Đã đo ngày **2026-10-14** trên trang demo (`test/demo-log.js`, 1808 dòng bịa), tool nạp bằng thẻ
`<script>` tức **page world, hạng 1**:

- Brave 153 headless, cả `lens.js` lẫn `lens.min.js`: đọc `data-fll-reply` NGAY sau `dispatchEvent`, không
  chờ, đã có trả lời — listener cùng world chạy đồng bộ. Chín lệnh đều trả về JSON; `overview` ra 1808 dòng,
  3 phiên, 37 call bất thường, 7 phép kiểm — khớp với panel.
- Chrome qua công cụ `javascript_tool` của Claude in Chrome: lấy đoạn JS ra từ chính trả lời của `help`,
  chạy nó, gọi `overview` rồi `show` vào dòng bằng chứng đầu tiên — bảng log cuộn tới dòng đó, có đúng 1
  `.fll-hit`, thanh dưới ghi "1/1 AI agent chỉ tới".

Bản extension (isolated world, hạng 2) trên trang admin thật, **2026-10-14**, người dùng thử bằng console:
`await fll({cmd:'overview'})` có dữ liệu — tức listener ở isolated world nhận được `Event` bắn từ page world
và ghi trả lời được. **CHƯA XÁC MINH**: trả lời đó có đồng bộ trong `dispatchEvent` không (đoạn JS đọc lại
sau 300ms nên không phụ thuộc điều đó).

## `window.fll` có sẵn

Agent và console gọi thẳng `await fll({cmd:'overview'})`, không phải dán gì. Hai đường, theo bản đang chạy:

- **Bản nhúng trong WebAdmin (hạng 1, page world):** `exposeAgentGlobal()` gán thẳng `window.fll = agentFll`.
- **Bản extension (hạng 2, isolated world):** gán ở đó trang không thấy. `extension/agent-bridge.js` (sinh lúc
  build bởi `tools/agent-bridge.js` từ `AGENT_SNIPPET`) được manifest khai `"world": "MAIN"`, trình duyệt nạp
  thẳng vào page world.

Đã thử và **bỏ**: bản extension chèn một thẻ `<script>` inline. Trên trang admin thật (2026-10-14) `typeof fll`
ra `'undefined'`, console báo "Executing inline script violates the following Content Security Policy
directive 'script-src 'self' 'wasm-unsafe-eval' … chrome-extension://…/'". Policy có `chrome-extension://` nên
nhiều khả năng là CSP trình duyệt áp cho chính extension MV3 chứ không phải CSP của trang — suy luận, chưa
kiểm riêng; ghi chú "trang không có CSP" trong `trang-admin.md` vì vậy chưa bị bác.

Đã đo ngày **2026-10-14** trên trang demo trong Chrome (bản nạp bằng `<script>`, hạng 1): `typeof fll ===
'function'`, `fll({cmd:'overview'})` trả 1808 dòng. Cùng ngày, trên trang admin thật với bản extension: sau khi
reload extension và reload trang, `fll` có sẵn (không dán gì) và `overview` có dữ liệu — người dùng thử, đường
`agent-bridge.js`.

## Prompt copy ra phải tự đủ cho AI KHÔNG có trình duyệt

Nút "Copy hướng dẫn cho AI" (và `help`) trả `buildAgentPrompt(data)`, không chỉ `AGENT_GUIDE`: link feedback
(bỏ hash permalink), khối ticket, chỉ số dòng bằng chứng của từng dòng ✗ / ?, rồi mới tới bản hướng dẫn.
Lý do (người dùng chỉ ra 2026-10-14): dán bản hướng dẫn trơn cho Claude Code hay ChatGPT web thì agent hỏi lại
link rồi đi fetch — trang cần đăng nhập, ChatGPT web không vào được mạng nội bộ, và trang là SPA nên HTML tải về
không có dòng log nào (suy ra từ cách trang nạp log, chưa thử fetch).

Bản hướng dẫn có hai chế độ: A — agent chạy được JS trên tab đã đăng nhập thì gọi `fll`; B — không thì ĐỪNG
fetch, đưa user lệnh JSON để dán vào ô **"▶ Chạy lệnh AI"** cạnh nút copy; tool chạy rồi tự copy kết quả để
user dán lại. Console (`copy(await fll({...}))`) chỉ còn là đường dự phòng; `copy()` là tiện ích của Console
DevTools, chưa thử trong phiên này.

Ô "Chạy lệnh AI" (`runAgentCommands`) **chỉ nhận JSON**, đưa thẳng vào `agentAnswer`, không chạy code: AI đọc
log của người dùng thật, một dòng log có thể dụ nó đưa ra code lạ, mà code chạy từ panel là chạy với quyền của
trang. Bản extension cũng không `eval` được (suy ra từ CSP ở trên, chưa thử riêng). Nhận thêm dạng Console
`fll({...})` / `Promise.all([fll(...), …])` khi bên trong là JSON — AI hay đưa dạng đó. Có phép thử từ chối
`alert(1)`. Đo trên trang demo 2026-10-14: dán mảng hai lệnh (`search` + `show`), bấm chạy — clipboard nhận
mảng 2 kết quả, `show` vẽ lại tab mà ô nhập và lệnh vẫn còn, nhãn nút ghi "Đã copy 2 kết quả — dán lại cho AI".

Đo trên trang demo 2026-10-14: prompt dài ~9000 ký tự, dòng `Link:` mang query `autoId`, không mang hash.

## Mục tiêu đi trước log

Một log thường có hàng chục lỗi; không có mục tiêu thì AI đi liệt kê hết (người dùng tool chỉ ra 2026-10-14).
Prompt mở đầu bằng hai mục, trước cả ảnh chụp kết quả:

- **Lỗi cần tìm (dev / QC mô tả)** — bấm nút chính thì mở tấm "Mô tả lỗi cần tìm" (`renderAgentDescSheet`), có
  "Copy kèm mô tả" và "Copy không kèm mô tả" (KHÔNG xoá mô tả đã lưu; nhãn cũ "Bỏ qua" bị đọc thành "thôi không copy"). Từng là ô nhập thường trực trên
  nút, nhưng chìm, dev không để ý (người dùng tool, 2026-10-14) — hỏi đúng lúc copy thì không ai bỏ sót. Nhớ qua lần tải lại trang
  nhưng chỉ cho đúng feedback đó: localStorage `fll.agentDesc` giữ MỘT bản, khoá theo đường dẫn + query.
  Trống thì prompt dặn AI hỏi lại user trước khi đào.
- **User viết khi gửi feedback** — `issueDesc` và `issueSuggestLabel` của dòng gửi CUỐI (02p), kèm giờ và
  dòng `i`. Không lên panel / ticket (xem `widget-va-truy-vet.md`).

Bản hướng dẫn bảo AI rút từ khoá từ hai mục đó để search trước, chỉ đưa vào kết luận lỗi có bằng chứng dính
tới mục tiêu, gom phần còn lại thành một dòng. `overview` cũng trả `userFeedback` và `devDescription`.
Đo trên trang demo 2026-10-14: gõ mô tả vào ô, tải lại trang — ô còn nguyên, prompt và `overview` mang đủ cả hai.
Tấm hỏi mô tả, đo trên trang demo cùng ngày: bấm nút → tấm mở, ô có focus; "Copy kèm mô tả" → prompt mang mô
tả, tấm đóng, nút chính ghi "✓ Đã copy prompt kèm mô tả"; mở lại → ô điền sẵn; nút copy không mô tả → prompt không mô tả,
mô tả đã lưu còn nguyên ("Bỏ qua" nay là "Copy không kèm mô tả"). Gõ phím thật vào ô (kể cả `n`, `p` — phím tắt của panel) ra đủ chữ.

## Kết quả phải gọn: ngân sách ký tự, dòng một chuỗi, gom mẫu

Sinh ra từ hai lượt thử thật ngày 2026-10-14:
- Dev dùng ChatGPT web ở chế độ B: kết quả dán vào quá dài nên ChatGPT biến nó thành file đính kèm, cuộc chat có
  file bị giới hạn lượt và hết sau vài câu (người dùng tool kể lại).
- Một agent Sonnet tự chạy chế độ A trên log 6003384 ("card nba qr không hiển thị"): ~3 phút, 33 lần gọi tool, khoanh
  đúng luồng `gallery_qr_auto_detect` (7 lượt `typeQR=unknown_qr` → `headers_absent` từ 14:54:15, đã đối chiếu dòng gốc)
  nhưng mất vòng vì `search nba` ra 76 dòng lạc đề, `qr` ra 633 dòng, và phải tự cắt query string (cắt cả dấu `?`
  của dòng kết luận "?"). Lượt này KHÔNG sạch: người điều phối có thêm mẹo gom lệnh vào prompt.

Đã làm:
- **Ngân sách** cho mỗi câu trả lời (`budget`, mặc định 4000 ký tự, tối đa 20000). Vượt thì bớt hàng rồi mới cắt
  chuỗi, ghi `truncated` nói đã bớt gì. `overview` cắt khối ticket TRƯỚC (đo trên demo: thứ tự ngược lại bớt mất cả
  7 dòng kết luận). Ô "Chạy lệnh AI" chia 8000 ký tự cho cả mảng lệnh. Hai con số này là chọn, **CHƯA XÁC MINH**
  ngưỡng ChatGPT đổi chữ dán vào thành file.
- **Dòng một chuỗi** `i HH:mm:ss.SSS L [module] {flow} nội dung` — bỏ tiền tố ngày + "GMT+07:00" lặp trên mọi dòng.
  `search` hiện đoạn QUANH chỗ khớp (220 ký tự), không phải đầu dòng; `⟨N⟩` là độ dài thật.
- **`patterns`** trong `search` khi có hơn 20 dòng khớp hoặc chưa hiện hết: mỗi dạng dòng lặp (khác nhau ở số / id)
  là một hàng có số lần và khoảng `i`.
- **`flows`** liệt kê nhãn `[Flow: …]` (`entry.flow`); `search {flows:[…]}` lấy trọn một luồng.
- **`noQuery:true`** cắt query string chỉ ngay sau URL, không ăn dấu `?` của nội dung.
- Bản hướng dẫn có mục "Giữ kết quả gọn": gặp `truncated` thì thu hẹp chứ đừng tăng budget, đọc `patterns` trước,
  dùng flows, gom lệnh vào một lượt.

Đo trên trang demo (1808 dòng): `search "MoMoTracker"` khớp 1154 dòng → câu trả lời 3816 ký tự, 10 dòng + `patterns`;
`overview` 3901 ký tự, đủ 7 dòng kết luận.

## Lượt thử sạch (2026-10-14, bản 964870bf)

Agent Sonnet chỉ cầm prompt của tool (người điều phối chỉ chỉ cách mở trang và đọc prompt), log 6003384,
"card nba qr không hiển thị": ~3,4 phút, 40 lần gọi tool. Kết luận đúng và kỹ hơn lượt trước — đã đối chiếu
dòng gốc: 56 dòng `NBA parse`, chỉ 4 dòng `nbaCount=1` (4954, 5451–5453), các lượt sau `unknown_qr` →
`headers_absent`. Nhưng tốn vòng ở những chỗ của tool, đã sửa:

- **17 lần gọi chỉ để đọc prompt** (công cụ cắt ~1000 ký tự, chặn query string) → `help {part, noQuery}`, đoạn code
  dự phòng xuống phụ lục cuối, `help` thôi trả kèm danh sách lệnh.
- **`group:true` báo "23/40 dòng"** trong khi 40 là số DẠNG của 240 dòng → agent tưởng search đếm sai. Nay trả
  `patternCount` / `lines` / `patterns`, cảnh báo nói "DẠNG dòng".
- **`lines` có `total` = số dòng cả log** → đọc nhầm thành "đã trả đủ". Nay là `logLines`.
- **`lines` bị bớt từ cuối, mất đúng dòng cần đọc** (hỏi 39 dòng, nhận 13) → ngân sách mặc định của `lines` 8000,
  bớt thì từ phía xa dòng `at`, `from/to` nói đúng đoạn còn lại.
- **Gom dạng che `nbaCount=1` giữa 52 dòng `nbaCount=0`** → giữ nguyên số một chữ số khi gom.
- **"Đừng tăng budget" làm agent gọi nhiều vòng hơn** → với lines thì tăng là đúng; với search mới thu hẹp trước.

## Prompt copy ra phải ngắn

Trên log thật 6003384 prompt từng dài 12.400 ký tự (hướng dẫn ~8.500 + khối ticket ~3.900); người dùng tool lo dán
vào ChatGPT bị đổi thành file. Đã xét và BỎ ý tách phần cố định ra một file public trên GitHub để AI tự tải: repo
đang private (404 khi không đăng nhập), công cụ tải web của AI thường trả bản đã tóm tắt (luật dễ rơi), và file
trên GitHub lệch phiên bản với bản WebAdmin đang nhúng. Thay vào đó rút gọn tại chỗ:

- Hướng dẫn viết lại gọn, mỗi lệnh một dòng.
- Lời dặn đọc theo phần và phụ lục code CHỈ có khi agent tự gọi `help` trên trang (`buildAgentPrompt(…, forHelp)`),
  không có trong prompt copy ra.
- Ảnh chụp ngắn (`agentSnapshot`) thay khối ticket: máy, bản app, trường đổi giữa chừng, giờ gửi, kết luận ✗ / ?
  kèm dòng bằng chứng, điều log không trả lời được. Danh sách miniapp, nhánh A/B, bước cuối: AI hỏi `overview`.

Đo trên trang demo: prompt copy ra 4.965 ký tự (trước ~9.000 trên cùng trang), ảnh chụp ~1.000. **CHƯA XÁC MINH**
trên log thật và ngưỡng đổi thành file của ChatGPT.

## Lượt thử thứ ba (2026-10-14, bản 5c949993)

Prompt copy thật trên log 6003384 (bấm nút, lấy từ clipboard): **5.245 ký tự** (trước 12.400). Dán thẳng vào lời
giao việc như dev làm, agent Sonnet + Claude in Chrome: ~2,7 phút, 19 lần gọi tool (8 lần `fll`); lượt hai là
3,4 phút / 40 lần. Kết luận khớp hai lượt trước, thêm được `imageAttached=true` (4954) → `false` (5451–5453).

Chỗ vướng, đã kiểm lại trên trang:

- **Lệch một số dòng**: `fll` từng in chỉ số DOM (đếm từ 0) trong khi cột số của trang và cả panel dùng
  `entry.lineNo` (thường = chỉ số + 1) — agent báo "4954", dev mở trang thấy hàng đó ghi 4955. Nay `fll` nói và
  nghe theo `lineNo` ở mọi chỗ (`agentNo` / `agentIndex` trong 04b); bên trong vẫn chạy bằng chỉ số DOM.
- **Ảnh chụp lặp ý**: "156 dòng timestamp lùi", "không ghi ResponsePayload" có ở cả dòng ? lẫn "Log này không trả
  lời được". Nay bỏ ghi chú mà ≥80% chữ đã có trong một dòng kết luận (đo trên chữ thật của 6003384: bỏ đúng hai
  dòng đó, giữ ba dòng kia).
- **Claude in Chrome chặn và cắt kết quả**: `fll({cmd:'search', q:'nbaCount', budget:500})` trả nguyên
  `[BLOCKED: Cookie/query string data]` — bộ lọc của công cụ coi chuỗi `key=value` trong log là cookie; kết quả
  dài bị cắt ở ~1.100–1.500 ký tự (`[TRUNCATED]`). Đó là cơ chế an toàn của công cụ: KHÔNG lách (mã hoá…).
  Hệ quả: với Claude in Chrome, `budget` 4000 vô nghĩa. Lời than "search trả `rows:[]` khi budget thấp" không tái
  hiện được (truy vấn đó ra `total:0` thật); "`lines` chỉ 9/18 dòng" cũng do công cụ cắt (`fll` trả đủ 3.450 ký tự).

## Skill: engine chạy trên file log

Lượt thử thứ ba cho thấy đi qua công cụ trình duyệt thì chật (Claude in Chrome cắt / chặn), còn đưa file log trơn
thì mất phần phân tích. `plugin/skills/feedback-log-lens/` là skill Claude Code: `SKILL.md` (hướng dẫn, viết lại cho
chế độ file) + `scripts/fll.js` — CHÍNH `extension/lens.js` chạy bằng node với DOM giả (cách của test/run.js), mỗi
dòng file là một hàng. `tools/skill-cli.js` sinh nó trong `./build.sh`; repo phát tán bằng plugin marketplace
(`.claude-plugin/marketplace.json`, `plugin/.claude-plugin/plugin.json`, `claude plugin validate .` qua).

- Đã đo trên một file log thật tải từ trang (6.759 dòng, 152 dòng không có giờ — dòng trống, "LOGGER: END OF
  BATCH"): chạy 0,2 giây; số dòng `search` trả (2, 720, 1429) khớp `grep -n`. Số dòng file khớp số dòng trên trang
  là **CHƯA XÁC MINH** (chưa mở đúng feedback đó trên trang để so).
- `show` không có (không có panel); thêm `snapshot` (ảnh chụp ngắn của prompt). Ngân sách mặc định 12.000.
- Codex đọc cùng định dạng SKILL.md (`~/.agents/skills/`, `.agents/skills/` trong repo — developers.openai.com/codex/skills)
  nhưng không có biến thư mục skill như `${CLAUDE_SKILL_DIR}`: SKILL.md nói đường dẫn theo thư mục của chính nó. Viết
  bằng tiếng Anh (bản hướng dẫn chung cho mọi agent), dặn agent trả lời theo ngôn ngữ của user.
- Nút "Copy hướng dẫn cho AI" có hai chế độ (`fll.agentMode`, mặc định `skill`): `skill` → `buildAgentSkillPrompt`
  (mục tiêu, ảnh chụp, cách lấy file log + lệnh cài skill; hướng dẫn dài nằm trong SKILL.md); `chat` → prompt tự đủ
  như cũ. Lệnh cài trong prompt phải khớp README. Agent cài plugin giữa phiên có dùng được ngay không: **CHƯA XÁC
  MINH** — prompt có đường lui là đọc SKILL.md và chạy thẳng `scripts/fll.js`.
- `plugin.json` cố ý không có `version`: không có thì người cài theo commit, có mà quên tăng thì họ kẹt bản cũ.

## Luật

- **Mọi lệnh đọc `lensState.data` (cả log)**, không đọc view đang lọc — cùng luật với ticket và khối kết
  luận. `search` dùng lại `entryMatches` nhưng trên một bộ điều kiện RIÊNG: agent tìm thì không được đổi
  thứ người dùng đang thấy. Có phép thử.
- **Chỉ `show` đụng tới giao diện**, và nó đi đúng đường của permalink (`applyFilterPayload` →
  `applyFilter` → `setMatches`) để không sinh ra trạng thái mà link chia sẻ không tái hiện được.
- **Câu chữ giữ luật "chỉ quan sát"**: tool trả về điều thấy được kèm số dòng; nguyên nhân là phần suy
  luận của agent, và bản hướng dẫn yêu cầu nó tách hai thứ đó ra khi báo cáo.
- **Trả lời phải nhỏ**: dòng cắt còn `AGENT_LINE_MAX` ký tự (kèm `more`), danh sách dòng trả tổng số và vài
  dòng đầu, mọi danh sách có `limit`. Một dòng có payload JSON dài vài nghìn ký tự; trả nguyên 40 dòng như
  thế là hết ngữ cảnh của agent.
- **Không che dữ liệu**: dòng log trả về nguyên văn, kể cả số điện thoại hay token nếu có. Agent đọc được
  trang thì vốn đã đọc được chính những dòng đó; viết một bộ che mà chưa đo trên log thật là hứa một điều
  không kiểm được. Bản hướng dẫn nhắc agent chỉ trích phần cần cho kết luận.
- **Bản hướng dẫn tách hai loại lệnh theo độ tin cậy**: `search` / `lines` đi trên nguyên văn mọi dòng (đầy đủ
  như grep); `overview` / `groups` / `http` / `timeline` / `trace` là kết quả của luật viết tay, chỉ phủ những
  luồng đã có luật. Agent được bảo "hỏi tool trước" sẽ đọc "không có ✗" thành "không có lỗi" — nên hướng dẫn
  nói thẳng điều đó, cho từ khoá của dev đi thẳng `search`, và chỉ cách đọc DOM khi nghi tool đọc sai. Bản
  hướng dẫn nhắc `ROW_SELECTOR`, nên `tools/agent-bridge.js` cho nó một giá trị tạm khi chạy riêng file 04b.
- **Bản hướng dẫn nằm ở MỘT chỗ**: hằng `AGENT_GUIDE`. Nút trên panel, lệnh `help` đều lấy từ đó; README chỉ
  tóm tắt. Thêm lệnh thì thêm vào `AGENT_COMMANDS` và bảng `handlers` — có phép thử bắt lệnh khai mà không có.
