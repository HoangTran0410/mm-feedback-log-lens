// @ts-check
// Thư viện phép kiểm: mỗi phép kiểm là một hàm thuần (data, phiên) → kết quả hoặc null, chạy một lần
// trong attachInsights và vẽ thành khối "kết luận" ở đầu tab Tổng quan.
//
// Vì sao có file này: dùng tool trên feedback thật (autoId=5963565, home không render feature nào) thì
// tool chỉ cho manh mối, còn root cause — hai host chết suốt 12 ngày trong khi host khác trả lời — phải
// tự viết JS gom theo host mới thấy. Tool có đủ dữ liệu nhưng không có phép SO SÁNH nào: host với host,
// phiên với phiên. Mỗi phép kiểm ở đây là một đường đã tìm ra bug bằng tay, kèm số đo trên chính log đó.
//
// Luật câu chữ: CHỈ QUAN SÁT. "m.mservice.io 0/6 có phản hồi" là quan sát; "DNS bị chặn" là suy đoán,
// không được viết. Khối này đi vào ticket, cùng luật với buildTicketSummary.
//
// Luật thêm phép kiểm: chỉ thêm khi đã tìm ra một bug thật bằng đúng đường đó. Không viết "phòng khi".
//
// Kết quả: { id, status: 'fail' | 'ok' | 'unknown', text, lines: number[], rank, section?, detail? }
//   detail   = dòng phụ nhỏ dưới câu chính (danh sách API…), tuỳ chọn
//   section  = "<tab>:<tên mục>" (tuỳ chọn): mục trên panel nói kỹ hơn về điều này, renderer vẽ link "mục ›".
//   null     = phép kiểm không áp dụng cho log này, không nói gì cả
//   unknown  = muốn nói mà log không đủ dữ liệu (điểm mù) — khác null
//   rank     = thứ tự trong cùng một status, nhỏ đứng trước

const CHECK_DEAD_HOST_MIN_TIMEOUTS = 2;
const CHECK_ALIVE_HOST_MIN_REQUESTS = 3;
const RE_TIMEOUT_URL = /Request timeout has expired \[url=(https?:\/\/[^\],\s]+)/;
const RE_DYN_ENDPOINT = /Attempting to fetch (https?:\/\/[^/\s]+)\S* from endpoint (\d)/;

// Phiên user gửi feedback = phiên cuối cùng trong log (phiên chứa lastTs).
function feedbackSession(data) {
  const sessions = data.sessions || [];
  return sessions.length ? sessions[sessions.length - 1] : null;
}

function checkHostOf(url) {
  try {
    return new URL(url).host;
  } catch (error) {
    return '';
  }
}

function checkPathOf(url) {
  try {
    return new URL(url).pathname;
  } catch (error) {
    return url;
  }
}

// "a, b, c, +N": tối đa `max` đường dẫn, nhiều lần nhất trước. Bỏ dấu "/" đầu cho gọn — panel rộng 480px.
function checkListPaths(paths, max) {
  const sorted = Array.from(paths).sort((a, b) => b[1] - a[1]);
  const shown = sorted.slice(0, max).map((pair) => pair[0].replace(/^\//, '') + (pair[1] > 1 ? ' ×' + pair[1] : ''));
  return shown.join(', ') + (sorted.length > max ? ', +' + (sorted.length - max) : '');
}

function checkSessionOf(data, index) {
  const entry = index == null ? null : data.entries[index];
  return entry ? entry.session : null;
}

function checkCallAnchor(call) {
  return call.reqIndex != null ? call.reqIndex : call.resIndex;
}

// Đếm theo host: request, phản hồi tốt, timeout, lỗi khác — trong một phiên hoặc cả log. Timeout không chỉ
// nằm ở dòng [Module: HTTP]: các module khác (NotificationRepository, home: fetchXbanner, AppFeatureUpdater)
// tự ghi "Request timeout has expired [url=…]" cho request của mình mà không có dòng RequestPayload nào —
// trên log thật 113 dòng như vậy so với 18 dòng ở [Module: HTTP].
function hostStats(data, sessionIndex) {
  const stats = new Map();
  const bump = (host) => {
    let row = stats.get(host);
    if (!row) {
      // paths: đường dẫn nào timeout bao nhiêu lần trên host này — để dòng kết luận kể tên API, không đặc
      // cách API nào (bản đầu có phép kiểm riêng cho cornerstone vì tưởng nó là layout home — sai).
      row = { host, req: 0, ok: 0, timeout: 0, err: 0, lines: [], paths: new Map() };
      stats.set(host, row);
    }
    return row;
  };
  const bumpPath = (row, path) => row.paths.set(path, (row.paths.get(path) || 0) + 1);
  data.httpCalls.forEach((call) => {
    if (sessionIndex != null && checkSessionOf(data, checkCallAnchor(call)) !== sessionIndex) return;
    const row = bump(call.host);
    if (call.reqIndex != null) {
      row.req += 1;
      row.lines.push(call.reqIndex);
    }
    if (call.resIndex != null) {
      row.lines.push(call.resIndex);
      if (call.error) {
        if (/timeout/i.test(call.error)) {
          row.timeout += 1;
          bumpPath(row, call.path);
        } else row.err += 1;
      } else if ((call.status && call.status >= 400) || call.errorCode > 0) row.err += 1;
      else row.ok += 1;
    }
  });
  data.entries.forEach((entry) => {
    if (entry.http || !entry.raw || entry.raw.indexOf('Request timeout has expired') < 0) return;
    if (sessionIndex != null && entry.session !== sessionIndex) return;
    const hit = RE_TIMEOUT_URL.exec(entry.raw);
    if (!hit) return;
    const row = bump(checkHostOf(hit[1]));
    row.timeout += 1;
    row.lines.push(entry.domIndex);
    bumpPath(row, checkPathOf(hit[1]));
  });
  stats.forEach((row) => {
    row.lines = Array.from(new Set(row.lines)).sort((a, b) => a - b);
  });
  return stats;
}

function checkIsDeadHost(row) {
  return row.ok === 0 && row.timeout >= CHECK_DEAD_HOST_MIN_TIMEOUTS;
}

// Host "sống" = có phản hồi tốt; hoặc — trên log không ghi response thành công — có nhiều request mà không
// timeout nào. Thiếu vế sau thì trên log đó host nào cũng "0 phản hồi" và không so được gì.
function checkIsAliveHost(row, httpStats) {
  if (row.ok > 0) return true;
  return !httpStats.noResMeaningful && row.req >= CHECK_ALIVE_HOST_MIN_REQUESTS &&
    row.timeout === 0 && row.err === 0;
}

// Gom chỉ số dòng từ nhiều hàng. Hàng của hostStats gọi là `lines`, hàng của 02m/02i gọi là `indices` —
// đã dính: gọi `row.lines` trên hàng của 02m ra [undefined], panel hiện "1 dòng" mà bấm không đi đâu.
function checkLinesOf(rows) {
  const all = rows.reduce((acc, row) => acc.concat(row.lines || row.indices || []), []);
  return Array.from(new Set(all.filter((index) => Number.isInteger(index)))).sort((a, b) => a - b);
}

// Đo trên log thật: m.mservice.io 0/102 request có phản hồi (131 timeout), miniapp-version.momocdn.net
// 11/12 lần fail — trong khi auth.momo.vn, api.momo.vn, MQTT trả lời trong <1s, ở cả 11 lần mở app. API
// widget CNS, themes và features của home đều nằm trên hai host chết đó (cái nào quyết định feature grid thì
// CHƯA XÁC MINH — CNS là cache-first). Phép kiểm này chỉ nói host nào chết, host nào sống, và chuyện
// đó có ở các phiên trước không — KHÔNG đoán vì sao (DNS, VPN, ISP đều là suy đoán).
function checkHostReach(data, session) {
  if (!data.httpCalls.length) return null;
  const stats = hostStats(data, session.index);
  if (!stats.size) {
    return { id: 'host-reach', status: 'unknown', rank: 5, lines: [],
      text: 'Phiên này không có request HTTP nào.' };
  }
  const rows = Array.from(stats.values());
  const dead = rows.filter(checkIsDeadHost).sort((a, b) => b.timeout - a.timeout);
  const alive = rows.filter((row) => checkIsAliveHost(row, data.httpStats));
  if (!dead.length) {
    return { id: 'host-reach', status: 'ok', rank: 1, lines: [],
      text: 'HTTP: ' + rows.length + ' host, không host nào chết (' +
        rows.reduce((n, row) => n + row.timeout, 0) + ' timeout)' };
  }
  if (!alive.length) {
    const allPaths = new Map();
    dead.forEach((row) => row.paths.forEach((count, path) => allPaths.set(path, (allPaths.get(path) || 0) + count)));
    return { id: 'host-reach', status: 'unknown', rank: 1, lines: checkLinesOf(dead),
      text: 'Mọi host đều timeout (' + dead.map((row) => row.host).join(', ') +
        ') — không có host nào trả lời để so.',
      detail: allPaths.size ? 'timeout: ' + checkListPaths(allPaths, 4) : '' };
  }
  const describeDead = (row) => row.host + ' ' + (data.httpStats.noResMeaningful
    ? row.ok + '/' + row.req + ' có phản hồi (' + row.timeout + ' timeout)'
    : row.timeout + ' timeout / ' + row.req + ' request');
  const describeAlive = (row) => row.host + (row.ok ? ' trả lời' : ' ' + row.req + ' request không timeout');
  // So với các phiên trước: cùng host đó có chết ở bao nhiêu phiên khác không? "Giống hệt 10/10 lần trước"
  // và "chỉ ở phiên này" dẫn tới hai hướng tìm khác hẳn nhau.
  const others = data.sessions.filter((other) => other.index !== session.index);
  let same = 0;
  others.forEach((other) => {
    const past = hostStats(data, other.index);
    if (dead.some((row) => past.has(row.host) && checkIsDeadHost(past.get(row.host)))) same += 1;
  });
  const history = !others.length ? ''
    : same === others.length ? ' Giống hệt ' + same + '/' + others.length + ' lần mở app trước.'
      : same ? ' Cũng thấy ở ' + same + '/' + others.length + ' lần mở app trước.'
        : ' Chỉ ở phiên này; ' + others.length + ' lần mở app trước không thấy.';
  const deadPaths = new Map();
  dead.forEach((row) => row.paths.forEach((count, path) => deadPaths.set(path, (deadPaths.get(path) || 0) + count)));
  return { id: 'host-reach', status: 'fail', rank: 0, lines: checkLinesOf(dead), section: 'iss:Call HTTP',
    text: 'Mạng chết theo host: ' + dead.map(describeDead).join(', ') + ' — cùng lúc ' +
      alive.slice(0, 3).map(describeAlive).join(', ') + '.' + history,
    detail: deadPaths.size ? 'timeout: ' + checkListPaths(deadPaths, 4) : '' };
}

// Lúc user CHỤP MÀN gửi feedback, request nào đang chờ chưa có phản hồi? Đó là quan sát trả lời thẳng "sao
// màn hình trống lúc đó", và áp cho MỌI API — không đặc cách API nào. Bản đầu có phép kiểm riêng cho
// cornerstone-portal-api/v1/home vì tưởng nó là layout home; đọc code app (GetCornerstoneUseCase.initPortal:
// chỉ nuôi khối widget CNS, cache-first) thì không phải, và 6 API khác cùng timeout mà chỉ một cái được nêu
// tên là tuỳ tiện. Bài học thứ hai: mệnh đề "khi request còn treo" bản cũ so với CUỐI LOG (lastTs) nên
// chưa bao giờ đúng — mốc phải là event user_screenshot; trên log thật nó nằm 46s TRƯỚC cuối log (09:32:32,
// log kết thúc 09:33:18), và lúc đó 4 request đang chờ, sau đó đều timeout.
const RE_SHOT_EVENT = /event: feature_app_platform \| params: \{[^}]*action=user_screenshot/;

function checkShotTs(data, session) {
  const shot = data.entries.find((entry) => entry.session === session.index && entry.raw &&
    entry.raw.indexOf('user_screenshot') >= 0 && RE_SHOT_EVENT.test(entry.raw));
  return shot && shot.ts ? { ts: shot.ts, index: shot.domIndex } : null;
}

function checkPendingAtShot(data, session) {
  const shot = checkShotTs(data, session);
  if (!shot) return null;
  const pending = data.httpCalls.filter((call) => {
    if (call.reqIndex == null || !call.ts || call.ts > shot.ts) return false;
    if (checkSessionOf(data, call.reqIndex) !== session.index) return false;
    if (call.resIndex === null) return data.httpStats.noResMeaningful || !!call.error;
    const resTs = data.entries[call.resIndex].ts;
    return !!resTs && resTs > shot.ts;
  });
  if (!pending.length) {
    return { id: 'pending-at-shot', status: 'ok', rank: 2, lines: [shot.index],
      text: 'không request nào đang treo lúc user chụp màn (' + formatClock(shot.ts, data) + ')' };
  }
  const later = (call) => {
    // "Không thấy trong log", không phải "không bao giờ": đây là kết quả của phép ghép request/response, mà
    // phép ghép từng sai (cặp ngược xa, xem HTTP_REVERSED_MAX_LINES) — câu chữ không được chắc hơn bằng chứng.
    if (call.resIndex === null) return 'không thấy phản hồi trong log';
    if (call.error) return /timeout/i.test(call.error) ? 'timeout' : 'lỗi';
    return 'có phản hồi';
  };
  const outcomes = new Map();
  pending.forEach((call) => outcomes.set(later(call), (outcomes.get(later(call)) || 0) + 1));
  const paths = new Map();
  pending.forEach((call) => paths.set(call.path, (paths.get(call.path) || 0) + 1));
  return { id: 'pending-at-shot', status: 'fail', rank: 1, section: 'iss:Call HTTP',
    lines: [shot.index].concat(pending.reduce((all, call) =>
      all.concat([call.reqIndex, call.resIndex].filter((index) => index != null)), [])).sort((a, b) => a - b),
    text: 'Lúc user chụp màn (' + formatClock(shot.ts, data) + ') có ' + pending.length +
      ' request đang chờ, sau đó ' + Array.from(outcomes, (pair) => pair[1] + ' ' + pair[0]).join(', ') + '.',
    detail: checkListPaths(paths, 4) };
}

// DynamicConfig có hai endpoint. Đo trên log thật: endpoint 1 (momocdn.net) fail 11/12 lần, endpoint 2
// (momoapp.vn) — cùng API — lấy được 10/11 lần. Đó là dấu hiệu "chết theo host" nhìn từ một góc khác, và
// là bằng chứng rằng đường dự phòng có tác dụng.
function checkConfigFallback(data, session) {
  const lines = data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    entry.raw.indexOf('@@DynamicConfig') >= 0);
  if (!lines.length) return null;
  const hosts = {};
  let failed1 = false;
  let failed2 = false;
  let ok1 = false;
  let ok2 = false;
  const evidence = [];
  lines.forEach((entry) => {
    const raw = entry.raw;
    const ep = raw.indexOf('Attempting to fetch') >= 0 ? RE_DYN_ENDPOINT.exec(raw) : null;
    if (ep) hosts[ep[2]] = checkHostOf(ep[1]);
    if (raw.indexOf('All attempts failed for endpoint 1') >= 0) {
      failed1 = true;
      evidence.push(entry.domIndex);
    }
    if (raw.indexOf('All attempts failed for endpoint 2') >= 0) {
      failed2 = true;
      evidence.push(entry.domIndex);
    }
    if (raw.indexOf('Successfully fetched from endpoint 1') >= 0) {
      ok1 = true;
      evidence.push(entry.domIndex);
    }
    if (raw.indexOf('Successfully fetched from endpoint 2') >= 0) {
      ok2 = true;
      evidence.push(entry.domIndex);
    }
  });
  const name = (ep) => hosts[ep] || 'endpoint ' + ep;
  if (ok1) {
    return { id: 'config-fallback', status: 'ok', rank: 3, lines: evidence,
      text: 'Config lấy được từ endpoint 1 (' + name(1) + ')' };
  }
  if (failed1 && ok2) {
    return { id: 'config-fallback', status: 'fail', rank: 2, lines: evidence,
      text: 'Config chỉ lấy được qua endpoint dự phòng: ' + name(1) + ' fail, ' + name(2) + ' OK.' };
  }
  if (failed1 && failed2) {
    return { id: 'config-fallback', status: 'fail', rank: 2, lines: evidence,
      text: 'Không lấy được config: cả ' + name(1) + ' lẫn ' + name(2) + ' đều fail.' };
  }
  return null;
}

function checkSessionLines(data, session, needle) {
  return data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    entry.raw.indexOf(needle) >= 0);
}

// Ngưỡng "không thấy setTokenAvailable" CHƯA XÁC MINH trên diện rộng — mới thấy một log, refresh xong sau
// 0.5s. Không đặt ngưỡng thời gian, chỉ hỏi có/không trong phiên.
function checkAuthRefresh(data, session) {
  const starts = checkSessionLines(data, session, 'refreshToken >> start');
  if (!starts.length) return null;
  const done = checkSessionLines(data, session, 'setTokenAvailable');
  const lines = starts.concat(done).map((entry) => entry.domIndex).sort((a, b) => a - b);
  if (done.length) {
    return { id: 'auth-refresh', status: 'ok', rank: 4, lines,
      text: 'Đăng nhập OK (refresh token ' + formatClock(done[0].ts || done[0].windowTs, data) + ')' };
  }
  return { id: 'auth-refresh', status: 'fail', rank: 1, lines,
    text: 'Refresh token không xong: bắt đầu ' + formatClock(starts[0].ts, data) +
      ', không thấy setTokenAvailable trong phiên.' };
}

// Lỗi do chính miniapp báo về (02m) — chỗ hiếm hoi trong log nói thẳng "lỗi gì" bằng câu người đọc được.
function checkMiniAppError(data, session) {
  const rows = (data.miniAppErrors.rows || [])
    .filter((row) => row.indices.some((index) => checkSessionOf(data, index) === session.index));
  if (!rows.length) {
    return { id: 'miniapp-error', status: 'ok', rank: 5, lines: [], text: 'không lỗi miniapp báo về' };
  }
  return { id: 'miniapp-error', status: 'fail', rank: 1, lines: checkLinesOf(rows), section: 'iss:Lỗi miniapp báo về',
    text: rows.length + ' lỗi miniapp tự báo trong phiên: ' + rows.slice(0, 3)
      .map((row) => row.appId + (row.code ? ' · code ' + row.code : '')).join(', ') + '.' };
}

// Đổi bản app / đổi máy giữa log: mọi con số cộng dồn của cả log đang trộn hai bên. Đo trên log thật:
// người dùng nâng cấp 5.13.1 → 5.15.0 giữa log, panel ghi bản HAY GẶP NHẤT — tức bản cũ.
function checkAppChanged(data) {
  const env = data.environment;
  if (!env || !env.available) return null;
  const changed = (env.changed || [])
    .filter((field) => ['app_code', 'deviceid', 'device-name'].indexOf(field.key) >= 0);
  if (!changed.length) {
    return { id: 'app-changed', status: 'ok', rank: 6, lines: [], text: 'một máy, một bản app suốt log' };
  }
  // Mũi tên "→" đi theo THỜI GIAN: danh sách giá trị của 02i xếp theo số lần (bản hay gặp nhất trước),
  // in thẳng ra thì "5.15.0 → 5.13.1" — ngược chiều nâng cấp. Xếp lại theo dòng gặp đầu tiên; giá trị từ
  // đường quét dự phòng không có chỉ số dòng thì đứng cuối.
  const firstLine = (item) => (item.indices && item.indices.length ? item.indices[0] : Infinity);
  const inOrder = (field) => field.values.slice().sort((a, b) => firstLine(a) - firstLine(b));
  return { id: 'app-changed', status: 'fail', rank: 3, section: 'sum:Máy & môi trường',
    lines: checkLinesOf(changed.reduce((all, field) => all.concat(field.values), [])),
    text: 'Đổi giữa log: ' + changed
      .map((field) => field.label + ' ' + inOrder(field).map((item) => item.value).join(' → ')).join('; ') + '.' };
}

function checkDuplicatedLog(data) {
  if (!data.duplicate) return null;
  return { id: 'duplicated-log', status: 'fail', rank: 0, lines: [],
    text: 'Log bị nối đôi: ' + data.duplicate.length + ' dòng lặp lại nguyên xi — mọi con số đang đếm gấp đôi.' };
}

// Dấu hiệu crash / ANR của cả hai nền tảng. Sàng bằng indexOf từng mảnh trước regex.
const RE_CRASH = /FATAL EXCEPTION|AndroidRuntime|SIGABRT|SIGSEGV|EXC_BAD_ACCESS|Application Not Responding|\bANR\b/;
const CRASH_NEEDLES = ['FATAL', 'SIG', 'ANR', 'EXC_BAD', 'Not Responding'];

function checkCrash(data, session) {
  const hits = data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    CRASH_NEEDLES.some((needle) => entry.raw.indexOf(needle) >= 0) && RE_CRASH.test(entry.raw));
  if (!hits.length) return { id: 'crash', status: 'ok', rank: 5, lines: [], text: 'không crash' };
  return { id: 'crash', status: 'fail', rank: 0, lines: hits.map((entry) => entry.domIndex),
    text: 'Crash trong phiên lúc ' + formatClock(hits[0].ts, data) + ': ' + hits[0].message.slice(0, 90) + '.' };
}

function checkTimeOrder(data) {
  if (!data.outOfOrder) return null;
  return { id: 'time-order', status: 'unknown', rank: 9, lines: [],
    text: data.outOfOrder + ' dòng có timestamp lùi — thứ tự dòng không phải thứ tự thời gian.' };
}

// Điểm mù: log không ghi response thành công (xem computeHttpStats). Đứng ĐẦU danh sách vì nó đổi cách đọc
// mọi con số HTTP bên dưới — người đọc phải biết trước.
function checkNoSuccessResponse(data) {
  const stats = data.httpStats;
  if (!stats || stats.noResMeaningful) return null;
  return { id: 'no-success-response', status: 'unknown', rank: 0, lines: [], section: 'iss:Call HTTP',
    text: 'Không đếm được "thiếu response": bản app này không ghi ResponsePayload cho call thành công (' +
      stats.requests + ' request, ' + stats.successes + ' response thành công).' };
}

// Trường máy & môi trường có trong log nhưng KHÔNG có dòng nào trong phiên gửi feedback: giá trị panel
// đang hiện là của phiên trước, không phải lúc gửi. Bug thật (autoId=5973339): panel ghi "Múi giờ
// Asia/Ho_Chi_Minh" như sự thật, trong khi giá trị đó thấy lần cuối 09:34:47 — 1h14m trước phiên gửi
// (10:48:05 → 10:48:25), phiên đó có 0 dòng mang múi giờ (header M-Timezone chỉ ghi ở request GET), và
// tester đã đổi máy sang Asia/Bangkok. Mọi trường khác đều có 4–8 dòng trong phiên gửi. Đi tìm bug theo
// con số đó mất hai vòng.
// Trả về [{ field, value, index, ts }] — value/index/ts là của lần CUỐI thấy trong cả log.
function envStaleFields(data, session) {
  const env = data.environment;
  if (!env || !env.watched || !session || (data.sessions || []).length < 2) return [];
  const stale = [];
  env.watched.forEach((field) => {
    /** @type {{ value: string, index: number, ts: number } | null} */
    let last = null;
    let inSession = false;
    field.values.forEach((item) => {
      (item.indices || []).forEach((index) => {
        const entry = data.entries[index];
        if (!entry) return;
        if (entry.session === session.index) inSession = true;
        if (!last || index > last.index) last = { value: item.value, index, ts: entry.ts };
      });
    });
    if (last && !inSession) stale.push({ field, value: last.value, index: last.index, ts: last.ts });
  });
  return stale;
}

function checkEnvStale(data, session) {
  const stale = envStaleFields(data, session);
  if (!stale.length) return null;
  return { id: 'env-stale', status: 'unknown', rank: 2, section: 'sum:Máy & môi trường',
    lines: stale.map((item) => item.index),
    text: 'Không có trong phiên gửi feedback: ' + stale
      .map((item) => item.field.label + ' (lần cuối ' + formatClock(item.ts, data) + ': ' + item.value + ')')
      .join('; ') + ' — giá trị trên panel là của phiên trước.' };
}

// Log chứa lần gửi feedback TRƯỚC: phần đầu log đã được gửi (và có thể đã được xem) ở feedback khác.
// Bug thật (autoId=5973339): log mang trọn log của feedback 5973289, kể cả dòng gửi lúc 10:04:37 — đọc cả
// log là đọc lại chuyện cũ, và "múi giờ Asia/Ho_Chi_Minh" nằm ở chính phần cũ đó. Đọc 02p.
function checkPriorFeedback(data) {
  const prior = data.feedbackSubmits ? data.feedbackSubmits.prior : [];
  if (!prior.length) return null;
  const last = prior[prior.length - 1];
  return { id: 'prior-feedback', status: 'unknown', rank: 1, lines: prior.map((item) => item.index),
    text: 'Log chứa ' + prior.length + ' lần gửi feedback trước (' + prior
      .map((item) => formatClock(item.ts, data) + (item.label ? ' · ' + item.label : '')).join('; ') +
      ') — phần trước ' + formatClock(last.ts, data) + ' đã được gửi ở feedback khác.' };
}

const CHECKS = [
  { id: 'prior-feedback', run: checkPriorFeedback },
  { id: 'no-success-response', run: checkNoSuccessResponse },
  { id: 'host-reach', run: checkHostReach },
  { id: 'pending-at-shot', run: checkPendingAtShot },
  { id: 'config-fallback', run: checkConfigFallback },
  { id: 'auth-refresh', run: checkAuthRefresh },
  { id: 'miniapp-error', run: checkMiniAppError },
  { id: 'app-changed', run: checkAppChanged },
  { id: 'env-stale', run: checkEnvStale },
  { id: 'duplicated-log', run: checkDuplicatedLog },
  { id: 'crash', run: checkCrash },
  { id: 'time-order', run: checkTimeOrder },
];

// Nhãn ngắn cho thanh duyệt khi bấm một dòng ✗ ("1/5 · host chết").
const CHECK_LABELS = {
  'prior-feedback': 'lần gửi trước',
  'no-success-response': 'không ghi response',
  'host-reach': 'host chết',
  'pending-at-shot': 'treo lúc chụp màn',
  'config-fallback': 'config dự phòng',
  'auth-refresh': 'refresh token',
  'miniapp-error': 'lỗi miniapp',
  'app-changed': 'đổi giữa log',
  'env-stale': 'giá trị cũ',
  'duplicated-log': 'log nối đôi',
  crash: 'crash',
  'time-order': 'timestamp lùi',
};

const CHECK_STATUS_ORDER = { fail: 0, unknown: 1, ok: 2 };

function runChecks(data) {
  const session = feedbackSession(data);
  if (!session) return { session: null, results: [] };
  const results = [];
  CHECKS.forEach((check) => {
    const result = check.run(data, session);
    if (result) results.push(result);
  });
  results.sort((a, b) => (CHECK_STATUS_ORDER[a.status] - CHECK_STATUS_ORDER[b.status]) || (a.rank - b.rank));
  return { session, results };
}

// Xếp theo ĐỘ HIẾM, không theo số lần. Đo trên log thật: nhóm số 1 theo số lần là "AUTHEN AppVarz" 2640
// lần — có ở mọi phiên, vô nghĩa; dòng quyết định "get cornerstone server failed" xuất hiện 1 lần. Cái lặp
// nhiều nhất gần như luôn là cái ít thông tin nhất. Thứ tự ưu tiên: có trong phiên gửi feedback → có ở ít
// phiên (log một phiên thì bỏ tiêu chí này) → gần lúc gửi → nhiều lần. Trả về mảng MỚI, cùng object, để
// data-group="indexOf" ở renderer vẫn trỏ đúng.
function rankGroupsByRarity(groups, data) {
  const session = feedbackSession(data);
  const total = (data.sessions || []).length;
  groups.forEach((group) => {
    const seen = new Set();
    group.indices.forEach((index) => seen.add(data.entries[index].session));
    group.sessionHits = seen.size;
    group.sessionTotal = total;
    group.inFeedbackSession = !!session && seen.has(session.index);
  });
  return groups.slice().sort((a, b) => {
    if (a.level !== b.level) return a.level === 'ERROR' ? -1 : 1;
    if (a.inFeedbackSession !== b.inFeedbackSession) return a.inFeedbackSession ? -1 : 1;
    if (total > 1 && a.sessionHits !== b.sessionHits) return a.sessionHits - b.sessionHits;
    if ((a.lastTs || 0) !== (b.lastTs || 0)) return (b.lastTs || 0) - (a.lastTs || 0);
    return b.indices.length - a.indices.length;
  });
}
