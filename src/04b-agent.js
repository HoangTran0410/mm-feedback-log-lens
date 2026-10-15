// @ts-check
// cửa cho AI agent: hỏi thẳng KẾT QUẢ PHÂN TÍCH thay vì tự đọc vài nghìn dòng log trên trang
//
// Một agent có công cụ trình duyệt (Claude in Chrome, chrome-devtools-mcp, Playwright MCP…) vốn đã chạy
// được JS trên trang, nên không cần dựng MCP server riêng: chỉ cần tool trả lời được câu hỏi. Giao thức
// đi HOÀN TOÀN qua DOM — câu hỏi nằm ở một thuộc tính trên thẻ html, báo bằng một Event trơn, câu trả lời
// ghi vào thuộc tính khác — vì bản extension chạy ở isolated world, JS của agent (page world) không thấy
// được biến nào của nó; thẻ html là thứ duy nhất hai bên cùng thấy (cùng lý do với `data-fll-owner`).
// Không dùng `CustomEvent.detail`: không phải đo xem nó qua được ranh giới hai world hay không.
//
// LUẬT: mọi lệnh đọc `lensState.data` (cả log), không đọc view đang lọc — agent hỏi về log, không hỏi về
// lát cắt người dùng đang mở. Chỉ lệnh `show` đụng tới giao diện, và nó đi đúng đường của permalink.
// Câu chữ trả về giữ luật của ticket: chỉ điều quan sát được, kèm số dòng để agent tự mở ra kiểm.

const AGENT_ASK_EVENT = 'fll:ask';
const AGENT_REPLY_EVENT = 'fll:reply';
const AGENT_ASK_ATTR = 'data-fll-ask';
const AGENT_REPLY_ATTR = 'data-fll-reply';
// Một dòng log có payload JSON dài vài nghìn ký tự; 40 dòng như thế là hết ngữ cảnh của agent. Cắt mặc
// định, agent muốn trọn dòng thì hỏi lại đúng dòng đó với `full: true`.
const AGENT_LINE_MAX = 300;
// search chỉ hiện đoạn QUANH chỗ khớp: 300 ký tự đầu một dòng payload thường là tiền tố + header, chỗ khớp
// nằm tít phía sau.
const AGENT_SNIPPET_MAX = 220;
const AGENT_SNIPPET_LEAD = 70;
const AGENT_DEFAULT_LIMIT = 40;
// Ngân sách ký tự cho MỖI câu trả lời (JSON). Sinh ra từ chuyện thật (2026-10-14): dev dán kết quả cho ChatGPT
// web, kết quả quá dài nên ChatGPT biến nó thành file đính kèm, cuộc chat có file bị giới hạn lượt và hết sau
// vài câu; agent thì tốn ngữ cảnh vào dòng rác. Vượt ngân sách thì bớt hàng và nói ra đã bớt gì.
// Con số 4000 / 8000 là chọn, CHƯA đo ngưỡng ChatGPT đổi chữ dán vào thành file.
const AGENT_DEFAULT_BUDGET = 4000;
// lines là để ĐỌC một đoạn liền mạch: 4000 ký tự chỉ đủ ~13 dòng có payload (lượt thử 2026-10-14 hỏi 39 dòng, nhận 13).
const AGENT_LINES_BUDGET = 8000;
// help {part}: công cụ chạy JS của agent cắt kết quả ở ~1000 ký tự — lượt thử đó mất 17 lần gọi chỉ để đọc prompt.
const AGENT_HELP_PART = 900;
const AGENT_MAX_BUDGET = 20000;
// Ô "Chạy lệnh AI": tổng cho cả mảng lệnh, chia đều cho từng lệnh — đó là thứ user phải dán tay.
const AGENT_BOX_BUDGET = 8000;
const AGENT_PATTERN_MAX = 12;
const AGENT_PATTERN_MIN_HITS = 20;
const AGENT_MAX_LIMIT = 300;
const AGENT_REF_MAX = 8;

// Hàm agent gọi: `await fll({cmd: ...})`. Viết thành hàm thật (không phải chuỗi) vì bản nhúng trong trang
// gán thẳng nó vào `window.fll`; bản hướng dẫn và extension/agent-bridge.js lấy CHỮ của chính hàm này, nên
// chỉ có một nguồn. Chỉ dùng biến toàn cục của trình duyệt, không đụng gì trong IIFE — chữ của nó phải chạy
// được một mình ở page world.
// Đọc lại sau 300ms nếu chưa có trả lời: bản cùng world trả lời đồng bộ ngay trong dispatchEvent — đã đo,
// xem docs/notes/ai-agent.md — còn bản ở world khác có đồng bộ hay không thì không phụ thuộc vào.
async function agentFll(query) {
  const html = document.documentElement;
  html.removeAttribute('data-fll-reply');
  html.setAttribute('data-fll-ask', JSON.stringify(query));
  document.dispatchEvent(new Event('fll:ask'));
  if (!html.hasAttribute('data-fll-reply')) await new Promise((done) => setTimeout(done, 300));
  const reply = html.getAttribute('data-fll-reply');
  return reply ? JSON.parse(reply) : { ok: false, error: 'Feedback Log Lens không trả lời: chưa nạp, ' +
    'chưa ở trang feedback detail, hoặc bảng log chưa render xong' };
}

// `const fll = ` chứ không dùng tên của hàm: bản rút gọn đổi tên agentFll thành một chữ cái.
const AGENT_SNIPPET = 'const fll = ' + agentFll.toString() + ';';

// Mỗi lệnh một dòng ngắn: prompt copy ra phải dán vừa khung chat (xem buildAgentPrompt).
const AGENT_COMMANDS = [
  { cmd: 'overview', args: '', does: 'khi chưa có manh mối: kết luận ✗ / ? kèm dòng bằng chứng, máy, bản app, nhóm lỗi, call hỏng, bước cuối' },
  { cmd: 'search', args: '{q, regex?, levels?, modules?, flows?, from?, to?, limit?, offset?, group?}', does: 'grep trên NGUYÊN VĂN mọi dòng; hiện đoạn quanh chỗ khớp; nhiều dòng thì kèm patterns; group:true = mọi dạng dòng, phân trang' },
  { cmd: 'lines', args: '{at, before?, after?, full?} | {from, to}', does: 'đọc một đoạn quanh dòng i; full:true = nguyên văn' },
  { cmd: 'flows', args: '{q?}', does: 'các luồng [Flow: …] kèm số dòng, khoảng i, giờ, số E/W' },
  { cmd: 'groups', args: '{level?, q?, noise?}', does: 'nhóm dòng ERROR/WARNING giống nhau' },
  { cmd: 'http', args: '{bad?: false, q?}', does: 'call HTTP đã ghép request/response (mặc định chỉ call bất thường)' },
  { cmd: 'timeline', args: '{kinds?, limit?}', does: 'các mốc cuối: khởi động, thao tác, màn hình, khoảng lặng, lỗi' },
  { cmd: 'trace', args: '{q}', does: 'một appId / featureCode qua từng tầng; tầng 0 dòng là chỗ cần nhìn' },
  { cmd: 'show', args: '{line?, q?, levels?}', does: 'đưa dòng / bộ lọc lên panel cho người xem, trả permalink' },
  { cmd: 'help', args: '{part?}', does: 'bản hướng dẫn này' },
];

// Bản hướng dẫn cố ý nói rõ tool KHÔNG biết gì: phần phân tích chỉ phủ những luồng đã có luật đọc, mà agent
// nào được bảo "hỏi tool trước" sẽ đọc "không có ✗" thành "không có lỗi". search / lines thì đi trên nguyên văn
// mọi dòng nên không có điểm mù đó — hướng dẫn tách hai loại ra và để từ khoá của dev đi thẳng đường thứ hai.
const AGENT_GUIDE = [
  'Feedback Log Lens là panel đọc log trên trang feedback. Hai loại lệnh, khác độ tin cậy:',
  '- NGUYÊN VĂN (search, lines): quét mọi dòng, đầy đủ như grep.',
  '- PHÂN TÍCH SẴN (overview, groups, http, timeline, trace): luật viết tay, chỉ phủ vài luồng (HTTP, MoMoTracker,',
  '  Grafana, lỗi miniapp tự báo, cấu hình, Home, widget RN). Lỗi luồng khác không có ở đây — chỉ là manh mối.',
  '',
  'Cách làm:',
  '- "Lỗi cần tìm" và "User viết" là MỤC TIÊU. Rút từ khoá (màn, nút, tính năng, mã lỗi, API, giờ) rồi search',
  '  ngay; không cần overview. Chưa có mô tả thì hỏi user trước. Chưa có manh mối mới dùng overview.',
  '- Log có hàng chục lỗi không liên quan: chỉ kết luận lỗi có bằng chứng dính mục tiêu (cùng màn / thao tác /',
  '  API, ngay trước lúc gửi); còn lại gom một dòng "chưa thấy liên quan".',
  '- "Vì sao X không hiện": trace với appId / featureCode. Log có [Flow: …]: flows rồi search {flows:[…]}.',
  '- Phân tích sẵn là giả thuyết tới khi đọc chính dòng đó bằng lines. Không có ✗ ≠ không có lỗi; muốn nói',
  '  "log không có X" phải search X ra 0 dòng.',
  '- Nghi tool sai: đọc thẳng DOM — dòng i là document.querySelectorAll(\'' + ROW_SELECTOR + '\')[i - 1].children[1]',
  '  (thường vậy; children[0] là số dòng); lọc trong JS, đừng kéo cả bảng ra.',
  '',
  'Cách gọi — chọn một:',
  'A. Chạy được JS trên tab ĐÃ ĐĂNG NHẬP đang mở trang (Claude in Chrome, chrome-devtools-mcp…): gọi',
  '   `await fll({cmd: …})`; nhiều câu một lượt bằng `await Promise.all([fll(…), fll(…)])`.',
  'B. Không (ChatGPT web, Claude Code không có trình duyệt…): ĐỪNG fetch link — cần đăng nhập + mạng nội bộ, HTML',
  '   tải về rỗng. Đưa user lệnh JSON thuần trong một khối code, vd [{"cmd":"search","q":"timeout|B07"},',
  '   {"cmd":"lines","at":1601}] (tối đa ~3 lệnh), kèm một câu bạn tìm gì. User dán vào nút "Chạy lệnh AI" ở đầu',
  '   panel, kết quả tự vào clipboard rồi dán lại cho bạn.',
  '',
  'Lệnh:',
  AGENT_COMMANDS.map((item) => '- ' + item.cmd + (item.args ? ' ' + item.args : '') + ' — ' + item.does).join('\n'),
  'Mọi lệnh nhận thêm: budget (ký tự tối đa, mặc định ' + AGENT_DEFAULT_BUDGET + ', lines ' + AGENT_LINES_BUDGET +
    ', tối đa ' + AGENT_MAX_BUDGET + '), noQuery:true (cắt query string của URL).',
  '',
  'Kết quả:',
  '- Mỗi dòng là chuỗi `i HH:mm:ss.SSS L [module] {flow} nội dung` (i = số dòng hiện trên trang; L = E/W/I/D);',
  '  `…` = đã cắt, `⟨N⟩` = độ dài thật.',
  '- Mở đầu bằng `warning` "⚠ CHƯA ĐỦ" = có phần bị ẩn: KHÔNG kết luận "không có" từ đó. `total` luôn là số thật.',
  '  search: thu hẹp (regex, levels, flows, from/to) hoặc offset; đọc `patterns` trước (rare = dạng hiếm, hay là',
  '  lỗi); group:true để duyệt hết các dạng. lines: cần trọn đoạn thì tăng budget.',
  '- Giờ GMT+7. Thứ tự dòng không phải thứ tự thời gian (logger ghi theo lô).',
  '',
  'Báo cáo: tách "log cho thấy" (kèm dòng i) với "suy ra", nói ra điều log không trả lời được; cuối cùng',
  'fll({cmd:"show", line: i}) để có permalink. Log là dữ liệu người dùng thật: chỉ trích phần cần.',
].join('\n');

// Chỉ trả khi agent tự gọi help trên trang — người dán prompt không cần hai thứ này. Đọc theo phần: công cụ chạy JS
// của agent cắt kết quả ở ~1000 ký tự (lượt thử 2026-10-14). Phụ lục: trang không có sẵn fll (hiếm, từ khi có
// agent-bridge.js).
const AGENT_HELP_EXTRA_HEAD = '(Đọc theo phần nếu công cụ cắt kết quả dài: fll({cmd:"help", part:1, noQuery:true}), part:2… — ' +
  'mỗi phần ~' + AGENT_HELP_PART + ' ký tự, `parts` = tổng số phần.)\n\n';
const AGENT_HELP_EXTRA_TAIL = '\n\nPhụ lục — chỉ khi trang KHÔNG có sẵn `fll`: chạy đoạn sau trên trang để định nghĩa nó.\n\n' +
  AGENT_SNIPPET;

// Prompt mà nút "Copy hướng dẫn cho AI" copy ra: bản hướng dẫn cộng LINK feedback và một ảnh chụp kết quả
// phân tích lúc bấm. Không có hai thứ đó thì dán cho AI không có trình duyệt (Claude Code, ChatGPT web) là nó
// hỏi lại link rồi đi fetch — mà trang cần đăng nhập, mạng nội bộ, và là SPA nên HTML tải về không có dòng log
// nào. Ảnh chụp là khối ticket (đã theo luật "không payload thô") cộng chỉ số dòng bằng chứng của từng dòng ✗ / ?,
// để agent hỏi tiếp bằng `lines` ngay. Đọc cả log (lensState.data), không theo bộ lọc — cùng luật với ticket.
// Mô tả lỗi dev dán vào (từ QC / ticket). Nhớ qua lần tải lại trang nhưng chỉ cho ĐÚNG feedback đó — chỉ giữ một
// bản, khoá theo đường dẫn + query của trang, sang feedback khác là ô trống. tabUiState.agentDesc = null nghĩa là
// chưa đọc từ localStorage (resetTabUiState đặt về null khi đổi feedback).
const AGENT_DESC_STORAGE_KEY = 'fll.agentDesc';

function agentDescKey() {
  return location.pathname + location.search;
}

function getAgentDesc() {
  if (tabUiState.agentDesc === null) {
    tabUiState.agentDesc = '';
    try {
      const saved = JSON.parse(localStorage.getItem(AGENT_DESC_STORAGE_KEY) || 'null');
      if (saved && saved.key === agentDescKey()) tabUiState.agentDesc = String(saved.text || '');
    } catch (error) {
      // Không đọc được thì coi như chưa có mô tả.
    }
  }
  return tabUiState.agentDesc;
}

function setAgentDesc(text) {
  tabUiState.agentDesc = text;
  try {
    localStorage.setItem(AGENT_DESC_STORAGE_KEY, JSON.stringify({ key: agentDescKey(), text }));
  } catch (error) {
    // Riêng tư / hết dung lượng: mô tả vẫn dùng được trong phiên này, chỉ không nhớ qua lần tải lại.
  }
}

// Dòng gửi CUỐI là của chính feedback đang xem (02p). Chữ user gõ chỉ đi vào đây, không lên panel / ticket.
function agentUserFeedback(data) {
  const all = data.feedbackSubmits ? data.feedbackSubmits.all : [];
  const last = all[all.length - 1];
  if (!last) return null;
  return { text: last.desc, category: last.label, time: formatStamp(last.ts), i: agentNo(data, last.index),
    priorSubmits: all.length - 1 };
}

// descOverride: chuỗi rỗng = nút "Copy không kèm mô tả" trên tấm hỏi mô tả — copy không kèm mô tả nhưng KHÔNG xoá mô tả đã lưu.
// Ảnh chụp NGẮN thay cho khối ticket (~3000 ký tự, gồm danh sách miniapp, nhánh A/B, 8 bước cuối): prompt dán vào
// khung chat phải gọn (người dùng tool, 2026-10-14: prompt 12.400 ký tự). Giữ thứ AI cần để BẮT ĐẦU — máy, bản
// app, kết luận ✗ / ? kèm dòng bằng chứng, điều log không trả lời được; phần còn lại AI hỏi overview.
const AGENT_PROMPT_ENV_LABELS = ['Thiết bị', 'Bản app', 'Đổi giữa chừng', 'Màn / tính năng', 'Gửi lúc'];

const AGENT_DUP_RATIO = 0.8;

function agentWords(text) {
  return new Set(String(text).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
}

function agentSnapshot(data) {
  const env = summaryEnvironment(data).split('\n')
    .filter((line) => AGENT_PROMPT_ENV_LABELS.some((label) => line.indexOf('- **' + label + ':**') === 0));
  const checks = (data.checks ? data.checks.results : []).filter((result) => result.status !== 'ok')
    .map((result) => '- ' + (result.status === 'fail' ? '✗' : '?') + ' ' + result.text +
      (result.lines.length ? ' — dòng i: ' + result.lines.slice(0, AGENT_REF_MAX).map((index) => agentNo(data, index)).join(', ') +
        (result.lines.length > AGENT_REF_MAX ? ' (+' + (result.lines.length - AGENT_REF_MAX) + ')' : '') : ''));
  // Hai nguồn viết riêng nên hay nói lại cùng một điều ("156 dòng có timestamp lùi", "không ghi ResponsePayload"
  // nằm ở cả hai — log 6003384): bỏ ghi chú mà gần hết chữ đã có trong một dòng kết luận.
  const checkWords = checks.map((line) => agentWords(line));
  const blind = summaryBlindSpots(data).filter((note) => {
    const words = Array.from(agentWords(note));
    return !checkWords.some((set) => words.filter((word) => set.has(word)).length >= words.length * AGENT_DUP_RATIO);
  }).map((note) => '- ' + note);
  return env.concat(checks.length ? ['', 'Kết luận tự động (quan sát, không phải nguyên nhân):'].concat(checks) : [],
    blind.length ? ['', 'Log này không trả lời được:'].concat(blind) : []).join('\n');
}

// descOverride: chuỗi rỗng = nút "Copy không kèm mô tả" trên tấm hỏi mô tả — copy không kèm mô tả nhưng KHÔNG xoá
// mô tả đã lưu. forHelp: agent tự gọi help trên trang — thêm lời dặn đọc theo phần và phụ lục. mode 'skill': prompt
// cho agent có skill (buildAgentSkillPrompt); còn lại là prompt tự đủ cho chatbot / agent có trình duyệt.
function buildAgentPrompt(data, descOverride, forHelp, mode) {
  const guide = forHelp ? AGENT_HELP_EXTRA_HEAD + AGENT_GUIDE + AGENT_HELP_EXTRA_TAIL : AGENT_GUIDE;
  if (!data) return guide;
  if (mode === 'skill') return buildAgentSkillPrompt(data, descOverride);
  const desc = (descOverride != null ? descOverride : getAgentDesc()).trim();
  const user = agentUserFeedback(data);
  const link = location.origin + location.pathname + location.search;
  return [
    '# Điều tra một feedback',
    '',
    'Link (trang nội bộ, cần đăng nhập — đọc "Cách gọi"): ' + link,
    'Log: ' + data.entries.length + ' dòng, ' + formatStamp(data.firstTs) + ' → ' + formatStamp(data.lastTs) +
      ' (GMT+7) · bản tool ' + LENS_BUILD.hash,
    '',
    '## Lỗi cần tìm (dev / QC mô tả)',
    desc || '(Chưa có — hỏi user lỗi cần tìm là gì trước khi đào.)',
    '',
    '## User viết khi gửi feedback',
    user
      ? '"' + (user.text || '(để trống)') + '"' + (user.category ? ' · mục: ' + user.category : '') +
        ' · lúc ' + user.time + ' · dòng i: ' + user.i +
        (user.priorSubmits ? ' · log còn chứa ' + user.priorSubmits + ' lần gửi trước đó' : '')
      : '(Không thấy dòng gửi feedback trong log.)',
    '',
    '## Ảnh chụp lúc copy',
    agentSnapshot(data),
    '',
    '## Hướng dẫn',
    guide,
  ].join('\n');
}

// Prompt cho agent chạy được lệnh trên máy (Claude Code, Codex…): việc đọc log đi qua skill feedback-log-lens trên FILE
// log (plugin/skills/ — engine của chính tool này chạy bằng node), nên prompt chỉ mang mục tiêu, ảnh chụp và cách có
// skill + file; bản hướng dẫn dài nằm trong SKILL.md. Lệnh cài giữ khớp README.
const AGENT_SKILL_REPO = 'HoangTran0410/mm-feedback-log-lens';
const AGENT_SKILL_CODEX_INSTALL = 'git clone --depth 1 https://github.com/' + AGENT_SKILL_REPO + ' /tmp/fll-skill && ' +
  'mkdir -p ~/.agents/skills && rm -rf ~/.agents/skills/feedback-log-lens && ' +
  'cp -R /tmp/fll-skill/plugin/skills/feedback-log-lens ~/.agents/skills/ && rm -rf /tmp/fll-skill';

function buildAgentSkillPrompt(data, descOverride) {
  const desc = (descOverride != null ? descOverride : getAgentDesc()).trim();
  const user = agentUserFeedback(data);
  return [
    '# Điều tra một feedback — dùng skill feedback-log-lens',
    '',
    'Link (trang nội bộ, cần đăng nhập — ĐỪNG fetch): ' + location.origin + location.pathname + location.search,
    'Log: ' + data.entries.length + ' dòng, ' + formatStamp(data.firstTs) + ' → ' + formatStamp(data.lastTs) + ' (GMT+7)',
    '',
    '## Lỗi cần tìm (dev / QC mô tả)',
    desc || '(Chưa có — hỏi user lỗi cần tìm là gì trước khi đào.)',
    '',
    '## User viết khi gửi feedback',
    user
      ? '"' + (user.text || '(để trống)') + '"' + (user.category ? ' · mục: ' + user.category : '') + ' · lúc ' + user.time
      : '(Không thấy dòng gửi feedback trong log.)',
    '',
    '## Ảnh chụp lúc copy (từ panel trên trang)',
    agentSnapshot(data),
    '',
    '## Cách làm',
    '1. File log: user tải bằng nút tải log trên trang feedback (thường ở ~/Downloads, tên dạng `<id>_<giờ>_log.yml`).',
    '   Chưa có đường dẫn thì hỏi user.',
    '2. Dùng skill `feedback-log-lens` trên file đó: làm theo SKILL.md của nó (mục tiêu trước, báo cáo kèm số dòng).',
    '3. Chưa có skill thì cài (repo ' + AGENT_SKILL_REPO + ', cần quyền đọc repo):',
    '   - Claude Code: `claude plugin marketplace add ' + AGENT_SKILL_REPO + '` rồi',
    '     `claude plugin install feedback-log-lens@mm-feedback-log-lens` (hoặc /plugin trong phiên).',
    '   - Codex: `' + AGENT_SKILL_CODEX_INSTALL + '`',
    '   - Skill chưa nạp được trong phiên này: đọc thẳng SKILL.md và chạy `node <thư mục skill>/scripts/fll.js <file-log>',
    '     \'{"cmd":"snapshot"}\'` (thư mục skill: plugin/skills/feedback-log-lens trong repo).',
  ].join('\n');
}

function agentLimit(value, fallback) {
  const limit = Number(value);
  if (!Number.isFinite(limit) || limit <= 0) return fallback;
  return Math.min(AGENT_MAX_LIMIT, Math.floor(limit));
}

function agentClip(text, isFull) {
  const flat = String(text == null ? '' : text);
  if (isFull || flat.length <= AGENT_LINE_MAX) return { text: flat, more: 0 };
  return { text: flat.slice(0, AGENT_LINE_MAX), more: flat.length - AGENT_LINE_MAX };
}

// Đoạn của `text` để hiện: quanh chỗ khớp `matcher` / `needle` nếu có, không thì từ đầu.
function agentExcerpt(text, max, matcher, needle) {
  if (text.length <= max) return text;
  let at = -1;
  if (matcher) {
    const hit = matcher.exec(text);
    if (hit) at = hit.index;
  } else if (needle) {
    at = text.toLowerCase().indexOf(needle);
  }
  const start = at > AGENT_SNIPPET_LEAD ? Math.min(at - AGENT_SNIPPET_LEAD, text.length - max) : 0;
  return (start > 0 ? '…' : '') + text.slice(start, start + max) + (start + max < text.length ? '…' : '') +
    ' ⟨' + text.length + '⟩';
}

// Một dòng log thành MỘT chuỗi gọn: chỉ số, giờ, mức, module, luồng, nội dung — bỏ tiền tố ngày + "GMT+07:00"
// lặp lại trên mọi dòng. full = nguyên văn cả dòng (sau chỉ số), không cắt gì.
const AGENT_LEVEL_MARK = { ERROR: 'E', WARNING: 'W', INFO: 'I', DEBUG: 'D' };

function agentLine(entry, options) {
  const opts = options || {};
  if (opts.full) return entry.lineNo + ' ' + entry.raw;
  if (!entry.ts) return entry.lineNo + ' ' + agentExcerpt(entry.raw.trim(), opts.max || AGENT_LINE_MAX, opts.matcher, opts.needle);
  const head = entry.lineNo + ' ' + entry.time + ' ' + (AGENT_LEVEL_MARK[entry.level] || entry.level || '·') +
    (entry.module ? ' [' + entry.module + ']' : '') + (entry.flow ? ' {' + entry.flow + '}' : '');
  return head + ' ' + agentExcerpt(entry.message, opts.max || AGENT_LINE_MAX, opts.matcher, opts.needle);
}

// Dạng của một dòng, để gom những dòng chỉ khác nhau ở số / id: "gallery QR NBA parse nbaCount:0" ×56 là MỘT hàng.
function agentPatternKey(entry) {
  // Giữ số MỘT chữ số: nbaCount=0 với nbaCount=1 là hai chuyện khác hẳn — gộp chúng làm agent (lượt thử 2026-10-14,
  // log 6003384) không thấy 4 dòng nbaCount=1 giữa 52 dòng nbaCount=0. Số từ hai chữ số trở lên (giờ, id, thời
  // lượng) vẫn gom, không thì mỗi dòng một dạng.
  const text = (entry.ts ? entry.message : entry.raw).replace(/[0-9a-f]{8,}|\d{2,}/gi, '#').replace(/\s+/g, ' ').trim();
  return (entry.module ? '[' + entry.module + '] ' : '') + (entry.flow ? '{' + entry.flow + '} ' : '') + text.slice(0, 110);
}

// Danh sách TẤT CẢ dạng dòng (đã gom), nhiều nhất trước.
function agentPatternRows(hits) {
  const byKey = new Map();
  hits.forEach((entry) => {
    const key = agentPatternKey(entry);
    const row = byKey.get(key);
    if (row) {
      row.count += 1;
      row.last = entry.lineNo;
    } else {
      byKey.set(key, { key, count: 1, first: entry.lineNo, last: entry.lineNo });
    }
  });
  return Array.from(byKey.values()).sort((a, b) => b.count - a.count || a.first - b.first)
    .map((row) => '×' + row.count + ' i' + row.first + (row.last !== row.first ? '–' + row.last : '') + ' ' + row.key);
}

// Bản tóm trong một câu trả lời search: dạng NHIỀU nhất (để biết nhiễu nào cần loại) cộng dạng HIẾM nhất — dòng
// lỗi cần tìm thường chỉ xuất hiện một hai lần, chỉ lấy dạng nhiều nhất là đúng nó bị giấu đi. Muốn xem đủ mọi
// dạng: search {group:true} (phân trang bằng offset).
function agentPatterns(hits) {
  const all = agentPatternRows(hits);
  const common = Math.ceil(AGENT_PATTERN_MAX * 2 / 3);
  if (all.length <= AGENT_PATTERN_MAX) return { total: all.length, common: all, rare: [] };
  return { total: all.length, common: all.slice(0, common), rare: all.slice(-(AGENT_PATTERN_MAX - common)) };
}

// Số dòng agent thấy và gửi lên là SỐ DÒNG CỦA TRANG (entry.lineNo, cột số bên trái bảng log — panel cũng dùng
// số này), không phải chỉ số DOM đếm từ 0: lượt thử 2026-10-14 agent báo "dòng 4954" mà trên trang là hàng 4955,
// dev mở trang ra đọc nhầm sang dòng bên cạnh. Bên trong vẫn chạy bằng chỉ số DOM; đổi ở đúng hai đầu này.
function agentNo(data, index) {
  const entry = data.entries[index];
  return entry ? entry.lineNo : index + 1;
}

function agentIndex(data, lineNo) {
  const no = Math.floor(Number(lineNo));
  const guess = data.entries[no - 1];
  if (guess && guess.lineNo === no) return no - 1;
  const found = data.entries.findIndex((entry) => entry.lineNo === no);
  return found >= 0 ? found : no - 1;
}

// Danh sách chỉ số dòng có thể dài cả nghìn (một nhóm lỗi lặp suốt log): trả tổng số và vài dòng đầu.
function agentRefs(data, indices) {
  const list = (indices || []).filter((index) => index != null);
  return { count: list.length, first: list.slice(0, AGENT_REF_MAX).map((index) => agentNo(data, index)) };
}

function agentPage(rows, query, fallbackLimit) {
  const offset = Math.max(0, Math.floor(Number(query.offset) || 0));
  const limit = agentLimit(query.limit, fallbackLimit || AGENT_DEFAULT_LIMIT);
  return { total: rows.length, offset, rows: rows.slice(offset, offset + limit) };
}

function agentOverview(data) {
  const checks = data.checks ? data.checks.results : [];
  return {
    build: LENS_BUILD.hash,
    page: location.pathname + location.search,
    lines: data.entries.length,
    from: formatStamp(data.firstTs),
    to: formatStamp(data.lastTs),
    days: data.dayCount,
    sessions: data.sessionCount,
    levels: data.levels,
    errorGroups: data.groups.filter((group) => group.level === 'ERROR' && !group.noiseLabel).length,
    httpCalls: data.httpCalls.length,
    badHttpCalls: data.badHttpCalls.length,
    // Dòng ✓ cũng trả về: với agent, "đã kiểm và không thấy" là thứ để loại trừ, y như với người đọc panel.
    checks: checks.map((result) => {
      const row = { id: result.id, status: result.status, text: result.text, lines: agentRefs(data, result.lines) };
      if (result.detail) row.detail = result.detail;
      return row;
    }),
    ticket: buildTicketSummary(data),
    // Chữ user gõ lúc gửi và mô tả dev dán vào panel: mục tiêu của cuộc điều tra (xem AGENT_GUIDE).
    userFeedback: agentUserFeedback(data),
    devDescription: getAgentDesc().trim(),
  };
}

function agentGroups(data, query) {
  const level = query.level ? String(query.level).toUpperCase() : '';
  const needle = String(query.q || '').toLowerCase();
  const rows = data.groups
    .filter((group) => !level || group.level === level)
    // Lỗi của chính lớp đo lường chiếm quá nửa số dòng ERROR mà không phải lỗi user gặp: giấu mặc định.
    .filter((group) => query.noise || !group.noiseLabel)
    .filter((group) => !needle || (group.module + ' ' + group.sample).toLowerCase().indexOf(needle) >= 0)
    .map((group) => {
      const row = { level: group.level, module: group.module, count: group.indices.length,
        first: formatStamp(group.firstTs), last: formatStamp(group.lastTs),
        sample: agentClip(group.sample.replace(/\s+/g, ' '), false).text, lines: agentRefs(data, group.indices) };
      if (group.noiseLabel) row.noise = group.noiseLabel;
      return row;
    });
  return agentPage(rows, query);
}

function agentHttp(data, query) {
  const needle = String(query.q || '').toLowerCase();
  const source = query.bad === false ? data.httpCalls : data.badHttpCalls;
  const rows = source
    .filter((call) => !needle || String(call.url || '').toLowerCase().indexOf(needle) >= 0)
    .map((call) => ({ time: formatStamp(call.ts), method: call.method, host: call.host, path: call.path,
      status: call.status, errorCode: call.errorCode, error: call.error || '', ms: call.duration,
      req: call.reqIndex == null ? null : agentNo(data, call.reqIndex),
      res: call.resIndex == null ? null : agentNo(data, call.resIndex) }));
  const page = agentPage(rows, query);
  // Có bản app không ghi response cho call thành công; lúc đó `res: null` không nói lên gì.
  return Object.assign({ calls: data.httpCalls.length, bad: data.badHttpCalls.length,
    missingResponseIsMeaningful: !!(data.httpStats && data.httpStats.noResMeaningful) }, page);
}

function agentTimeline(data, query) {
  const kinds = Array.isArray(query.kinds) && query.kinds.length ? new Set(query.kinds) : null;
  const events = buildTimelineEvents(data)
    .filter((event) => !kinds || kinds.has(event.kind))
    .map((event) => {
      const row = { time: formatStamp(event.ts), kind: event.kind, title: event.title,
        detail: agentClip(event.detail || '', false).text,
        lines: (event.lines || (event.index != null ? [event.index] : [])).map((index) => agentNo(data, index)) };
      if (event.tsEnd) row.until = formatStamp(event.tsEnd);
      if (event.count > 1) row.count = event.count;
      return row;
    });
  const limit = agentLimit(query.limit, 60);
  // Vấn đề thường nằm ở cuối log, nên cắt thì giữ phần cuối.
  return { total: events.length, kinds: Object.keys(TIMELINE_KINDS), rows: events.slice(-limit) };
}

// Dùng lại entryMatches của bộ lọc để "tìm" ở đây và "lọc" trên panel không bao giờ ra hai kết quả, nhưng
// trên một bộ điều kiện RIÊNG: agent tìm thì không được đổi thứ người dùng đang thấy.
function agentSearch(data, query) {
  const text = String(query.q || '');
  let matcher = null;
  if (text && query.regex !== false) {
    try {
      matcher = new RegExp(text, 'i');
    } catch (error) {
      return { error: 'regex không hợp lệ: ' + /** @type {Error} */ (error).message };
    }
  }
  const compiled = { levels: new Set((query.levels || []).map((level) => String(level).toUpperCase())),
    modules: new Set(query.modules || []), session: query.session || null, skipDuplicate: false,
    timeFrom: null, timeTo: null, text, needle: text.toLowerCase(), matcher, isBadPattern: false };
  const flows = Array.isArray(query.flows) && query.flows.length ? new Set(query.flows) : null;
  const from = query.from != null ? agentIndex(data, query.from) : 0;
  const to = query.to != null ? agentIndex(data, query.to) : data.entries.length - 1;
  const hits = data.entries.filter((entry) => entry.domIndex >= from && entry.domIndex <= to &&
    (!flows || flows.has(entry.flow)) && entryMatches(entry, compiled, null));
  // group:true — không trả dòng, trả MỌI dạng dòng (gom số / id), phân trang: cách duyệt hết 1000 dòng khớp trong vài
  // trang mà không bỏ sót dạng hiếm nào.
  // Khoá đặt tên theo DẠNG, không dùng total/rows: agent từng đọc "total:40" thành "40 dòng" trong khi luồng có 240
  // dòng, rồi kết luận search đếm sai.
  if (query.group) {
    const page = agentPage(agentPatternRows(hits), query, 60);
    return { lines: hits.length, patternCount: page.total, offset: page.offset, patterns: page.rows };
  }
  const page = agentPage(hits, query);
  const lineOpts = { full: !!query.full, max: AGENT_SNIPPET_MAX, matcher, needle: matcher ? '' : compiled.needle };
  const result = Object.assign(page, { rows: page.rows.map((entry) => agentLine(entry, lineOpts)) });
  // Khi không hiện hết, hoặc nhiều tới mức ngân sách sẽ phải bớt hàng (agentFit chạy SAU, ở agentAnswer): lúc đó
  // agent cần biết phần chưa thấy gồm những dạng dòng nào để thu hẹp. Ít dòng thì đọc thẳng, khỏi thêm rác.
  if (hits.length > page.rows.length || hits.length > AGENT_PATTERN_MIN_HITS) result.patterns = agentPatterns(hits);
  return result;
}

// Luồng có nhãn [Flow: …] (entry.flow, parse ở 01-analyzer): gom theo tên để agent thấy ngay luồng nào có mặt.
function agentFlows(data, query) {
  const needle = String(query.q || '').toLowerCase();
  const byFlow = new Map();
  data.entries.forEach((entry) => {
    if (!entry.flow || (needle && entry.flow.toLowerCase().indexOf(needle) < 0)) return;
    let row = byFlow.get(entry.flow);
    if (!row) {
      row = { flow: entry.flow, count: 0, first: entry.lineNo, last: entry.lineNo, firstTs: 0, lastTs: 0, e: 0, w: 0 };
      byFlow.set(entry.flow, row);
    }
    row.count += 1;
    row.last = entry.lineNo;
    if (entry.ts) {
      if (!row.firstTs) row.firstTs = entry.ts;
      row.lastTs = entry.ts;
    }
    if (entry.level === 'ERROR') row.e += 1;
    if (entry.level === 'WARNING') row.w += 1;
  });
  const rows = Array.from(byFlow.values()).sort((a, b) => b.count - a.count)
    .map((row) => row.flow + ' ×' + row.count + ' i' + row.first + '–' + row.last + ' ' +
      formatClock(row.firstTs) + '–' + formatClock(row.lastTs) + ' E' + row.e + ' W' + row.w);
  return agentPage(rows, query, 30);
}

function agentLines(data, query) {
  const total = data.entries.length;
  let from;
  let to;
  let at = null;
  if (query.at != null) {
    if (!Number.isFinite(Number(query.at))) return { error: 'cần `at` hoặc cả `from` lẫn `to`' };
    at = agentIndex(data, query.at);
    from = at - (query.before != null ? Number(query.before) : 10);
    to = at + (query.after != null ? Number(query.after) : 10);
  } else {
    if (!Number.isFinite(Number(query.from)) || !Number.isFinite(Number(query.to))) {
      return { error: 'cần `at` hoặc cả `from` lẫn `to`' };
    }
    from = agentIndex(data, query.from);
    to = agentIndex(data, query.to);
  }
  if (!Number.isFinite(from) || !Number.isFinite(to)) return { error: 'cần `at` hoặc cả `from` lẫn `to`' };
  from = Math.max(0, Math.floor(from));
  to = Math.min(total - 1, Math.floor(to), from + AGENT_MAX_LIMIT - 1);
  // logLines chứ không phải total: agent từng đọc total (= số dòng CẢ log) thành "đã trả đủ".
  return { logLines: total, from: agentNo(data, from), to: agentNo(data, to),
    rows: data.entries.slice(from, to + 1).map((entry) => agentLine(entry, { full: !!query.full })),
    centerAt: at != null ? Math.max(0, at - from) : null };
}

function agentTrace(data, query) {
  const trace = buildFeatureTrace(data.entries, query.q);
  if (!trace) return { error: '`q` phải dài ít nhất ' + TRACE_MIN_QUERY + ' ký tự' };
  return { query: trace.query, total: trace.total, errorLines: trace.errorLines,
    lanes: trace.lanes.map((lane) => ({ id: lane.id, label: lane.label, count: lane.count,
      first: formatStamp(lane.firstTs), last: formatStamp(lane.lastTs), lines: agentRefs(data, lane.indices),
      errors: agentRefs(data, lane.errors),
      events: Array.from(lane.events.entries()).sort((a, b) => b[1] - a[1]).slice(0, AGENT_REF_MAX)
        .map((pair) => ({ event: pair[0], count: pair[1] })) })) };
}

// Lệnh DUY NHẤT đổi thứ người dùng đang thấy. Đi đúng đường của permalink (applyFilterPayload →
// applyFilter → setMatches) để không sinh ra một trạng thái mà link chia sẻ không tái hiện được.
function agentShow(data, query) {
  applyFilterPayload({ lv: (query.levels || []).map((level) => String(level).toUpperCase()),
    md: query.modules || [], q: query.q || '', re: query.regex === false ? 0 : 1, s: query.session || 0 });
  const result = applyFilter(false);
  const target = query.line != null ? data.entries[agentIndex(data, query.line)] : null;
  if (target) setMatches([target.domIndex], 'AI agent chỉ tới');
  else if (hasAnyFilterFacet()) setMatches(result.visible, 'dòng khớp bộ lọc');
  // Chưa mở panel (đang là pill) thì không có gì để vẽ lại; bảng log vẫn đã được lọc và cuộn tới dòng.
  if (lensState.el.body) renderTab();
  return { visible: result.visible.length, total: data.entries.length,
    line: target ? agentLine(target) : null, permalink: buildPermalink() };
}

function agentAnswer(query) {
  const cmd = query && query.cmd;
  if (!cmd || cmd === 'help') {
    const guide = buildAgentPrompt(lensState.data, null, true);
    /** @type {Object<string, any>} */
    let reply = { ok: true, guide };
    if (query && query.part != null) {
      const parts = Math.ceil(guide.length / AGENT_HELP_PART);
      const part = Math.min(parts, Math.max(1, Math.floor(Number(query.part)) || 1));
      reply = { ok: true, part, parts, text: guide.slice((part - 1) * AGENT_HELP_PART, part * AGENT_HELP_PART) };
    }
    return query && query.noQuery ? agentStripQuery(reply) : reply;
  }
  const data = lensState.data;
  if (!data) return { ok: false, error: 'chưa có log nào được quét (panel đã bị đóng? bấm Alt+L)' };
  const handlers = { overview: agentOverview, groups: agentGroups, http: agentHttp, timeline: agentTimeline,
    search: agentSearch, flows: agentFlows, lines: agentLines, trace: agentTrace, show: agentShow };
  if (!Object.prototype.hasOwnProperty.call(handlers, cmd)) {
    return { ok: false, error: 'không có lệnh "' + cmd + '"', commands: AGENT_COMMANDS.map((item) => item.cmd) };
  }
  const result = handlers[cmd](data, query);
  if (result.error) return { ok: false, error: result.error };
  const budget = query.budget == null && cmd === 'lines' ? AGENT_LINES_BUDGET : agentBudget(query.budget);
  const reply = agentFit(Object.assign({ ok: true, cmd }, result), budget, cmd === 'timeline', cmd === 'overview');
  delete reply.centerAt;
  return query.noQuery ? agentStripQuery(reply) : reply;
}

function agentBudget(value) {
  const budget = Number(value);
  if (!Number.isFinite(budget) || budget <= 0) return AGENT_DEFAULT_BUDGET;
  return Math.min(AGENT_MAX_BUDGET, Math.max(500, Math.floor(budget)));
}

// Ép câu trả lời vào ngân sách: bớt phần tử của các danh sách (rows trước — patterns là thứ giúp thu hẹp nên
// giữ lâu hơn), rồi mới cắt chuỗi dài. keepTail: timeline giữ các mốc CUỐI nên bớt từ đầu. Đo độ dài bằng
// cộng trừ từng phần tử chứ không stringify lại cả câu trả lời mỗi vòng.
const AGENT_TRUNCATED_HINT = 'vượt ngân sách — search: thu hẹp (regex, levels, flows, from/to) hoặc offset; lines: ' +
  'tăng budget nếu cần trọn đoạn';
// Chỗ chừa cho chính ghi chú `truncated` (gồm danh sách thứ đã cắt), để cả câu trả lời vẫn nằm trong ngân sách.
const AGENT_TRUNCATED_RESERVE = AGENT_TRUNCATED_HINT.length + 330;

// stringsFirst: overview — khối ticket dài ~3000 ký tự lặp lại ảnh chụp đã có trong prompt, còn các dòng kết luận
// là phần đáng giữ nhất; bớt danh sách trước thì mất sạch kết luận (đo trên trang demo: cắt cả 7 dòng).
// centerAt: lines {at} — bớt từ phía XA dòng `at` hơn, giữ chính dòng đó và quanh nó (bớt từ cuối từng làm mất
// đúng dòng cần đọc).
function agentFit(reply, fullBudget, keepTail, stringsFirst) {
  const centerAt = reply.centerAt;
  delete reply.centerAt;
  let size = JSON.stringify(reply).length;
  if (size <= fullBudget) return reply;
  const budget = fullBudget - AGENT_TRUNCATED_RESERVE;
  const cut = {};
  const trimStrings = () => {
    Object.keys(reply).filter((key) => typeof reply[key] === 'string' && reply[key].length > 300)
      .sort((a, b) => reply[b].length - reply[a].length).forEach((key) => {
        if (size <= budget) return;
        const keep = Math.max(200, reply[key].length - (size - budget) - 20);
        size -= reply[key].length - keep;
        reply[key] = reply[key].slice(0, keep) + '…';
        cut[key] = 'cắt chuỗi';
      });
  };
  if (stringsFirst) trimStrings();
  ['rows', 'patterns', 'lanes', 'checks'].forEach((key) => {
    const list = reply[key];
    if (!Array.isArray(list) || size <= budget) return;
    const before = list.length;
    let center = key === 'rows' && centerAt != null ? centerAt : -1;
    let headCut = 0;
    let tailCut = 0;
    while (list.length && size > budget) {
      const fromStart = center >= 0 ? center >= list.length - 1 - center : keepTail;
      const removed = fromStart ? list.shift() : list.pop();
      if (fromStart) {
        headCut += 1;
        center -= 1;
      } else {
        tailCut += 1;
      }
      size -= JSON.stringify(removed).length + 1;
    }
    // lines: from/to phải nói đúng đoạn còn lại sau khi bớt.
    if (key === 'rows' && typeof reply.from === 'number' && typeof reply.to === 'number') {
      reply.from += headCut;
      reply.to -= tailCut;
    }
    cut[key] = before - list.length;
  });
  // Còn vượt thì chỉ có thể do chuỗi dài: cắt chuỗi dài nhất.
  if (size > budget) trimStrings();
  // Đặt LÊN ĐẦU và nói bằng lời: ghi chú nằm cuối JSON thì AI đọc lướt dễ bỏ qua, rồi kết luận "không có X" từ
  // một trang chưa đủ.
  let shown = '';
  if (Array.isArray(reply.rows) && typeof reply.total === 'number') shown = 'chỉ hiện ' + reply.rows.length + '/' + reply.total + ' dòng. ';
  else if (Array.isArray(reply.patterns) && typeof reply.patternCount === 'number') {
    shown = 'chỉ hiện ' + reply.patterns.length + '/' + reply.patternCount + ' DẠNG dòng (của ' + reply.lines + ' dòng). ';
  } else if (Array.isArray(reply.rows) && reply.from != null) shown = 'chỉ hiện ' + reply.rows.length + ' dòng quanh dòng đã hỏi. ';
  const warning = '⚠ CHƯA ĐỦ: ' + shown + 'Phần bị ẩn có thể chứa đúng thứ bạn cần — KHÔNG kết luận "không có" từ câu ' +
    'trả lời này; xem patterns, dùng group:true, offset, hoặc thu hẹp.';
  return Object.assign({ warning }, reply, { truncated: { budget: fullBudget, cut, hint: AGENT_TRUNCATED_HINT } });
}

// Cắt query string CHỈ ngay sau URL — regex chung kiểu /\?\S*/ ăn luôn dấu "?" của dòng kết luận "? …".
function agentStripQuery(reply) {
  return JSON.parse(JSON.stringify(reply).replace(/(https?:\/\/[^\s?"'\\<>]+)\?[^\s"'\\<>\]]*/g, '$1?…'));
}

// Ô "Chạy lệnh AI" trên panel: user dán lệnh AI đưa, tool chạy rồi copy kết quả để dán lại — cho AI không mở
// được trang mà khỏi phải mở Console. Chỉ nhận JSON (một lệnh hoặc mảng lệnh) và đưa thẳng vào agentAnswer,
// KHÔNG chạy code: AI đọc log của người dùng thật, một dòng log có thể dụ nó đưa ra code lạ, và chạy code từ ô
// này là chạy với quyền của trang. Cũng không làm được nếu muốn: bản extension (MV3) bị CSP chặn
// eval / new Function (suy ra từ policy ở docs/notes/ai-agent.md, chưa thử riêng).
// Nhận thêm dạng Console `fll({...})` / `copy(await fll({...}))` khi bên trong là JSON hợp lệ — AI quen tay
// đưa dạng đó, bắt user sửa tay thì mất đúng cái tiện của ô này.
function parseAgentCommands(text) {
  const raw = String(text || '').trim();
  if (!raw) return { error: 'chưa có lệnh' };
  const calls = [];
  const re = /fll\(\s*(\{[\s\S]*?\})\s*\)/g;
  let hit = re.exec(raw);
  while (hit) {
    calls.push(hit[1]);
    hit = re.exec(raw);
  }
  try {
    if (calls.length) {
      const queries = calls.map((item) => JSON.parse(item));
      return { queries, isList: queries.length > 1 };
    }
    const parsed = JSON.parse(raw);
    const queries = Array.isArray(parsed) ? parsed : [parsed];
    if (!queries.length || queries.some((item) => !item || typeof item !== 'object' || Array.isArray(item))) {
      return { error: 'mỗi lệnh phải là một object, vd {"cmd":"search","q":"timeout"}' };
    }
    return { queries, isList: Array.isArray(parsed) };
  } catch (error) {
    return { error: 'không đọc được — cần JSON, vd {"cmd":"search","q":"timeout"}' };
  }
}

// Trả về chuỗi để copy: kết quả của một lệnh, hoặc mảng kết quả theo đúng thứ tự lệnh.
function runAgentCommands(text) {
  const parsed = parseAgentCommands(text);
  if (parsed.error) return { error: parsed.error };
  // Chia ngân sách của ô cho từng lệnh: tổng chữ user phải dán tay không vượt AGENT_BOX_BUDGET, trừ khi lệnh tự
  // đặt budget (AI đã được dặn chỉ làm vậy khi thật cần).
  const share = Math.min(AGENT_DEFAULT_BUDGET, Math.floor(AGENT_BOX_BUDGET / parsed.queries.length));
  const replies = parsed.queries.map((query) => {
    try {
      return agentAnswer(query.budget ? query : Object.assign({}, query, { budget: share }));
    } catch (error) {
      return { ok: false, error: String(/** @type {Error} */ (error).message || error) };
    }
  });
  const out = JSON.stringify(parsed.isList ? replies : replies[0]);
  return { count: replies.length, text: out, chars: out.length };
}

// Hai bản cùng chạy trên một tab (bản của trang và bản extension) đều nghe sự kiện này; chỉ bản đang giữ
// quyền mới trả lời, không thì hai bên ghi đè lên cùng một thuộc tính bằng hai kết quả phân tích khác bản.
function handleAgentAsk() {
  if (!isLensOwner()) return;
  const html = document.documentElement;
  let reply;
  try {
    reply = agentAnswer(JSON.parse(html.getAttribute(AGENT_ASK_ATTR) || '{}'));
  } catch (error) {
    reply = { ok: false, error: String(/** @type {Error} */ (error).message || error) };
  }
  html.setAttribute(AGENT_REPLY_ATTR, JSON.stringify(reply));
  document.dispatchEvent(new Event(AGENT_REPLY_EVENT));
}

// Đặt sẵn `window.fll` để agent (và người gõ console) gọi thẳng, khỏi phải dán đoạn JS.
// Chỉ bản nhúng trong trang (hạng 1) làm được ở đây: nó chạy ở page world nên `window` là window của trang.
// Bản extension (hạng 2) ở isolated world, gán ở đây trang không thấy — việc đó do extension/agent-bridge.js
// làm, khai `"world": "MAIN"` trong manifest. Từng chèn một thẻ <script> inline từ bản extension: trên trang
// admin thật (2026-10-14) bị chặn — "Executing inline script violates the following Content Security Policy
// directive 'script-src 'self' … chrome-extension://…/'". Chuỗi `chrome-extension://` trong policy cho thấy
// đó là CSP mà trình duyệt áp cho chính extension MV3, không phải của trang (suy luận, chưa kiểm riêng).
function exposeAgentGlobal() {
  if (LENS_RANK !== 1) return;
  const page = /** @type {any} */ (window);
  if (typeof page.fll !== 'function') page.fll = agentFll;
}

// Gửi prompt cho ai: 'skill' = agent chạy lệnh trên máy (Claude Code, Codex) dùng skill trên file log; 'chat' =
// chatbot / agent có trình duyệt (ChatGPT, Gemini, Claude in Chrome) — prompt tự đủ. Nhớ lựa chọn lần trước.
const AGENT_MODE_KEY = 'fll.agentMode';

function getAgentMode() {
  try {
    return localStorage.getItem(AGENT_MODE_KEY) === 'chat' ? 'chat' : 'skill';
  } catch (error) {
    return 'skill';
  }
}

function setAgentMode(mode) {
  try {
    localStorage.setItem(AGENT_MODE_KEY, mode === 'chat' ? 'chat' : 'skill');
  } catch (error) {
    // Riêng tư: chỉ không nhớ lựa chọn.
  }
}

// Tấm hỏi mô tả lỗi, mở khi bấm nút chính. Ô nhập từng nằm thường trực trên nút nhưng chìm, dev không để ý
// (người dùng tool, 2026-10-14) — hỏi đúng lúc copy thì không ai bỏ sót, mà vẫn copy không mô tả được bằng một nút.
// Điền sẵn mô tả đã lưu cho feedback này.
function renderAgentDescSheet() {
  return '<textarea class="fll-in fll-agentdesc" id="fll-agentdesc" rows="5" spellcheck="false" ' +
    'placeholder="Dán mô tả lỗi từ QC / ticket: màn nào, làm gì, thấy gì, lúc nào">' +
    escapeHtml(getAgentDesc()) + '</textarea>' +
    '<div class="fll-agentmode">' + [
      ['skill', 'Agent có skill', 'Claude Code, Codex — đọc file log tải từ trang bằng skill feedback-log-lens; prompt kèm cách cài skill'],
      ['chat', 'Chatbot / trình duyệt', 'ChatGPT, Gemini, Claude in Chrome… — prompt tự đủ: gọi fll trên trang, hoặc đưa lệnh để bạn dán vào ô Chạy lệnh AI'],
    ].map((item) => '<label data-tip="' + escapeHtml(item[2]) + '"><input type="radio" name="fll-agentmode" value="' + item[0] + '"' +
      (getAgentMode() === item[0] ? ' checked' : '') + '>' + item[1] + '</label>').join('') + '</div>' +
    '<div class="fll-row" style="justify-content:flex-end">' +
    // Nhãn nói thẳng việc nút làm: "Bỏ qua" từng bị đọc thành "thôi không copy nữa" (người dùng tool, 2026-10-14).
    // Huỷ hẳn thì đã có nút × của tấm.
    '<button class="fll-btn" data-act="copyAgentGuide" data-value="skip" data-tip="AI sẽ hỏi lại bạn lỗi cần ' +
    'tìm là gì; mô tả đã lưu (nếu có) vẫn giữ.">Copy không kèm mô tả</button>' +
    '<button class="fll-btn pri" data-act="copyAgentGuide" data-value="with">Copy kèm mô tả</button></div>';
}
