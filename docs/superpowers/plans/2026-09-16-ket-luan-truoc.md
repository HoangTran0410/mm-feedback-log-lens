# Khối "Kết luận trước" — kế hoạch thực thi

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> Đã thực thi 2026-09-16. Sau đó `home-layout` đổi tên thành `cns-portal` và bỏ câu "Home không có layout" — xem `docs/notes/ket-luan.md`.

**Goal:** Tab Tổng quan mở đầu bằng một khối kết luận (✗ / ? / ✓) tính trên phiên user gửi feedback, có bằng chứng bấm được; các phép kiểm sống trong một thư viện mà mỗi lần tìm bug bằng tay thành công thì thêm một cái.

**Architecture:** Một module mới `src/02n-checks.js` chứa các hàm thuần `(data, session) → kết quả | null`, chạy một lần trong `attachInsights` và ghi vào `data.checks`. Renderer `renderChecksBlock()` ở `04-tabs.js` vẽ khối; ticket chép các dòng ✗/? vào mục `### Kết luận`. Xếp hạng "Lỗi nổi bật" theo độ hiếm (có ở bao nhiêu phiên, gần lúc gửi không) thay cho số lần. `isBadHttpCall` tự hiệu chỉnh khi log không ghi response thành công.

**Tech Stack:** JavaScript thuần, không import/export (build.sh nối thành một IIFE), `// @ts-check`, test bằng `node test/run.js` qua `./build.sh`.

**Spec:** `docs/superpowers/specs/2026-09-16-ket-luan-truoc-design.md`

## Global Constraints

- Không `import`/`export` trong `src/`; tên file quyết định thứ tự nối (`02n` đứng sau `02m`, trước `03a`).
- Comment tiếng Việt có dấu. Không `title=`, chỉ `data-tip`. Không `.fll-hint` trong Tổng quan sau Task 4.
- Câu chữ trên panel và ticket: **chỉ quan sát**, không "nguyên nhân là X". Có phép thử quét chữ "nguyên nhân".
- Mọi phép kiểm sàng `indexOf` trước regex; tổng chi phí `runChecks` < 30ms trên 10k dòng (đo trên trang admin thật, ghi vào CLAUDE.md).
- Khối kết luận đọc `lensState.data` (cả log), không đọc view đang lọc.
- Sau mỗi task: `./build.sh` phải in `N/N phep thu OK` và `kiểu OK (tsc)`.
- Không commit trong plan này trừ khi người dùng bảo (họ chưa bảo).

---

### Task 1: Nhận ra response lỗi/timeout, và tự hiệu chỉnh "không thấy response"

**Files:**
- Modify: `src/01-analyzer.js` (`parseHttpFields`, `makeHttpCall`, `pairHttpSides`, `isBadHttpCall`, `analyzeLog`)
- Modify: `src/02e-derive.js` (`deriveStats(entries, gaps, httpStats)`)
- Modify: `src/03c-filter.js:164`, `src/02j-summary.js:97` (truyền `data.httpStats`)
- Test: `test/run.js`

**Interfaces:**
- Produces: `entry.http.error: string|null` (chuỗi sau `--error:`), `call.error: string|null`,
  `data.httpStats = { requests, responses, successes, noResMeaningful }`,
  `isBadHttpCall(call, httpStats?)`, `deriveStats(entries, gaps, httpStats?)`.

- [ ] **Step 1: Viết phép thử hỏng** — thêm vào `test/run.js` trước khối `/* --- ngày trên mốc giờ */`:

```js
/* ----------------------------------------- HTTP: response lỗi, và log không ghi response thành công */

// Đo trên log production 8848 dòng (autoId=5963565): 99 dòng request, 19 dòng response và CẢ 19 đều là
// "--error: Request timeout has expired" — 0 response thành công. Bản app đó không ghi ResponsePayload cho
// call thành công (SOF_IN_HOME_MSG có dữ liệu về, thấy ở dòng SOF-MANAGER, mà không có ResponsePayload).
// Bản cũ: timeout KHÔNG bị coi là bất thường (status null, errorCode null) còn 84 call "no res" thì bị —
// tức đếm ngược.
const dongReq = (ts, url) => '2026-01-02 ' + ts + ' GMT+07:00 WARNING [Module: HTTP] [Method: POST] [URL: ' +
  url + '] [RequestPayload: --encrypted: false --body: {"a":1} --header: {"x":"y"}]';
const dongTimeout = (ts, url) => '2026-01-02 ' + ts + ' GMT+07:00 ERROR   [Module: HTTP] [Method: POST] [URL: ' +
  url + '] [ResponsePayload: --error: Request timeout has expired [url=' + url + ', request_timeout=20000 ms]]';
const dongResOk = (ts, url) => '2026-01-02 ' + ts + ' GMT+07:00 INFO    [Module: HTTP] [Method: POST] [URL: ' +
  url + '] [ResponsePayload: --status: 200 --body: {"errorCode":0}]';
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongReq('10:00:01:000', 'https://m.demo.io/home'),
  dongTimeout('10:00:21:000', 'https://m.demo.io/home'),
  dongReq('10:00:02:000', 'https://api.demo.vn/sof'),
].map(makeRow);
scan();
check('response --error: la call bat thuong, va mang chu loi', () => {
  const calls = L.lensState.data.httpCalls;
  const home = calls.find((call) => call.path === '/home');
  ok(home.error && home.error.indexOf('Request timeout') === 0, 'call.error: ' + home.error);
  ok(L.isBadHttpCall(home), 'timeout phai la bat thuong');
});
check('log co it request (<20) thi "khong thay response" van la bat thuong nhu cu', () => {
  const d = L.lensState.data;
  eq(d.httpStats.requests, 2, 'so request');
  eq(d.httpStats.successes, 0, 'khong response thanh cong');
  eq(d.httpStats.noResMeaningful, true, 'it request qua, chua ket luan duoc gi -> giu luat cu');
  eq(d.badHttpCalls.length, 2, 'ca timeout lan no-res');
});
// 25 request, 0 response thành công: "no res" không nói lên gì, chỉ còn timeout là bất thường.
rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK']
  .concat(Array.from({ length: 25 }, (v, i) => dongReq('10:00:' + String(10 + i).padStart(2, '0') + ':000',
    'https://api.demo.vn/call' + i)))
  .concat([dongTimeout('10:00:59:000', 'https://api.demo.vn/call3')])
  .map(makeRow);
scan();
check('log khong ghi response thanh cong: "no res" khong tinh la bat thuong, timeout van tinh', () => {
  const d = L.lensState.data;
  eq(d.httpStats.requests, 25, 'so request');
  eq(d.httpStats.noResMeaningful, false, 'nhieu request ma 0 response thanh cong');
  eq(d.badHttpCalls.length, 1, 'chi con call timeout');
  ok(L.renderSummaryTab().indexOf('HTTP bất thường') >= 0, 'the van hien');
});
// Có response thành công thì luật cũ vẫn đúng.
rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK']
  .concat(Array.from({ length: 25 }, (v, i) => dongReq('10:00:' + String(10 + i).padStart(2, '0') + ':000',
    'https://api.demo.vn/call' + i)))
  .concat([dongResOk('10:00:59:000', 'https://api.demo.vn/call3')])
  .map(makeRow);
scan();
check('co response thanh cong thi "no res" van la bat thuong', () => {
  const d = L.lensState.data;
  eq(d.httpStats.successes, 1, 'mot response thanh cong');
  eq(d.httpStats.noResMeaningful, true, 'no-res co nghia');
  eq(d.badHttpCalls.length, 24, '24 call khong co response');
});
rows = fixture.build().map(makeRow);
scan();
```

- [ ] **Step 2: Chạy `./build.sh`** — mong: hỏng ở `call.error` (undefined) và `d.httpStats` (undefined).

- [ ] **Step 3: Hiện thực**

`src/01-analyzer.js`:

```js
// sau RE_ERRCODE
// Response lỗi của ktor: "--error: Request timeout has expired [url=…, request_timeout=20000 ms]". Không có
// status, không có errorCode — bản cũ vì thế KHÔNG coi timeout là bất thường.
const RE_HTTP_ERROR = /--error:\s*(.+?)\]?\s*$/;

// trong parseHttpFields, trước return:
  const error = body.indexOf('--error:') >= 0 ? RE_HTTP_ERROR.exec(body) : null;
// và trong object trả về:
    error: error ? error[1].trim() : null,

// makeHttpCall: thêm
    error: http.error,
// pairHttpSides, sau call.errorCode = res.http.errorCode:
    call.error = res.http.error;

// Đếm trên CẢ LOG một lần, không theo view: có bản app không ghi ResponsePayload cho call thành công (đo:
// 99 request, 0 response thành công trên autoId=5963565). Khi đó "không thấy response" không nói lên gì.
// Dưới 20 request thì chưa kết luận được gì, giữ luật cũ.
function computeHttpStats(entries) {
  let requests = 0;
  let responses = 0;
  let successes = 0;
  entries.forEach((entry) => {
    const http = entry.http;
    if (!http) return;
    if (http.direction === 'res') {
      responses += 1;
      if (!http.error && (http.status == null || http.status < 400) && !(http.errorCode > 0)) successes += 1;
    } else requests += 1;
  });
  return { requests, responses, successes, noResMeaningful: successes > 0 || requests < 20 };
}

function isBadHttpCall(call, httpStats) {
  if (call.error) return true;
  if (call.resIndex === null) return !httpStats || httpStats.noResMeaningful;
  if (call.status && call.status >= 400) return true;
  return call.errorCode != null && call.errorCode !== 0;
}

// analyzeLog: trước `return Object.assign({`
  const httpStats = computeHttpStats(entries);
// trong object: thêm `httpStats,` và đổi đuôi thành
  }, deriveStats(entries, timeline.gaps, httpStats));
```

`src/02e-derive.js`: `function deriveStats(entries, gaps, httpStats)` và
`badHttpCalls: httpCalls.filter((call) => isBadHttpCall(call, httpStats)),`.

`src/03c-filter.js:164`: `deriveStats(subset, data.gaps, data.httpStats)`.
`src/02j-summary.js:97`: `deriveStats(entries, data.gaps, data.httpStats)`.

- [ ] **Step 4: `./build.sh`** — mong: tất cả OK. Nếu phép thử cũ nào về `badHttpCalls` đổi số, đọc lại phép thử đó: fixture của nó có ≥ 20 request và 0 response thành công không? Nếu có thì đó là hành vi mới đúng, sửa số trong phép thử kèm một dòng comment vì sao.

---

### Task 2: Thư viện phép kiểm — khung + `host-reach` + `home-layout` + `config-fallback`

**Files:**
- Create: `src/02n-checks.js`
- Modify: `src/02a-insights.js` (`attachInsights`: `data.checks = runChecks(data)`)
- Test: `test/run.js` (thêm `runChecks,hostStats,feedbackSession` vào dòng export)

**Interfaces:**
- Produces:
  - `feedbackSession(data)` → phần tử cuối `data.sessions` hoặc `null`.
  - `hostStats(data, sessionIndex)` → `Map<host, { req, ok, timeout, err, lines: number[] }>`; `sessionIndex == null` = cả log.
  - Mỗi phép kiểm `(data, session) → { id, status: 'fail'|'ok'|'unknown', text, lines, rank } | null`.
  - `runChecks(data)` → `{ session, results: Result[] }`, `results` xếp fail → unknown → ok, trong cùng status theo `rank` tăng dần.
  - `CHECKS: { id, run }[]`.

- [ ] **Step 1: Phép thử hỏng**

```js
/* ------------------------------------------------------------- phép kiểm: kết luận trước */

// Tái tạo hình dạng đã đo trên autoId=5963565: hai host chết (timeout 20s, không bao giờ trả lời) trong khi
// host khác trả lời; API layout home nằm trên host chết; DynamicConfig fail endpoint 1 rồi lấy được ở
// endpoint 2. Lặp lại ở hai phiên để phép kiểm nói được "giống hệt phiên trước".
const dongDyn = (ts, host, ep) => '2026-01-02 ' + ts + ' GMT+07:00 INFO     @@DynamicConfig :: Attempting to fetch https://' +
  host + '/v1/configs/vn.demo?appVersionCode=1&os=android&osVersion=28&devicePerformance=low-end from endpoint ' + ep;
function phienChetHost(gio) {
  const t = (s) => gio + ':' + s;
  return [
    '2026-01-02 ' + t('00:00:010') + ' GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    dongDyn(t('00:00:500'), 'cfg-chet.demo', 1),
    '2026-01-02 ' + t('00:03:000') + ' GMT+07:00 INFO     @@DynamicConfig :: All attempts failed for endpoint 1: Failed to fetch config: io.ktor.client.plugins.HttpRequestTimeoutException',
    dongDyn(t('00:03:100'), 'cfg-song.demo', 2),
    '2026-01-02 ' + t('00:03:400') + ' GMT+07:00 INFO     @@DynamicConfig :: Successfully fetched from endpoint 2',
    '2026-01-02 ' + t('00:02:000') + ' GMT+07:00 INFO    [Module: AUTHEN] @@ auth >> refreshToken >> start',
    '2026-01-02 ' + t('00:02:500') + ' GMT+07:00 INFO    [Module: AUTHEN] @@ refreshToken >> setTokenAvailable with reason REFRESH_TOKEN',
    dongReq(t('00:03:000'), 'https://m.chet.io/cornerstone-portal-api/v1/home'),
    dongReq(t('00:04:000'), 'https://api.song.vn/sof'),
    dongResOk(t('00:04:300'), 'https://api.song.vn/sof'),
    dongReq(t('00:05:000'), 'https://m.chet.io/xbanner/get'),
    dongTimeout(t('00:23:000'), 'https://m.chet.io/cornerstone-portal-api/v1/home'),
    '2026-01-02 ' + t('00:23:100') + ' GMT+07:00 ERROR   [Method: CORNERSTONE] get cornerstone server failed === HttpRequestTimeoutException',
    dongTimeout(t('00:25:000'), 'https://m.chet.io/xbanner/get'),
    '2026-01-02 ' + t('00:26:000') + ' GMT+07:00 ERROR   [Module: NotificationRepository] Request timeout has expired [url=https://m.chet.io/noti, request_timeout=20000 ms]',
  ];
}
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
renderAll('log chet theo host');
check('feedbackSession la phien cuoi', () => {
  const s = L.feedbackSession(L.lensState.data);
  eq(s.index, 2, 'phien 2');
});
check('hostStats: dem request / phan hoi / timeout theo host, ke ca timeout ghi o module khac', () => {
  const stats = L.hostStats(L.lensState.data, 2);
  const chet = stats.get('m.chet.io');
  eq(chet.req, 2, 'hai request toi host chet');
  eq(chet.ok, 0, 'khong phan hoi');
  eq(chet.timeout, 3, 'hai timeout HTTP + mot timeout o NotificationRepository');
  eq(stats.get('api.song.vn').ok, 1, 'host song co phan hoi');
  ok(chet.lines.length >= 5, 'phai giu dong bang chung');
});
check('host-reach: ✗ khi co host chet trong khi host khac tra loi, va noi ro giong phien truoc', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'host-reach');
  eq(r.status, 'fail', 'trang thai');
  ok(r.text.indexOf('m.chet.io') >= 0 && r.text.indexOf('api.song.vn') >= 0, 'phai neu ca host chet lan host song: ' + r.text);
  ok(r.text.indexOf('0/2') >= 0, 'so request/phan hoi: ' + r.text);
  ok(r.text.indexOf('1/1 lần mở app trước') >= 0, 'so voi phien truoc: ' + r.text);
  ok(r.lines.length >= 5, 'bang chung');
  ok(r.text.indexOf('nguyên nhân') < 0, 'khong duoc ket luan nguyen nhan');
});
check('home-layout: ✗ khi cornerstone home timeout, kem moc gio', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'home-layout');
  eq(r.status, 'fail', 'trang thai');
  ok(r.text.indexOf('cornerstone-portal-api/v1/home') >= 0 && r.text.indexOf('10:10:23') >= 0, r.text);
});
check('config-fallback: ✗ khi endpoint 1 fail va endpoint 2 OK, neu ten ca hai host', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'config-fallback');
  eq(r.status, 'fail', 'trang thai');
  ok(r.text.indexOf('cfg-chet.demo') >= 0 && r.text.indexOf('cfg-song.demo') >= 0, r.text);
});
check('ket qua xep fail truoc, ok sau', () => {
  const st = L.lensState.data.checks.results.map((x) => x.status);
  const firstOk = st.indexOf('ok');
  ok(firstOk < 0 || st.slice(firstOk).every((s) => s === 'ok'), 'ok phai nam cuoi: ' + st.join(','));
});
// Log mọi host đều trả lời: host-reach ✓, home-layout ✓, config-fallback null (không có DynamicConfig).
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongReq('10:00:01:000', 'https://m.song.io/cornerstone-portal-api/v1/home'),
  dongResOk('10:00:01:400', 'https://m.song.io/cornerstone-portal-api/v1/home'),
  dongReq('10:00:02:000', 'https://api.song.vn/sof'),
  dongResOk('10:00:02:300', 'https://api.song.vn/sof'),
].map(makeRow);
scan();
check('moi host deu tra loi: host-reach ✓, home-layout ✓, config-fallback khong ap dung', () => {
  const byId = (id) => L.lensState.data.checks.results.find((x) => x.id === id);
  eq(byId('host-reach').status, 'ok', 'host');
  eq(byId('home-layout').status, 'ok', 'home');
  ok(!byId('config-fallback'), 'khong co dong DynamicConfig thi khong noi gi');
});
rows = fixture.build().map(makeRow);
scan();
check('fixture chinh: runChecks khong nga, khong co ket qua nao thieu text', () => {
  const c = L.lensState.data.checks;
  ok(c && Array.isArray(c.results), 'co checks');
  ok(c.results.every((r) => r.text && r.id && r.status), 'moi ket qua du truong');
});
```

- [ ] **Step 2: `./build.sh`** — hỏng vì `feedbackSession is not defined` (ở dòng export).

- [ ] **Step 3: Hiện thực `src/02n-checks.js`**

```js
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

const CHECK_DEAD_HOST_MIN_TIMEOUTS = 2;
const CHECK_ALIVE_HOST_MIN_REQUESTS = 3;
const RE_TIMEOUT_URL = /Request timeout has expired \[url=(https?:\/\/[^\],\s]+)/;
const RE_DYN_ENDPOINT = /Attempting to fetch (https?:\/\/[^/\s]+)\S* from endpoint (\d)/;
const RE_CRASH = /FATAL EXCEPTION|AndroidRuntime|SIGABRT|SIGSEGV|EXC_BAD_ACCESS|Application Not Responding|\bANR\b/;

// Phiên user gửi feedback = phiên cuối cùng trong log (phiên chứa lastTs).
function feedbackSession(data) {
  const sessions = data.sessions || [];
  return sessions.length ? sessions[sessions.length - 1] : null;
}

function checkHostOf(url) {
  try { return new URL(url).host; } catch (error) { return ''; }
}

function checkSessionOf(data, index) {
  const entry = index == null ? null : data.entries[index];
  return entry ? entry.session : null;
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
      row = { host, req: 0, ok: 0, timeout: 0, err: 0, lines: [] };
      stats.set(host, row);
    }
    return row;
  };
  data.httpCalls.forEach((call) => {
    const anchor = call.reqIndex != null ? call.reqIndex : call.resIndex;
    if (sessionIndex != null && checkSessionOf(data, anchor) !== sessionIndex) return;
    const row = bump(call.host);
    if (call.reqIndex != null) { row.req += 1; row.lines.push(call.reqIndex); }
    if (call.resIndex != null) {
      row.lines.push(call.resIndex);
      if (call.error) row[/timeout/i.test(call.error) ? 'timeout' : 'err'] += 1;
      else if ((call.status && call.status >= 400) || call.errorCode > 0) row.err += 1;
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
  });
  stats.forEach((row) => { row.lines = Array.from(new Set(row.lines)).sort((a, b) => a - b); });
  return stats;
}

function checkIsDeadHost(row) {
  return row.ok === 0 && row.timeout >= CHECK_DEAD_HOST_MIN_TIMEOUTS;
}

// Host "sống" = có phản hồi tốt; hoặc — trên log không ghi response thành công — có nhiều request mà không
// timeout nào. Không có noResMeaningful thì host nào cũng "0 phản hồi" và không so được gì.
function checkIsAliveHost(row, httpStats) {
  if (row.ok > 0) return true;
  return !httpStats.noResMeaningful && row.req >= CHECK_ALIVE_HOST_MIN_REQUESTS && row.timeout === 0 && row.err === 0;
}

function checkHostReach(data, session) {
  if (!data.httpCalls.length) return null;
  const stats = hostStats(data, session.index);
  if (!stats.size) return { id: 'host-reach', status: 'unknown', text: 'Phiên này không có request HTTP nào.', lines: [], rank: 5 };
  const rows = Array.from(stats.values());
  const dead = rows.filter(checkIsDeadHost).sort((a, b) => b.timeout - a.timeout);
  const alive = rows.filter((row) => checkIsAliveHost(row, data.httpStats));
  if (!dead.length || !alive.length) {
    return { id: 'host-reach', status: dead.length ? 'unknown' : 'ok',
      text: dead.length
        ? 'Mọi host đều timeout (' + dead.map((row) => row.host).join(', ') + ') — không có host nào trả lời để so.'
        : 'HTTP: ' + rows.length + ' host, không host nào chết (' + rows.reduce((n, row) => n + row.timeout, 0) + ' timeout).',
      lines: dead.reduce((all, row) => all.concat(row.lines), []), rank: 1 };
  }
  const describeDead = (row) => row.host + ' ' + (data.httpStats.noResMeaningful
    ? row.ok + '/' + row.req + ' có phản hồi (' + row.timeout + ' timeout)'
    : row.timeout + ' timeout / ' + row.req + ' request');
  const describeAlive = (row) => row.host + (row.ok ? ' trả lời' : ' ' + row.req + ' request không timeout');
  // So với các phiên trước: cùng host đó chết ở bao nhiêu phiên khác?
  const others = data.sessions.filter((s) => s.index !== session.index);
  let same = 0;
  others.forEach((s) => {
    const past = hostStats(data, s.index);
    if (dead.some((row) => past.has(row.host) && checkIsDeadHost(past.get(row.host)))) same += 1;
  });
  const history = !others.length ? ''
    : same === others.length ? ' Giống hệt ' + same + '/' + others.length + ' lần mở app trước.'
      : same ? ' Cũng thấy ở ' + same + '/' + others.length + ' lần mở app trước.'
        : ' Chỉ ở phiên này; ' + others.length + ' lần mở app trước không thấy.';
  return { id: 'host-reach', status: 'fail', rank: 0,
    text: 'Mạng chết theo host: ' + dead.map(describeDead).join(', ') + ' — cùng lúc ' +
      alive.slice(0, 3).map(describeAlive).join(', ') + '.' + history,
    lines: dead.reduce((all, row) => all.concat(row.lines), []) };
}

// API dựng layout trang home. Đo trên log thật: request này timeout 20s ở phiên gửi feedback, user chụp
// màn gửi feedback 11s sau khi mở app — lúc request còn treo.
function checkHomeLayout(data, session) {
  const calls = data.httpCalls.filter((call) => call.path.indexOf('cornerstone-portal-api/v1/home') >= 0 &&
    checkSessionOf(data, call.reqIndex != null ? call.reqIndex : call.resIndex) === session.index);
  const failLines = data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    entry.raw.indexOf('get cornerstone server failed') >= 0).map((entry) => entry.domIndex);
  if (!calls.length && !failLines.length) return null;
  const bad = calls.filter((call) => call.error || (call.resIndex === null && data.httpStats.noResMeaningful));
  if (!bad.length && !failLines.length) {
    const okCall = calls.find((call) => call.resIndex !== null) || calls[0];
    return { id: 'home-layout', status: 'ok', rank: 1, lines: [okCall.reqIndex],
      text: 'Home lấy được layout (cornerstone' + (okCall.duration != null ? ' ' + formatDuration(okCall.duration) : '') + ').' };
  }
  const call = bad[0] || null;
  const resTs = call && call.resIndex !== null ? data.entries[call.resIndex].ts : 0;
  const pending = call && call.ts && resTs && data.lastTs > call.ts && data.lastTs < resTs;
  const lines = calls.reduce((all, c) => all.concat([c.reqIndex, c.resIndex].filter((i) => i != null)), []).concat(failLines);
  return { id: 'home-layout', status: 'fail', rank: 1, lines: Array.from(new Set(lines)).sort((a, b) => a - b),
    text: 'Home không có layout: cornerstone-portal-api/v1/home ' +
      (call && call.error ? 'timeout lúc ' + formatClock(resTs) : 'không có phản hồi' + (call ? ' (gọi lúc ' + formatClock(call.ts) + ')' : '')) +
      (pending ? '; user gửi feedback lúc ' + formatClock(data.lastTs) + ' khi request còn treo' : '') + '.' };
}

// DynamicConfig có hai endpoint. Đo trên log thật: endpoint 1 (momocdn.net) fail 11/12 lần, endpoint 2
// (momoapp.vn) — cùng API — lấy được 10/11 lần. Đó là dấu hiệu "chết theo host" nhìn từ một góc khác.
function checkConfigFallback(data, session) {
  const lines = data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    entry.raw.indexOf('@@DynamicConfig') >= 0);
  if (!lines.length) return null;
  const hosts = {};
  let failed1 = false;
  let ok2 = false;
  let ok1 = false;
  let failed2 = false;
  const evidence = [];
  lines.forEach((entry) => {
    const raw = entry.raw;
    const ep = raw.indexOf('Attempting to fetch') >= 0 ? RE_DYN_ENDPOINT.exec(raw) : null;
    if (ep) hosts[ep[2]] = checkHostOf(ep[1]);
    if (raw.indexOf('All attempts failed for endpoint 1') >= 0) { failed1 = true; evidence.push(entry.domIndex); }
    if (raw.indexOf('All attempts failed for endpoint 2') >= 0) { failed2 = true; evidence.push(entry.domIndex); }
    if (raw.indexOf('Successfully fetched from endpoint 1') >= 0) { ok1 = true; evidence.push(entry.domIndex); }
    if (raw.indexOf('Successfully fetched from endpoint 2') >= 0) { ok2 = true; evidence.push(entry.domIndex); }
  });
  if (ok1) return { id: 'config-fallback', status: 'ok', rank: 3, lines: evidence, text: 'Config lấy được từ endpoint 1 (' + (hosts[1] || '?') + ').' };
  if (failed1 && ok2) {
    return { id: 'config-fallback', status: 'fail', rank: 2, lines: evidence,
      text: 'Config chỉ lấy được qua endpoint dự phòng: ' + (hosts[1] || 'endpoint 1') + ' fail, ' + (hosts[2] || 'endpoint 2') + ' OK.' };
  }
  if (failed1 && failed2) {
    return { id: 'config-fallback', status: 'fail', rank: 2, lines: evidence,
      text: 'Không lấy được config: cả ' + (hosts[1] || 'endpoint 1') + ' lẫn ' + (hosts[2] || 'endpoint 2') + ' đều fail.' };
  }
  return null;
}

const CHECKS = [
  { id: 'host-reach', run: checkHostReach },
  { id: 'home-layout', run: checkHomeLayout },
  { id: 'config-fallback', run: checkConfigFallback },
];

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
```

`src/02a-insights.js` `attachInsights`: sau `data.feedback = readFeedbackContext();` thêm `data.checks = runChecks(data);`.

- [ ] **Step 4: `./build.sh`** — mong OK. `tsc` có thể kêu `row[...] += 1` với khoá tính động: đổi thành `if (/timeout/i.test(call.error)) row.timeout += 1; else row.err += 1;`.

---

### Task 3: Sáu phép kiểm còn lại

**Files:**
- Modify: `src/02n-checks.js` (thêm hàm + đăng ký vào `CHECKS`)
- Test: `test/run.js`

**Interfaces:**
- Consumes: `data.environment.changed` (02i), `data.miniAppErrors.rows[{ appId, code, indices }]` (02m), `data.duplicate` (02h, mảng chỉ số hoặc null), `data.outOfOrder` (số).
- Produces: id `auth-refresh`, `miniapp-error`, `app-changed`, `duplicated-log`, `crash`, `time-order`.

- [ ] **Step 1: Phép thử hỏng**

```js
rows = phienChetHost('10:00').concat([
  '2026-01-02 10:00:30:000 GMT+07:00 WARNING [Module: MiniAppErrorContext] Add error context key: u1 {errorMiniAppId=vn.demo.rap_phim, miniAppVersion=4042, errorCode=223, errorMessage=Loi demo, errorStack=',
  '2026-01-02 10:00:31:000 GMT+07:00 ERROR   [Module: AndroidRuntime] FATAL EXCEPTION: main java.lang.IllegalStateException: demo',
]).map(makeRow);
scan();
check('auth-refresh ✓ khi co setTokenAvailable sau refreshToken start', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'auth-refresh');
  eq(r.status, 'ok', r.text);
  ok(r.text.indexOf('10:00:02') >= 0, 'kem moc gio: ' + r.text);
});
check('miniapp-error ✗ liet ke app va ma loi', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'miniapp-error');
  eq(r.status, 'fail', r.text);
  ok(r.text.indexOf('vn.demo.rap_phim') >= 0 && r.text.indexOf('223') >= 0, r.text);
});
check('crash ✗ khi co FATAL EXCEPTION trong phien', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'crash');
  eq(r.status, 'fail', r.text);
  eq(r.lines.length, 1, 'mot dong bang chung');
});
rows = phienChetHost('10:00').map((t) => t.replace('setTokenAvailable with reason REFRESH_TOKEN', 'van dang cho')).map(makeRow);
scan();
check('auth-refresh ✗ khi refreshToken start ma khong thay setTokenAvailable', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'auth-refresh');
  eq(r.status, 'fail', r.text);
});
check('crash ✓ va miniapp-error ✓ khi khong co', () => {
  const byId = (id) => L.lensState.data.checks.results.find((x) => x.id === id);
  eq(byId('crash').status, 'ok', 'crash');
  eq(byId('miniapp-error').status, 'ok', 'miniapp');
});
// app-changed dùng lại log thân/mã máy ở phần "máy" phía trên: hai bản app trong một log.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongMay('10:00:01:000', '{"appCode":"5.13.1","appVer":51310,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  dongMay('10:00:02:000', '{"appCode":"5.15.0","appVer":51500,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
].map(makeRow);
scan();
check('app-changed ✗ khi ban app doi giua log', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'app-changed');
  eq(r.status, 'fail', r.text);
  ok(r.text.indexOf('5.13.1') >= 0 && r.text.indexOf('5.15.0') >= 0, r.text);
});
rows = fixture.build().map(makeRow);
scan();
check('time-order ? khi co dong timestamp lui', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'time-order');
  ok(!r || r.status === 'unknown', 'time-order chi la ?');
});
```

- [ ] **Step 2: `./build.sh`** — hỏng: `r` undefined ở `auth-refresh`.

- [ ] **Step 3: Hiện thực** (thêm vào `src/02n-checks.js`, trước `const CHECKS`)

```js
function checkSessionLines(data, session, needle) {
  return data.entries.filter((entry) => entry.session === session.index && entry.raw && entry.raw.indexOf(needle) >= 0);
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
      text: 'Đăng nhập OK (refresh token ' + formatClock(done[0].ts || done[0].windowTs) + ')' };
  }
  return { id: 'auth-refresh', status: 'fail', rank: 1, lines,
    text: 'Refresh token không xong: bắt đầu ' + formatClock(starts[0].ts) + ', không thấy setTokenAvailable trong phiên.' };
}

function checkMiniAppError(data, session) {
  const rows = (data.miniAppErrors.rows || []).filter((row) => row.indices.some((index) => checkSessionOf(data, index) === session.index));
  if (!rows.length) return { id: 'miniapp-error', status: 'ok', rank: 5, lines: [], text: 'không lỗi miniapp báo về' };
  return { id: 'miniapp-error', status: 'fail', rank: 1,
    lines: rows.reduce((all, row) => all.concat(row.indices), []).sort((a, b) => a - b),
    text: rows.length + ' lỗi miniapp tự báo trong phiên: ' + rows.slice(0, 3)
      .map((row) => row.appId + (row.code ? ' · code ' + row.code : '')).join(', ') + '.' };
}

// Đổi bản app / đổi máy giữa log: mọi con số cộng dồn của cả log đang trộn hai bên.
function checkAppChanged(data) {
  const env = data.environment;
  if (!env || !env.available) return null;
  const changed = (env.changed || []).filter((field) => ['app_code', 'deviceid', 'device-name'].indexOf(field.key) >= 0);
  if (!changed.length) return { id: 'app-changed', status: 'ok', rank: 6, lines: [], text: 'một máy, một bản app suốt log' };
  return { id: 'app-changed', status: 'fail', rank: 3,
    lines: changed.reduce((all, field) => all.concat(field.values.reduce((l, v) => l.concat(v.indices), [])), []).sort((a, b) => a - b),
    text: 'Đổi giữa log: ' + changed.map((field) => field.label + ' ' + field.values.map((v) => v.value).join(' → ')).join('; ') + '.' };
}

function checkDuplicatedLog(data) {
  if (!data.duplicate) return null;
  return { id: 'duplicated-log', status: 'fail', rank: 0, lines: [],
    text: 'Log bị nối đôi: ' + data.duplicate.length + ' dòng lặp lại nguyên xi — mọi con số đang đếm gấp đôi.' };
}

function checkCrash(data, session) {
  const hits = data.entries.filter((entry) => entry.session === session.index && entry.raw &&
    (entry.raw.indexOf('FATAL') >= 0 || entry.raw.indexOf('SIG') >= 0 || entry.raw.indexOf('ANR') >= 0 ||
      entry.raw.indexOf('EXC_BAD') >= 0 || entry.raw.indexOf('Not Responding') >= 0) && RE_CRASH.test(entry.raw));
  if (!hits.length) return { id: 'crash', status: 'ok', rank: 5, lines: [], text: 'không crash' };
  return { id: 'crash', status: 'fail', rank: 0, lines: hits.map((entry) => entry.domIndex),
    text: 'Crash trong phiên lúc ' + formatClock(hits[0].ts) + ': ' + hits[0].message.slice(0, 90) + '.' };
}

function checkTimeOrder(data) {
  if (!data.outOfOrder) return null;
  return { id: 'time-order', status: 'unknown', rank: 9, lines: [],
    text: data.outOfOrder + ' dòng có timestamp lùi — thứ tự dòng không phải thứ tự thời gian.' };
}
```

và `CHECKS` thành:

```js
const CHECKS = [
  { id: 'host-reach', run: checkHostReach },
  { id: 'home-layout', run: checkHomeLayout },
  { id: 'config-fallback', run: checkConfigFallback },
  { id: 'auth-refresh', run: checkAuthRefresh },
  { id: 'miniapp-error', run: checkMiniAppError },
  { id: 'app-changed', run: checkAppChanged },
  { id: 'duplicated-log', run: checkDuplicatedLog },
  { id: 'crash', run: checkCrash },
  { id: 'time-order', run: checkTimeOrder },
];
```

- [ ] **Step 4: `./build.sh`** — mong OK.

---

### Task 4: Vẽ khối kết luận, dọn Tổng quan

**Files:**
- Modify: `src/04-tabs.js` (`renderChecksBlock`, `renderSummaryTab`, `renderFeedbackBanner`, `secTitle(title, badge, tone, tip)`, các `.fll-hint` của Tổng quan)
- Modify: `src/02f-theme.js` (CSS `.fll-verdict*`, `.fll-detail-h`)
- Test: `test/run.js`

**Interfaces:**
- Consumes: `data.checks.results`, `data.checks.session`, `formatClock`, `formatStamp`, `formatDuration`.
- Produces: `renderChecksBlock()` → HTML; `secTitle(title, badge, tone, tip)`.

- [ ] **Step 1: Phép thử hỏng**

```js
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
check('khoi ket luan dung dau Tong quan: ✗ truoc, bang chung bam duoc, ok gop mot dong', () => {
  const html = L.renderSummaryTab();
  const at = html.indexOf('fll-verdict');
  ok(at >= 0 && at < html.indexOf('fll-stats'), 'khoi phai nam TRUOC the thong ke');
  const block = html.slice(at, html.indexOf('fll-stats'));
  ok(block.indexOf('PHIÊN GỬI FEEDBACK') >= 0 || block.indexOf('Phiên gửi feedback') >= 0, 'tieu de');
  ok(block.indexOf('10/10') < 0 && block.indexOf('2/2') >= 0, 'lan mo app 2/2: ' + block.slice(0, 200));
  const fails = block.match(/fll-vl fail/g) || [];
  ok(fails.length >= 3, 'host-reach + home-layout + config-fallback');
  ok(block.indexOf('data-lines="') >= 0, 'dong ✗ mang data-lines');
  eq((block.match(/fll-vl ok/g) || []).length, 1, 'moi dong ✓ gop thanh MOT dong');
  ok(block.indexOf('nguyên nhân') < 0, 'khong co chu nguyen nhan');
});
check('Tong quan khong con cau huong dan, chi con tooltip', () => {
  const html = L.renderSummaryTab();
  eq((html.match(/fll-hint/g) || []).length, 0, 'khong .fll-hint trong Tong quan');
  ok(html.indexOf('data-tip="Đọc từ') >= 0, 'huong dan cua muc May & moi truong nam trong tooltip cua tieu de');
});
check('dang loc thi khoi ket luan noi ro la tinh tren ca log', () => {
  L.lensState.filter.levels = new Set(['ERROR']);
  L.applyFilter(false);
  ok(L.renderSummaryTab().indexOf('tính trên cả log') >= 0, 'phai co dong chu mo');
  L.lensState.filter.levels = new Set();
  L.applyFilter(false);
});
rows = fixture.build().map(makeRow);
scan();
```

- [ ] **Step 2: `./build.sh`** — hỏng ở `fll-verdict`.

- [ ] **Step 3: Hiện thực**

`secTitle`:

```js
function secTitle(title, badge, tone, tip) {
  const chip = badge == null || badge === '' ? ''
    : '<i class="fll-secbdg' + (tone ? ' ' + tone : '') + '">' + escapeHtml(String(badge)) + '</i>';
  return '<div class="fll-sec" data-sec="' + escapeHtml(title) + '"' +
    (tip ? ' data-tip="' + escapeHtml(tip) + '"' : '') + '>' + escapeHtml(title) + chip + '</div>';
}
```

`renderChecksBlock()` (đặt ngay trước `renderFeedbackBanner`):

```js
const CHECK_MARK = { fail: '✗', unknown: '?', ok: '✓' };

// Khối đầu tiên của Tổng quan: kết luận của các phép kiểm (02n) trên PHIÊN GỬI FEEDBACK, luôn tính trên
// lensState.data — cùng luật với ticket. Bằng chứng của mỗi dòng ✗ đi vào thanh duyệt qua data-lines.
function renderChecksBlock() {
  const data = lensState.data;
  const checks = data.checks || { session: null, results: [] };
  const session = checks.session;
  const scoped = getView() !== data;
  let head = '';
  if (session) {
    const span = session.endTs && session.startTs ? session.endTs - session.startTs : 0;
    const launches = data.sessions.filter((s) => !s.isOrphanTail).length;
    const order = session.isOrphanTail ? 'không có điểm bắt đầu trong file'
      : 'lần mở app ' + (data.sessions.filter((s) => !s.isOrphanTail).indexOf(session) + 1) + '/' + launches;
    head = '<div class="fll-verdict-h"><span>Phiên gửi feedback</span> <b data-tip="' +
      formatStamp(session.startTs) + ' → ' + formatStamp(session.endTs) + '">' + formatClock(session.startTs) +
      ' → ' + formatClock(session.endTs) + '</b> · ' + formatDuration(span) + ' · ' + session.lineCount +
      ' dòng · ' + order + '</div>';
  }
  const line = (result) => '<div class="fll-vl ' + result.status + '"' +
    (result.lines.length ? ' data-lines="' + result.lines.join(',') + '" data-label="' + escapeHtml(result.id) + '"' : '') +
    '><i>' + CHECK_MARK[result.status] + '</i><span>' + escapeHtml(result.text) + '</span>' +
    (result.lines.length ? '<em>' + result.lines.length + ' dòng</em>' : '') + '</div>';
  const fails = checks.results.filter((r) => r.status === 'fail');
  const unknowns = checks.results.filter((r) => r.status === 'unknown');
  const oks = checks.results.filter((r) => r.status === 'ok');
  const shownFails = fails.slice(0, 6);
  let body = shownFails.map(line).join('') +
    (fails.length > shownFails.length ? '<div class="fll-vl more">… và ' + (fails.length - shownFails.length) + ' điều nữa</div>' : '') +
    unknowns.map(line).join('') +
    (oks.length ? '<div class="fll-vl ok"><i>' + CHECK_MARK.ok + '</i><span>' +
      escapeHtml(oks.map((r) => r.text).join(' · ')) + '</span></div>' : '');
  if (!body) body = '<div class="fll-vl more">Không có phép kiểm nào áp dụng cho log này.</div>';
  return '<div class="fll-verdict">' + head + body +
    (scoped ? '<div class="fll-verdict-scope">tính trên cả log, phiên cuối — không đổi theo bộ lọc</div>' : '') +
    '</div>';
}
```

Sửa `renderFeedbackBanner()`: bỏ hai dòng `fll-focus-t` / `fll-focus-d` (đã có ở khối kết luận) và bỏ `fll-focus-hint`; giữ chip cửa sổ + nút Copy + nút "Chỉ dòng có …". Chuyển câu "Vấn đề thường nằm ở cuối log — thu hẹp lại" vào `data-tip` của `fll-row` chứa chip.

Sửa `renderSummaryTab()`: `let html = renderChecksBlock() + renderFeedbackBanner() + '<div class="fll-detail-h">Chi tiết</div>' + '<div class="fll-stats">' …`. Mọi `'<div class="fll-hint" …>…</div>'` trong hàm này và trong `renderEnvironmentSection`, `renderMiniAppSection`, `renderSlowSections` (phần vẽ ở Tổng quan) chuyển thành tham số `tip` của `secTitle` tương ứng (giữ nguyên câu chữ). Mục "Tracker event": tip = 'Tên event thô, kể cả loại chưa dựng thành thao tác được — bấm để lọc thẳng ra những dòng đó.' Mục "User đã nhìn thấy gì": tip = 'Popup và bottom sheet thật sự hiện lên màn hình. Tất cả đều ghi ở mức INFO nên tab Vấn đề không đếm chúng.'

CSS (`src/02f-theme.js`, cạnh `.fll-focus`):

```js
  '.fll-verdict{border:1px solid var(--line);background:var(--bg2);border-radius:12px;padding:12px 13px;margin-bottom:12px}',
  '.fll-verdict-h{font-size:12px;color:var(--mut);margin-bottom:8px;line-height:1.5}',
  '.fll-verdict-h span{text-transform:uppercase;letter-spacing:.04em;font-weight:600;font-size:10.5px}',
  '.fll-verdict-h b{color:var(--txt);font-weight:600}',
  '.fll-vl{display:flex;gap:8px;align-items:flex-start;padding:6px 0;font-size:13px;line-height:1.5;border-radius:8px}',
  '.fll-vl[data-lines]{cursor:pointer}',
  '.fll-vl[data-lines]:hover{background:var(--bg3)}',
  '.fll-vl i{flex:none;width:16px;text-align:center;font-style:normal;font-weight:700}',
  '.fll-vl.fail i{color:var(--err)}',
  '.fll-vl.ok i{color:#3ddc97}',
  '.fll-vl.unknown i,.fll-vl.more{color:var(--mut)}',
  '.fll-vl span{flex:1 1 auto;min-width:0}',
  '.fll-vl em{flex:none;font-style:normal;font-size:11px;color:var(--mut);white-space:nowrap}',
  '.fll-verdict-scope{font-size:11px;color:var(--mut);margin-top:6px}',
  '.fll-detail-h{font-size:10.5px;text-transform:uppercase;letter-spacing:.06em;color:var(--mut);margin:16px 0 8px}',
```

Kiểm `--err` có trong `:root` của PANEL_CSS không; nếu tên khác thì dùng `LEVEL_COLOR.ERROR` qua inline style.

- [ ] **Step 4: `./build.sh`** — mong OK. Phép thử cũ nào tìm chữ trong `.fll-hint` của Tổng quan (ví dụ 'Đọc từ 99 header') sẽ đổi sang tìm trong `data-tip` — sửa phép thử đó, ghi lý do.

- [ ] **Step 5: Thử tay trên trang demo** (`node test/demo-log.js …`, http server) và chụp `docs/tong-quan.png` lại theo cách trong CLAUDE.md (cửa sổ ≤ 1000px).

---

### Task 5: Xếp "Lỗi nổi bật" theo độ hiếm

**Files:**
- Modify: `src/02n-checks.js` (`rankGroupsByRarity`)
- Modify: `src/04-tabs.js` (`renderSummaryTab` phần Lỗi nổi bật, `renderIssueList`, `renderGroupCard` thêm nhãn mờ)
- Test: `test/run.js`

**Interfaces:**
- Produces: `rankGroupsByRarity(groups, data)` → mảng mới, cùng object; gắn thêm `group.sessionHits` (số phiên có), `group.sessionTotal`, `group.inFeedbackSession`.

- [ ] **Step 1: Phép thử hỏng**

```js
// Chữ ký A có ở CẢ ba phiên (nền), chữ ký B chỉ ở phiên cuối và ít lần hơn: B phải đứng trước A.
const phienNen = (gio, coB) => [
  '2026-01-02 ' + gio + ':00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 ' + gio + ':00:100 GMT+07:00 ERROR   [Module: Nen] loi nen lap lai moi phien',
  '2026-01-02 ' + gio + ':00:200 GMT+07:00 ERROR   [Module: Nen] loi nen lap lai moi phien',
].concat(coB ? ['2026-01-02 ' + gio + ':00:300 GMT+07:00 ERROR   [Module: Hiem] loi chi co o phien cuoi'] : []);
rows = phienNen('10:00', false).concat(phienNen('10:10', false), phienNen('10:20', true)).map(makeRow);
scan();
check('loi noi bat xep theo do hiem: chu ky chi o phien cuoi len truoc chu ky co o moi phien', () => {
  const d = L.lensState.data;
  const ranked = L.rankGroupsByRarity(d.groups, d);
  eq(ranked[0].module, 'Hiem', 'hiem len dau');
  eq(ranked[0].sessionHits, 1, 'co o 1 phien');
  eq(ranked[1].sessionHits, 3, 'nen co o 3 phien');
  eq(ranked[1].sessionTotal, 3, 'tong phien');
  const html = L.renderSummaryTab();
  ok(html.indexOf('Hiem') < html.indexOf('loi nen lap lai'), 'tren panel cung vay');
  ok(html.indexOf('có ở 3/3 phiên') >= 0, 'nhom nen mang nhan mo noi vi sao no khong duoc neu');
});
rows = fixture.build().map(makeRow);
scan();
```

- [ ] **Step 2: `./build.sh`** — hỏng: `rankGroupsByRarity is not defined`.

- [ ] **Step 3: Hiện thực** (cuối `src/02n-checks.js`)

```js
// Xếp theo ĐỘ HIẾM, không theo số lần. Đo trên log thật: nhóm số 1 theo số lần là "AUTHEN AppVarz" 2640
// lần — có ở mọi phiên, vô nghĩa; dòng quyết định "get cornerstone server failed" xuất hiện 1 lần.
// Thứ tự ưu tiên: có trong phiên gửi feedback → có ở ít phiên → gần lúc gửi → nhiều lần.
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
```

`renderSummaryTab`: `const errorGroups = rankGroupsByRarity(data.groups, full).filter((group) => group.level === 'ERROR' && !isGroupMuted(group));`
`renderIssueList`: `const groups = rankGroupsByRarity(view.groups, lensState.data).filter(…)` (giữ nguyên filter). `data-group` vẫn là `data.groups.indexOf(group)` — không đổi.
`renderGroupCard`: sau `whenSpan(...)` thêm
```js
    (group.sessionTotal > 1 && group.sessionHits === group.sessionTotal
      ? '<span class="fll-when" data-tip="Có mặt ở mọi phiên — là nền của log này, không phải thứ mới xảy ra">có ở ' +
        group.sessionHits + '/' + group.sessionTotal + ' phiên</span>' : '') +
```

- [ ] **Step 4: `./build.sh`** — mong OK. Phép thử cũ nào đòi thứ tự nhóm theo số lần trong "Lỗi nổi bật" thì đọc lại: fixture một phiên → luật (1)(3)(4) — nhóm gần lúc gửi lên trước; sửa phép thử theo luật mới kèm lý do.

---

### Task 6: Ticket, điểm mù, demo, tài liệu

**Files:**
- Modify: `src/02j-summary.js` (mục `### Kết luận`, điểm mù `no-success-response`)
- Modify: `test/demo-log.js` (host chết + config fallback ở phiên cuối, để khối ✗ có gì để chụp)
- Modify: `CLAUDE.md` (mục mới "Khối kết luận" + số đo hiệu năng)
- Test: `test/run.js`

- [ ] **Step 1: Phép thử hỏng**

```js
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
check('ticket co muc Ket luan chep dung dong ✗ va ?, khong co chu nguyen nhan', () => {
  const ticket = L.buildTicketSummary(L.lensState.data);
  const at = ticket.indexOf('### Kết luận');
  ok(at >= 0, 'thieu muc');
  const block = ticket.slice(at, ticket.indexOf('###', at + 5));
  ok(block.indexOf('✗') >= 0 && block.indexOf('m.chet.io') >= 0, block);
  ok(block.indexOf('✓') < 0, 'dong ✓ khong vao ticket');
  ok(/nguyên nhân/i.test(block) === false, 'khong co chu nguyen nhan');
});
rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK']
  .concat(Array.from({ length: 25 }, (v, i) => dongReq('10:00:' + String(10 + i).padStart(2, '0') + ':000', 'https://api.demo.vn/call' + i)))
  .map(makeRow);
scan();
check('diem mu "khong ghi response thanh cong" hien o khoi ket luan (?) va o ticket', () => {
  const html = L.renderSummaryTab();
  ok(html.indexOf('không ghi ResponsePayload') >= 0, 'panel');
  ok(L.buildTicketSummary(L.lensState.data).indexOf('không ghi ResponsePayload') >= 0, 'ticket');
});
rows = fixture.build().map(makeRow);
scan();
```

- [ ] **Step 2: `./build.sh`** — hỏng ở `### Kết luận`.

- [ ] **Step 3: Hiện thực**

`src/02n-checks.js`: thêm phép kiểm điểm mù, đăng ký ĐẦU danh sách `CHECKS`:

```js
function checkNoSuccessResponse(data) {
  const stats = data.httpStats;
  if (!stats || stats.noResMeaningful) return null;
  return { id: 'no-success-response', status: 'unknown', rank: 0, lines: [],
    text: 'Không đếm được "thiếu response": bản app này không ghi ResponsePayload cho call thành công (' +
      stats.requests + ' request, ' + stats.successes + ' response thành công).' };
}
```

`src/02j-summary.js` trong `buildTicketSummary`, ngay sau `out += summaryEnvironment(data); out += '\n';`:

```js
  // Kết luận của các phép kiểm (02n): chỉ dòng ✗ và ? — dòng ✓ là để dev loại trừ trên panel, không
  // phải để ghi vào ticket. Câu chữ vẫn là quan sát, cùng luật với cả khối này.
  const verdicts = (fullData.checks ? fullData.checks.results : []).filter((r) => r.status !== 'ok');
  if (verdicts.length) {
    out += '### Kết luận\n';
    verdicts.forEach((r) => {
      out += '- ' + (r.status === 'fail' ? '✗' : '?') + ' ' + r.text + '\n';
    });
    out += '\n';
  }
```

`summaryBlindSpots`: thêm `if (data.httpStats && !data.httpStats.noResMeaningful) notes.push('bản app này không ghi ResponsePayload cho call thành công nên "thiếu response" không đếm được');`

`test/demo-log.js` — trong `build()`, ở phiên thứ ba (sáng hôm sau) thêm sau `boot(3)`:

```js
  // Phiên gửi feedback bị "chết theo host" y như log thật: hai host không bao giờ trả lời, host khác vẫn
  // trả lời, config phải qua endpoint dự phòng — để khối kết luận có ✗ để chụp.
  line('INFO', '@@DynamicConfig :: All attempts failed for endpoint 1: Failed to fetch config: io.ktor.client.plugins.HttpRequestTimeoutException', 3000);
  line('INFO', '@@DynamicConfig :: Attempting to fetch https://cau-hinh-du-phong.demo/v1/configs/vn.demo.nentang?appVersionCode=51500&os=android&osVersion=28&devicePerformance=low-end from endpoint 2');
  line('INFO', '@@DynamicConfig :: Successfully fetched from endpoint 2', 400);
  line('WARNING', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/cornerstone-portal-api/v1/home] [RequestPayload: --encrypted: false --body: {"appCode":"5.15.0"} --header: {"device_os":"ANDROID"}]');
  line('WARNING', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get] [RequestPayload: --encrypted: false --body: {"appCode":"5.15.0"} --header: {"device_os":"ANDROID"}]', 2000);
  line('ERROR', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/cornerstone-portal-api/v1/home] [ResponsePayload: --error: Request timeout has expired [url=https://m.chet.demo/cornerstone-portal-api/v1/home, request_timeout=20000 ms]]', 18000);
  line('ERROR', '[Method: CORNERSTONE] get cornerstone server failed === java.lang.Throwable: io.ktor.client.plugins.HttpRequestTimeoutException');
  line('ERROR', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get] [ResponsePayload: --error: Request timeout has expired [url=https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get, request_timeout=20000 ms]]', 2000);
  line('ERROR', '[Module: NotificationRepository] Request timeout has expired [url=https://m.chet.demo/hydra/v3/user/noti, request_timeout=20000 ms]', 500);
```

(demo đã có request tới `api.demo.momo…` trả lời bình thường trong `browse()`, nên host-reach có host sống để so.)

`CLAUDE.md`: mục mới sau mục "Máy & môi trường": tóm tắt ba cơ chế, luật thêm phép kiểm, luật câu chữ, và số đo `runChecks` trên trang admin thật (đo bằng `performance.now()` quanh `attachInsights` trước/sau).

- [ ] **Step 4: `./build.sh`** — mong OK.

- [ ] **Step 5: Đo hiệu năng trên trang admin thật** (reload extension, mở feedback 5963565, trong console của isolated world không đo được — đo trên trang demo 1.7k dòng bằng cách bọc `runChecks` tạm thời, rồi ngoại suy; hoặc mở log 10k dòng và đọc `performance.now()` từ một dòng `console.log` tạm trong `attachInsights`, xoá trước khi xong). Ghi số vào CLAUDE.md.

- [ ] **Step 6: Chụp lại `docs/tong-quan.png`** trên demo (cửa sổ ≤ 1000px), cập nhật `README.md` phần mô tả tab Tổng quan (không con số).
