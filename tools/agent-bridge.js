// sinh extension/agent-bridge.js: file extension khai `"world": "MAIN"` trong manifest để đặt sẵn
// `window.fll` ở page world. build.sh gọi file này.
//
// Bản extension chạy ở isolated world nên không tự đặt được biến cho trang; file này thì trình duyệt nạp thẳng
// vào page world, không cần chèn script inline. Chữ của hàm lấy từ AGENT_SNIPPET trong src/04b-agent.js —
// một nguồn duy nhất, không viết tay lại ở đây.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const REPO = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(REPO, 'src', '04b-agent.js'), 'utf8');
// Cả file chỉ khai hằng và hàm ở top-level; chạy nó trong một context gần rỗng rồi đọc hằng ra. Bản hướng
// dẫn (AGENT_GUIDE) có nhắc ROW_SELECTOR của 01-analyzer.js; ở đây chỉ cần AGENT_SNIPPET nên cho nó một giá
// trị tạm thay vì nạp cả file kia.
const context = { ROW_SELECTOR: '' };
vm.runInNewContext(src + '\n;globalThis.__snippet = AGENT_SNIPPET;', context);

const out = [
  '// SINH TỰ ĐỘNG bởi tools/agent-bridge.js (build.sh gọi) — đừng sửa tay. Nguồn: src/04b-agent.js.',
  '// Đặt sẵn window.fll ở page world cho AI agent / console; giao thức xem docs/notes/ai-agent.md.',
  '(function () {',
  "  if (typeof window.fll === 'function') return;",
  '  ' + context.__snippet.split('\n').join('\n  '),
  '  window.fll = fll;',
  '}());',
  '',
].join('\n');
fs.writeFileSync(path.join(REPO, 'extension', 'agent-bridge.js'), out);
