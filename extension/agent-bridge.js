// SINH TỰ ĐỘNG bởi tools/agent-bridge.js (build.sh gọi) — đừng sửa tay. Nguồn: src/04b-agent.js.
// Đặt sẵn window.fll ở page world cho AI agent / console; giao thức xem docs/notes/ai-agent.md.
(function () {
  if (typeof window.fll === 'function') return;
  const fll = async function agentFll(query) {
    const html = document.documentElement;
    html.removeAttribute('data-fll-reply');
    html.setAttribute('data-fll-ask', JSON.stringify(query));
    document.dispatchEvent(new Event('fll:ask'));
    if (!html.hasAttribute('data-fll-reply')) await new Promise((done) => setTimeout(done, 300));
    const reply = html.getAttribute('data-fll-reply');
    return reply ? JSON.parse(reply) : { ok: false, error: 'Feedback Log Lens không trả lời: chưa nạp, ' +
      'chưa ở trang feedback detail, hoặc bảng log chưa render xong' };
  };
  window.fll = fll;
}());
