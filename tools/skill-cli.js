// sinh scripts/fll.js của skill: chính extension/lens.js chạy bằng node trên FILE log (nút tải log của trang
// feedback), cùng bộ lệnh với `fll` trên trang. build.sh gọi file này, SAU khi đã có extension/lens.js.
//
// Vì sao: agent không có trình duyệt (Claude Code, Codex…) hoặc có nhưng công cụ cắt kết quả (Claude in Chrome
// cắt ~1.100–1.500 ký tự, chặn chuỗi key=value — lượt thử 2026-10-14) thì đọc log qua trang rất chật. Có file log
// thì grep làm được phần search / lines, nhưng ghép HTTP, tách phiên, nhãn nhiễu, kết luận thì không — script này
// giữ lại phần đó. Một nguồn duy nhất: lấy nguyên lens.js, không viết lại engine.
//
// DOM giả giống test/run.js: mỗi dòng file là một hàng bảng log, số dòng = số dòng trong file (khớp `grep -n`).
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const OUT = path.join(REPO, 'plugin', 'skills', 'feedback-log-lens', 'scripts', 'fll.js');

const lens = fs.readFileSync(path.join(REPO, 'extension', 'lens.js'), 'utf8');
const exportLine = 'globalThis.__LENS={analyzeLog,attachInsights,lensState,agentAnswer,agentSnapshot,' +
  'AGENT_COMMANDS,LENS_BUILD};';
const wired = lens.replace(/\n\}\)\(\);\s*$/, '\n' + exportLine + '\n})();\n');
if (wired === lens) throw new Error('khong chen duoc dong export vao IIFE cua extension/lens.js');

const head = String.raw`#!/usr/bin/env node
// SINH TỰ ĐỘNG bởi tools/skill-cli.js (build.sh gọi) — đừng sửa tay. Nguồn: extension/lens.js của
// Feedback Log Lens, chạy bằng node trên file log tải từ trang feedback detail.
//
//   node fll.js <file-log> '{"cmd":"overview"}' ['{"cmd":"search","q":"timeout"}' ...]
//   node fll.js <file-log> help
//
// Mỗi lệnh in một dòng JSON. Số dòng vào / ra = số dòng trong file (khớp grep -n). Không cần cài gì ngoài node.
'use strict';
const fs = require('fs');

const CLI_DEFAULT_BUDGET = 12000;
const args = process.argv.slice(2);
if (args.length < 2) {
  process.stderr.write('Cách dùng: node fll.js <file-log> \'{"cmd":"overview"}\' [lệnh khác …]  ·  node fll.js <file-log> help\n');
  process.exit(2);
}

const noop = () => {};
let rows = [];
const makeRow = (text) => ({ textContent: text, children: [], parentElement: null,
  classList: { add: noop, remove: noop, toggle: noop }, getBoundingClientRect: () => ({ top: 0, height: 10 }) });
const attrs = new Map();
const store = new Map();
global.document = {
  querySelectorAll: (sel) => (String(sel).indexOf('logRow') >= 0 ? rows : []),
  querySelector: () => null,
  documentElement: { getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null), setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k), hasAttribute: (k) => attrs.has(k), classList: { add: noop, remove: noop, toggle: noop } },
  scrollingElement: { scrollTop: 0, clientHeight: 400, scrollHeight: 4000, classList: { add: noop, remove: noop, toggle: noop },
    getBoundingClientRect: () => ({ top: 0, bottom: 400 }) },
  body: { appendChild: noop }, getElementById: () => null,
  createElement: () => ({ style: {}, appendChild: noop, setAttribute: noop, classList: { add: noop } }),
  addEventListener: noop, dispatchEvent: noop, contains: () => false, activeElement: null,
};
global.location = { origin: 'file://', pathname: args[0], search: '', hash: '' };
global.window = { addEventListener: noop, removeEventListener: noop, innerHeight: 800, innerWidth: 1200, location: global.location,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k), clear: () => store.clear() } };
global.localStorage = global.window.localStorage;
global.alert = noop;
global.setInterval = () => 0;
global.clearInterval = noop;
global.setTimeout = () => 0;
Object.defineProperty(globalThis, 'navigator', { value: { clipboard: null }, configurable: true, writable: true }); // Node ≥ 21 có navigator chỉ-getter, gán thẳng sẽ ném TypeError
`;

const tail = String.raw`
const L = globalThis.__LENS;
let text;
try {
  text = fs.readFileSync(args[0], 'utf8');
} catch (error) {
  process.stderr.write('Không đọc được file log: ' + error.message + '\n');
  process.exit(2);
}
const lines = text.replace(/\r\n?/g, '\n').split('\n');
if (lines.length && lines[lines.length - 1] === '') lines.pop();
rows = lines.map(makeRow);
const data = L.attachInsights(L.analyzeLog(2000));
data.gapThresholdLabel = L.lensState.gapThresholdMs / 1000 + 's';
L.lensState.data = data;
L.lensState.view = data;

args.slice(1).forEach((arg) => {
  let query;
  if (arg === 'help') query = { cmd: 'help' };
  else {
    try {
      query = JSON.parse(arg);
    } catch (error) {
      process.stdout.write(JSON.stringify({ ok: false, error: 'không đọc được JSON: ' + arg }) + '\n');
      return;
    }
  }
  let reply;
  if (!query || query.cmd === 'help') {
    reply = { ok: true, tool: L.LENS_BUILD.hash, file: args[0], logLines: data.entries.length,
      commands: L.AGENT_COMMANDS.filter((item) => item.cmd !== 'show' && item.cmd !== 'help')
        .map((item) => item.cmd + (item.args ? ' ' + item.args : '') + ' — ' + item.does)
        .concat(['snapshot — ảnh chụp ngắn: máy, bản app, kết luận ✗ / ? kèm dòng, điều log không trả lời được']) };
  } else if (query.cmd === 'snapshot') {
    reply = { ok: true, cmd: 'snapshot', tool: L.LENS_BUILD.hash, logLines: data.entries.length, text: L.agentSnapshot(data) };
  } else if (query.cmd === 'show') {
    reply = { ok: false, error: 'show chỉ có trên trang (đưa dòng lên panel); với file, báo cáo bằng số dòng' };
  } else {
    reply = L.agentAnswer(Object.assign({ budget: CLI_DEFAULT_BUDGET }, query));
  }
  process.stdout.write(JSON.stringify(reply) + '\n');
});
`;

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, head + wired + tail);
fs.chmodSync(OUT, 0o755);
