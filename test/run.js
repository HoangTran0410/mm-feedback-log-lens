// chạy extension/lens.js thật trong node với DOM giả, trên log fixture bịa.
// Không dependency, không test runner: `node test/run.js`.
//
// Các phép thử ở đây đều sinh ra từ bug THẬT gặp lúc phát triển, không phải bịa ra cho đủ số:
//   - số call BE phồng gần gấp đôi vì log ghi hai dòng cho một call
//   - số bước fail lệch với số call fail đếm được, vì bước fail bị gộp nhầm theo cửa sổ thời gian
//   - detail của bước đầu bị gán cho cả nhóm dù các bước khác bối cảnh

const fs = require('fs');
const path = require('path');
const fixture = require('./fixture.js');

const REPO = path.join(__dirname, '..');
const noop = () => {};

let rows = [];
const makeRow = (text) => ({
  textContent: text, children: [], parentElement: null,
  classList: { add: noop, remove: noop, toggle: noop },
  getBoundingClientRect: () => ({ top: 0, height: 10 }),
});

function installFakeDom() {
  const scroller = {
    scrollTop: 0, clientHeight: 400, scrollHeight: 4000,
    classList: { add: noop, remove: noop, toggle: noop },
    getBoundingClientRect: () => ({ top: 0, bottom: 400 }),
  };
  global.document = {
    querySelectorAll: (sel) => (String(sel).indexOf('logRow') >= 0 ? rows : []),
    querySelector: () => null,
    // Thuộc tính phải nhớ được thật: cơ chế nhường quyền giữa bản của trang và bản extension đi qua
    // đúng một thuộc tính trên thẻ html, stub trả null thì không kiểm được gì.
    documentElement: (() => {
      const attrs = new Map();
      return {
        getAttribute: (name) => (attrs.has(name) ? attrs.get(name) : null),
        setAttribute: (name, value) => attrs.set(name, String(value)),
        removeAttribute: (name) => attrs.delete(name),
        classList: { add: noop, remove: noop, toggle: noop },
      };
    })(),
    scrollingElement: scroller,
    body: { appendChild: noop },
    getElementById: () => null,
    createElement: () => ({ style: {}, appendChild: noop, setAttribute: noop, classList: { add: noop } }),
    addEventListener: noop, contains: () => false, activeElement: null,
  };
  // localStorage thật (trong bộ nhớ): các phép thử về nhớ trạng thái mục đóng/mở cần đọc lại được
  // đúng thứ vừa ghi, stub trả về null thì không kiểm được gì.
  const store = new Map();
  // buildPermalink đọc thẳng `location` (biến toàn cục trong trình duyệt), không qua window.
  global.location = { origin: 'https://adminapp.momocdn.net',
    pathname: '/utilities/feedback/detail', search: '?autoId=33112319', hash: '' };
  global.window = { addEventListener: noop, removeEventListener: noop, innerHeight: 800, innerWidth: 1200,
    location: global.location,
    localStorage: {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => store.set(key, String(value)),
      removeItem: (key) => store.delete(key),
      clear: () => store.clear(),
    } };
  global.localStorage = global.window.localStorage;
  global.alert = noop;
  global.setInterval = () => 0;
  global.clearInterval = noop;
  global.setTimeout = () => 0;
  global.navigator = { clipboard: null };
}

// Các hàm nằm trong IIFE của bản build nên không với tới từ ngoài được.
// Chèn một dòng export vào TRƯỚC dấu ')();' để lấy chúng ra — vẫn là chính bản dist sẽ chạy thật,
// không phải một bản sao riêng cho test.
function loadLens() {
  const src = fs.readFileSync(path.join(REPO, 'extension/lens.js'), 'utf8');
  const exportLine = 'globalThis.__LENS={analyzeLog,attachInsights,deriveStats,buildJourney,' +
    'parseKeyValueMap,renderSummaryTab,renderIssuesTab,renderHttpSection,renderSlowSections,' +
    'renderFilterTab,' +
    'renderTimelineTab,renderConfigTab,buildConfigs,tabUiState,lensState,TAB_DEFS,' +
    'applyFilter,aimIndicesFor,sectionKey,isSectionOpen,setSectionOpen,loadOpenSections,' +
    'buildTimelineEvents,formatDuration,renderTimelineList,TIMELINE_KIND_ORDER,TIMELINE_KINDS,' +
    'canZoomFurther,minimapBounds,pickJourneyLabel,findDuplicateBlock,entryMatches,compileFilter,' +
    'SECTION_SEARCH_MIN_ROWS,buildEnvironment,buildTicketSummary,journeySurfaceName,' +
    'PANEL_CSS,detachLens,serializeFilter,applyFilterPayload,describeTemplatePayload,' +
    'buildPermalink,applyPermalinkFromHash,PERMALINK_PREFIX,setMatches,resetTabUiState,' +
    'hasSelectedTimeRange,hasAnyTimeRange,getVisibleTimeRange,buildSessions,sessionLabel,' +
    'updateMinimapRange,renderSessionChipRow,indexRowElements,handlePageRowHover,handlePageLeave,' +
    'buildErrorCodes,buildCaptureTally,regexCaptureCount,renderErrorCodeSection,' +
    'logicalPayloadText,buildPayloadSections,' +
    'claimLensOwnership,isLensOwner,isLensOutranked,LENS_RANK,LENS_OWNER_ATTR,' +
    'renderTraceFailSection,isBadHttpCall,setTimeWindowPreset,isWindowPresetActive,' +
    'formatWindowLabel,retargetTimeWindow,extractDurations,renderCorrelationList,' +
    'filterByLevel,miniAppBuildPath,parseBundleExec,formatClock,formatStamp,formatHeaderSubtitle,' +
    'renderDayRuler,runChecks,hostStats,feedbackSession,rankGroupsByRarity,focusSession,' +
    'LENS_BUILD,versionChipHtml,versionPillNote,newerSiblingBuild,publishBuildStamp,renderChangelogSheet,' +
    'isBuildUnseen,buildFeatureTrace,renderTraceResult,renderTraceSection,renderWidgetSection,' +
    'agentAnswer,AGENT_GUIDE,AGENT_SNIPPET,buildAgentPrompt,runAgentCommands,setAgentDesc,getAgentDesc,' +
    'renderAgentDescSheet,getAgentMode,setAgentMode};';
  const wired = src.replace(/\n\}\)\(\);\s*$/, '\n' + exportLine + '\n})();\n');
  if (wired === src) throw new Error('khong chen duoc dong export vao IIFE cua extension/lens.js');
  (0, eval)(wired);
  return globalThis.__LENS;
}

/* ------------------------------------------------------------------ khung test */

let passed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
  } catch (error) {
    failures.push({ name, message: error.message });
  }
}

function eq(actual, expected, what) {
  if (actual !== expected) {
    throw new Error((what || 'gia tri') + ': mong ' + JSON.stringify(expected) +
      ', nhan ' + JSON.stringify(actual));
  }
}

function isMutedForTest() {
  return false; // fixture không tắt tiếng chữ ký nào
}

function ok(condition, what) {
  if (!condition) throw new Error(what || 'dieu kien khong dung');
}

/* ------------------------------------------------------------------- chuẩn bị */

installFakeDom();
rows = fixture.build().map(makeRow);
const L = loadLens();

function scan() {
  const data = L.attachInsights(L.analyzeLog(2000));
  // scanLog() mới gắn nhãn này; ở đây gọi thẳng analyzeLog nên phải gắn tay.
  data.gapThresholdLabel = L.lensState.gapThresholdMs / 1000 + 's';
  L.lensState.data = data;
  L.lensState.view = data;
  return data;
}

const data = scan();
const journey = data.journey;
const stepsOf = (kind) => journey.steps.filter((step) => step.kind === kind);

/* ----------------------------------------------------------------- phép thử */

check('moc phien nhan ca dang co duoi "in <N>ms" lan dang khong', () => {
  eq(data.sessionCount, 2, 'fixture co hai lan khoi dong');
  // Phiên 2 ghi đủ ba mốc cách nhau 369ms và 382ms. Đếm từng mốc thì ra 4 phiên.
  const starts = data.entries.filter((entry) => entry.isSessionStart);
  eq(starts.length, 2, 'so dong duoc danh dau la moc bat dau phien');
});

check('doc duoc log fixture', () => {
  ok(data.entries.length >= 25, 'so dong doc duoc: ' + data.entries.length);
  eq(data.sessionCount, 2, 'so phien app');
});

check('parse params cua event tracker', () => {
  const nav = data.entries.find((e) => e.event === 'auto_screen_navigated');
  ok(nav && nav.eventParams, 'dong auto_screen_navigated phai co eventParams');
  eq(nav.eventParams.screen_name, 'ManHinhMot', 'screen_name');
  eq(nav.eventParams.pre_screen_name, 'ManHinhGoc', 'pre_screen_name');
});

check('gia tri co dau phay ben trong khong lam vo map', () => {
  const disp = data.entries.find((e) => e.event === 'auto_screen_displayed');
  eq(disp.eventParams.bundle_sof, '1,2', 'bundle_sof giu nguyen ca dau phay');
  eq(disp.eventParams.last_component.ten, 'NutBia', 'map long nhau');
});

check('event khong co params thi khong ngã', () => {
  const bare = data.entries.find((e) => e.event === 'su_kien_bia');
  ok(bare, 'phai van bat duoc ten event');
  eq(bare.eventParams, null, 'eventParams');
});

check('call BE khu trung theo trace_id', () => {
  // fixture có 5 dòng ops_receive_be nhưng chỉ 4 trace_id khác nhau (TRACE-0001 bị ghi lặp)
  eq(journey.apiTotal, 4, 'apiTotal');
  eq(journey.apiFail, 3, 'apiFail');
});

check('so buoc fail khop voi so call fail', () => {
  // đây chính là chỗ từng lệch 25 vs 23 trên log thật
  eq(journey.counts.fail, journey.apiFail, 'counts.fail phai bang apiFail');
  const tong = journey.fails.reduce((sum, row) => sum + row.count, 0);
  eq(tong, journey.apiFail, 'tong cua danh sach fail phai bang apiFail');
});

check('hai buoc fail sat nhau KHONG bi gop', () => {
  // TRACE-0002 và TRACE-0003 cách nhau 300ms, cùng api và cùng error_code:
  // mỗi trace_id là một call thật nên phải đếm riêng
  const haiFail = stepsOf('fail').filter((s) => s.label.indexOf('API_BIA_HAI') === 0);
  eq(haiFail.length, 2, 'so buoc fail cua API_BIA_HAI');
  haiFail.forEach((s) => eq(s.count, 1, 'moi buoc fail phai la mot call rieng'));
});

check('errorCode nam trong nhan cua buoc fail', () => {
  ok(stepsOf('fail').every((s) => /·\s*\d+$/.test(s.label)), 'nhan phai kem errorCode: ' +
    stepsOf('fail').map((s) => s.label).join(' / '));
});

check('hai dong ghi lap cach 2ms gop thanh mot buoc', () => {
  const lap = stepsOf('tap').filter((s) => s.label === 'nut_lap');
  ok(lap.length >= 1, 'phai co buoc nut_lap');
  eq(lap[0].count, 2, 'hai dong log gop thanh mot buoc count=2');
  eq(lap[0].indices.length, 2, 'van giu du ca hai dong de duyet');
});

check('hai thao tac cach 5s KHONG gop', () => {
  const lap = stepsOf('tap').filter((s) => s.label === 'nut_lap');
  eq(lap.length, 2, 'phai la hai buoc rieng, khong phai mot');
});

check('popup muc INFO van vao duoc muc "user da thay"', () => {
  const saw = journey.saw.find((row) => row.key === 'popup Popup Bia Canh Bao');
  ok(saw, 'phai bat duoc popup; hien co: ' + journey.saw.map((r) => r.key).join(', '));
  eq(saw.count, 1, 'so lan');
  // và nó KHÔNG được lọt vào nhóm lỗi, vì nó là INFO
  ok(data.groups.every((g) => g.sample.indexOf('Popup Bia Canh Bao') < 0),
    'popup INFO khong duoc gom vao nhom ERROR/WARNING');
});

check('nhom theo nhan bo detail khi cac buoc khac boi canh', () => {
  // nut_lap xuất hiện ở man_hai cả hai lần nên detail đồng nhất -> được giữ
  const row = journey.taps.find((r) => r.key === 'nut_lap');
  ok(row, 'phai co hang nut_lap');
  eq(row.count, 2, 'dem theo so thao tac, khong phai so dong log');
  eq(row.indices.length, 3, 'nhung van giu du ca 3 dong log');
});

check('tab HTTP van doc dong [Method:] nhu cu', () => {
  // 6 = hai call nghiệp vụ + một call xin cấu hình (call này cũng phải ghép req/res bình thường, việc
  // nó được tab Cấu hình mượn lại không được động gì đến tab HTTP) + một cặp bị ghi ngược thứ tự +
  // một response mồ côi + một cặp bình thường sau cái mồ côi đó.
  eq(data.httpCalls.length, 6, 'so call HTTP ghep tu dong [Method:]');
  eq(data.badHttpCalls.length, 1, 'call bat thuong (errorCode 404)');
});

// Bug thật: log ghi ResponsePayload TRƯỚC RequestPayload của chính nó (đo 0 / 3 / 16 lần trên ba log
// thật). Bản cũ ghép response với request đứng trước nó theo thứ tự dòng nên một call thành HAI hàng:
// một hàng "không có response" và một hàng chỉ có response. Trên log production thật: 94 request và
// 94 response mà ra 104 call, 10 cái báo thiếu response.
check('response ghi truoc request van la MOT call', () => {
  const nguoc = data.httpCalls.filter((call) => call.url.indexOf('/bia/nguoc') >= 0);
  eq(nguoc.length, 1, 'cap bi ghi nguoc phai ra dung mot call');
  ok(nguoc[0].reqIndex != null && nguoc[0].resIndex != null, 'call do phai co ca hai dau');
  ok(nguoc[0].resIndex < nguoc[0].reqIndex, 'va dung la dong response nam truoc dong request');
  ok(!L.isBadHttpCall(nguoc[0]), 'khong duoc bi dem la call bat thuong');
});

// Mặt kia của cùng một phép ghép: response không có request (log bị cắt đầu) KHÔNG được phép cướp
// request của lần gọi sau trên cùng URL — nếu cướp thì lần gọi sau lại thành "không có response".
check('response mo coi khong cuop request cua lan goi sau', () => {
  const mocoi = data.httpCalls.filter((call) => call.url.indexOf('/bia/mocoi') >= 0);
  eq(mocoi.length, 2, 'mot hang mo coi + mot cap day du');
  eq(mocoi.filter((call) => call.reqIndex === null).length, 1, 'dung mot hang khong co request');
  eq(mocoi.filter((call) => call.resIndex === null).length, 0, 'khong hang nao bi mat response');
});

check('HTTP va tracker la hai nguon dem doc lap', () => {
  ok(data.httpCalls.length !== journey.apiTotal,
    'fixture co y de hai so khac nhau, de con phat hien khi ai do tron hai nguon');
});

check('gom nhom loi bo qua chu so trong chu ky', () => {
  const group = data.groups.find((g) => g.level === 'ERROR');
  ok(group, 'phai co nhom ERROR');
  eq(group.indices.length, 2, 'hai dong chi khac con so phai ve mot nhom');
});

check('khoang lang bat duoc', () => {
  ok(data.gaps.length >= 1, 'phai thay khoang lang 6s');
});

check('journey ton trong bo loc, khong phai luc nao cung ca file', () => {
  const nua = data.entries.filter((e) => e.ts && e.ts >= data.lastTs - 3000);
  const scoped = L.deriveStats(nua);
  ok(scoped.journey.steps.length < journey.steps.length,
    'loc hep lai thi so buoc phai giam: ' + scoped.journey.steps.length + ' vs ' + journey.steps.length);
});

/* ------------------------------------------------------------ Grafana trace */

check('nhan ra log CO Grafana trace', () => {
  ok(data.traceIssues.available, 'phai bao la co');
  eq(data.traceIssues.counts.startTrace, 1, 'so startTrace');
  eq(data.traceIssues.counts.traceSuccess, 1, 'so traceSuccess');
  eq(data.traceIssues.counts.traceFail, 4, 'so traceFail');
});

check('traceFail cung errorMessage o nhieu app gom ve MOT hang', () => {
  const row = data.traceIssues.fails.find((r) => r.key.indexOf('khong tim thay ban nao') >= 0);
  ok(row, 'phai co hang do; hien co: ' + data.traceIssues.fails.map((r) => r.key).join(' | '));
  eq(row.count, 2, 'so lan');
  eq(row.apps.length, 2, 'so app bi anh huong');
  eq(row.steps.length, 1, 'goc buoc chung sau khi bo tien to flow va hau to _fail');
  eq(row.steps[0], 'lay_ban', 'ten buoc goc');
});

check('traceFail khong co errorMessage thi tach theo buoc, khong gom theo moi ma loi', () => {
  const rows = data.traceIssues.fails.filter((r) => r.codes.indexOf('200') >= 0);
  eq(rows.length, 2, 'hai buoc khac nhau phai la hai hang');
  ok(rows.every((r) => r.key.indexOf('errorCode 200') >= 0), 'nhan phai kem ma loi');
});

check('traceFail KHONG lot vao nhom chu ky (vi no la INFO)', () => {
  ok(data.groups.every((g) => g.sample.indexOf('khong tim thay ban nao') < 0),
    'dong Grafana muc INFO khong duoc gom vao nhom ERROR/WARNING');
});

check('tab Van de co nhac toi loi Grafana', () => {
  const html = L.renderIssuesTab();
  ok(html.indexOf('Grafana trace') >= 0, 'phai co muc');
  ok(html.indexOf('khong tim thay ban nao') >= 0, 'phai hien noi dung loi');
});

/* ------------------------------------------------- đánh dấu dòng khi lọc */

check('loc HEP thi danh dau dong duoc giu', () => {
  L.lensState.filter.levels.clear();
  L.lensState.filter.levels.add('ERROR');
  L.lensState.filter.hideOthers = true;
  L.applyFilter(false);
  eq(L.lensState.filterDomMode, 'keep', 'giu it dong thi danh dau phia giu');
  const giu = data.entries.filter((e) => e.isMarked).length;
  const tong = data.entries.length;
  ok(giu * 2 <= tong, 'so dong mang dau (' + giu + ') phai la phia it hon trong ' + tong);
});

check('loc RONG thi dao lai, danh dau dong bi loai', () => {
  L.lensState.filter.levels.clear();
  // Giữ gần hết: bỏ mọi mức TRỪ một mức hiếm
  ['ERROR', 'WARNING', 'INFO'].forEach((lv) => L.lensState.filter.levels.add(lv));
  L.applyFilter(false);
  const giuLai = data.entries.filter((e) => e.isKept).length;
  const mangDau = data.entries.filter((e) => e.isMarked).length;
  eq(L.lensState.filterDomMode, 'drop', 'giu gan het thi phai dao sang danh dau phia bi loai');
  ok(mangDau <= data.entries.length - giuLai + 1,
    'so dau (' + mangDau + ') phai bam theo so dong BI LOAI, khong phai so dong giu (' + giuLai + ')');
  ok(mangDau * 2 <= data.entries.length, 'va van la phia it hon');
});

check('doi qua doi lai khong de sot dau cu', () => {
  L.lensState.filter.levels.clear();
  L.lensState.filter.levels.add('ERROR');
  L.applyFilter(false);
  eq(L.lensState.filterDomMode, 'keep', 've lai che do keep');
  // Mọi dòng mang dấu đều phải là dòng được giữ; nếu sót dấu 'drop' cũ thì điều này sai.
  const sai = data.entries.filter((e) => e.isMarked && !e.isKept).length;
  eq(sai, 0, 'khong dong nao vua mang dau vua bi loai');
  L.lensState.filter.levels.clear();
  L.applyFilter(false);
});

/* ------------------------------------------ miniapp tải lỗi + thời gian tải */

check('stage loi tai miniapp vao muc "user da thay"', () => {
  const nhan = journey.saw.map((r) => r.key);
  ok(nhan.indexOf('màn hình lỗi tải miniapp') >= 0, 'phai co man loi; hien co: ' + nhan.join(', '));
  ok(nhan.indexOf('miniapp crash JS') >= 0, 'phai co crash JS');
  // stage đo lường thuần tuý thì KHÔNG được vào
  ok(nhan.indexOf('miniapp_load_start') < 0, 'stage do luong khong duoc coi la thu user thay');
});

check('thoi gian tai man: lay so co san, khong lay state=interaction', () => {
  const loads = journey.screenLoads;
  const cham = loads.find((r) => r.key === 'ManHinhCham');
  ok(cham, 'phai co ManHinhCham; hien co: ' + loads.map((r) => r.key).join(', '));
  eq(cham.count, 2, 'so lan do');
  eq(cham.worstMs, 4200, 'lan cham nhat');
  eq(cham.avgMs, 3150, 'trung binh');
  ok(loads.some((r) => r.key === 'ManHinhNhanh'), 'auto_load_progress_tracked cung phai duoc tinh');
  ok(!loads.some((r) => r.key === 'ManHinhKhac'), 'state=interaction khong phai thoi gian tai');
  eq(loads[0].key, 'ManHinhCham', 'sap theo lan cham nhat');
});

check('tab Cham hien muc man tai lau', () => {
  const html = L.renderSlowSections();
  ok(html.indexOf('Màn tải lâu nhất') >= 0, 'phai co muc');
  ok(html.indexOf('ManHinhCham') >= 0, 'phai hien ten man');
});

/* --------------------------------------------- nhiễu từ chính lớp đo lường */

check('nhom nhieu do luong bi danh dau, nhom that thi khong', () => {
  const noise = data.groups.filter((g) => g.noiseLabel);
  // Hai dòng "no traceId" khác tên bước nên khác chữ ký -> hai nhóm; cộng handleError là ba.
  eq(noise.length, 3, 'so nhom nhieu');
  const nhan = Array.from(new Set(noise.map((g) => g.noiseLabel))).sort();
  eq(nhan.length, 2, 'hai loai nhan');
  eq(nhan[0], 'GrafanaTrace mất traceId', 'nhan 1');
  eq(nhan[1], 'Hàng đợi gửi trace Grafana lỗi', 'nhan 2');
  const that = data.groups.filter((g) => !g.noiseLabel && g.level === 'ERROR');
  ok(that.length >= 1, 'nhom loi that phai con nguyen');
  ok(that.every((g) => g.sample.indexOf('Grafana') < 0), 'nhom that khong duoc dinh Grafana');
});

check('nhieu bi tach khoi danh sach chinh nhung van xem duoc', () => {
  L.tabUiState.showNoise = false;
  const an = L.renderIssuesTab();
  ok(an.indexOf('Nhiễu từ hệ thống đo lường') >= 0, 'phai co khoi rieng');
  ok(an.indexOf('no traceId') < 0, 'khi dang an thi khong duoc hien noi dung nhieu');
  L.tabUiState.showNoise = true;
  const hien = L.renderIssuesTab();
  ok(hien.indexOf('no traceId') >= 0, 'bam mo thi phai hien');
  L.tabUiState.showNoise = false;
});

check('chip dem dau tab Van de khong tinh nhom nhieu', () => {
  const html = L.renderIssuesTab();
  const conLai = data.groups.filter((g) => !g.noiseLabel && !isMutedForTest(g)).length;
  ok(html.indexOf('Tất cả <em>' + conLai + '</em>') >= 0,
    'chip "Tat ca" phai la ' + conLai + ' (da tru nhom nhieu)');
});

check('phan biet co traceFail that hay chi co dong khong bi cat', () => {
  ok(data.traceIssues.available, 'fixture co dong trace');
  ok(data.traceIssues.hasGated, 'fixture co ca startTrace/traceFail');
});

/* ------------------------------------------------------- render mọi tab, mọi trạng thái */

function renderAll(label) {
  L.TAB_DEFS.forEach((tab) => {
    const render = { sum: L.renderSummaryTab, iss: L.renderIssuesTab, cfg: L.renderConfigTab,
      flt: L.renderFilterTab, tl: L.renderTimelineTab }[tab.id];
    check('render tab ' + tab.label + ' — ' + label, () => {
      const html = render();
      const opens = (html.match(/<div/g) || []).length;
      const closes = (html.match(/<\/div>/g) || []).length;
      eq(opens, closes, 'so the <div> mo va dong');
      ok(!/undefined|NaN|\[object Object\]/.test(html),
        'HTML lot chu undefined/NaN: ' + (html.match(/.{0,50}(undefined|NaN)/) || [''])[0]);
    });
  });
}

/* ------------------------------------------------------------ tab Cấu hình */

const cfg = data.configs;
const cfgKey = (source, key) => cfg.bySource[source].find((item) => item.key === key);

check('cau hinh: doc duoc du 4 nguon co trong fixture', () => {
  ok(cfgKey('be', 'cau_hinh_bia'), 'thieu khoa tu Persist ... raw=');
  ok(cfgKey('wa', 'tabbar_bia'), 'thieu khoa webadmin');
  ok(cfgKey('cdn', 'bang_loi_bia.json'), 'thieu file config tren CDN');
  ok(cfgKey('ab', 'BIA_THU_NGHIEM'), 'thieu namespace A/B');
});

check('cau hinh: gia tri va ghi chu lay dung', () => {
  eq(cfgKey('wa', 'tabbar_bia').latest.value, '200K', 'gia tri webadmin');
  eq(cfgKey('ab', 'BIA_THU_NGHIEM').latest.value, 'nhanh_moi', 'nhanh A/B');
  ok(cfgKey('ab', 'BIA_THU_NGHIEM').note.indexOf('bia.2') >= 0, 'ghi chu phai co ten thi nghiem');
  ok(cfgKey('be', 'cau_hinh_bia').latest.value.indexOf('"tiLe":0.3') >= 0, 'raw JSON');
});

// Hai dòng A/B ghi CÙNG một tag: đếm 2 lần xuất hiện nhưng chỉ MỘT giá trị.
// Nếu chỗ nào đó so sánh sai thì chỗ này báo "2 giá trị khác nhau" mà thực tế không đổi gì.
check('cau hinh: ghi lai cung gia tri thi khong tinh la doi', () => {
  const item = cfgKey('ab', 'BIA_THU_NGHIEM');
  eq(item.count, 2, 'so dong');
  eq(item.values.length, 1, 'so gia tri khac nhau');
  eq(item.changed, false, 'changed');
});

check('cau hinh: doi gia tri thi giu ca hai va len dau bang', () => {
  const item = cfgKey('be', 'cau_hinh_doi');
  eq(item.values.length, 2, 'so gia tri');
  eq(item.changed, true, 'changed');
  eq(item.values[0].value, '{"enable":true}', 'gia tri cu');
  eq(item.latest.value, '{"enable":false}', 'gia tri moi nhat');
  eq(cfg.items[0].key, 'cau_hinh_doi', 'khoa co nhieu gia tri phai xep truoc');
});

// Nút "JSON" chỉ được hiện khi GIÁ TRỊ thật sự có JSON. Đo trên cả dòng log thì hỏng: dòng nào cũng
// có "[Module: ...]" nên hàng nào cũng mọc ra nút, bấm vào lại rỗng.
check('cau hinh: nut JSON chi hien khi gia tri co JSON that', () => {
  eq(cfgKey('be', 'cau_hinh_bia').latest.hasJson, true, 'gia tri raw={...} phai co nut');
  eq(cfgKey('wa', 'tabbar_bia').latest.hasJson, false, 'gia tri "200K" khong duoc co nut');
  eq(cfgKey('cdn', 'bang_loi_bia.json').latest.hasJson, false, 'gia tri la url, khong co nut');
});

// Bug thật: một khoá ghi 4 lần cùng một giá trị chỉ giữ được chỉ số của dòng đầu. Bấm vào là nhảy tới
// dòng đó rồi kẹt — thanh dưới không có gì để duyệt vì nó chỉ biết danh sách khớp bộ lọc.
check('cau hinh: giu du chi so dong de duyet duoc ca nhom', () => {
  const abKey = cfgKey('ab', 'BIA_THU_NGHIEM');
  eq(abKey.count, 2, 'so dong cua khoa');
  eq(abKey.indices.length, 2, 'phai giu ca hai chi so o cap nhom');
  eq(abKey.values.length, 1, 'van chi mot gia tri');
  eq(abKey.values[0].indices.length, 2, 'ca hai dong deu thuoc gia tri do');
  const doi = cfgKey('be', 'cau_hinh_doi');
  eq(doi.indices.length, 2, 'khoa doi gia tri: hai dong');
  eq(doi.values[0].indices.length, 1, 'moi gia tri mot dong');
  eq(doi.values[1].indices.length, 1, 'moi gia tri mot dong');
});

check('cau hinh: hang va tieu de khoa deu phat ra data-lines de duyet', () => {
  const html = L.renderConfigTab();
  const abKey = cfgKey('ab', 'BIA_THU_NGHIEM');
  ok(html.indexOf('data-lines="' + abKey.indices.join(',') + '"') >= 0,
    'tieu de khoa phai mang du chi so');
  ok(html.indexOf('data-lines="' + abKey.values[0].indices.join(',') + '"') >= 0,
    'hang gia tri phai mang du chi so');
  ok(html.indexOf('data-jump="' + abKey.values[0].domIndex + '"') < 0,
    'khong duoc quay lai data-jump: nhay mot dong thi khong duyet duoc nhom');
  eq(L.aimIndicesFor({ dataset: { lines: abKey.indices.join(',') } }).length, abKey.indices.length,
    'mui ten cung phai danh dau ca nhom');
});

check('cau hinh: call BE xin cau hinh tach rieng khoi bang khoa', () => {
  eq(cfg.calls.length, 1, 'so call');
  eq(cfg.calls[0].path, '/user-config/lay-bia', 'duong dan');
  ok(!cfg.items.some((item) => item.key.indexOf('user-config') >= 0),
    'call HTTP khong duoc lot vao bang khoa');
});

// Hai cái bẫy: payload khuyến mãi dài (chữ displayConfig nằm SAU dấu "{") và động từ "configure".
check('cau hinh: khong nhan nham payload va dong tu configure', () => {
  const all = cfg.items.map((item) => item.key).join(' | ');
  ok(all.indexOf('onMoKhuyenMai') < 0, 'payload khuyen mai lot vao: ' + all);
  ok(all.indexOf('configure') < 0, 'dong "configure xong" lot vao: ' + all);
});

check('cau hinh: tab tu an khi log khong co cau hinh nao', () => {
  const tab = L.TAB_DEFS.find((item) => item.id === 'cfg');
  ok(tab && typeof tab.hide === 'function', 'tab Cau hinh phai co ham hide');
  eq(tab.hide(data), false, 'log fixture co cau hinh nen KHONG duoc an');
  eq(tab.hide({ configs: L.buildConfigs([], []) }), true, 'log rong thi phai an');
  // Hàm này phải được gọi với data ĐẦY ĐỦ. Gọi với view đang lọc thì lọc hẹp lại là tab biến mất
  // giữa chừng, kéo người dùng về tab khác mà không hiểu tại sao.
  ok(!tab.hide(L.lensState.data), 'data day du van con cau hinh');
});

/* --------------------------------------------- mũi tên trỏ lên minimap + mục đóng/mở */

// Mũi tên phải chỉ tới ĐÚNG những dòng mà hàng đó đại diện — cùng cách đọc như lúc bấm.
// Làm sai chỗ này thì mũi tên vẫn hiện, chỉ là trỏ nhầm chỗ, nên phép thử này giữ cho nó đúng.
check('mui ten: hang nao tro toi dong nao', () => {
  eq(L.aimIndicesFor({ dataset: { jump: '7' } })[0], 7, 'data-jump');
  eq(L.aimIndicesFor({ dataset: { bucket: '-1' } }).length, 0, 'o minimap rong thi khong tro dau ca');
  const group = data.groups[0];
  const fromGroup = L.aimIndicesFor({ dataset: { group: '0' } });
  eq(fromGroup.length, group.indices.length, 'so dong cua mot nhom loi');
  const call = data.httpCalls[0];
  const fromCall = L.aimIndicesFor({ dataset: { call: '0' } });
  eq(fromCall.length, [call.reqIndex, call.resIndex].filter((i) => i != null).length,
    'mot call tro toi ca dong request lan response');
  eq(L.aimIndicesFor({ dataset: {} }).length, 0, 'khong co gi de tro thi tra ve rong');
});

check('mui ten: hang tro toi hang tram dong van tra du, viec cat bot la o luc ve', () => {
  const big = data.groups.reduce((a, b) => (a.indices.length > b.indices.length ? a : b));
  const index = data.groups.indexOf(big);
  eq(L.aimIndicesFor({ dataset: { group: String(index) } }).length, big.indices.length, 'so dong');
});

check('muc dong/mo: mac dinh dong, mo roi thi nho', () => {
  const key = L.sectionKey('sum', 'Lỗi nổi bật');
  eq(key, 'sum::Lỗi nổi bật', 'khoa gom ca ten tab');
  eq(L.isSectionOpen('sum', 'Lỗi nổi bật'), false, 'mac dinh phai la dong');
  L.setSectionOpen(key, true);
  eq(L.isSectionOpen('sum', 'Lỗi nổi bật'), true, 'mo roi');
  eq(localStorage.getItem('fll.openSections'), JSON.stringify([key]), 'da ghi vao localStorage');
  L.setSectionOpen(key, false);
  eq(L.isSectionOpen('sum', 'Lỗi nổi bật'), false, 'thu lai');
  eq(localStorage.getItem('fll.openSections'), '[]', 'xoa khoi localStorage');
});

// Cùng tên mục ở hai tab khác nhau là HAI mục: mở ở tab này không được kéo tab kia mở theo.
check('muc dong/mo: trung ten o hai tab van la hai muc rieng', () => {
  L.setSectionOpen(L.sectionKey('flt', 'Phiên app'), true);
  eq(L.isSectionOpen('flt', 'Phiên app'), true, 'tab Loc');
  eq(L.isSectionOpen('sum', 'Phiên app'), false, 'tab Tong quan phai van dong');
  L.setSectionOpen(L.sectionKey('flt', 'Phiên app'), false);
});

/* ------------------------------------------- tab đã gộp + badge trên tiêu đề mục */

check('gop tab: chi con nam tab, khong con http/slow', () => {
  const ids = L.TAB_DEFS.map((tab) => tab.id).join(',');
  eq(ids, 'sum,iss,cfg,flt,tl', 'danh sach tab');
});

check('gop tab: muc cua Cham nam trong Tong quan, muc HTTP nam trong Van de', () => {
  const sum = L.renderSummaryTab();
  ok(sum.indexOf('data-sec="Mọi con số thời lượng"') >= 0, 'Tong quan phai co muc thoi luong');
  const iss = L.renderIssuesTab();
  ok(iss.indexOf('data-sec="Call HTTP"') >= 0, 'Van de phai co muc Call HTTP');
  ok(iss.indexOf('id="fll-httpq"') >= 0, 'o tim HTTP phai di theo');
});

// data-sec là khoá nhớ trạng thái đóng/mở. Badge đổi theo từng log, lọt vào khoá thì mở một mục ở log
// này sang log khác lại thấy đóng — nên badge phải nằm NGOÀI giá trị data-sec.
check('badge: khong duoc lot vao khoa nho trang thai', () => {
  const cfg = L.renderConfigTab();
  ok(cfg.indexOf('data-sec="A/B testing"') >= 0, 'ten muc phai sach, khong kem so');
  ok(cfg.indexOf('data-sec="A/B testing — ') < 0, 'so khong duoc nam trong data-sec');
});

check('badge: to accent khi muc do dang co bo loc bat', () => {
  const before = L.lensState.filter.text;
  L.lensState.filter.text = 'bia';
  const html = L.renderFilterTab();
  ok(html.indexOf('fll-secbdg act') >= 0, 'phai co it nhat mot badge accent');
  ok(html.indexOf('/bia/') >= 0, 'badge phai hien chuoi dang tim');
  L.lensState.filter.text = before;
  ok(L.renderFilterTab().indexOf('chưa đặt') >= 0, 'bo loc rong thi badge bao chua dat');
});

check('tab Dien bien: co chip loc theo phien app', () => {
  ok(L.renderTimelineTab().indexOf('data-act="setSession"') >= 0,
    'log fixture co 2 phien nen phai co chip chon phien');
});

// Bug thật: ba mốc khởi động nổ trong cùng một lần mở app, cách nhau vài trăm ms, mà mỗi mốc lại
// tính thành một phiên. Đo trên log thật: khoảng cách trong cùng một chùm tối đa 2078ms, còn giữa hai
// lần khởi động thật tối thiểu 75 440ms.
check('phien app: ba moc sat nhau chi la MOT lan khoi dong', () => {
  eq(data.sessionCount, 2, 'so phien');
  const perSession = {};
  data.entries.forEach((entry) => {
    if (entry.isSessionStart) perSession[entry.session] = (perSession[entry.session] || 0) + 1;
  });
  eq(JSON.stringify(perSession), '{"1":1,"2":1}', 'moi phien dung mot moc bat dau');
});

check('phien app: tab Dien bien khong ve ba moc "App khoi dong" chong nhau', () => {
  const html = L.renderTimelineTab();
  // Đếm thẻ hàng, không đếm chữ: chữ "App khởi động" còn nằm cả trong hàng chú giải và trong
  // chú giải của biểu tượng.
  eq((html.match(/class="fll-ev boot"/g) || []).length, 2, 'so moc khoi dong tren dong thoi gian');
});

// Chấm tròn màu không tự nói ra loại mốc. Mỗi loại phải có biểu tượng + tên đọc được, và chính dãy
// chip lọc cũng là hàng chú giải — không còn hàng chú giải riêng nữa.
check('dong thoi gian: moi loai moc co bieu tuong va ten', () => {
  L.tabUiState.tlKinds = new Set();
  const html = L.renderTimelineTab();
  ok(html.indexOf('class="fll-ev-ic" data-tip="User chạm"') >= 0, 'moc cham phai co bieu tuong kem ten');
  ok(html.indexOf('class="fll-ev-ic" data-tip="Khoảng lặng, không có log"') >= 0, 'moc khoang lang');
  ok(html.indexOf('class="fll-ev-ic" data-tip="App khởi động"') >= 0, 'moc khoi dong');
  ok(html.indexOf('data-act="tlKind" data-value="jr-tap"') >= 0, 'phai co chip loc theo loai moc');
  ok(html.indexOf('class="fll-chip-ic">' + L.TIMELINE_KINDS['jr-tap'].icon) >= 0,
    'chip phai mang dung bieu tuong cua loai do');
});

// Chọn được NHIỀU loại cùng lúc, không phải một nhóm một lúc như trước.
check('dong thoi gian: loc theo nhieu loai moc cung luc', () => {
  const all = L.buildTimelineEvents(L.lensState.data);
  const taps = all.filter((event) => event.kind === 'jr-tap').length;
  const boots = all.filter((event) => event.kind === 'boot').length;
  ok(taps && boots, 'fixture phai co ca hai loai');
  L.tabUiState.tlKinds = new Set(['jr-tap', 'boot']);
  const html = L.renderTimelineList();
  eq((html.match(/class="fll-ev jr-tap"/g) || []).length, taps, 'so moc cham');
  eq((html.match(/class="fll-ev boot"/g) || []).length, boots, 'so moc khoi dong');
  ok(html.indexOf('class="fll-ev jr-screen"') < 0, 'loai khong chon thi khong duoc hien');
  L.tabUiState.tlKinds = new Set();
});

// Ô tìm mốc: chỉ vẽ lại danh sách, và phải báo rõ khi không có gì khớp.
check('dong thoi gian: o tim loc theo ten moc', () => {
  L.tabUiState.tlQuery = 'khong-the-nao-co-chuoi-nay';
  ok(L.renderTimelineList().indexOf('Không mốc nào khớp') >= 0, 'phai bao khong khop');
  L.tabUiState.tlQuery = '';
  ok(L.renderTimelineTab().indexOf('id="fll-tlq"') >= 0, 'tab phai co o tim');
});

// Bug thật: hàng "Khoảng lặng" hiện giờ của dòng TRƯỚC khoảng lặng, nhưng bấm (và mũi tên) lại trỏ
// tới dòng SAU nó. Hai đầu có thể cách nhau cả tiếng đồng hồ -> nhìn vào thấy giao diện tự mâu thuẫn.
//
// Bug thứ hai, cùng một hàng đó: một khoảng lặng có HAI dòng log nhưng bấm vào chỉ tới được một, đầu
// kia không có đường nào mở ra. Nay hàng dùng data-lines nên cả hai vào thanh duyệt, bấm `n` là sang.
check('khoang lang: hang mang ca hai dau vao thanh duyet, mui ten danh dau ca hai', () => {
  const gapEvent = L.buildTimelineEvents(L.lensState.data).find((event) => event.kind === 'gap');
  ok(gapEvent, 'fixture phai co it nhat mot khoang lang');
  ok(gapEvent.tsEnd && gapEvent.tsEnd > gapEvent.ts, 'phai co moc ket thuc, va no o sau moc bat dau');
  eq(gapEvent.lines.length, 2, 'hang ung voi dung hai dong log');
  ok(gapEvent.lines[0] < gapEvent.lines[1], 'dau khoang lang phai dung truoc cuoi khoang lang');
  ok(gapEvent.linesLabel, 'phai co nhan de thanh duoi noi dang duyet cai gi');
  const html = L.renderTimelineTab();
  ok(html.indexOf('data-lines="' + gapEvent.lines.join(',') + '"') >= 0,
    'thuoc tinh data-lines phai co trong HTML — no la thu dua ca hai dong vao thanh duyet');
  ok(html.indexOf('data-label="' + gapEvent.linesLabel + '"') >= 0, 'kem nhan cho thanh duoi');
  eq(L.aimIndicesFor({ dataset: { lines: gapEvent.lines.join(',') } }).length, 2,
    'mui ten van danh dau ca hai dau');
  // Bấm vào hàng đó phải đứng ở ĐẦU khoảng lặng — đúng dòng mà chữ trên hàng đang nói tới.
  L.setMatches(gapEvent.lines, gapEvent.linesLabel);
  eq(L.lensState.matches.length, 2, 'thanh duoi co hai dong de duyet');
  eq(L.lensState.data.entries[L.lensState.matches[0]].domIndex, gapEvent.lines[0], 'dung o dau khoang lang');
});

// "14182s" không ai đọc ra là gần bốn tiếng.
check('thoi luong dai phai doc duoc', () => {
  eq(L.formatDuration(950), '950ms', 'duoi mot giay');
  eq(L.formatDuration(4200), '4.2s', 'vai giay');
  eq(L.formatDuration(45000), '45s', 'duoi mot phut');
  eq(L.formatDuration(155000), '2m35s', 'vai phut');
  eq(L.formatDuration(14182000), '3h56m', 'vai tieng');
});

// Bug thật: một màn báo "11h24m · 2×" trong khi hai dòng log của nó cách nhau 2 giây. Nguyên nhân:
// khoảng cách đo sang bước màn hình kế tiếp, mà bước đó nằm ở LẦN MỞ APP SAU, cách cả tiếng đồng hồ.
check('o lau tren man: khong do vat qua hai phien app', () => {
  const cuoiPhien = journey.screens.find((row) => row.key.indexOf('ManHinhCuoiPhien') >= 0);
  ok(cuoiPhien, 'fixture phai co man cuoi phien 1');
  eq(cuoiPhien.ms, 0, 'man cuoi mot phien khong duoc mang thoi gian cua khoang app bi tat');
  journey.screens.forEach((row) => {
    ok(row.ms <= 600000, 'khong man nao duoc vuot nguong hop ly: ' + row.key + ' = ' + row.ms + 'ms');
  });
});

// Hiện tổng mà để cạnh "2x" thì dễ tưởng mỗi lần bằng từng đó. Phải giữ cả lần lâu nhất.
check('o lau tren man: giu ca tong lan lan lau nhat', () => {
  journey.screens.forEach((row) => {
    ok(row.maxMs <= row.ms, row.key + ': lan lau nhat khong the lon hon tong');
  });
  const html = L.renderSummaryTab();
  if (journey.screens.some((row) => row.ms > 0)) {
    ok(html.indexOf('lần vào, lần lâu nhất') >= 0, 'hang phai co chu giai noi ro tong va lan lau nhat');
  }
});

// Phóng to minimap: nút "phóng to" phải còn hiện khi đã phóng rồi mà người dùng chọn tiếp một khoảng
// NHỎ HƠN bên trong vùng đó — nếu không thì phóng một lần là hết đường phóng sâu.
check('minimap: con phong to duoc khi chon nho hon vung dang ve', () => {
  const bounds = { from: 1000, to: 2000 };
  eq(L.canZoomFurther({ from: 1200, to: 1800 }, bounds), true, 'nho hon ca hai dau');
  eq(L.canZoomFurther({ from: 1200, to: 2000 }, bounds), true, 'nho hon o dau trai');
  eq(L.canZoomFurther({ from: 1000, to: 1800 }, bounds), true, 'nho hon o dau phai');
  eq(L.canZoomFurther({ from: 1000, to: 2000 }, bounds), false, 'trung khit thi bam cung khong doi gi');
  eq(L.canZoomFurther({ from: 900, to: 2100 }, bounds), false, 'rong hon khung dang ve');
});

check('minimap: khong phong to thi khung ve la ca log', () => {
  L.lensState.mapZoom = null;
  const bounds = L.minimapBounds();
  eq(bounds.from, L.lensState.data.firstTs, 'mep trai');
  eq(bounds.to, L.lensState.data.lastTs, 'mep phai');
  L.lensState.mapZoom = { from: 111, to: 222 };
  eq(JSON.stringify(L.minimapBounds()), '{"from":111,"to":222}', 'dang phong thi lay dung vung do');
  L.lensState.mapZoom = null;
});

// Độ trễ trước khi hiện title="" của trình duyệt do HỆ ĐIỀU HÀNH quyết định, không đổi được bằng CSS
// hay JS. Panel này đầy chú giải nên lướt chuột qua là tooltip nhảy liên tục. Mọi chú giải phải đi qua
// data-tip để còn tự vẽ — còn sót title= nào là cái đó lại nhảy như cũ.
check('chu giai: khong con thuoc tinh title= nao trong HTML sinh ra', () => {
  const html = [L.renderSummaryTab(), L.renderIssuesTab(), L.renderConfigTab(),
    L.renderFilterTab(), L.renderTimelineTab()].join('');
  const sot = html.match(/\stitle="/g) || [];
  eq(sot.length, 0, 'con ' + sot.length + ' cho dung title= thay vi data-tip=');
  ok(html.indexOf('data-tip="') >= 0, 'va phai that su co data-tip');
});

// Lùi TỪNG NẤC chứ không nhảy thẳng về cả log: phóng ba nấc rồi muốn xem lại nấc hai thì không phải
// phóng lại từ đầu.
check('minimap: lui tung nac phong to', () => {
  L.lensState.mapZoom = null;
  L.lensState.mapZoomStack = [];
  const nac1 = { from: 100, to: 900 };
  const nac2 = { from: 300, to: 500 };
  L.lensState.mapZoomStack.push(L.lensState.mapZoom);
  L.lensState.mapZoom = nac1;
  L.lensState.mapZoomStack.push(L.lensState.mapZoom);
  L.lensState.mapZoom = nac2;
  eq(L.lensState.mapZoomStack.length, 2, 'hai nac da luu');
  L.lensState.mapZoom = L.lensState.mapZoomStack.pop();
  eq(JSON.stringify(L.lensState.mapZoom), JSON.stringify(nac1), 'lui mot nac ve nac 1');
  L.lensState.mapZoom = L.lensState.mapZoomStack.pop();
  eq(L.lensState.mapZoom, null, 'lui tiep la ve ca log');

  // Nút "xoá hết" phải dọn CẢ hai: quên dọn ngăn xếp thì lần phóng sau sẽ lùi về những nấc cũ đã chết.
  L.lensState.mapZoomStack = [null, nac1];
  L.lensState.mapZoom = nac2;
  L.lensState.mapZoom = null;
  L.lensState.mapZoomStack = [];
  eq(L.lensState.mapZoom, null, 'khung ve la ca log');
  eq(L.lensState.mapZoomStack.length, 0, 'ngan xep phai rong theo');
});

// Bug thật: popup ghi title=null thì nhãn ra đúng chữ "popup", nên hai popup khác hẳn nhau bị gom
// thành một hàng "2x popup" — người đọc không còn gì để phân biệt. Quy tắc ưu tiên phải tụt xuống
// component_name, rồi component_id, rồi feature_code.
check('nhan buoc: popup khong co title thi lay ten thanh phan', () => {
  const keys = journey.saw.map((row) => row.key);
  ok(keys.indexOf('popup goi_y_yeu_thich') >= 0, 'phai lay component_name; hien co: ' + keys.join(', '));
  ok(keys.indexOf('popup nhac_cap_nhat') >= 0, 'component_id phai cat lay doan cuoi');
  eq(keys.filter((key) => key === 'popup ?').length, 0, 'khong duoc con hang nao ten tron');
  // Hai popup đó khác nhau thật -> phải là HAI hàng, không được gom thành một "2x"
  const gopNham = journey.saw.filter((row) => row.key === 'popup' && row.count > 1);
  eq(gopNham.length, 0, 'khong duoc gom hai popup khac nhau vao mot hang');
});

check('nhan buoc: cat bot nhan qua dai', () => {
  const dai = L.pickJourneyLabel(['x'.repeat(120)], '?');
  eq(dai.length, 48, 'nhan phai bi cat con 48 ky tu');
  ok(dai.endsWith('…'), 'va co dau cat');
  eq(L.pickJourneyLabel(['null', '', 'undefined', 'ten_that'], '?'), 'ten_that', 'bo qua gia tri rong');
  eq(L.pickJourneyLabel(['a/b/c/ten_cuoi'], '?'), 'ten_cuoi', 'component_id lay doan cuoi');
  eq(L.pickJourneyLabel(['null'], 'du_phong'), 'du_phong', 'het lua chon thi dung du phong');
});

/* ------------------------------------------------------- khối log bị lặp nguyên xi */

// Một log feedback production thật dài 4222 dòng hoá ra là 2111 dòng đầu LẶP LẠI y hệt (md5 hai nửa
// bằng nhau). Tool không biết nên đếm gấp đôi mọi thứ: "lỗi này 4 lần" thật ra 2 lần.
// ts: dòng log thật có giờ riêng, dòng trống thì không. Bộ dò chỉ tính phiếu cho dòng CÓ giờ — xem
// phép thử "khoi JSON in nhieu dong khong bi doc thanh log noi doi" ở dưới.
const fakeEntries = (texts) => texts.map((raw, index) => ({
  raw, lineNo: index + 1, isDuplicate: false, ts: raw ? 1767322800000 + index * 10 : null }));
const dongDai = (n) => 'dong log gia du dai de khong bi coi la trung ngau nhien #' + n;

check('khoi lap: nhan ra khoi bi noi doi', () => {
  const goc = [];
  for (let i = 0; i < 60; i += 1) goc.push(dongDai(i));
  const block = L.findDuplicateBlock(fakeEntries(goc.concat(goc)));
  ok(block, 'phai nhan ra');
  eq(block.offset, 60, 'do lech');
  eq(block.matched, 60, 'so dong khop');
  eq(block.lineFrom, 61, 'khoi lap bat dau o dong 61');
  eq(block.lineTo, 120, 'va ket thuc o dong 120');
  eq(block.sourceLineFrom, 1, 'khoi goc bat dau o dong 1');
});

// Dòng trống / dòng phân cách nằm xen giữa khối lặp là chuyện bình thường. Coi chúng là cắt đứt chuỗi
// thì khối 2111 dòng của log thật chỉ nhận ra được 491 dòng — đã đo.
check('khoi lap: dong trong xen giua khong duoc cat dut chuoi', () => {
  const goc = [];
  for (let i = 0; i < 60; i += 1) goc.push(i % 10 === 9 ? '' : dongDai(i));
  const block = L.findDuplicateBlock(fakeEntries(goc.concat(goc)));
  ok(block, 'phai nhan ra');
  ok(block.matched >= 50, 'so dong khop phai gan het, nhan duoc ' + block.matched);
  ok(block.length >= 59, 'doan bi lap phai trai het khoi, nhan duoc ' + block.length);
});

check('khoi lap: log sach thi khong bao gi', () => {
  eq(L.findDuplicateBlock(fakeEntries(Array.from({ length: 200 }, (unused, i) => dongDai(i)))), null,
    'moi dong khac nhau');
  // Vài dòng lặp lẻ tẻ (heartbeat, dòng phân cách) không được tính là khối lặp.
  const leTe = [];
  for (let i = 0; i < 200; i += 1) leTe.push(i % 25 === 0 ? dongDai(0) : dongDai(i));
  eq(L.findDuplicateBlock(fakeEntries(leTe)), null, 'trung le te khong phai khoi lap');
  eq(L.findDuplicateBlock(fakeEntries([])), null, 'log rong');
});

// Bug thật, người dùng gặp trên log production: app fetch config hai lần, mỗi lần in ra một khối JSON
// vài trăm dòng — tool báo "khối lặp 301 dòng" tức là nói rằng CẢ FILE bị nối đôi và mọi con số đang
// đếm gấp đôi. Nội dung lặp không phải file lặp: dòng bên trong khối JSON không có giờ riêng, còn log
// nối đôi thì chính những dòng CÓ giờ lặp lại nguyên xi (md5 hai nửa bằng nhau).
check('khoi JSON in nhieu dong khong bi doc thanh log noi doi', () => {
  const khoi = [];
  for (let i = 0; i < 30; i += 1) {
    khoi.push('"countryName": "Quoc gia so ' + i + ' ten dai cho du 24 ky tu",');
    khoi.push('"flagUrl": "https://static.demo/files/abcdef/image/img_flag_' + i + '.png",');
    khoi.push('"supportEmail": "hotro@demo.vn - dong nay dai qua 24 ky tu"');
  }
  const dongCoGio = (n) => ({ raw: dongDai(n), lineNo: n, isDuplicate: false, ts: 1767322800000 + n * 10 });
  const dongJson = (raw, n) => ({ raw, lineNo: n, isDuplicate: false, ts: null });
  const entries = [];
  let so = 0;
  const themKhoi = () => khoi.forEach((raw) => entries.push(dongJson(raw, so += 1)));
  for (let i = 0; i < 30; i += 1) entries.push(dongCoGio(so += 1));
  themKhoi();
  for (let i = 0; i < 30; i += 1) entries.push(dongCoGio(so += 1));
  themKhoi();          // cùng một khối config, in lần thứ hai
  for (let i = 0; i < 30; i += 1) entries.push(dongCoGio(so += 1));
  eq(L.findDuplicateBlock(entries), null, 'noi dung lap khong phai file lap');

  // Đối chứng: đúng những dòng đó mà CÓ giờ lặp lại nguyên xi thì vẫn phải nhận ra.
  const coGio = entries.map((entry, index) => ({ raw: entry.raw, lineNo: index + 1, isDuplicate: false,
    ts: 1767322800000 + index * 10 }));
  ok(L.findDuplicateBlock(coGio.concat(coGio)), 'log noi doi that van phai nhan ra');
});

check('khoi lap: log fixture khong bi lap', () => {
  eq(data.duplicate, null, 'fixture phai sach');
});

// Bộ lọc "bỏ khối lặp" phải thật sự loại dòng ra khỏi mọi thống kê.
check('khoi lap: bo loc loai dong lap ra khoi thong ke', () => {
  const entry = { raw: 'x', level: 'INFO', module: '', session: 1, ts: 1, isDuplicate: true };
  L.lensState.filter.skipDuplicate = false;
  ok(L.entryMatches(entry, L.compileFilter(), null), 'chua bat thi van tinh');
  L.lensState.filter.skipDuplicate = true;
  ok(!L.entryMatches(entry, L.compileFilter(), null), 'bat roi thi phai loai');
  entry.isDuplicate = false;
  ok(L.entryMatches(entry, L.compileFilter(), null), 'dong khong lap van giu');
  L.lensState.filter.skipDuplicate = false;
});

// False positive lớn nhất của tính năng khoảng lặng: "user bấm Home" bị đọc thành "app đứng im".
// Đo trên ba log thật sau khi sửa: log 33112319 có 22 khoảng lặng, hai cái dài nhất (2m23s và 3m52s)
// đều là app ở nền — bỏ chúng ra thì khoảng im lặng thật dài nhất chỉ còn 8.5s.
check('khoang lang: tach duoc "app xuong nen" khoi "app treo"', () => {
  const nen = data.gaps.filter((gap) => gap.cause === 'background');
  eq(nen.length, 1, 'fixture co dung mot khoang do app xuong nen');
  ok(nen[0].downTs && nen[0].upTs && nen[0].upTs > nen[0].downTs, 'phai co ca moc xuong lan moc len');
  const conLai = data.gaps.filter((gap) => gap.cause !== 'background');
  ok(conLai.length >= 1, 'va con khoang lang khong co moc trang thai nao');
  conLai.forEach((gap) => eq(gap.cause, '', 'khoang khong co moc thi khong duoc gan nguyen nhan'));
});

check('khoang lang: doc duoc appState tu dong MQTT', () => {
  const co = data.entries.filter((entry) => entry.appState);
  eq(co.length, 2, 'so dong mang trang thai app');
  eq(co[0].appState, 'BACKGROUND', 'dong dau');
  eq(co[1].appState, 'FOREGROUND', 'dong sau');
});

check('khoang lang: hai loai hien khac nhau tren dong thoi gian', () => {
  L.tabUiState.tlKinds = new Set();
  const html = L.renderTimelineTab();
  ok(html.indexOf('App xuống nền') >= 0, 'phai goi dung ten, khong goi la "khoang lang"');
  ok(html.indexOf('không phải app treo') >= 0, 'va noi ro khong phai app treo');
  ok(html.indexOf('data-act="tlKind" data-value="gap-bg"') >= 0, 'co chip loc rieng cho loai nay');
});

// Ô tìm của từng mục được CHÈN SAU KHI VẼ, không renderer nào biết đến nó. Kiểm ở đây chỉ là kiểm
// ngưỡng và hai cái bẫy đã gặp; phần chèn/lọc DOM đã đo trong Chrome trên trang demo.
check('o tim tung muc: nguong hop ly va khong am tham doi', () => {
  eq(L.SECTION_SEARCH_MIN_ROWS, 6, 'duoi 6 hang thi liec mat la thay het, khong can o tim');
});

/* --------------------------------------------------- vân tay môi trường từ header HTTP */

// Đọc từ header request chứ không từ DeviceProfileManager: đo trên ba log thật, module đó có
// 27 / 9 / 0 dòng — bằng 0 trên log production, còn User-Agent thì 52 / 66 / 94 lần.
check('moi truong: doc duoc may, iOS, ban app tu User-Agent', () => {
  const env = data.environment;
  eq(env.available, true, 'phai doc duoc');
  eq(env.device, 'iPhone Bia Plus', 'ten may');
  eq(env.osVersion, '18.7.16', 'phien ban iOS');
  eq(env.appVersion, '9.9.9.99900', 'ban app');
  eq(env.flavor, 'GIALAP', 'ten build');
  eq(env.cfNetwork, '1410.1', 'CFNetwork');
  eq(env.darwin, '22.6.0', 'Darwin');
  eq(env.performance, 'low-end', 'doi may');
  eq(env.lang, 'vi', 'ngon ngu');
});

// Bẫy falsy: envFirst(entries, re, 0) — nhóm 0 là cả chuỗi khớp, nhưng "0 || 1" ra 1 nên hàm trả về
// nhóm thứ nhất và cả User-Agent không parse được. Đã dính thật, phép thử này giữ cho nó không tái diễn.
check('moi truong: lay duoc nhom 0 (ca chuoi khop)', () => {
  ok(data.environment.device && data.environment.appVersion,
    'ca hai deu phai co gia tri; rong tuc la lai dinh bay nhom 0');
});

check('moi truong: log khong co header thi bao khong co, khong doan bua', () => {
  const env = L.buildEnvironment([{ raw: 'khong co gi' }], []);
  eq(env.available, false, 'khong co header lan khong co call thi coi nhu khong doc duoc');
  eq(env.device, '', 'khong duoc bia ten may');
  eq(env.mixedBuild, false, 'khong co du lieu thi khong canh bao gi');
});

// Bản build và host là HAI chuyện khác nhau. Chỉ nói ra điều quan sát được, không kết luận hộ.
check('moi truong: nhan ra ban khong-production ma host khong co dau hieu uat/dev', () => {
  const entries = [{ raw: 'x "User-Agent":"MoMoPlatform Staging/5.16 CFNetwork/1.0 Darwin/25.6.0 (iPhone 16 iOS/26.6.1)" y' }];
  eq(L.buildEnvironment(entries, [{ host: 'api.momo.vn' }]).mixedBuild, true, 'Staging + host sach');
  eq(L.buildEnvironment(entries, [{ host: 'm.dev.mservice.io' }]).mixedBuild, false, 'co host dev thi khong lech');
  const env = L.buildEnvironment(entries, [{ host: 'm.dev.mservice.io' }]);
  eq(env.nonProdHosts.length, 1, 'phai nhan ra host dev');

  // Bản production trên App Store ghi flavor là "Store". Coi mọi thứ khác chữ "production" là đáng ngờ
  // thì log thật nào cũng bị cảnh báo nhầm — đã dính đúng lỗi đó khi test trên trang admin thật.
  const store = [{ raw: 'x "User-Agent":"MoMoPlatform Store/5.15.0.51500 CFNetwork/1.0 Darwin/25.6.0 (iPhone 16 Pro iOS/26.6)" y' }];
  eq(L.buildEnvironment(store, [{ host: 'api.momo.vn' }]).mixedBuild, false,
    'ban Store la ban that, khong duoc canh bao');
  eq(L.buildEnvironment(store, [{ host: 'api.momo.vn' }]).flavor, 'Store', 'van doc duoc ten build');
  const trong = [{ raw: 'x "User-Agent":"MoMoPlatform/5.15.0 CFNetwork/1.0 Darwin/25.6.0 (iPhone iOS/26.6)" y' }];
  eq(L.buildEnvironment(trong, [{ host: 'api.momo.vn' }]).mixedBuild, false,
    'khong co ten build thi cung khong canh bao');
});

/* ------------------------------------------------------ tóm tắt để dán vào ticket */

check('tom tat: co du phan de nguoi doc ticket hieu chuyen', () => {
  const md = L.buildTicketSummary(L.lensState.data);
  ok(md.indexOf('iPhone Bia Plus') >= 0, 'phai co thiet bi');
  ok(md.indexOf('9.9.9.99900') >= 0, 'phai co ban app');
  ok(md.indexOf('nhóm lỗi nổi bật') >= 0, 'phai co nhom loi');
  ok(md.indexOf('bước cuối trước lúc gửi') >= 0, 'phai co cac buoc cuoi');
  ok(md.indexOf('Log này không trả lời được') >= 0, 'phai co muc vung mu');
  ok(md.split('\n').length < 70, 'phai gon de dan duoc, dang ' + md.split('\n').length + ' dong');
});

// Luật của khối này: chỉ liệt kê SỰ KIỆN CÓ GIỜ. Xếp hạng nguyên nhân là suy đoán, mà nó sẽ nằm lại
// trong ticket cho người khác đọc như sự thật.
check('tom tat: khong ket luan nguyen nhan', () => {
  const md = L.buildTicketSummary(L.lensState.data);
  ok(md.indexOf('không phải kết luận nguyên nhân') >= 0, 'phai ghi ro day khong phai ket luan');
  ok(!/nguyên nhân là|do lỗi|gây ra bởi/i.test(md), 'khong duoc co cau khang dinh nhan qua');
});

// Không nhét payload thô vào: ticket đi ra ngoài, mà payload chứa số điện thoại và token.
check('tom tat: khong keo payload tho vao', () => {
  const md = L.buildTicketSummary(L.lensState.data);
  ok(md.indexOf('RequestPayload') < 0 && md.indexOf('ResponsePayload') < 0, 'khong duoc co payload');
  ok(md.indexOf('User-Agent') < 0, 'khong duoc dan ca header vao');
  md.split('\n').forEach((line) => {
    ok(line.length < 200, 'moi dong phai ngan, dong dai nhat: ' + line.slice(0, 80));
  });
});

check('tom tat: bao ro khi log bi noi doi', () => {
  const goc = L.lensState.data.duplicate;
  L.lensState.data.duplicate = { length: 2110, from: 0, to: 2109 };
  ok(L.buildTicketSummary(L.lensState.data).indexOf('2110 dòng lặp lại nguyên xi') >= 0,
    'phai canh bao ngay trong ticket');
  L.lensState.data.duplicate = goc;
});

// Đo trên log thật 9363 dòng: phụ đề header ghi "34 khoảng lặng" trong khi thẻ thống kê ghi 28 — hai
// con số cho cùng một thứ. Người đọc không biết tin cái nào.
check('phu de header va the thong ke phai dem khoang lang giong nhau', () => {
  const gapsThat = data.gaps.filter((gap) => gap.cause !== 'background').length;
  const nen = data.gaps.length - gapsThat;
  ok(nen >= 1, 'fixture phai co it nhat mot khoang do xuong nen');
  const html = L.renderSummaryTab();
  const the = /<b[^>]*>(\d+)<\/b><span>khoảng lặng/.exec(html);
  ok(the, 'phai tim duoc the thong ke khoang lang');
  eq(Number(the[1]), gapsThat, 'the thong ke phai la so da tru phan xuong nen');
});

/* ------------------------------------------- tên bề mặt từ momoClassDiscriminator */

// Bug thật: hai màn đều ghi screen_name=result nhưng là hai lớp khác hẳn nhau, nên bị gom làm một hàng.
check('ten man: tach duoc hai be mat cung screen_name', () => {
  const keys = journey.screens.map((row) => row.key);
  ok(keys.indexOf('result · KetQuaRevamp') >= 0, 'phai co be mat thu nhat; hien co: ' + keys.join(', '));
  ok(keys.indexOf('result · KetQuaWidget') >= 0, 'phai co be mat thu hai');
  eq(keys.filter((key) => key === 'result').length, 0, 'khong duoc con hang "result" tron gom ca hai');
});

// Cái bẫy: một log thật có 64 dòng mang discriminator mà TẤT CẢ đều là "PromotionEventParams" — lớp
// chứa tham số, không phải tên màn. Lấy bừa thì mọi màn đều bị đặt tên đó.
check('ten man: bo qua lop chua tham so', () => {
  const keys = journey.screens.map((row) => row.key);
  ok(keys.indexOf('ManHinhThuong') >= 0, 'man do phai giu nguyen ten');
  ok(!keys.some((key) => key.indexOf('EventParams') >= 0), 'khong duoc lay ten lop tham so lam ten man');
});

check('ten man: chi nhan lop mo ta mot be mat vua hien ra', () => {
  const goi = (tail) => L.journeySurfaceName({ momoClassDiscriminator: 'a.b.' + tail });
  eq(goi('TransactionResultRevampScreenDisplayed'), 'TransactionResultRevamp', 'bo ca ScreenDisplayed');
  eq(goi('TransactionResultWidgetDisplayed'), 'TransactionResultWidget', 'bo Displayed');
  eq(goi('PaymentScreenInteracted'), 'Payment', 'bo ScreenInteracted');
  eq(goi('SofCarouselViewed'), 'SofCarousel', 'bo Viewed');
  eq(goi('PromotionEventParams'), '', 'lop tham so thi bo');
  eq(goi('CheckoutRequested'), '', 'lop request/response cung khong phai be mat');
  eq(L.journeySurfaceName({}), '', 'khong co truong thi tra ve rong');
  eq(L.journeySurfaceName({ momoClassDiscriminator: 'null' }), '', 'gia tri null thi cung rong');
});

/* ------------------------------- những chỗ agent review tìm ra, đã sửa */

// Thuộc tính hidden mặc định là display:none của trình duyệt, nhưng MỌI rule .fll-* có display đều đè
// lên nó. Trước đây chỉ khai riêng cho .fll-bar và .fll-ft, nên ô tìm trong từng mục đặt hidden=true
// mà hàng vẫn hiện nguyên (.fll-rk, .fll-call, .fll-slow, .fll-chip đều display:flex).
check('CSS: co rule [hidden] chung cho ca panel', () => {
  ok(L.PANEL_CSS.indexOf('#fll-root [hidden]{display:none!important}') >= 0,
    'thieu rule nay thi o tim tung muc khong an duoc hang nao');
});

// Mang bộ lọc của feedback trước sang feedback sau là một loại lỗi đã có luật trong CLAUDE.md.
check('doi feedback: don sach ca skipDuplicate lan tabUiState', () => {
  L.lensState.filter.skipDuplicate = true;
  L.tabUiState.issueQuery = 'timeout';
  L.tabUiState.httpOnlyBad = true;
  L.tabUiState.tlKinds = new Set(['jr-tap']);
  L.lensState.isShowingMuted = true;
  L.detachLens();
  eq(L.lensState.filter.skipDuplicate, false, 'bo loc bo-khoi-lap phai duoc don');
  eq(L.tabUiState.issueQuery, '', 'o tim nhom loi phai duoc don');
  eq(L.tabUiState.httpOnlyBad, false, 'chip HTTP phai ve mac dinh');
  eq(L.tabUiState.tlKinds.size, 0, 'chip loai moc phai duoc don');
  eq(L.lensState.isShowingMuted, false, 'che do xem nhom da tat tieng phai ve mac dinh');
  scan();
});

// Thiếu chỗ này thì mẫu bộ lọc lưu xong mô tả là "không có điều kiện nào" và bấm vào không làm gì.
check('mau bo loc va permalink mang duoc "bo khoi lap"', () => {
  L.lensState.filter.skipDuplicate = true;
  const payload = L.serializeFilter();
  eq(payload.d, 1, 'phai co trong payload');
  ok(L.describeTemplatePayload(payload).indexOf('bỏ khối lặp') >= 0, 'mo ta mau phai nhac toi');
  L.lensState.filter.skipDuplicate = false;
  L.applyFilterPayload(payload);
  eq(L.lensState.filter.skipDuplicate, true, 'ap lai payload phai bat lai');
  // Áp một mẫu KHÔNG có điều kiện này thì phải TẮT nó, không được giữ.
  L.applyFilterPayload({ lv: ['ERROR'] });
  eq(L.lensState.filter.skipDuplicate, false, 'ap mau khac phai tat, khong duoc giu lai');
  L.lensState.filter.levels = new Set();
});

// Chip phiên bấm vào là LỌC, nhưng rê chuột vẫn phải chỉ ra được chỗ phiên đó bắt đầu trên minimap —
// giống hệt rê lên một hàng trong danh sách. Đó là việc của data-aim, và nó cố ý không nằm trong danh
// sách mà handleLensClick đọc (thêm vào đó là cú bấm biến thành lệnh nhảy dòng, mất luôn bộ lọc).
check('chip phien tro duoc len minimap ma van giu duoc cu bam la loc', () => {
  const html = L.renderSessionChipRow();
  const session = L.lensState.data.sessions[1];
  ok(html.indexOf('data-aim="' + session.firstIndex + '"') >= 0, 'chip phai mang data-aim = dong dau phien');
  ok(html.indexOf('data-act="setSession" data-value="' + session.index + '"') >= 0,
    'va van giu data-act de bam vao thi loc');
  eq(L.aimIndicesFor({ dataset: { aim: String(session.firstIndex) } })[0], session.firstIndex,
    'mui ten doc duoc data-aim');
  // data-aim phải được đọc TRƯỚC mọi thứ khác: chip vừa có data-aim vừa có data-value.
  eq(L.aimIndicesFor({ dataset: { aim: '7', jump: '99' } })[0], 7, 'data-aim di truoc data-jump');
});

// Bug thật: phóng minimap vào phiên 1 rồi bấm sang phiên 2 thì khoảng đang chọn nằm NGOÀI vùng đang
// phóng — minimap vẫn vẽ vùng cũ nên phần tô biến mất sạch, người dùng thấy "chọn phiên 2 mà không có
// gì được chọn" và không có dấu hiệu nào nói rằng phải lùi phóng to ra mới thấy.
check('doi phien khi dang phong to: vung phong lui ra cho toi khi con thay khoang chon', () => {
  L.lensState.filter.session = 1;
  const phien1 = L.getVisibleTimeRange();
  L.lensState.mapZoomStack = [null];
  L.lensState.mapZoom = { from: phien1.from, to: phien1.to }; // như vừa bấm "phóng to"
  L.lensState.filter.session = 2;
  L.updateMinimapRange();
  eq(L.lensState.mapZoom, null, 'phai lui ra, khong duoc de khoang chon nam ngoai khung');

  // Ngược lại: bỏ hết bộ lọc (khoảng = cả log) thì vùng phóng PHẢI được giữ. Phóng to là cái nhìn,
  // bộ lọc là tập dòng — để bộ lọc bung được phóng to là trộn lại hai thứ vốn cố ý tách ra.
  const phien2 = L.getVisibleTimeRange();
  L.lensState.mapZoom = { from: phien2.from, to: phien2.to };
  L.lensState.mapZoomStack = [null];
  L.lensState.filter.session = null;
  L.updateMinimapRange();
  ok(L.lensState.mapZoom !== null, 'bo loc thi khong duoc tu bung phong to');
  L.lensState.mapZoom = null;
  L.lensState.mapZoomStack = [];
  L.applyFilter(false);
});

// Bug thật: lọc theo PHIÊN APP thu khoảng đang xem về đúng phiên đó (getVisibleTimeRange cắt theo
// start/endTs của phiên) nên minimap vẫn tô mờ hai bên — nhưng nút "phóng to" lại hỏi riêng
// timeFrom/timeTo nên không bao giờ hiện. Muốn phóng vào một phiên phải tự kéo tay lại đúng khoảng
// mà chính tool đã tô sẵn. Hai câu hỏi đó phải cho cùng một câu trả lời.
check('loc theo phien app cung duoc coi la "dang co khoang chon" tren minimap', () => {
  L.lensState.filter.session = 2;
  ok(!L.hasAnyTimeRange(), 'loc theo phien khong dat timeFrom/timeTo');
  ok(L.hasSelectedTimeRange(), 'nhung van la mot khoang dang chon');
  const range = L.getVisibleTimeRange();
  ok(range.from > L.lensState.data.firstTs || range.to < L.lensState.data.lastTs,
    'khoang do phai hep hon ca log');
  ok(L.canZoomFurther(range, L.minimapBounds()), 'va phai con cho de phong to vao');
  L.lensState.filter.session = null;
  ok(!L.hasSelectedTimeRange(), 'bo loc phien thi khong con khoang nao dang chon');
});

/* --------------------------------------------- permalink: link phải mang đúng thứ đang thấy */

// Mở link giống hệt lúc trang vừa tải: bộ lọc về mặc định rồi mới đọc hash.
function openPermalink(link) {
  const filter = L.lensState.filter;
  filter.levels = new Set();
  filter.modules = new Set();
  filter.text = '';
  filter.session = null;
  filter.skipDuplicate = false;
  filter.timeFrom = null;
  filter.timeTo = null;
  filter.windowPreset = null;
  filter.hideOthers = true;
  L.lensState.matches = [];
  L.lensState.matchPos = -1;
  L.lensState.mapZoom = null;
  L.resetTabUiState();
  global.location.hash = link.slice(link.indexOf(L.PERMALINK_PREFIX));
  const applied = L.applyPermalinkFromHash();
  global.location.hash = '';
  return applied;
}

// Bug thật đo được: chip "Ẩn dòng không khớp" tắt được (data-act="tglHide") nhưng serializeFilter không
// ghi nó, còn applyFilterPayload thì gán cứng true. Người gửi thấy CẢ log với panel tính theo ERROR,
// người nhận mở đúng link đó thấy bảng log bị xén còn mấy chục dòng.
check('permalink mang duoc chip "An dong khong khop" dang tat', () => {
  L.lensState.filter.levels = new Set(['ERROR']);
  L.lensState.filter.hideOthers = false;
  L.applyFilter(false);
  const link = L.buildPermalink();
  eq(L.lensState.isFiltering, false, 'tat chip thi khong duoc an dong nao');
  openPermalink(link);
  eq(L.lensState.filter.hideOthers, false, 'phia nhan phai giu nguyen trang thai chip');
  eq(L.lensState.isFiltering, false, 'bang log phia nhan cung khong duoc bi xen');
  ok(L.lensState.filter.levels.has('ERROR'), 'dieu kien loc van phai con');
  L.lensState.filter.levels = new Set();
  L.lensState.filter.hideOthers = true;
  L.applyFilter(false);
});

// Bug thật: applyPermalinkFromHash đặt matches thành ĐÚNG MỘT dòng, nên thanh dưới ghi "1/1" và phím
// n/p chết — trong khi người gửi đang duyệt cả tập dòng khớp.
check('mo permalink van duyet duoc ca tap dong khop, dung o dong duoc tro', () => {
  L.lensState.filter.levels = new Set(['ERROR']);
  L.lensState.filter.hideOthers = true;
  const result = L.applyFilter(true);
  ok(result.visible.length >= 3, 'fixture phai co du dong ERROR de duyet');
  L.setMatches(result.visible, 'dòng khớp bộ lọc', 2); // người gửi đã bấm n hai lần
  const soKhop = L.lensState.matches.length;
  const dongDangDung = L.lensState.data.entries[L.lensState.matches[2]].lineNo;
  const link = L.buildPermalink();
  openPermalink(link);
  eq(L.lensState.matches.length, soKhop, 'phai giu nguyen ca danh sach khop, khong co ve 1');
  eq(L.lensState.matchPos, 2, 'phai dung dung o dong ma link tro toi');
  eq(L.lensState.data.entries[L.lensState.matches[L.lensState.matchPos]].lineNo, dongDangDung,
    'dong dang duyet phai la dong cua nguoi gui');
  L.lensState.filter.levels = new Set();
  L.applyFilter(false);
});

// Bug thật: nhánh Math.abs(to - lastTs) < 1000 đoán khoảng KÉO TAY thành preset "N cuối". Hậu quả không
// chỉ là nhãn khác nhau — windowPreset khác null thì retargetTimeWindow() tự tính lại cửa sổ khi sang
// log khác, tức người nhận được một hành vi mà người gửi không hề chọn.
check('khoang keo tay ket thuc gan cuoi log khong bi doan thanh preset', () => {
  const filter = L.lensState.filter;
  filter.windowPreset = null;
  filter.timeFrom = data.lastTs - 40000;
  filter.timeTo = data.lastTs - 500; // kéo tay, hụt 500ms so với cuối log
  L.applyFilter(false);
  const nhanNguoiGui = L.formatWindowLabel();
  const link = L.buildPermalink();
  openPermalink(link);
  eq(L.lensState.filter.windowPreset, null, 'keo tay thi khong duoc thanh preset');
  eq(L.lensState.filter.timeTo, data.lastTs - 500, 'moc cuoi phai giu nguyen, khong keo ve lastTs');
  eq(L.formatWindowLabel(), nhanNguoiGui, 'nhan hai ben phai giong nhau');
  filter.timeFrom = null;
  filter.timeTo = null;
  L.applyFilter(false);
});

// Link ghi "tab Vấn đề" nhưng không ghi ĐANG XEM LÁT NÀO của tab đó: người gửi lọc còn 3 nhóm, người
// nhận mở ra thấy cả danh sách. Cùng loại với việc để sót ô tìm khi đổi feedback, chỉ ngược chiều.
check('permalink mang trang thai trong tab, nguong khoang lang va vung phong to minimap', () => {
  L.tabUiState.issueQuery = 'timeout';
  L.tabUiState.issueLevel = 'ERROR';
  L.tabUiState.httpOnlyBad = true;
  L.tabUiState.tlKinds = new Set(['jr-tap']);
  L.lensState.gapThresholdMs = 5000;
  L.lensState.mapZoom = { from: data.firstTs + 1000, to: data.firstTs + 9000 };
  const link = L.buildPermalink();
  openPermalink(link);
  eq(L.tabUiState.issueQuery, 'timeout', 'o tim nhom loi phai sang duoc phia nhan');
  eq(L.tabUiState.issueLevel, 'ERROR', 'chip muc do trong tab phai sang duoc');
  eq(L.tabUiState.httpOnlyBad, true, 'chip chi-call-hong phai sang duoc');
  eq(Array.from(L.tabUiState.tlKinds).join(','), 'jr-tap', 'chip loai moc phai sang duoc');
  eq(L.lensState.gapThresholdMs, 5000, 'nguong khoang lang phai sang duoc');
  ok(L.lensState.mapZoom && L.lensState.mapZoom.from === data.firstTs + 1000,
    'vung phong to minimap phai sang duoc');
  // Link KHÔNG mang gì thì phía nhận phải về mặc định, không giữ lại của link trước.
  L.resetTabUiState();
  L.lensState.mapZoom = null;
  L.lensState.gapThresholdMs = 2000;
  const linkTrong = L.buildPermalink();
  L.tabUiState.issueQuery = 'con sot lai';
  L.lensState.mapZoom = { from: data.firstTs, to: data.firstTs + 1000 };
  openPermalink(linkTrong);
  eq(L.tabUiState.issueQuery, '', 'link sau khong mang thi phai don sach');
  eq(L.lensState.mapZoom, null, 'link sau khong mang thi khong duoc giu vung phong to');
  scan();
});

// Bug thật: setTimeWindowPreset kẹp timeFrom về firstTs, còn isWindowPresetActive lại suy ngược
// preset từ hiệu (timeTo - timeFrom). Trên log NGẮN HƠN preset thì hiệu đó nhỏ hơn preset => chip
// không sáng và nhãn đổi thành hai mốc giờ tuyệt đối. Ba log thật dài 291s / 572s / 234s nên preset
// "5 phút cuối" hỏng ở cả ba.
check('chip preset van sang tren log ngan hon chinh preset do', () => {
  const nam = 300000;
  // Log giả dài 90 giây — ngắn hơn preset 5 phút. Fixture thật dài hơn một tiếng (có hai phiên app)
  // nên phải dùng log giả ở đây.
  const logNgan = { firstTs: data.firstTs, lastTs: data.firstTs + 90000 };
  const that = L.lensState.data;
  L.lensState.data = logNgan;
  L.setTimeWindowPreset(nam);
  ok(L.isWindowPresetActive(nam), 'chip "5 phut cuoi" phai sang');
  eq(L.formatWindowLabel(), '5 phút cuối', 'nhan phai la ten preset, khong phai hai moc gio');
  eq(L.lensState.filter.timeFrom, logNgan.firstTs, 'van kep ve dau log de khong loc mat gi');
  L.setTimeWindowPreset(0);
  ok(!L.isWindowPresetActive(nam), 'bo preset thi chip phai tat');
  L.lensState.data = that;
});

// Bug thật: trang admin là SPA, bấm sang feedback khác thì log đổi nội dung nhưng timeFrom/timeTo
// (mốc TUYỆT ĐỐI) vẫn còn. Đo được: ở log 1 bật "2 phút cuối" rồi sang log 2 -> 0/7107 dòng lọt, chip
// ghi một khoảng giờ không hề tồn tại trong log 2.
check('doi feedback: preset tinh lai, khoang keo tay khong con giao thi bo', () => {
  const logKhac = { firstTs: data.lastTs + 3600000, lastTs: data.lastTs + 3900000 };
  L.setTimeWindowPreset(60000);
  L.retargetTimeWindow(logKhac);
  eq(L.lensState.filter.timeTo, logKhac.lastTs, 'preset phai bam theo lastTs cua log moi');
  eq(L.lensState.filter.timeFrom, logKhac.lastTs - 60000, 'va lui dung mot phut tu do');

  L.setTimeWindowPreset(0);
  L.lensState.filter.timeFrom = data.firstTs;
  L.lensState.filter.timeTo = data.firstTs + 1000;
  L.retargetTimeWindow(logKhac);
  eq(L.lensState.filter.timeFrom, null, 'khoang keo tay khong giao voi log moi thi phai bo han');
  eq(L.lensState.filter.timeTo, null, 'ca hai dau');

  // Còn log dài thêm (vẫn là log cũ) thì khoảng cũ vẫn giao — không được bỏ oan.
  L.lensState.filter.timeFrom = data.firstTs;
  L.lensState.filter.timeTo = data.firstTs + 1000;
  L.retargetTimeWindow({ firstTs: data.firstTs, lastTs: data.lastTs + 60000 });
  eq(L.lensState.filter.timeFrom, data.firstTs, 'log dai them thi giu nguyen khoang dang chon');
  L.setTimeWindowPreset(0);
});

// Bug thật: cửa sổ thời gian loại thẳng mọi dòng không có giờ (dòng tiếp nối của stack trace, dòng
// trống, dòng "END OF BATCH") — đo trên ba log thật: 240 / 180 / 85 dòng. Bật cửa sổ quanh đúng lúc
// lỗi nổ ra thì chính phần dưới của stack trace đó bị giấu đi.
check('dong khong co gio thua huong gio cua dong tren no', () => {
  const khongGio = data.entries.filter((entry) => !entry.ts);
  ok(khongGio.length > 0, 'fixture phai co dong khong co gio');
  eq(khongGio.filter((entry) => !entry.windowTs).length, 0,
    'moi dong khong co gio phai thua huong duoc gio cua dong tren no');
  L.lensState.filter.timeFrom = data.firstTs;
  L.lensState.filter.timeTo = data.lastTs;
  const compiled = L.compileFilter();
  eq(data.entries.filter((entry) => !L.entryMatches(entry, compiled)).length, 0,
    'cua so phu ca log thi khong duoc rot dong nao');
  L.lensState.filter.timeFrom = null;
  L.lensState.filter.timeTo = null;
});

// Bug thật: extractDurations cắt còn 80 hàng TRƯỚC khi trả về, nên badge của mục ghi "80" trong khi
// log có 160 con số — mà chữ ngay dưới lại ghi "MỌI con số thời lượng". Cắt bớt phải làm sau khi vẽ
// (capSectionRows), lúc đó tổng thật vẫn còn để ghi badge.
check('bang thoi luong khong bi cat truoc khi tra ve', () => {
  const raw = data.entries.filter((entry) => /duration=\d|in \d+ ?ms|totalWaited/.test(entry.message || ''));
  ok(data.durations.length > 0, 'phai rut duoc con so thoi luong nao do');
  ok(data.durations.length <= raw.length, 'khong the nhieu hon so dong nguon');
  const html = L.renderSlowSections();
  ok(html.indexOf('data-sec="Mọi con số thời lượng"') >= 0, 'phai co muc do');
  const badge = /data-sec="Mọi con số thời lượng"[^>]*>[^<]*<i class="fll-secbdg[^"]*">([^<]*)</.exec(html);
  ok(badge, 'muc phai co badge');
  eq(badge[1], String(data.durations.length), 'badge phai la TONG that, khong phai so hang duoc ve');
});

// Bug thật: renderConfigTab đọc getView() nên lọc còn ERROR xong tab in "Log này không có dòng cấu
// hình nào đọc được" trong khi cả log có 34 khoá. Câu "log này không có X" là khẳng định về CẢ LOG.
check('dang loc thi khong duoc khang dinh "log nay khong co"', () => {
  ok(data.configs.hasAny, 'fixture phai co dong cau hinh');
  const rong = Object.assign({}, data, { configs: { hasAny: false, total: 0, changedCount: 0,
    lineCount: 0, bySource: {}, calls: [] } });
  L.lensState.view = rong;
  const html = L.renderConfigTab();
  ok(html.indexOf('Log này không có') < 0, 'khong duoc noi ca log khong co');
  ok(html.indexOf('Bộ lọc hiện tại') >= 0, 'phai noi la do bo loc');
  ok(html.indexOf(String(data.configs.total)) >= 0, 'va phai noi ca log co bao nhieu');
  ok(html.indexOf('data-act="clearFilters"') >= 0, 'kem nut bo loc');
  L.lensState.view = data;
  // Còn log THẬT SỰ không có thì câu cũ vẫn phải giữ.
  const thatData = L.lensState.data;
  L.lensState.data = rong;
  L.lensState.view = rong;
  ok(L.renderConfigTab().indexOf('Log này không có') >= 0, 'log rong that thi van noi nhu cu');
  L.lensState.data = thatData;
  L.lensState.view = thatData;
});

// Mục "Gom theo ID" từng liệt kê MỌI ID của cả log kể cả khi đang bật cửa sổ thời gian, trong khi mọi
// mục xung quanh đều theo bộ lọc — và không có dòng chữ nào nói ra. Nay danh sách theo bộ lọc, còn
// CHUỖI của một ID thì vẫn nguyên vẹn (đó mới là thứ không được cắt).
check('Gom theo ID: danh sách theo bộ lọc, chuỗi thì vẫn trọn vẹn', () => {
  ok(data.correlations.length > 0, 'fixture phải có ID gom được');
  L.lensState.view = data;
  const dayDu = L.renderCorrelationList();
  ok(dayDu.indexOf('Đang lọc nên chỉ liệt kê') < 0, 'không lọc thì không được nói là đang lọc');

  // View chỉ còn đúng những dòng của ID đầu tiên -> các ID khác phải rụng khỏi danh sách.
  const giu = new Set(data.correlations[0].indices);
  const hep = Object.assign({}, data, {
    scopedEntries: data.entries.filter((entry) => giu.has(entry.domIndex)),
  });
  L.lensState.view = hep;
  const loc = L.renderCorrelationList();
  ok(loc.indexOf('Đang lọc nên chỉ liệt kê') >= 0, 'phải nói rõ là danh sách đang bị lọc');
  ok(loc.indexOf('trọn') >= 0, 'và nói rõ chuỗi vẫn mở trọn vẹn');
  const soHang = (loc.match(/data-act="correlate"/g) || []).length;
  ok(soHang < data.correlations.length, 'số hàng phải ít hơn khi lọc hẹp, nhận được ' + soHang);
  ok(soHang >= 1, 'ID có dòng trong tập đang xem thì phải còn lại');
  // Chuỗi vẫn phải đầy đủ: buildCorrelations đọc data.entries chứ không đọc view.
  eq(data.correlations[0].indices.length,
    giu.size, 'chuỗi của ID đó không được ngắn đi vì bộ lọc');
  L.lensState.view = data;
});

// available = có dòng Grafana nào không. hasGated = có dòng nào đi qua cờ debug không. Trước đây
// hasGated tính ra rồi không renderer nào đọc, nên tool trấn an "không luồng nào báo lỗi" ngay trên
// log mà đường ghi trace chưa bao giờ chạy.
check('Grafana: co dong nhung khong co startTrace thi phai noi "khong ket luan duoc"', () => {
  const gia = { traceIssues: { available: true, hasGated: false, lineCount: 22, fails: [] } };
  const html = L.renderTraceFailSection(gia);
  ok(html.indexOf('Không kết luận được') >= 0, 'phai noi ro la khong ket luan duoc');
  ok(html.indexOf('không luồng nào báo lỗi') < 0, 'khong duoc tran an');
  const coGate = { traceIssues: { available: true, hasGated: true, lineCount: 3207, fails: [] } };
  ok(L.renderTraceFailSection(coGate).indexOf('không luồng nào báo lỗi') >= 0,
    'co gate that su ma khong fail thi moi duoc noi cau do');
});

// Bước gộp bị đánh rơi trường session, nên guard "không đo vắt qua hai phiên app" luôn so
// undefined === undefined, tức luôn đúng, tức chưa bao giờ chạy.
check('hanh trinh: buoc gop van mang session', () => {
  const thieu = journey.steps.filter((step) => step.session === undefined);
  eq(thieu.length, 0, thieu.length + ' buoc mat session sau khi gop');
});

renderAll('log day du');

L.TIMELINE_KIND_ORDER.forEach((kind) => {
  check('tab Dien bien — chip ' + kind, () => {
    L.tabUiState.tlKinds = new Set([kind]);
    const html = L.renderTimelineTab();
    eq((html.match(/<div/g) || []).length, (html.match(/<\/div>/g) || []).length, 'the <div> can bang');
  });
});
L.tabUiState.tlKinds = new Set();

check('badge cua moi tab tinh duoc, khong ngã', () => {
  L.TAB_DEFS.forEach((tab) => {
    if (tab.badge) tab.badge(data);
  });
});

// log không có dòng Grafana nào — phải BÁO là không có, không được để trống
rows = fixture.build().filter((text) => text.indexOf('[Module: Grafana]') < 0).map(makeRow);
scan();
check('log khong co Grafana: bao ro la khong co', () => {
  const trace = L.lensState.data.traceIssues;
  eq(trace.available, false, 'available');
  eq(trace.lineCount, 0, 'lineCount');
  eq(trace.fails.length, 0, 'so hang loi');
  const html = L.renderIssuesTab();
  ok(html.indexOf('không có dòng Grafana trace nào') >= 0,
    'tab Van de phai noi thang la log nay khong co');
});
renderAll('log khong co Grafana');

// log không có dòng tracker nào
rows = fixture.build().filter((text) => text.indexOf('MoMoTracker') < 0).map(makeRow);
scan();
renderAll('log khong co tracker');
check('log khong tracker: journey rong nhung khong ngã', () => {
  eq(L.lensState.data.journey.steps.length, 0, 'so buoc');
  eq(L.lensState.data.journey.apiTotal, 0, 'apiTotal');
});

// Log bị cắt đầu: hai dòng của một lần chạy trước rồi mới tới mốc khởi động đầu tiên. Trước đây chúng
// bị gộp thẳng vào phiên 1, tức nói rằng chúng xảy ra SAU lần khởi động đó.
rows = ['2026-01-02 09:59:58:010 GMT+07:00 INFO    [Module: ViDemo] dang o giua mot phien truoc do',
  '2026-01-02 09:59:59:010 GMT+07:00 ERROR   [Module: ViDemo] loi cua phien truoc do']
  .concat(fixture.build()).map(makeRow);
scan();
renderAll('log bi cat dau');
check('dong truoc moc khoi dong dau tien khong duoc gop vao phien 1', () => {
  const d = L.lensState.data;
  eq(d.hasOrphanTail, true, 'phai nhan ra doan cut dau');
  eq(d.entries[0].session, -1, 'dong dau thuoc doan cut dau');
  eq(d.entries[1].session, -1, 'ca dong thu hai nua');
  eq(d.entries[2].session, 1, 'tu moc khoi dong tro di moi la phien 1');
  eq(d.sessions[0].index, -1, 'doan cut dau dung dau danh sach phien');
  eq(d.sessions[0].isOrphanTail, true, 'va tu khai la khong thay diem bat dau');
  eq(d.sessions[0].lineCount, 2, 'dung hai dong vua them');
  eq(d.sessionCount, 3, '2 lan khoi dong thay duoc + 1 doan cut dau');
  eq(L.sessionLabel(-1), 'Đuôi phiên trước', 'ten hien ra khong duoc la "Phien -1"');
});

// Chỉ số âm chứ không phải 0: filter.session được kiểm theo kiểu truthy ở nhiều chỗ nên phiên 0 sẽ bị
// đọc thành "khong loc phien nao".
check('loc duoc rieng doan cut dau', () => {
  L.lensState.filter.session = -1;
  const result = L.applyFilter(false);
  eq(result.visible.length, 2, 'chi con hai dong cua doan do');
  ok(L.renderFilterTab().indexOf('Đuôi phiên trước') >= 0, 'chip phai goi thang ten');
  ok(L.hasSelectedTimeRange(), 'minimap phai coi day la mot khoang dang chon');
  L.lensState.filter.session = null;
  L.applyFilter(false);
});

// Ticket đi thẳng ra ngoài repo: chỗ này đúng là thứ "log không trả lời được".
check('ticket noi ro khong thay diem bat dau cua phien dau', () => {
  const out = L.buildTicketSummary(L.lensState.data);
  ok(out.indexOf('trước lần khởi động đầu tiên') >= 0, 'phai co trong muc khong tra loi duoc');
});

// Máy & môi trường đọc từ header HTTP. Ba dòng dưới đây bịa hoàn toàn nhưng tái tạo đúng những đặc
// tính đã gặp trên log thật: header là map KHÔNG parse được bằng JSON.parse (giá trị bị làm mờ để lại
// chuỗi trần không khoá), User-Agent kiểu Android, IP đổi giữa chừng, và hai miniapp khác nhau.
const dongHeader = (ip, appId, version, them) =>
  '2026-01-02 10:00:0' + version.slice(-1) + ':100 GMT+07:00 INFO    [Module: HTTP] [Method: GET] ' +
  '[URL: https://api.demo/vi/x] [RequestPayload: --encrypted: false --body: null --header: ' +
  '{"deviceid":"66654e3ac9b5a4509fa697f401d3bc6d3fc01f2be49e1b524c26a9ed0024e84b",' +
  '"device-name":"Oppo CPH2083","device-ip":"' + ip + '","authorization":"BI-MAT-KHONG-DUOC-LO",' +
  '"map_appId":"' + appId + '","map_miniAppVersion":"' + version + '","device_os":"ANDROID",' +
  '"device_performance":"low-end","app_version":"51500","app_code":"5.15.0","channel":"APP","lang":"vi",' +
  '"User-Agent":"momotransfer/5.15.0.51500 Dalvik/2.1.0 (Linux; U; Android 9; CPH2083 Build/PPR1.180610.011)",' +
  '"agent_id":"73217397","****","****","sessionKey":"KHOA-PHIEN-KHONG-DUOC-LO",' +
  '"M-Signature":"CHU-KY-KHONG-DUOC-LO","M-Timezone":"Asia/Ho_Chi_Minh","env":"production"' +
  (them || '') + '}]--exception: none';

rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongHeader('42.118.185.199', 'vn.momo.cvs_fund', '694'),
  dongHeader('42.118.185.199', 'vn.momo.cvs_fund', '695'),
  dongHeader('10.20.30.40', 'vn.momo.financial_hub', '1901'),
].map(makeRow);
scan();
renderAll('log co header HTTP');

check('may & moi truong doc duoc het cac truong trong header', () => {
  const env = L.lensState.data.environment;
  eq(env.headerLineCount, 3, 'ba dong co header');
  eq(env.device, 'Oppo CPH2083', 'ten may lay tu device-name');
  // Bản cũ chỉ khớp User-Agent kiểu iOS nên log Android bỏ trống cả tên máy lẫn phiên bản app.
  eq(env.osLabel, 'Android 9', 'he dieu hanh doc tu User-Agent kieu Android');
  eq(env.appVersion, '5.15.0', 'app_code');
  eq(env.appBuild, '51500', 'app_version');
  eq(env.timezone, 'Asia/Ho_Chi_Minh', 'mui gio');
  eq(env.envName, 'production', 'moi truong');
  eq(env.channel, 'APP', 'kenh');
  eq(env.performance, 'low-end', 'doi may');
});

// Nhiều giá trị cho cùng một khoá là thứ đáng thấy cả danh sách: IP đổi giữa chừng = đổi mạng.
check('nhieu IP thi giu ca danh sach, sap theo so lan', () => {
  const env = L.lensState.data.environment;
  eq(env.ips.length, 2, 'hai IP khac nhau');
  eq(env.ips[0].value, '42.118.185.199', 'IP gap nhieu lan nhat dung truoc');
  eq(env.ips[0].count, 2, 'dung so lan');
  eq(env.deviceIds.length, 1, 'chi mot deviceid');
  eq(env.agentIds.length, 1, 'chi mot agent_id');
  const html = L.renderSummaryTab();
  ok(html.indexOf('10.20.30.40') >= 0 && html.indexOf('42.118.185.199') >= 0,
    'ca hai IP phai hien ra, khong phai chi cai hay gap nhat');
});

// Cặp (miniapp, version) phải đọc trong CÙNG một dòng, gom hai danh sách rồi ghép là gán nhầm version.
check('version cua tung miniapp, khong gan nham cho nhau', () => {
  const apps = L.lensState.data.environment.miniApps;
  eq(apps.length, 2, 'hai miniapp');
  const fund = apps.find((app) => app.appId === 'vn.momo.cvs_fund');
  const hub = apps.find((app) => app.appId === 'vn.momo.financial_hub');
  eq(fund.versions.map((item) => item.value).sort().join(','), '694,695', 'cvs_fund chay hai version');
  eq(hub.versions.map((item) => item.value).join(','), '1901', 'financial_hub chi mot version');
  ok(L.renderSummaryTab().indexOf('vn.momo.financial_hub') >= 0, 'phai hien ra tren panel');
  ok(L.buildTicketSummary(L.lensState.data).indexOf('vn.momo.cvs_fund 694/695') >= 0,
    'ticket phai ghi version miniapp — thieu no thi khong tai hien duoc');
});

// Danh sách khoá là DANH SÁCH TRẮNG. Cùng map header đó có authorization, sessionKey, M-Signature —
// lọt một cái lên panel là lọt luôn vào ticket, mà ticket thì đi thẳng ra Jira.
check('token trong header khong duoc lot ra panel hay ticket', () => {
  const html = L.renderSummaryTab() + L.buildTicketSummary(L.lensState.data);
  ['BI-MAT-KHONG-DUOC-LO', 'KHOA-PHIEN-KHONG-DUOC-LO', 'CHU-KY-KHONG-DUOC-LO'].forEach((bimat) => {
    ok(html.indexOf(bimat) < 0, 'lo mat: ' + bimat);
  });
});

/* --------- body của request cũng khai máy, và có log chỉ còn nguồn đó là đọc được tên máy --------- */

// Đo trên log production 9609 dòng (autoId=5956756): "device-name" trong header 0 dòng, "deviceName"
// trong body 153 dòng. Không đọc body thì panel chỉ ghi được mã máy trong User-Agent ("2201117TG").
const dongBody = (appCode, tuKhoa, muiGio, banAndroid) =>
  '2026-01-02 10:0' + (appCode === '5.13.1' ? '1' : '2') + ':00:100 GMT+07:00 INFO    [Module: HTTP] ' +
  '[Method: POST] [URL: https://api.demo/vi/' + tuKhoa + '] [RequestPayload: --encrypted: false ' +
  '--body: {"appCode":"' + appCode + '","appId":"vn.momo.myvoucher","appVer":51310,"buildNumber":0,' +
  '"channel":"APP","lang":"vi","deviceName":"Redmi Note 11","deviceOS":"android",' +
  '"deviceNameSetting":"May cua Nam"} --encryptedBody:  --header: ' +
  '{"map_appId":"vn.momo.myvoucher","map_miniAppVersion":"12","M-Timezone":"' + muiGio + '","User-Agent":' +
  '"momotransfer/5.13.1.51310 Dalvik/2.1.0 (Linux; U; Android ' + banAndroid +
  '; 2201117TG Build/TKQ1.221114.001)"}]';

// Dòng này có "--body: null" rồi mới tới map header: đi tìm dấu { đầu tiên kể từ nhãn --body là vớ
// luôn map header của chính dòng đó. "lang" nằm trong CẢ HAI danh sách nên nếu cái bẫy đó còn thì
// dòng này bị đếm là một dòng body.
const dongBodyRong =
  '2026-01-02 10:03:00:100 GMT+07:00 INFO    [Module: HTTP] [Method: GET] [URL: https://api.demo/vi/z] ' +
  '[RequestPayload: --encrypted: false --body: null --header: {"lang":"en","device-ip":"1.2.3.4"}]';

// Nạp bundle của miniapp: bản đầu tải trọn gói, bản sau VÁ từ bản đầu — đúng hình dạng trên log thật.
const dongBundle = (build, vaTu) =>
  '2026-01-02 10:0' + (vaTu ? '4' : '3') + ':00:100 GMT+07:00 WARNING [Module: [MiniAppFlow]] ' +
  '[Module: BundleLoader] [BundleExecutorManager][e@14ffac7] [vn.momo.myvoucher] execute version: ' +
  '{deploymentTarget=150, cdnUrl=https://miniapp.demo/vn.momo.myvoucher/android/x.zip, url=, ' +
  'trackingFlag=device_start, downloadUrls=[https://miniapp.demo/a.zip, https://cdn2.demo/a.zip], ' +
  'debugHost=, jsBundlePath=/data/user/0/vn.momo/files/apps/main.jsbundle, buildNumber=' + build + ', ' +
  'platform=android, bridgeMode=1, size=1619017, bundleSize=4096, appId=vn.momo.myvoucher, ' +
  'checksum=22458c689f50ebbc84124572c0232568, signature=CHU-KY-BUNDLE-KHONG-DUOC-LO, installMode=1, ' +
  'isDebugRemote=false, permissions=[], isShowedPopup=false, devicePermissions=null' +
  (vaTu ? ', diffChange={url=https://demo/patch_' + vaTu + '_to_' + build + '.zip, ' +
    'signature=CHU-KY-VA-KHONG-DUOC-LO, fromBuildNumber=' + vaTu + ', toBuildNumber=' + build +
    ', size=544980}' : '') + '}';

// Cùng chuỗi "execute version" nhưng KHÔNG phải map — trên log thật 20/54 dòng là loại này.
const dongBundleGia =
  '2026-01-02 10:05:00:100 GMT+07:00 INFO    [Module: [MiniAppFlow]] [Module: BundleLoader] ' +
  '[BundleExecutorManager] [vn.momo.myvoucher] execute version.appId: vn.momo.myvoucher loaded event. ' +
  'bridge data: com.facebook.react.runtime.ReactHostImpl@9a49155';

// Lỗi do chính miniapp báo về. Hai chi tiết tái tạo đúng log thật: dòng ghi ở mức WARNING, và map
// thứ hai KHÔNG ĐÓNG vì dòng kết thúc ngay ở "errorStack=".
// Câu lỗi thật trên log là "... of undefined", ở đây đổi thành "of null" vì renderAll() bắt chữ
// "undefined" trong HTML để phát hiện lỗ thủng template — giữ nguyên câu thật thì phép thử đó kêu oan,
// mà nới lỏng nó ra thì mất một lưới an toàn đã bắt được bug thật.
const dongLoiMiniApp = (gio) =>
  '2026-01-02 ' + gio + ':843 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppErrorContext] ' +
  '[vn.momo.cinema][b@d15d18f] report error with params: {source=background, miniAppId=vn.momo.cinema, ' +
  'featureCode=cinema_mini, screenId=Cinema, miniAppVersion=4042}  baseParams: {requestId=1789119131841, ' +
  "issueDesc=223 - M01 - Cannot read property 'status' of null, timestamp=1789119131842, " +
  'errorMiniAppId=vn.momo.cinema, errorMiniAppVersion=4042, errorFeatureCode=cinema_mini, errorCode=223, ' +
  "errorMessage=Cannot read property 'status' of null, errorStack=";

// Cùng module đó nhưng là SỔ SÁCH, không phải lỗi — đo trên log thật: 5/7 dòng MiniAppErrorContext
// là loại này.
const dongSoSachLoi =
  '2026-01-02 16:34:00:100 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppErrorContext] ' +
  '[DefaultMiniAppErrorContext][b@c73c9bc] Remove error context 95c3f166-4e63-4544-9999-fd68dc111967 true';

// Dòng "mở context lỗi" — MANG ĐỦ trường lỗi chứ không phải sổ sách, và có sự cố chỉ có dòng này chứ
// không bao giờ có dòng gửi báo cáo. Câu lỗi có dấu ngoặc vuông và stack Java, đúng hình dạng log thật.
const dongMoContext = (gio, app, ver, fea, ma, cau) =>
  '2026-01-02 ' + gio + ':356 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppErrorContext] ' +
  '[DefaultMiniAppErrorContext][b@e86197f] Add error context key: 7253434b-fd7a-4e5c-8e31-ee1ed6fbb886 ' +
  '{errorMiniAppId=' + app + ', errorMiniAppVersion=' + ver + ', errorFeatureCode=' + fea + ', errorCode=' +
  ma + ', errorMessage=' + cau + ', errorStack=java.lang.IllegalStateException: addViewAt: failed to ' +
  'insert view [1964] into parent [1192] at index 1';

rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongBody('5.13.1', 'cu', 'Asia/Ho_Chi_Minh', '13'),
  dongBody('5.15.0', 'moi', 'Asia/Bangkok', '14'),
  dongBodyRong,
  dongBundle('3420', ''),
  dongBundle('3449', '3420'),
  dongBundleGia,
  dongMoContext('16:32:03', 'vn.momo.cinema', '4042', 'cinema_mini', '223', "Cannot read property 'status' of null"),
  dongLoiMiniApp('16:32:11'),
  dongMoContext('16:33:00', 'vn.momo.cinema', '4042', 'cinema_mini', '223', "Cannot read property 'status' of null"),
  dongLoiMiniApp('16:33:02'),
  dongMoContext('16:34:10', 'vn.momo.groupfund', '1407', 'fund_home', '40000', 'Bạn hãy thử lại sau vài phút nhé.'),
  dongSoSachLoi,
].map(makeRow);
scan();
renderAll('log chi khai ten may trong body');

check('ten may doc duoc tu --body khi header khong co device-name', () => {
  const env = L.lensState.data.environment;
  eq(env.device, 'Redmi Note 11', 'ten may lay tu body');
  // Mã model vẫn phải giữ: đó là thứ search ra đúng mẫu máy, tên thương mại thì không tra được.
  eq(env.deviceModel, '2201117TG', 'ma may trong User-Agent giu rieng, khong bi ten de len');
  eq(env.bodyLineCount, 2, 'chi hai dong co body that — dong "--body: null" khong duoc tinh');
  const html = L.renderSummaryTab();
  ok(html.indexOf('Redmi Note 11 (2201117TG)') >= 0, 'hien ca ten lan ma may');
  // deviceNameSetting là tên do người dùng tự đặt cho máy, hoàn toàn có thể là tên thật của họ —
  // mục này đi thẳng vào ticket nên nó nằm ngoài danh sách trắng.
  ok((html + L.buildTicketSummary(L.lensState.data)).indexOf('May cua Nam') < 0,
    'ten may do nguoi dung tu dat khong duoc lay');
});

// Đọc nguyên văn khối ticket của một log production mới thấy: dòng "Bản app" ghi
// "5.13.1 · build 51310 · 5.15.0 - 51500" — bản hay gặp nhất dính liền App Info của feedback, hai bản
// khác nhau nằm cạnh nhau mà không một chữ nào nói ra.
check('ticket phai noi ro co may ban app, va mang theo ma model', () => {
  const ticket = L.buildTicketSummary(L.lensState.data);
  const dong = ticket.split('\n').find((d) => d.indexOf('Bản app') >= 0) || '';
  ok(dong.indexOf('5.13.1') >= 0 && dong.indexOf('5.15.0') >= 0, 'phai ghi ca hai ban: ' + dong);
  ok(dong.indexOf('2 bản trong log') >= 0, 'phai noi ro la hai ban khac nhau: ' + dong);
  const may = ticket.split('\n').find((d) => d.indexOf('Thiết bị') >= 0) || '';
  ok(may.indexOf('Redmi Note 11 (2201117TG)') >= 0, 'ticket phai mang ca ma model: ' + may);
});

check('appId trong body la id cua MINIAPP, khong duoc doc thanh ban app', () => {
  const env = L.lensState.data.environment;
  eq(env.appVersion, '5.13.1', 'ban app lay tu appCode, khong phai tu appId');
  eq(env.appVersions.length, 2, 'log nay co hai ban app');
  ok(L.renderSummaryTab().indexOf('vn.momo.myvoucher') >= 0, 'miniapp van hien o danh sach miniapp');
});

// Một trường đáng lẽ KHÔNG được đổi trong một log mà lại đổi thì đó chính là phát hiện, không phải
// thứ để chọn đại lấy cái hay gặp nhất. Trước đây chỉ IP / deviceid / agent_id được giữ cả danh sách.
check('truong doi giua chung thi giu ca danh sach, bang im', () => {
  const env = L.lensState.data.environment;
  const co = (key) => env.watched.find((field) => field.key === key);
  eq(co('M-Timezone').values.length, 2, 'hai mui gio');
  eq(co('osLabel').values.length, 2, 'hai ban Android — suy tu danh sach User-Agent');
  eq(co('lang').values.length, 1, 'ngon ngu khong doi thi van la mot gia tri');
  eq(env.changed.map((field) => field.label).sort().join(','), 'Bản app,Hệ điều hành,Múi giờ',
    'dung ba truong doi giua chung');

  const html = L.renderSummaryTab();
  ok(html.indexOf('Asia/Ho_Chi_Minh') >= 0 && html.indexOf('Asia/Bangkok') >= 0, 'phai hien ca hai mui gio');
  ok(html.indexOf('Android 13') >= 0 && html.indexOf('Android 14') >= 0, 'phai hien ca hai ban Android');
  // Bảng ghi một giá trị trong khi ngay dưới là danh sách hai giá trị thì đọc ra là một khẳng định.
  const bang = html.slice(html.indexOf('Máy &amp; môi trường'), html.indexOf('giá trị khác nhau'));
  ok(bang.indexOf('Múi giờ') < 0, 'bang phai im ve mui gio khi co hai gia tri');

  const ticket = L.buildTicketSummary(L.lensState.data);
  const dong = ticket.split('\n').find((d) => d.indexOf('Đổi giữa chừng') >= 0) || '';
  ok(dong.indexOf('Múi giờ (2)') >= 0, 'ticket phai noi ra la co doi giua chung: ' + dong);
});

// Gom mọi trường về một cơ chế thì rất dễ bỏ mất đường dự phòng của từng trường — log không có header
// vẫn phải đọc được ngôn ngữ và đời máy từ chữ trong chính dòng log.
const rowsCoHeader = rows;
rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:01:010 GMT+07:00 INFO    [Module: DeviceProfileManager] ' +
  'device_performance: high-end, "lang":"en", device_os: ANDROID',
].map(makeRow);
scan();
const envKhongHeader = L.lensState.data.environment;
const htmlKhongHeader = L.renderSummaryTab();
// Trả lại NGAY, ngoài check(): phép thử hỏng thì cũng không được để log hai dòng này dính sang phép
// thử sau — đã dính đúng chuyện đó một lần.
rows = rowsCoHeader;
scan();

check('log khong co header van doc duoc ngon ngu va doi may', () => {
  const co = (key) => envKhongHeader.watched.find((field) => field.key === key);
  eq(co('device_performance').values[0].value, 'high-end', 'doi may doc tu chu trong dong log');
  eq(co('lang').values[0].value, 'en', 'ngon ngu doc tu chu trong dong log');
  ok(htmlKhongHeader.indexOf('high-end') >= 0, 'phai hien ra tren panel');
});

// Một giá trị trong danh sách mà không trỏ đi đâu thì người đọc biết "có hai múi giờ" nhưng không
// biết cái nào xuất hiện lúc nào — mà đó mới là câu hỏi thật.
check('tung gia tri trong danh sach tro duoc toi dong log cua no', () => {
  const env = L.lensState.data.environment;
  const iTz = env.watched.findIndex((field) => field.key === 'M-Timezone');
  const tz = env.watched[iTz];
  ok(iTz >= 0 && tz.values.length === 2, 'phai co hai mui gio');
  tz.values.forEach((item) => eq(item.indices.length, item.count, 'so dong phai khop so lan: ' + item.value));
  // Hai giá trị phải trỏ tới HAI dòng khác nhau, không phải cùng một chỗ.
  ok(tz.values[0].indices[0] !== tz.values[1].indices[0], 'hai mui gio o hai dong khac nhau');

  const html = L.renderSummaryTab();
  ok(html.indexOf('data-env="' + iTz + ':0"') >= 0, 'hang phai mang data-env');
  ok(html.indexOf('Bấm để duyệt') >= 0, 'chu giai phai noi ra la bam duoc');

  // aimIndicesFor là chỗ mũi tên/vạch trên minimap đọc — phải ra đúng những dòng đó.
  const el = { dataset: { env: iTz + ':1' } };
  eq(L.aimIndicesFor(el).join(','), tz.values[1].indices.join(','), 'aim tro dung nhung dong do');
  // Dòng được trỏ tới phải có giờ, không thì vạch trên minimap tắt ngóm.
  const entry = L.lensState.data.entries[tz.values[1].indices[0]];
  ok(entry && entry.ts, 'dong duoc tro toi phai co timestamp');
});

// Header request chỉ khai version của miniapp tại LÚC GỌI, tức chỉ thấy bản cuối. Đường đi giữa các
// bản nằm ở dòng nạp bundle — đo trên log production (autoId=5956827): vn.momo.expense chạy 3420, vá
// lên 3449 rồi vá tiếp lên 3494 ngay trong một log.
check('doc duoc duong di version cua tung miniapp', () => {
  const apps = L.lensState.data.environment.miniApps;
  const app = apps.find((item) => item.appId === 'vn.momo.myvoucher');
  ok(app, 'phai co miniapp trong danh sach');
  eq(app.bundles.length, 2, 'hai ban build — dong "execute version.appId … loaded event" khong duoc tinh');
  eq(app.bundles[0].buildNumber, '3420', 'ban dau');
  eq(app.bundles[0].from, undefined, 'ban dau tai tron goi, khong co ban va');
  eq(app.bundles[1].buildNumber, '3449', 'ban sau');
  eq(app.bundles[1].from, '3420', 'va tu ban nao');
  eq(app.bundles[1].to, '3449', 'len ban nao');
  eq(app.bundles[1].patchSize, 544980, 'kich thuoc ban va');
  eq(app.bundles[1].installMode, '1', 'installMode');
});

check('panel va ticket noi ra duoc chuyen doi ban giua log', () => {
  const html = L.renderSummaryTab();
  ok(html.indexOf('build 3449 ← 3420') >= 0, 'hang bundle phai ghi ro va tu ban nao');
  ok(html.indexOf('532 KB') >= 0, 'kich thuoc ban va');
  ok(html.indexOf('1.5 MB') >= 0, 'goi bundle tinh bang MB, khong phai "1581 KB"');
  ok(html.indexOf('miniapp đổi bản build ngay trong log này') >= 0,
    'muc MiniApp phai noi ngay ra co bao nhieu app doi ban');
  // MiniApp là mục RIÊNG: mục chung có bốn khối .fll-rank nên không bao giờ được chèn ô tìm.
  ok(html.indexOf('data-sec="MiniApp"') >= 0, 'phai la mot muc rieng');
  ok(html.indexOf('myvoucher 3420 → 3449') >= 0, 'duong di version ngay tren dau muc');

  const ticket = L.buildTicketSummary(L.lensState.data);
  ok(ticket.indexOf('vn.momo.myvoucher 3420 → 3449') >= 0,
    'ticket phai ghi duong di version: ' + (ticket.split('\n').find((d) => d.indexOf('MiniApp đổi') >= 0) || ''));
  // Cùng map đó có signature dài hơn 1000 ký tự — danh sách trắng, y như header.
  ['CHU-KY-BUNDLE-KHONG-DUOC-LO', 'CHU-KY-VA-KHONG-DUOC-LO'].forEach((bimat) => {
    ok((html + ticket).indexOf(bimat) < 0, 'lo mat: ' + bimat);
  });
});

// Trên log thật (autoId=5956827) lần nạp ĐẦU TIÊN của vn.momo.expense đã là "3449 vá từ 3420":
// liệt kê trơn số build sẽ ra "3449 → 3494" và bản gốc 3420 biến mất khỏi ticket.
check('duong di version bat dau tu ban duoc va len', () => {
  eq(L.miniAppBuildPath({ bundles: [{ buildNumber: '3449', from: '3420' },
    { buildNumber: '3494', from: '3449' }] }), '3420 → 3449 → 3494', 'khong duoc mat ban goc');
  eq(L.miniAppBuildPath({ bundles: [{ buildNumber: '3420' }] }), '3420', 'nap thang thi chi mot ban');
  eq(L.miniAppBuildPath({ bundles: [] }), '', 'khong co lan nap nao');
});

check('hang bundle tro duoc toi dong log cua no', () => {
  const apps = L.lensState.data.environment.miniApps;
  const appIndex = apps.findIndex((item) => item.appId === 'vn.momo.myvoucher');
  const bundle = apps[appIndex].bundles[1];
  eq(L.aimIndicesFor({ dataset: { envapp: appIndex + ':1' } }).join(','), bundle.indices.join(','),
    'aim tro dung dong nap ban 3449');
  // Trỏ tới cả miniapp thì vẫn là danh sách request, không phải dòng bundle.
  eq(L.aimIndicesFor({ dataset: { envapp: String(appIndex) } }).join(','), apps[appIndex].indices.join(','),
    'khong co thu tu bundle thi van la request cua miniapp');
  const entry = L.lensState.data.entries[bundle.indices[0]];
  ok(entry && entry.ts, 'dong duoc tro toi phai co timestamp');
});

// Lỗi miniapp tự báo về là một trong số ít chỗ trong log nói thẳng "lỗi gì" bằng câu người đọc được
// — mà dòng lại ghi ở mức WARNING nên nhóm chữ ký không bao giờ nêu bật nó.
check('doc duoc loi mini app bao ve, ke ca khi map bi cat cut', () => {
  const errors = L.lensState.data.miniAppErrors;
  eq(errors.lineCount, 5, 'nam dong mang truong loi — chi dong "Remove error context" bi bo');
  eq(errors.rows.length, 2, 'hai loi khac nhau');
  const row = errors.rows[0];
  // Một sự cố ghi ra tối đa một dòng add và một dòng report: 2 add + 2 report là HAI sự cố, không phải bốn.
  eq(row.adds, 2, 'so dong mo context');
  eq(row.reports, 2, 'so dong gui bao cao');
  eq(row.count, 2, 'so lan — lay so lon hon, khong cong lai');
  eq(row.code, '223', 'errorCode doc duoc du map khong dong');
  eq(row.message, "Cannot read property 'status' of null", 'errorMessage');
  eq(row.appId, 'vn.momo.cinema', 'miniapp nao');
  eq(row.version, '4042', 'version cua miniapp luc no loi');
  eq(row.featureCode, 'cinema_mini', 'featureCode');
  eq(row.screenId, 'Cinema', 'screenId');
  eq(row.indices.length, 4, 'giu ca bon dong de duyet');

  // Sự cố chỉ có dòng mở context, không bao giờ có dòng gửi báo cáo — bản đầu bỏ lọt hẳn loại này.
  const chiCoMoContext = errors.rows.find((item) => item.code === '40000');
  ok(chiCoMoContext, 'phai bat duoc loi chi co dong mo context');
  eq(chiCoMoContext.message, 'Bạn hãy thử lại sau vài phút nhé.', 'cau loi nguoi dung thay');
  eq(chiCoMoContext.appId, 'vn.momo.groupfund', 'miniapp nao');
  ok(chiCoMoContext.stack.indexOf('IllegalStateException') >= 0, 'stack Java doc duoc');
});

check('loi miniapp hien ra o tab Van de va vao ticket', () => {
  const html = L.renderIssuesTab();
  ok(html.indexOf('Lỗi miniapp báo về') >= 0, 'phai co muc rieng');
  ok(html.indexOf("Cannot read property &#39;status&#39; of null") >= 0, 'cau loi');
  ok(html.indexOf('code 223') >= 0, 'ma loi');
  ok(html.indexOf('vn.momo.cinema · version 4042') >= 0, 'app va version ngay duoi cau loi');
  // Hàng ứng với hai dòng log thì phải đưa cả hai vào thanh duyệt, không phải nhảy một dòng.
  const el = { dataset: { lines: L.lensState.data.miniAppErrors.rows[0].indices.join(',') } };
  eq(L.aimIndicesFor(el).length, 4, 'tro toi ca bon dong');

  const ticket = L.buildTicketSummary(L.lensState.data);
  // Mục "Kết luận" đứng trước cũng nhắc tới cinema — lấy đúng dòng của mục lỗi miniapp (có số lần ×N).
  const dong = ticket.split('\n').find((d) => d.indexOf('cinema') >= 0 && d.indexOf('×') >= 0) || '';
  ok(dong.indexOf('code 223') >= 0 && dong.indexOf('×2') >= 0, 'ticket phai ghi ma loi va so lan: ' + dong);
});

// Mục "Máy & môi trường" từng đọc thẳng lensState.data nên lọc kiểu gì nó cũng đứng yên. Trên log
// production có thật chuyện người dùng nâng cấp app giữa log: đọc theo cả log thì panel ghi bản hay
// gặp nhất — tức bản CŨ — trong khi feedback được gửi từ bản mới.
check('may & moi truong chay theo bo loc', () => {
  const truoc = L.renderSummaryTab();
  ok(truoc.indexOf('5.13.1') >= 0, 'chua loc thi hien ban hay gap nhat');
  L.lensState.filter.text = '/vi/moi';
  L.lensState.filter.hideOthers = true;
  L.applyFilter(false);
  const sau = L.renderSummaryTab();
  L.lensState.filter.text = '';
  L.applyFilter(false);
  // Chỉ xét mục Máy & môi trường: khối kết luận ở đầu tab cố ý đọc CẢ LOG (dòng ✗ "Đổi giữa log: Bản app
  // 5.13.1 → 5.15.0" phải còn dù đang lọc) — cùng luật với ticket.
  const mucSau = sau.slice(sau.indexOf('Máy &amp; môi trường'));
  ok(mucSau.indexOf('5.15.0') >= 0, 'loc vao dong cua ban moi thi phai ghi ban moi');
  ok(mucSau.indexOf('5.13.1') < 0, 'khong duoc con ban cu trong tap dang xem');
});

check('loc het dong request thi noi ra la do bo loc, khong im lang bien mat', () => {
  L.lensState.filter.text = 'MomoDatabase';
  L.lensState.filter.hideOthers = true;
  L.applyFilter(false);
  const html = L.renderSummaryTab();
  L.lensState.filter.text = '';
  L.applyFilter(false);
  ok(html.indexOf('Máy &amp; môi trường') >= 0, 'muc van phai con, chi doi noi dung');
  ok(html.indexOf('Bộ lọc hiện tại không còn') >= 0, 'phai noi ro la do bo loc');
});

// Bấm thẻ ERROR ở tab Tổng quan vừa đổi bộ lọc vừa nhảy sang tab Lọc. Thứ tự hai việc đó là chuyện
// sống còn: switchTab() vẽ tab NGAY, mà getFilterResult() lại đọc kết quả lọc ĐÃ TÍNH. Vẽ trước khi
// lọc thì tab Lọc hiện ra với mục "Mức độ: ERROR" nhưng "Kết quả" vẫn là số của cả log, và nó đứng
// nguyên như vậy cho tới lần vẽ sau. Đo trên log production: bấm thẻ ERROR (56/9609 dòng) xong tab
// Lọc vẫn ghi 9609/9609.
rows = fixture.build().map(makeRow);
scan();

const veTabLoc = [];
// Chỉ cần đủ để renderTab() chạy: nó đổ innerHTML rồi mới gom mục (bỏ qua vì không có children).
L.lensState.el.body = { set innerHTML(html) { veTabLoc.push(html); }, scrollTop: 0 };
L.lensState.el.tabs = { innerHTML: '' };
L.filterByLevel('ERROR');
const locTheoERROR = L.lensState.lastFilterResult.visible.length;
// Dọn NGAY, ngoài check(): phép thử này hỏng thì cũng không được để bộ lọc và el giả dính sang phép
// thử sau — đã dính đúng chuyện đó một lần.
L.lensState.el.body = null;
L.lensState.el.tabs = null;
L.lensState.filter.levels = new Set();
L.applyFilter(false);

check('bam the ERROR: tab Loc phai ve bang so DA loc', () => {
  const tong = L.lensState.data.entries.length;
  ok(locTheoERROR > 0 && locTheoERROR < tong,
    'fixture phai co ca dong ERROR lan dong khac: ' + locTheoERROR + '/' + tong);
  eq(veTabLoc.length, 1, 'chi ve lai dung mot lan');
  ok(veTabLoc[0].indexOf(locTheoERROR + '/' + tong) >= 0, 'tab Loc phai ghi ' + locTheoERROR + '/' + tong);
  ok(veTabLoc[0].indexOf(tong + '/' + tong) < 0, 'khong duoc ghi so cua ca log');
});

// Rê chuột trên bảng log của trang: panel mờ đi để đọc xuyên qua, minimap chỉ đúng vị trí dòng đó.
// Hai dòng cuối cố ý KHÔNG có timestamp — dòng tiếp nối của stack trace phải thừa hưởng giờ của dòng
// trên nó, nếu không thì rê vào giữa stack trace là vạch trên minimap tắt ngóm.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:05:010 GMT+07:00 ERROR   [Module: ViDemo] khong tai duoc so du',
  '    at vn.momo.demo.Vi.taiSoDu(Vi.kt:42)',
].map(makeRow);
scan();

const lopGia = () => {
  const co = new Set();
  return { add: (c) => co.add(c), remove: (c) => co.delete(c), contains: (c) => co.has(c),
    toggle: (c, bat) => (bat ? co.add(c) : co.delete(c)) };
};

check('re chuot tren bang log: panel mo di, minimap chi dung dong do', () => {
  const data = L.lensState.data;
  L.indexRowElements(data);
  eq(L.lensState.rowEntries.get(data.entries[1].el), data.entries[1], 'tra duoc phan tu -> entry');

  L.lensState.el.panel = { classList: lopGia() };
  L.lensState.el.cursor = { style: {} };
  L.lensState.el.mapText = { textContent: '', classList: lopGia() };
  const reVao = (index) => L.handlePageRowHover({ target: { closest: () => data.entries[index].el } });

  reVao(1);
  ok(L.lensState.el.panel.classList.contains('fll-xray'), 'panel phai mo di de doc xuyen qua');
  ok(L.lensState.el.mapText.textContent.indexOf('dòng ' + data.entries[1].lineNo) >= 0,
    'nhan minimap phai ghi so dong dang re: ' + L.lensState.el.mapText.textContent);
  ok(L.lensState.el.cursor.style.opacity !== '0', 'vach tren minimap phai hien');

  // Dòng tiếp nối không có giờ riêng: phải dùng giờ thừa hưởng, không được tắt vạch.
  reVao(2);
  eq(data.entries[2].ts, null, 'dong nay dung la khong co timestamp');
  ok(L.lensState.el.cursor.style.opacity !== '0', 'van phai hien vach nho windowTs');
  ok(L.lensState.el.mapText.textContent.indexOf('10:00:05') >= 0,
    'gio hien ra la gio thua huong tu dong tren: ' + L.lensState.el.mapText.textContent);

  L.handlePageLeave();
  ok(!L.lensState.el.panel.classList.contains('fll-xray'), 'roi bang log thi panel sang lai');
  eq(L.lensState.el.cursor.style.opacity, '0', 'va vach tat di');
  L.lensState.el = {};
});

// Accent (#ff2e88) cùng hệ hồng với cột ERROR của minimap (#ff5f6d): vạch vị trí tô accent thì đặt
// đúng vào chỗ có lỗi là chìm nghỉm — mà đó lại là chỗ hay phải nhìn nhất. Vạch của mũi tên đã đổi sang
// trắng từ trước, .fll-cursor hồi đó bị bỏ sót.
check('vach vi tri tren minimap khong duoc to accent', () => {
  const css = L.PANEL_CSS;
  const at = css.indexOf('.fll-cursor{');
  ok(at >= 0, 'phai co rule vach vi tri');
  const rule = css.slice(at, css.indexOf('}', at));
  ok(rule.indexOf('var(--acc)') < 0, 'khong duoc dung accent: trung he mau voi cot ERROR');
  ok(rule.indexOf('background:#fff') >= 0, 'phai la mau sang, giong vach cua mui ten');
});

// Cái bẫy của cách làm này: opacity gộp cả cây con thành MỘT lớp, con không bao giờ sáng hơn cha. Đặt
// opacity lên chính .fll-panel là minimap mờ theo — mà minimap đúng là thứ cần nhìn rõ lúc đó.
check('xuyen thau khong duoc dat opacity len chinh panel', () => {
  const css = L.PANEL_CSS;
  const at = css.indexOf('.fll-panel.fll-xray{');
  ok(at >= 0, 'phai co rule xuyen thau');
  const rule = css.slice(at, css.indexOf('}', at));
  ok(rule.indexOf('opacity') < 0, 'rule cua chinh panel khong duoc co opacity, phai dung nen co alpha');
  ok(rule.indexOf('background:rgba') >= 0, 'nen phai co alpha thi moi nhin xuyen qua duoc');
  ok(css.indexOf('.fll-panel.fll-xray > *:not(.fll-map):not(.fll-maplbl){opacity:') >= 0,
    'mo tung dua con va chua minimap cung nhan cua no ra');
});

// Mã lỗi nằm rải ở bốn kiểu viết khác nhau, không chỗ nào cộng lại. Bốn dòng dưới đây tái tạo đúng
// bốn kiểu đó, kèm một dòng error_code=0 (call THÀNH CÔNG) phải bị loại ra — để lẫn thì mã hay gặp
// nhất trong mọi log luôn là 0 và mục này thành vô dụng.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:01:010 GMT+07:00 INFO    [Module: HTTP] [Method: POST] [URL: https://api.demo/a] ' +
    '[ResponsePayload: --status: 500 --body: {"cmdId":"CMD-1","errorCode":-2001}]',
  '2026-01-02 10:00:02:010 GMT+07:00 INFO    [Module: MoMoTracker] event: ops_receive_be | params: ' +
    '{api=API_A, trace_id=TRACE-1, status=fail, error_code=-2001, duration=190.0}',
  '2026-01-02 10:00:03:010 GMT+07:00 INFO    [Module: Grafana] @@ grafana >> traceFail >> generateParams ' +
    '>> parameter: TraceParameter(flow=http_request_v2, errorCode=413, errorMessage=qua lon)',
  '2026-01-02 10:00:04:010 GMT+07:00 INFO    [Module: MoMoTracker] event: ops_receive_be | params: ' +
    '{api=API_B, trace_id=TRACE-2, status=success, error_code=0, duration=20.0}',
  // JSON in đẹp tách thành nhiều dòng — mã lỗi nằm trên một dòng KHÔNG có giờ, không có mức độ.
  '2026-01-02 10:00:05:010 GMT+07:00 INFO    [OFL_fetchingConfigURL] storage == {',
  '"errorCode": 413,',
  '"regionCode": "VN"',
  '}',
].map(makeRow);
scan();
renderAll('log co ma loi');

check('gom moi ma loi tu ca bon kieu viet, bo ma 0', () => {
  const codes = L.lensState.data.errorCodes;
  const thay = codes.map((item) => item.code + '×' + item.count).join(' ');
  eq(thay, '-2001×2 413×2', 'sap theo so lan, ma 0 bi loai: ' + thay);
  const ma413 = codes.find((item) => item.code === 413);
  eq(ma413.indices.length, 2, 'ca dong Grafana lan dong JSON tach roi deu duoc tinh');
  const html = L.renderErrorCodeSection(L.lensState.data);
  ok(html.indexOf('data-lines="' + ma413.indices.join(',') + '"') >= 0,
    'bam vao mot ma phai duyet duoc nhung dong co no');
  ok(html.indexOf('Mọi mã lỗi') >= 0, 'phai co tieu de muc');
});

// Ô tìm regex vốn đã là bộ trích xuất vạn năng, chỉ thiếu bước gom giá trị.
check('o tim regex co nhom bat thi gom duoc gia tri', () => {
  const filter = L.lensState.filter;
  filter.useRegex = true;
  filter.text = 'errorCode[":= ]+(-?\\d+)';
  const result = L.applyFilter(false);
  const tally = L.buildCaptureTally(result.visible);
  ok(tally, 'phai gom duoc');
  // 413 hai lần (Grafana + dòng JSON tách rời), -2001 một lần: mẫu này chỉ khớp `errorCode`, không
  // khớp `error_code=` của tracker — đúng như người dùng gõ.
  eq(tally.values.map((item) => item.value + '×' + item.count).join(' '), '413×2 -2001×1',
    'gom theo gia tri, sap theo so lan');
  ok(tally.values[0].indices.length >= 1, 'moi gia tri nho duoc dong chua no');
  // Mẫu KHÔNG có nhóm bắt thì không hiện mục này — người dùng chỉ đang tìm dòng.
  filter.text = 'errorCode';
  L.applyFilter(false);
  eq(L.buildCaptureTally(L.applyFilter(false).visible), null, 'khong co nhom bat thi thoi');
  filter.text = '';
  L.applyFilter(false);
});

check('dem nhom bat va chon nhom dau tien CO gia tri', () => {
  eq(L.regexCaptureCount('abc'), 0, 'khong co nhom');
  eq(L.regexCaptureCount('(a)(b)'), 2, 'hai nhom');
  eq(L.regexCaptureCount('(a'), 0, 'regex hong thi coi nhu khong co nhom, khong duoc nga');
  // Regex có nhánh: nhóm 1 rỗng khi nhánh sau khớp. Lấy cứng hit[1] là ra danh sách toàn undefined.
  const filter = L.lensState.filter;
  filter.useRegex = true;
  filter.text = 'status=(fail)|errorCode[":= ]+(-?\\d+)';
  const tally = L.buildCaptureTally(L.applyFilter(false).visible);
  ok(tally.values.some((item) => item.value === 'fail'), 'nhanh truoc');
  ok(tally.values.some((item) => item.value === '413'), 'nhanh sau — lay nhom dau tien CO gia tri');
  // Mẫu khớp chuỗi rỗng: không có guard thì lastIndex đứng yên và trang treo cứng.
  filter.text = '(\\d*)';
  const rong = L.buildCaptureTally(L.applyFilter(false).visible);
  ok(rong && rong.values.length > 0, 'mau khop chuoi rong van phai tra ve duoc, khong treo');
  filter.text = '';
  L.applyFilter(false);
});

// Trang admin in JSON nhiều dòng thì mỗi dòng vật lý là một logRow riêng: dòng mở khối có "{" mà không
// bao giờ đóng trong chính nó. Gặp thật trên log production (khối config dài từ dòng 2643 trở đi).
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:01:010 GMT+07:00 INFO    [Module: HTTP] [Method: GET] [URL: https://api.demo/cfg] ' +
    '[ResponsePayload: --status: 200 --body: {',
  '"lstCountry": [',
  '{',
  '"countryName": "Việt Nam",',
  '"flagUrl": "https://static.demo/img_flag_vn.png",',
  '"regionCode": "VN"',
  '}',
  '],',
  '"dauHieuCuoiKhoi": "TRONG-KHOI"',
  '}]',
  '2026-01-02 10:00:02:010 GMT+07:00 INFO    [Module: ViDemo] DONG-SAU-KHOI',
].map(makeRow);
scan();
renderAll('log co JSON nhieu dong');

check('JSON in ra nhieu dong: noi lai duoc de xem, ma khong dung vao entry.raw', () => {
  const data = L.lensState.data;
  const moKhoi = data.entries[1];
  ok(moKhoi.raw.indexOf('dauHieuCuoiKhoi') < 0, 'entry.raw cua dong mo khoi VAN chi la dong do');

  const text = L.logicalPayloadText(moKhoi);
  ok(text.indexOf('TRONG-KHOI') >= 0, 'noi den het khoi JSON');
  // Dừng đúng chỗ: dòng có giờ riêng là một dòng log mới, không được nuốt vào khối.
  ok(text.indexOf('DONG-SAU-KHOI') < 0, 'khong duoc nuot dong log ke tiep vao khoi');

  const sections = L.buildPayloadSections(text);
  const json = sections.find((item) => item.kind === 'json');
  ok(json, 'phai ra duoc mot khoi JSON');
  ok(json.isParsed, 'va parse duoc, khong phai chuoi cut');
  ok(json.pretty.indexOf('TRONG-KHOI') >= 0, 'noi dung day du');

  // Dòng tự nó đã cân ngoặc thì không được nối gì thêm.
  const dongThuong = data.entries[data.entries.length - 1];
  eq(L.logicalPayloadText(dongThuong), dongThuong.raw, 'dong binh thuong giu nguyen');
});

// Thống kê không được đổi vì khối JSON: các dòng tiếp nối không có giờ, không có mức độ.
check('khoi JSON nhieu dong khong lam sai thong ke', () => {
  const data = L.lensState.data;
  eq(data.levels.INFO, 3, 'chi ba dong that su co muc do INFO');
  eq(data.entries.filter((entry) => !entry.level).length, 9, 'chin dong cua khoi khong mang muc do');
  // windowTs: dòng trong khối thừa hưởng giờ của dòng mở khối, để cửa sổ thời gian không xén mất khối.
  eq(data.entries[5].windowTs, data.entries[1].ts, 'dong giua khoi thua huong gio cua dong mo khoi');
  eq(data.entries[5].ts, null, 'nhung ts van phai la null');
});

// WebAdmin nhúng sẵn lens.js vào trang, nên trên cùng một tab có thể có HAI bản: bản của trang (page
// world) và bản extension của người đang sửa tool (isolated world). Hai bên không thấy window của nhau
// nên chỉ còn thẻ html để nhường quyền — và "ai chạy sau thì thắng" là sai cho ca này, vì thứ tự nạp
// không kiểm soát được. Bản extension phải luôn thắng.
check('nhuong quyen: ban hang cao hon luon thang, bat ke thu tu nap', () => {
  const html = document.documentElement;
  // Trong node không có chrome.runtime.id nên đây là "bản của trang".
  eq(L.LENS_RANK, 1, 'chay ngoai extension thi hang 1');

  html.removeAttribute(L.LENS_OWNER_ATTR);
  ok(L.claimLensOwnership(), 'chua ai giu thi gianh duoc');
  ok(L.isLensOwner(), 'va minh la chu');
  eq(html.getAttribute(L.LENS_OWNER_ATTR).split(':')[0], '1', 'nhan phai mang hang o dau');

  // Bản extension (hạng 2) tiếp quản: bản của trang phải nhận ra mình bị vượt hạng và không giành lại.
  html.setAttribute(L.LENS_OWNER_ATTR, '2:ban-extension');
  ok(L.isLensOutranked(), 'phai biet la minh bi vuot hang');
  ok(!L.isLensOwner(), 'va khong con la chu');
  eq(L.claimLensOwnership(), false, 'khong duoc gianh lai');
  eq(html.getAttribute(L.LENS_OWNER_ATTR), '2:ban-extension', 'nhan cua ban kia phai con nguyen');

  // Cùng hạng thì vẫn theo luật cũ: ai claim sau thì thắng. Đây là ca reload extension — thế hệ mới
  // phải thay được thế hệ cũ.
  html.setAttribute(L.LENS_OWNER_ATTR, '1:the-he-cu');
  ok(!L.isLensOutranked(), 'cung hang thi khong coi la bi vuot');
  ok(L.claimLensOwnership(), 'va gianh duoc');
  ok(L.isLensOwner(), 'thanh chu moi');

  // Nhãn kiểu CŨ (chưa có hạng) đọc ra hạng 0 nên bản mới luôn giành được — không kẹt khi nâng cấp.
  html.setAttribute(L.LENS_OWNER_ATTR, 'id-kieu-cu-khong-co-hang');
  ok(!L.isLensOutranked(), 'nhan cu khong duoc chan ban moi');
  ok(L.claimLensOwnership(), 'gianh duoc');
  html.removeAttribute(L.LENS_OWNER_ATTR);
});

/* ------------------------------------------------ máy: RAM, bộ nhớ, đời máy, tên máy */

// Đo trên log production 8848 dòng (autoId=5963565, Oppo A60, 11 lần mở app): mỗi lần mở app ghi đúng
// một dòng "[Module: DeviceInfo] Performance info: high-end || ram: 7573 || freeStorage: 137564 ||
// totalStorage: 230147" (đơn vị MB). Cùng log: body của bản 5.13.1 ghi deviceName="CPH2631" (mã model)
// còn bản 5.15.0 ghi "Oppo A60" — cùng một máy, cùng User-Agent CPH2631 — mà panel báo "Tên máy: 2 giá
// trị, đổi giữa chừng", tức nói log bị trộn từ hai máy. Sai.
const dongMay = (ts, body, uaModel) =>
  '2026-01-02 ' + ts + ' GMT+07:00 INFO    [Module: HTTP] [Method: POST] [URL: https://api.demo/vi/x] ' +
  '[RequestPayload: --encrypted: false --body: ' + body + ' --encryptedBody:  --header: ' +
  '{"map_appId":"vn.momo.myvoucher","map_miniAppVersion":"12","User-Agent":' +
  '"momotransfer/5.15.0.51500 Dalvik/2.1.0 (Linux; U; Android 13; ' + uaModel + ' Build/TKQ1.221114.001)"}]';
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:00:200 GMT+07:00 INFO    [Module: DeviceInfo] Performance info: high-end || ram: 7573 || freeStorage: 137564 || totalStorage: 230147 ',
  '2026-01-02 10:00:00:300 GMT+07:00 INFO    [Module: DeviceProfileManager] DeviceProfileManager >> devicePerformance v2 >> devicePerformance: high-end >> devicePerformanceV2: mid-end',
  dongMay('10:00:01:000', '{"appCode":"5.13.1","appVer":51310,"deviceName":"CPH2631","deviceOS":"android"}', 'CPH2631'),
  dongMay('10:00:02:000', '{"appCode":"5.15.0","appVer":51500,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  dongMay('10:00:03:000', '{"appCode":"5.15.0","appVer":51500,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  '2026-01-02 10:05:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:05:00:200 GMT+07:00 INFO    [Module: DeviceInfo] Performance info: high-end || ram: 7573 || freeStorage: 130000 || totalStorage: 230147 ',
].map(makeRow);
scan();
renderAll('log co dong DeviceInfo');

check('doc RAM va bo nho tu dong DeviceInfo, don vi MB', () => {
  const env = L.lensState.data.environment;
  eq(env.ram, 7573, 'RAM (MB)');
  eq(env.storageTotal, 230147, 'tong bo nho (MB)');
  eq(env.storageFree, 130000, 'bo nho trong lay lan cuoi thay');
  eq(env.storageFreeMin, 130000, 'thap nhat');
  eq(env.storageFreeMax, 137564, 'cao nhat');
  eq(env.deviceInfoLineCount, 2, 'hai dong DeviceInfo = hai lan mo app');
});

check('RAM va bo nho hien o hang Doi may theo GB, khong them hang moi', () => {
  const html = L.renderSummaryTab();
  const muc = html.slice(html.indexOf('Máy &amp; môi trường'));
  ok(muc.indexOf('RAM 7.4 GB') >= 0, 'RAM ra GB mot chu so thap phan: ' + muc.slice(0, 300));
  ok(muc.indexOf('trống 127/225 GB') >= 0, 'bo nho trong / tong theo GB');
  ok(muc.indexOf('>RAM<') < 0 && muc.indexOf('>Bộ nhớ<') < 0, 'khong duoc them hang rieng cho RAM / bo nho');
});

// Log production 5973339 (iPhone 14 Pro, máy 256 GB): iOS ghi bộ nhớ theo KB, RAM vẫn MB — panel từng
// ghi "Tổng bộ nhớ 244014 GB". Số trên dòng dưới lấy đúng độ lớn thật, không có dữ liệu người dùng.
check('bo nho tren iOS ghi theo KB thi doi ve MB, khong ra "244014 GB"', () => {
  const luu = rows;
  rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    '2026-01-02 10:00:00:200 GMT+07:00 INFO    [Module: DeviceInfo] Performance info: high-end || ram: 5662 || ' +
    'freeStorage: 20844908 || totalStorage: 249869908 '].map(makeRow);
  scan();
  const env = L.lensState.data.environment;
  eq(env.ram, 5662, 'RAM van la MB');
  eq(env.storageTotal, 244014, 'tong bo nho doi KB -> MB');
  const html = L.renderSummaryTab();
  ok(html.indexOf('trống 20/238 GB') >= 0, 'bo nho theo GB: ' + (html.match(/trống [^<]*/) || [''])[0]);
  ok(html.indexOf('244014 GB') < 0 && L.buildTicketSummary(L.lensState.data).indexOf('244014 GB') < 0,
    'khong con con so sai tren panel lan ticket');
  rows = luu;
  scan();
});

// Log production 6003384 (iPhone 14 Pro Max gần đầy): bộ nhớ trống 3822504 KB nhỏ hơn ngưỡng nên từng bị coi là
// MB riêng lẻ — panel lẫn ticket ghi "trống 3733/238 GB". Đơn vị phải quyết theo tổng của cùng dòng.
check('bo nho trong nho tren iOS van la KB theo tong cua dong, khong ra "trong 3733/238 GB"', () => {
  const luu = rows;
  rows = ['2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    '2026-01-02 10:00:00:200 GMT+07:00 INFO    [Module: DeviceInfo] Performance info: high-end || ram: 5636 || ' +
    'freeStorage: 3822504 || totalStorage: 249869908 '].map(makeRow);
  scan();
  eq(L.lensState.data.environment.storageFree, 3733, 'trong doi KB -> MB (~3,6 GB)');
  const ticket = L.buildTicketSummary(L.lensState.data);
  ok(ticket.indexOf('trống 3.6/238 GB') >= 0, 'ticket: ' + (ticket.match(/trống [^\n·]*/) || [''])[0]);
  rows = luu;
  scan();
});

// Log production 5973339: "Múi giờ Asia/Ho_Chi_Minh" thấy lần cuối 09:34:47, phiên gửi feedback (10:48)
// có 0 dòng mang nó vì header M-Timezone chỉ ghi ở request GET — trong khi tester đã đổi máy sang
// Asia/Bangkok. Panel hiện nó như sự thật và dắt người đọc đi lạc hai vòng.
check('truong khong co trong phien gui feedback thi bao la gia tri cu', () => {
  const luu = rows;
  const dongHeader = (gio, header) => '2026-01-02 ' + gio + ':500 GMT+07:00 WARNING [Module: HTTP] [Method: GET] ' +
    '[URL: https://api.demo/vi/x] [RequestPayload: --encrypted: false --body: null --encryptedBody:  --header: ' +
    header + ']';
  rows = [
    '2026-01-02 09:34:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    dongHeader('09:34:47', '{"M-Timezone":"Asia/Ho_Chi_Minh","lang":"vi"}'),
    '2026-01-02 10:48:05:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    dongHeader('10:48:16', '{"lang":"vi"}'),
  ].map(makeRow);
  scan();
  const r = L.lensState.data.checks.results.find((x) => x.id === 'env-stale');
  ok(r && r.status === 'unknown', 'phai co dong ? gia tri cu');
  ok(r.text.indexOf('Múi giờ (lần cuối 09:34:47: Asia/Ho_Chi_Minh)') >= 0, 'noi ro lan cuoi thay: ' + r.text);
  ok(r.text.indexOf('Ngôn ngữ') < 0, 'truong co trong phien gui thi khong bao');
  ok(L.renderSummaryTab().indexOf('Không có trong phiên gửi feedback, bảng đang hiện giá trị của phiên trước') >= 0,
    'muc May & moi truong phai noi ra');
  ok(L.buildTicketSummary(L.lensState.data).indexOf('Không có trong phiên gửi feedback: Múi giờ') >= 0,
    'ticket mang dong ? nay');
  // Một phiên thì không có "phiên trước" để nói.
  rows = rows.slice(0, 2);
  scan();
  ok(!L.lensState.data.checks.results.some((x) => x.id === 'env-stale'), 'log mot phien thi im');
  rows = luu;
  scan();
});

check('devicePerformanceV2 khac v1 thi hien ca hai', () => {
  const env = L.lensState.data.environment;
  eq(env.performance, 'high-end', 'v1');
  eq(env.performanceV2, 'mid-end', 'v2');
  ok(L.renderSummaryTab().indexOf('high-end (v2: mid-end)') >= 0, 'hang Doi may ghi ca hai');
});

check('ten may trung ma model trong User-Agent thi la CUNG mot may, khong bao doi giua chung', () => {
  const env = L.lensState.data.environment;
  eq(env.device, 'Oppo A60', 'ten nguoi doc duoc');
  eq(env.deviceModel, 'CPH2631', 'ma model giu rieng');
  const tenMay = env.watched.find((field) => field.key === 'device-name');
  ok(tenMay, 'van co truong Ten may');
  eq(tenMay.values.length, 1, 'chi MOT gia tri sau khi gop');
  eq(tenMay.values[0].count, 3, 'so lan cong don ca hai cach ghi');
  ok(env.changed.every((field) => field.key !== 'device-name'), 'khong duoc bao Ten may doi giua chung');
  ok(L.renderSummaryTab().indexOf('Oppo A60 (CPH2631)') >= 0, 'hien ten kem ma model');
});

check('RAM va tong bo nho la truong dang theo doi: doi la khong con mot may', () => {
  const env = L.lensState.data.environment;
  ok(env.watched.some((field) => field.key === 'ram'), 'RAM trong danh sach theo doi');
  ok(env.watched.some((field) => field.key === 'storageTotal'), 'tong bo nho trong danh sach theo doi');
  ok(!env.watched.some((field) => field.key === 'storageFree'), 'bo nho TRONG thi khong — doi giua chung la binh thuong');
});

check('ticket: dong Thiet bi mang RAM va bo nho trong', () => {
  const ticket = L.buildTicketSummary(L.lensState.data);
  const may = ticket.split('\n').find((d) => d.indexOf('Thiết bị') >= 0) || '';
  ok(may.indexOf('RAM 7.4 GB') >= 0 && may.indexOf('trống 127/225 GB') >= 0, 'ticket: ' + may);
});

// Log bị cắt sớm (chưa có request HTTP nào) vẫn khai được hệ điều hành / đời máy / bản app từ URL
// DynamicConfig — dòng đó ghi ở dòng thứ ~60 ngay lúc mở app, sớm hơn request đầu tiên vài trăm dòng.
// osVersion trong URL là API LEVEL (36 = Android 16), không phải tên phiên bản.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 10:00:00:590 GMT+07:00 INFO     @@DynamicConfig :: Attempting to fetch https://cfg.demo/v1/configs/vn.demo?appVersionCode=51500&os=android&osVersion=36&devicePerformance=high-end from endpoint 1',
].map(makeRow);
scan();
renderAll('log chi co URL DynamicConfig');
check('URL DynamicConfig la duong du phong cho he dieu hanh, doi may, ban build', () => {
  const env = L.lensState.data.environment;
  eq(env.osLabel, 'Android 16 (API 36)', 'API level doi ra ten phien ban');
  eq(env.performance, 'high-end', 'doi may');
  eq(env.appBuild, '51500', 'ban build');
  ok(env.available, 'muc phai hien');
});
rows = fixture.build().map(makeRow);
scan();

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

/* ------------------------------------------------------------- phép kiểm: kết luận trước */

// Tái tạo hình dạng đã đo trên autoId=5963565: hai host chết (timeout 20s, không bao giờ trả lời) trong khi
// host khác trả lời; API layout home nằm trên host chết; DynamicConfig fail endpoint 1 rồi lấy được ở
// endpoint 2. Lặp lại ở hai phiên để phép kiểm nói được "giống hệt phiên trước".
const dongDyn = (ts, host, ep) => '2026-01-02 ' + ts + ' GMT+07:00 INFO     @@DynamicConfig :: Attempting to fetch https://' +
  host + '/v1/configs/vn.demo?appVersionCode=1&os=android&osVersion=28&devicePerformance=low-end from endpoint ' + ep;
function phienChetHost(gio) {
  // gio = 'HH:MM', s = 'SS:mmm'
  const t = (s) => gio + ':' + s;
  return [
    '2026-01-02 ' + t('00:010') + ' GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
    dongDyn(t('00:500'), 'cfg-chet.demo', 1),
    '2026-01-02 ' + t('03:000') + ' GMT+07:00 INFO     @@DynamicConfig :: All attempts failed for endpoint 1: Failed to fetch config: io.ktor.client.plugins.HttpRequestTimeoutException',
    dongDyn(t('03:100'), 'cfg-song.demo', 2),
    '2026-01-02 ' + t('03:400') + ' GMT+07:00 INFO     @@DynamicConfig :: Successfully fetched from endpoint 2',
    '2026-01-02 ' + t('02:000') + ' GMT+07:00 INFO    [Module: AUTHEN] @@ auth >> refreshToken >> start',
    '2026-01-02 ' + t('02:500') + ' GMT+07:00 INFO    [Module: AUTHEN] @@ refreshToken >> setTokenAvailable with reason REFRESH_TOKEN',
    dongReq(t('03:000'), 'https://m.chet.io/cornerstone-portal-api/v1/home'),
    dongReq(t('04:000'), 'https://api.song.vn/sof'),
    dongResOk(t('04:300'), 'https://api.song.vn/sof'),
    dongReq(t('05:000'), 'https://m.chet.io/xbanner/get'),
    '2026-01-02 ' + t('10:000') + ' GMT+07:00 INFO    [Module: MoMoTracker] event: feature_app_platform | params: {action=user_screenshot, app_id=vn.demo, feature_code=tabbar_home, screen_name=Home}',
    dongTimeout(t('23:000'), 'https://m.chet.io/cornerstone-portal-api/v1/home'),
    '2026-01-02 ' + t('23:100') + ' GMT+07:00 ERROR   [Method: CORNERSTONE] get cornerstone server failed === HttpRequestTimeoutException',
    dongTimeout(t('25:000'), 'https://m.chet.io/xbanner/get'),
    '2026-01-02 ' + t('26:000') + ' GMT+07:00 ERROR   [Module: NotificationRepository] Request timeout has expired [url=https://m.chet.io/noti, request_timeout=20000 ms]',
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
check('host-reach liet ke API nao timeout tren host chet, khong dac cach API nao', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'host-reach');
  ok(r.detail && r.detail.indexOf('cornerstone-portal-api/v1/home') >= 0 && r.detail.indexOf('xbanner/get') >= 0 &&
    / noti$|, noti/.test(r.detail), 'dong phu phai neu ca ba duong timeout: ' + r.detail);
  ok(!L.lensState.data.checks.results.some((x) => x.id === 'cns-portal' || x.id === 'home-layout'),
    'khong con phep kiem rieng cho cornerstone');
  const html = L.renderSummaryTab();
  ok(html.indexOf('fll-vl-d') >= 0 && html.indexOf('cornerstone-portal-api/v1/home') >= 0, 'dong phu duoc ve');
});
// Mốc "user chụp màn" là event user_screenshot (trên log thật: 09:32:32, 46s TRƯỚC cuối log). Mệnh đề "khi
// request còn treo" bản cũ so với cuối log nên chưa bao giờ đúng. Fixture: chụp màn lúc :10, hai request
// gọi lúc :03 và :05 chưa có phản hồi, sau đó timeout.
check('pending-at-shot: request nao dang treo LUC USER CHUP MAN, ap cho moi API', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'pending-at-shot');
  eq(r.status, 'fail', r.text);
  ok(r.text.indexOf('10:10:10') >= 0, 'moc chup man: ' + r.text);
  ok(r.text.indexOf('2 request') >= 0, 'hai request dang treo: ' + r.text);
  ok(r.detail.indexOf('cornerstone-portal-api/v1/home') >= 0 && r.detail.indexOf('xbanner/get') >= 0, r.detail);
  ok(r.lines.length >= 2, 'bang chung');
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
check('moi host deu tra loi: host-reach ✓, config-fallback va pending-at-shot khong ap dung', () => {
  const byId = (id) => L.lensState.data.checks.results.find((x) => x.id === id);
  eq(byId('host-reach').status, 'ok', 'host');
  ok(!byId('cns-portal'), 'khong con phep kiem rieng cho cornerstone');
  // Không có event user_screenshot thì không biết user chụp lúc nào — không nói gì, khác với "không treo".
  ok(!byId('pending-at-shot'), 'khong co event chup man thi khong ap dung');
  ok(!byId('config-fallback'), 'khong co dong DynamicConfig thi khong noi gi');
});
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongReq('10:00:01:000', 'https://api.song.vn/sof'),
  dongResOk('10:00:01:300', 'https://api.song.vn/sof'),
  '2026-01-02 10:00:05:000 GMT+07:00 INFO    [Module: MoMoTracker] event: feature_app_platform | params: {action=user_screenshot, app_id=vn.demo, screen_name=Home}',
].map(makeRow);
scan();
check('pending-at-shot ✓ khi co chup man ma moi request da co phan hoi truoc do', () => {
  const r = L.lensState.data.checks.results.find((x) => x.id === 'pending-at-shot');
  eq(r.status, 'ok', r && r.text);
  ok(r.text.indexOf('10:00:05') >= 0, 'kem moc chup man: ' + r.text);
});
rows = fixture.build().map(makeRow);
scan();
check('fixture chinh: runChecks khong nga, khong co ket qua nao thieu text', () => {
  const c = L.lensState.data.checks;
  ok(c && Array.isArray(c.results), 'co checks');
  ok(c.results.every((r) => r.text && r.id && r.status), 'moi ket qua du truong');
});

// --- sáu phép kiểm còn lại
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
// app-changed dùng lại dòng thân/mã máy ở phần "máy" phía trên: hai bản app trong một log.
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
  if (L.lensState.data.outOfOrder) ok(r, 'fixture co dong lui thi phai co ket qua');
});

// --- khối kết luận trên panel
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
check('khoi ket luan dung dau Tong quan: ✗ truoc, bang chung bam duoc, ok gop mot dong', () => {
  const html = L.renderSummaryTab();
  const at = html.indexOf('fll-verdict');
  ok(at >= 0 && at < html.indexOf('fll-stats'), 'khoi phai nam TRUOC the thong ke');
  ok(/fll-detail-h"[^>]*>Kết luận<\/div>/.test(html.slice(0, at)), 'khoi phai co nhan "Kết luận" ngay tren');
  const block = html.slice(at, html.indexOf('>Chi tiết<'));
  ok(block.indexOf('Lần mở app cuối') >= 0, 'tieu de');
  ok(block.indexOf('data-act="copySummary"') >= 0, 'nut copy ticket nam TRONG khoi ket luan, khong con khoi rieng');
  // Nút chính của tab là hướng dẫn cho AI, đứng trước mọi thứ; nút copy ticket lùi về làm nút phụ.
  ok(html.indexOf('data-act="askAgentDesc"') >= 0 && html.indexOf('data-act="askAgentDesc"') < at,
    'nut huong dan cho AI phai dung TRUOC khoi ket luan');
  eq((html.match(/fll-btn pri/g) || []).length, 1, 'chi mot nut accent tren Tong quan');
  ok(/class="fll-btn pri fll-cta" data-act="askAgentDesc"/.test(html), 'nut accent do la nut huong dan cho AI');
  ok(html.indexOf('fll-focus"') < 0, 'khong con khoi .fll-focus rieng');
  ok(block.indexOf('lần 2/2') >= 0, 'lan mo app 2/2: ' + block.slice(0, 300));
  const fails = block.match(/fll-vl fail/g) || [];
  ok(fails.length >= 3, 'host-reach + pending-at-shot + config-fallback, co ' + fails.length);
  ok(block.indexOf('data-lines="') >= 0, 'dong ✗ mang data-lines');
  eq((block.match(/fll-vl ok/g) || []).length, 1, 'moi dong ✓ gop thanh MOT dong');
  const dongKetLuan = (block.match(/class="fll-vl [^"]*"[^>]*>.*?<\/div>/g) || []).join(' ');
  ok(dongKetLuan.length > 0 && dongKetLuan.indexOf('nguyên nhân') < 0, 'dong ket luan khong co chu nguyen nhan');
  ok(block.indexOf('✗') < block.indexOf('✓'), '✗ truoc ✓');
});
check('Tong quan khong con cau huong dan, chi con tooltip', () => {
  const html = L.renderSummaryTab();
  eq((html.match(/fll-hint/g) || []).length, 0, 'khong .fll-hint trong Tong quan');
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
check('huong dan cua muc nam trong tooltip cua tieu de, khong con la mot dong chu', () => {
  const html = L.renderSummaryTab();
  ok(html.indexOf('data-tip="Đọc từ') >= 0, 'muc May & moi truong');
  ok(html.indexOf('data-tip="Popup và bottom sheet') >= 0, 'muc User da nhin thay gi');
  eq((html.match(/fll-hint/g) || []).length, 0, 'khong .fll-hint tren fixture chinh');
});

// --- xếp theo độ hiếm
// Chữ ký A có ở CẢ ba phiên (nền), chữ ký B chỉ ở phiên cuối và ít lần hơn: B phải đứng trước A. Đo trên
// log thật: nhóm số 1 theo số lần là "AUTHEN AppVarz" 2640 lần, có ở mọi phiên; dòng quyết định 1 lần.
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

// --- ticket và điểm mù
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
check('ticket co muc Ket luan chep dung dong ✗ va ?, khong co chu nguyen nhan', () => {
  const ticket = L.buildTicketSummary(L.lensState.data);
  const at = ticket.indexOf('### Kết luận');
  ok(at >= 0, 'thieu muc');
  const block = ticket.slice(at, ticket.indexOf('###', at + 5));
  ok(block.indexOf('✗') >= 0 && block.indexOf('m.chet.io') >= 0, block);
  ok(block.indexOf('cornerstone-portal-api/v1/home') >= 0, 'ticket phai mang ten API timeout (dong phu): ' + block);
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

// --- mốc phụ không được xé một lần mở app
// Đo trên log production 8848 dòng (autoId=5963565): 11 lần mở app mà tool đếm 16 phiên. Trong một lần
// chạy, "[PERF] SyncAppFeature, start" đến 20s sau "syncStartApp" (đúng bằng timeout HTTP — sync feature
// chỉ chạy sau khi fetch features timeout), và có lần "syncStartApp" lặp lại 19 phút sau. Ngưỡng chùm 5s
// vì thế xé lần chạy đó làm đôi, khối kết luận tính trên đuôi 35s/349 dòng thay vì cả lần chạy 57s/817.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: FeatureDefaultInfo] MomoDatabase init OK in 13ms',
  '2026-01-02 10:00:05:300 GMT+07:00 INFO     @@ appSync >> syncStartApp',
  '2026-01-02 10:00:25:400 GMT+07:00 INFO    [Module: FeatureDefaultInfo] [PERF] SyncAppFeature, start',
  '2026-01-02 10:19:00:000 GMT+07:00 INFO     @@ appSync >> syncStartApp',
  '2026-01-02 10:19:01:000 GMT+07:00 INFO    [Module: ViDemo] van dang trong lan chay dau',
  '2026-01-02 11:00:00:010 GMT+07:00 INFO    [Module: FeatureDefaultInfo] MomoDatabase init OK in 9ms',
  '2026-01-02 11:00:01:300 GMT+07:00 INFO     @@ appSync >> syncStartApp',
  '2026-01-02 11:00:01:400 GMT+07:00 INFO    [Module: FeatureDefaultInfo] [PERF] SyncAppFeature, start',
].map(makeRow);
scan();
check('moc phu (syncStartApp, SyncAppFeature) den muon hay lap lai KHONG mo phien moi khi da co moc chinh', () => {
  const d = L.lensState.data;
  eq(d.sessionCount, 2, 'dung hai lan mo app');
  eq(d.entries[2].session, 1, 'SyncAppFeature den sau 20s van thuoc phien 1');
  eq(d.entries[3].session, 1, 'syncStartApp lap lai 19 phut sau van thuoc phien 1');
  eq(d.entries[5].session, 2, 'MomoDatabase init OK moi mo phien 2');
  eq(L.feedbackSession(d).lineCount, 3, 'phien gui feedback la ca lan chay thu hai');
});
// Log không có mốc chính (bản app khác không ghi MomoDatabase init OK): mốc phụ vẫn mở phiên như cũ.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO     @@ appSync >> syncStartApp',
  '2026-01-02 10:00:00:400 GMT+07:00 INFO    [Module: FeatureDefaultInfo] [PERF] SyncAppFeature, start',
  '2026-01-02 11:00:00:010 GMT+07:00 INFO     @@ appSync >> syncStartApp',
  '2026-01-02 11:00:00:400 GMT+07:00 INFO    [Module: FeatureDefaultInfo] [PERF] SyncAppFeature, start',
].map(makeRow);
scan();
check('khong co moc chinh thi moc phu van mo phien', () => {
  eq(L.lensState.data.sessionCount, 2, 'hai lan mo app theo moc phu');
});
rows = fixture.build().map(makeRow);
scan();

// --- dòng đầu khối kết luận: nói cho người mới, và là nút
rows = phienChetHost('10:00').concat(phienChetHost('10:10')).map(makeRow);
scan();
check('dong dau khoi ket luan goi la "lan mo app cuoi", re chuot chi len minimap, bam thi loc + phong to', () => {
  const html = L.renderSummaryTab();
  const head = (html.match(/<div class="fll-verdict-h"[^>]*>/) || [''])[0];
  ok(head.indexOf('data-act="focusSession"') >= 0, 'phai la nut: ' + head);
  ok(head.indexOf('data-aim="') >= 0, 'phai co data-aim de re chuot chi len minimap');
  ok(head.indexOf('data-tip="') >= 0 && head.indexOf('một lần mở app') >= 0, 'tooltip giai thich chu "phien"');
  const block = html.slice(html.indexOf('fll-verdict-h'), html.indexOf('fll-vl'));
  ok(block.indexOf('Lần mở app cuối') >= 0, 'khong dung chu "phien" tran: ' + block.slice(0, 200));
  ok(block.indexOf('lúc user gửi feedback') >= 0, 'noi ro vi sao la lan nay');
});
check('focusSession: loc vao lan mo app do va phong minimap vao dung khoang cua no', () => {
  const d = L.lensState.data;
  const session = L.feedbackSession(d);
  L.focusSession(session.index);
  eq(L.lensState.filter.session, session.index, 'da loc theo phien');
  ok(L.lensState.mapZoom && L.lensState.mapZoom.from === session.startTs && L.lensState.mapZoom.to === session.endTs,
    'minimap phong dung khoang cua phien: ' + JSON.stringify(L.lensState.mapZoom));
  // Bấm lần nữa không chồng thêm nấc phóng to.
  L.focusSession(session.index);
  eq(L.lensState.mapZoomStack.length, 1, 'chi mot nac phong to du bam hai lan');
  L.lensState.mapZoom = null; L.lensState.mapZoomStack = [];
  L.lensState.filter.session = null; L.applyFilter(false);
});
rows = fixture.build().map(makeRow);
scan();

// --- bằng chứng của mọi dòng ✗ phải bấm được; "đổi giữa log" theo thời gian; link tới mục
// Bug thật (người dùng bắt trên log production): "1 lỗi miniapp tự báo" và "Đổi giữa log" hiện "1 dòng" mà bấm
// không đi đâu — phép kiểm gom bằng `row.lines` trong khi dữ liệu 02m/02i gọi là `indices`, ra [undefined].
// Và "Bản app 5.15.0 → 5.13.1" ngược chiều: danh sách xếp theo số lần, còn mũi tên phải theo thời gian.
rows = [
  '2026-01-02 10:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongMay('10:00:01:000', '{"appCode":"5.13.1","appVer":51310,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  dongMay('10:00:02:000', '{"appCode":"5.15.0","appVer":51500,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  dongMay('10:00:03:000', '{"appCode":"5.15.0","appVer":51500,"deviceName":"Oppo A60","deviceOS":"android"}', 'CPH2631'),
  '2026-01-02 10:00:30:000 GMT+07:00 WARNING [Module: MiniAppErrorContext] Add error context key: u1 {errorMiniAppId=vn.demo.rap_phim, miniAppVersion=4042, errorCode=223, errorMessage=Loi demo, errorStack=',
].map(makeRow);
scan();
check('miniapp-error va app-changed mang dung chi so dong, bam duoc', () => {
  const byId = (id) => L.lensState.data.checks.results.find((x) => x.id === id);
  const ma = byId('miniapp-error');
  eq(ma.lines.length, 1, 'mot dong loi miniapp');
  ok(Number.isInteger(ma.lines[0]), 'chi so dong la so: ' + JSON.stringify(ma.lines));
  const ac = byId('app-changed');
  eq(ac.lines.length, 3, 'ba dong request mang app_code');
  ok(ac.lines.every(Number.isInteger), 'chi so dong la so: ' + JSON.stringify(ac.lines));
  const html = L.renderSummaryTab();
  ok(/fll-vl fail" data-lines="\d+(,\d+)*"[^>]*>[^<]*<i>[^<]*<\/i><span>1 lỗi miniapp/.test(html), 'dong miniapp co data-lines that');
});
check('"doi giua log" ghi theo thu tu thoi gian, khong theo so lan', () => {
  const ac = L.lensState.data.checks.results.find((x) => x.id === 'app-changed');
  ok(ac.text.indexOf('5.13.1 → 5.15.0') >= 0, 'phai la 5.13.1 → 5.15.0: ' + ac.text);
});
check('dong ✗ co muc rieng thi mang link "mục ›" mo dung muc do', () => {
  const byId = (id) => L.lensState.data.checks.results.find((x) => x.id === id);
  eq(byId('app-changed').section, 'sum:Máy & môi trường', 'ban app -> muc May & moi truong');
  eq(byId('miniapp-error').section, 'iss:Lỗi miniapp báo về', 'loi miniapp -> muc o tab Van de');
  const html = L.renderSummaryTab();
  ok(html.indexOf('data-act="gotoSection" data-value="sum:Máy &amp; môi trường"') >= 0, 'link muc tren dong app-changed');
});
rows = fixture.build().map(makeRow);
scan();

/* ------------------------------------------------------- ngày trên mốc giờ */

// Bug thật: một log production trải 12 ngày (11 lần mở app, 04/09 → 16/09) mà mọi mốc trên panel chỉ
// ghi HH:mm:ss — "Lỗi nổi bật 20:30:16 → 20:05:37" đọc như đi ngược thời gian, và người đọc tưởng cả
// log nằm trong một ngày. Luật: log MỘT ngày giữ nguyên chuỗi cũ (ba log thật dài 234–572s là chuẩn,
// ép dd/MM lên mọi mốc là tốn 6 ký tự mỗi hàng của panel 480px); log NHIỀU ngày thì mọi mốc mang ngày.
rows = fixture.build().map(makeRow);
scan();
check('log mot ngay: formatClock giu nguyen HH:mm:ss, dayCount = 1', () => {
  const d = L.lensState.data;
  eq(d.dayCount, 1, 'so ngay lich');
  eq(d.multiDay, false, 'khong phai log nhieu ngay');
  eq(L.formatClock(d.firstTs), '10:00:00', 'chuoi cu khong doi');
  eq(L.formatClock(0), '--:--:--', 'khong co gio');
});
check('formatStamp luon ra du ngay-thang-nam gio-phut-giay.mili, ke ca log mot ngay', () => {
  const d = L.lensState.data;
  eq(L.formatStamp(d.firstTs), '02/01/2026 10:00:00.010', 'moc dau fixture');
  eq(L.formatStamp(0), '', 'khong co gio thi rong');
});
check('phu de panel noi ra NGAY ngay tu dau, ke ca log mot ngay', () => {
  const sub = L.formatHeaderSubtitle(L.lensState.data);
  ok(sub.indexOf('02/01/2026 · ') === 0, 'phai mo dau bang ngay: ' + sub);
  ok(sub.indexOf(' dòng · ') > 0, 'van giu phan dem cu');
});
check('formatDuration hoc them don vi ngay', () => {
  eq(L.formatDuration(14182000), '3h56m', 'duoi mot ngay khong doi');
  eq(L.formatDuration(24 * 3600000 + 3 * 3600000 + 5 * 60000), '1d03h', 'hon mot ngay');
  eq(L.formatDuration(11 * 24 * 3600000 + 13 * 3600000), '11d13h', 'nhieu ngay');
});
check('moc gio trong hang mang tooltip la moc day du', () => {
  const html = L.renderIssuesTab();
  const group = L.lensState.data.groups[0];
  ok(html.indexOf('data-tip="' + L.formatStamp(group.firstTs)) >= 0,
    'khong thay tooltip mang moc day du cua nhom loi dau tien');
});

// Log hai ngày: fixture (02/01) + một lần mở app khác vào 03/01, cách nhau một đêm.
const dongNgayHai = [
  '2026-01-03 08:15:00:000 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-03 08:15:01:000 GMT+07:00 INFO    [Module: MoMoTracker] event: auto_screen_navigated | params: {app_id=vn.gia.lap, screen_name=ManHinhNgayHai, pre_screen_name=null, action=push}',
  '2026-01-03 08:15:02:000 GMT+07:00 ERROR   [Module: NgayHai] loi chi co o ngay hai',
];
rows = fixture.build().concat(dongNgayHai).map(makeRow);
scan();
renderAll('log hai ngay');
check('log hai ngay: dayCount = 2, moi moc gio mang dd/MM', () => {
  const d = L.lensState.data;
  eq(d.dayCount, 2, 'so ngay lich');
  eq(d.multiDay, true, 'la log nhieu ngay');
  eq(L.formatClock(d.firstTs), '02/01 10:00:00', 'moc dau mang ngay');
  eq(L.formatClock(d.lastTs), '03/01 08:15:02', 'moc cuoi mang ngay');
});
check('log hai ngay: phu de ghi khoang ngay va so ngay', () => {
  const sub = L.formatHeaderSubtitle(L.lensState.data);
  // Phụ đề là bản NGẮN (một dòng trên header), bản đầy đủ nằm trong chú giải.
  ok(sub.indexOf('02/01 → 03/01 · ') === 0, 'phu de ngan: ' + sub);
  const full = L.formatHeaderSubtitle(L.lensState.data, true);
  ok(full.indexOf('02/01 → 03/01/2026 (2 ngày) · ') === 0, 'chu giai day du: ' + full);
});
check('log hai ngay: tab Dien bien chen hang dau ngay moi khi sang ngay khac', () => {
  L.resetTabUiState();
  const html = L.renderTimelineList();
  const heads = html.match(/fll-tl-day/g) || [];
  eq(heads.length, 2, 'hai ngay = hai hang dau ngay');
  ok(html.indexOf('02/01/2026') >= 0 && html.indexOf('03/01/2026') >= 0, 'hang dau ngay ghi du ngay/thang/nam');
});
check('log mot ngay: tab Dien bien KHONG chen hang dau ngay', () => {
  rows = fixture.build().map(makeRow);
  scan();
  L.resetTabUiState();
  ok((L.renderTimelineList().match(/fll-tl-day/g) || []).length === 0, 'khong duoc co hang dau ngay');
  rows = fixture.build().concat(dongNgayHai).map(makeRow);
  scan();
});
check('thuoc ngay tren minimap: moi ngay lich mot doan ti le theo thoi gian, chi khi nhieu ngay', () => {
  const d = L.lensState.data;
  const html = L.renderDayRuler({ from: d.firstTs, to: d.lastTs });
  const segs = html.match(/fll-mapday/g) || [];
  eq(segs.length, 2, 'hai ngay = hai doan');
  ok(html.indexOf('02/01') >= 0 && html.indexOf('03/01') >= 0, 'nhan dd/MM');
  // Phóng to vào đúng một ngày thì thước chỉ còn một đoạn — vẫn mang tên ngày đó.
  const zoomed = L.renderDayRuler({ from: d.firstTs, to: d.firstTs + 1000 });
  eq((zoomed.match(/fll-mapday/g) || []).length, 1, 'phong vao mot ngay');
});
check('thuoc ngay: log mot ngay thi rong', () => {
  rows = fixture.build().map(makeRow);
  scan();
  const d = L.lensState.data;
  eq(L.renderDayRuler({ from: d.firstTs, to: d.lastTs }), '', 'khong ve gi');
  rows = fixture.build().concat(dongNgayHai).map(makeRow);
  scan();
});
// Bug thật: runChecks chạy trong attachInsights, TRƯỚC khi scanLog gán lensState.data, nên formatClock đọc
// cờ multiDay của log cũ — dòng ✗ trên log hai ngày in "07:35:24" không có ngày.
check('moc gio trong dong ket luan mang ngay khi log nhieu ngay', () => {
  L.lensState.data = null;
  rows = phienChetHost('10:00').concat(phienChetHost('10:10').map((t) => t.replace('2026-01-02', '2026-01-03'))).map(makeRow);
  scan();
  const r = L.lensState.data.checks.results.find((x) => x.id === 'pending-at-shot');
  ok(r.text.indexOf('03/01 10:10:10') >= 0, 'phai co ngay: ' + r.text);
  rows = fixture.build().concat(dongNgayHai).map(makeRow);
  scan();
});
check('ticket cua log nhieu ngay mo dau bang dong "Log trai N ngay"', () => {
  const ticket = L.buildTicketSummary(L.lensState.data);
  ok(ticket.indexOf('Log trải 2 ngày (02/01 → 03/01/2026)') >= 0, 'thieu dong khai so ngay:\n' + ticket.slice(0, 400));
  ok(ticket.indexOf('03/01 08:15:02') >= 0, 'moc "gui luc" phai mang ngay');
});

/* ------------------------------------------------------------------ mục Home */

// Bug thật (feedback autoId=5973289, 5973339): hỏi "sao widget DTMM không hiện trên Home" và mất hai vòng
// soi múi giờ lẫn response /v1/home, trong khi mọi event roothome_* của log đều ghi home_version=redesign26
// — LiteHome, màn không có block DTMM. Dòng dưới tái tạo đúng hình dạng log thật, nội dung bịa.
const dongHome = (gio, event, them) =>
  '2026-01-02 ' + gio + ':100 GMT+07:00 INFO    [Module: MoMoTracker] event: ' + event + ' | params: ' +
  '{service_name=root_home, screen_name=home, appId=vn.momo.home_momo, key_load=17' + gio.replace(/:/g, '') +
  ', ' + them + '}';
const dongHomeReq = (gio) =>
  '2026-01-02 ' + gio + ':200 GMT+07:00 WARNING [Module: HTTP] [Method: POST] ' +
  '[URL: https://m.mservice.io/cornerstone-portal-api/v1/home] [RequestPayload: --encrypted: false --body: ' +
  '{"ref_id":"HomeScreen","service_id":"","params":null,"api_version":"v2","version":"0.1.14-gia"} ' +
  '--header: {"app_code":"5.16.0"}]--exception: none';
const dongHomeLoi = (gio) =>
  '2026-01-02 ' + gio + ':300 GMT+07:00 ERROR   [Module: HTTP] [Method: POST] ' +
  '[URL: https://m.mservice.io/cornerstone-portal-api/v1/home] [ResponsePayload: --error: null]';
const dongHomeOps =
  '2026-01-02 11:00:05:400 GMT+07:00 INFO    [Module: MoMoTracker] event: ops_receive_be | params: ' +
  '{screen_name=TabBarContainer, api=CORNERSTONE_PORTAL_API_V1_HOME, status=success, duration=307.0, ' +
  'api_path=cornerstone-portal-api/v1/home, trace_id=TRACE-HOME-GIA, payload_sz=66506}';

const logLiteHome = [
  '2026-01-02 11:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  dongHome('11:00:01', 'roothome_screen_displayed', 'home_version=redesign26, type=open_app, duration=782'),
  dongHome('11:00:02', 'roothome_block_viewed', 'home_version=redesign26, block=favorite, service_0=gia'),
  dongHome('11:00:02', 'roothome_block_viewed', 'home_version=redesign26, block=top'),
  dongHome('11:00:03', 'roothome_component_impressed', 'home_version=redesign26, block=top, component_name=gia'),
  dongHomeReq('11:00:04'),
  dongHomeOps,
  dongHomeReq('11:00:06'),
  dongHomeLoi('11:00:06'),
  dongHome('11:00:07', 'roothome_screen_displayed', 'home_version=redesign26, type=back_from_screen'),
];

check('muc Home doc ra ban Home, call /v1/home va noi ro khong co widget DTMM', () => {
  L.lensState.data = null;
  rows = logLiteHome.map(makeRow);
  scan();
  const home = L.lensState.data.home;
  eq(home.versions.length, 1, 'mot ban Home');
  eq(home.versions[0].value, 'redesign26', 'gia tri nguyen van');
  eq(home.versions[0].count, 5, 'moi event roothome_* deu mang home_version');
  eq(home.api.calls, 2, 'hai call /v1/home');
  eq(home.api.failed, 1, 'mot response loi');
  eq(home.api.receives.length, 1, 'dong ops_receive_be cua /v1/home');
  eq(home.api.receives[0].traceId, 'TRACE-HOME-GIA', 'trace_id de nho BE tra');
  eq(home.cfgVersions[0].value, '0.1.14-gia · api v2', 'version cornerstone trong body request');
  // key_load: một lượt vào Home = một giá trị. Bấm hàng phải ra đúng MỘT dòng mỗi lượt — bản đầu trỏ cả
  // mọi event roothome_*, log production 5973339 ghi "26 key_load" mà bấm vào ra 300 dòng.
  eq(home.loadCount, 4, 'key_load sinh theo gio: 01, 02 (hai dong chung), 03, 07');
  eq(home.loadIndices.length, home.loadCount, 'moi luot vao Home tro dung mot dong');
  eq(home.opens.find((item) => item.value === 'open_app').durations.join(','), '782', 'duration cua open_app');
  eq(home.dtmm.length, 0, 'khong co widget DTMM');

  const html = L.renderSummaryTab();
  ok(html.indexOf('data-sec="Home"') >= 0, 'phai la mot muc rieng');
  ok(html.indexOf('LiteHome (redesign26)') >= 0, 'ten doc duoc kem gia tri nguyen van');
  ok(html.indexOf('không có event') >= 0, 'phai noi ra la khong thay event widget DTMM');
  ok(html.indexOf('data-label="home_version=redesign26"') >= 0, 'hang ban Home bam duoc de duyet dong');
  const luot = html.match(/data-lines="([^"]*)" data-label="Lượt vào Home/);
  ok(luot && luot[1].split(',').length === 4, 'hang luot vao Home tro 4 dong: ' + (luot && luot[1]));
  ok(html.indexOf('Cấu hình Home') < 0, 'version trong body la cua cornerstone, khong phai cau hinh Home');

  const ticket = L.buildTicketSummary(L.lensState.data);
  ok(ticket.indexOf('LiteHome (redesign26) · 2 call cornerstone /v1/home (1 lỗi)') >= 0,
    'ticket phai co dong Home: ' + (ticket.split('\n').find((d) => d.indexOf('Home') >= 0) || ''));
});

check('muc Home: widget DTMM co event thi hien component va status, doi ban Home thi bao', () => {
  rows = logLiteHome.concat([
    dongHome('11:05:00', 'roothome_block_viewed',
      'home_version=current, block=widget_miniapp, component_name=international_widget, status=success'),
  ]).map(makeRow);
  scan();
  const home = L.lensState.data.home;
  eq(home.versions.map((item) => item.value).join(','), 'redesign26,current', 'thu tu gap lan dau');
  eq(home.dtmm[0].value, 'international_widget · success', 'component_name · status');
  const html = L.renderSummaryTab();
  ok(html.indexOf('Bản Home đổi ngay trong log này: LiteHome → Home cũ') >= 0, 'phai noi ra doi ban Home');
  ok(html.indexOf('international_widget · success') >= 0, 'hang widget DTMM');
});
renderAll('log co muc Home');

check('muc Home: hang bi chan tran thi nhan thanh duyet noi ro', () => {
  const nhieu = [];
  for (let i = 0; i < 320; i += 1) {
    nhieu.push(dongHome('11:10:00', 'roothome_component_impressed', 'home_version=redesign26, block=top'));
  }
  rows = logLiteHome.concat(nhieu).map(makeRow);
  scan();
  const html = L.renderSummaryTab();
  ok(html.indexOf('data-label="home_version=redesign26 · 300/325 dòng đầu"') >= 0,
    'phai noi ra chi duyet 300/325 dong: ' + (html.match(/data-label="home_version[^"]*"/) || [''])[0]);
  // 320 dòng thêm chung một key_load: lượt vào Home vẫn là 5, không phình theo số event.
  eq(L.lensState.data.home.loadIndices.length, 5, 'them event khong them luot vao Home');
});

check('log khong co event Home thi khong ve muc Home', () => {
  rows = fixture.build().map(makeRow);
  scan();
  eq(L.lensState.data.home.available, false, 'fixture khong co event roothome_*');
  ok(L.renderSummaryTab().indexOf('data-sec="Home"') < 0, 'khong ve muc rong');
});

/* ------------------------------------------- widget RN, lần gửi trước, truy vết */

// Hình dạng đúng log production 5973339 (iOS), nội dung bịa. Ba chi tiết tái tạo có chủ đích:
// "dropped (invalid payload)" phát cho mọi widget (không được đếm là lỗi), tag [null][null][null] (bỏ), và
// hai dòng gửi feedback — dòng cuối là của chính feedback này.
const W = (gio, cap, body) => '2026-01-02 ' + gio + ':100 GMT+07:00 ' + cap + ' [Module: [MiniAppFlow]] ' +
  '[Module: RNAppContainerView] ' + body;
const WT = (gio, stage, them) => '2026-01-02 ' + gio + ':200 GMT+07:00 INFO    [Module: MoMoTracker] event: ' +
  'feature_miniapp_load | params: {app_id=vn.momo.cornerstone, feature_code=cornerstone_widget, ' +
  'miniapp_type=widget_react_native, stage=' + stage + ', ' + them + '}';
const guiFeedback = (gio) => '2026-01-02 ' + gio + ':575 GMT+07:00 WARNING [Module: [MiniAppFlow]] ' +
  '[Module: MiniAppErrorContext] [vn.momo.platform][DefaultMiniAppErrorContext@23de0a78] report error with ' +
  'params: {issueDesc=TEN-NGUOI-DUNG-KHONG-DUOC-LO, source=screenshot, miniAppId=vn.momo.platform, ' +
  'screenId=Home, featureCode=tabbar_home, miniAppVersion=0, extraData={"issueType":"feedback"}, ' +
  'questionId=ILL.00003, issueSuggestLabel=Ý tưởng gia}  baseParams: {requestId=1, errorCode=, reportId=}';
const logWidget = [
  '2026-01-02 11:00:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  WT('11:00:01', 'miniapp_load_start', 'type=device_start'),
  W('11:00:01', 'WARNING', '[vn.momo.cornerstone][cornerstone_widget][][IOSRNWidgetContainerViewModel@351944f0] loadMiniApp start'),
  W('11:00:02', 'WARNING', '[BaseContainerView][vn.momo.cornerstone][cornerstone_widget][][RNWidgetAppContainerView] onRenderedState done!'),
  W('11:00:02', 'WARNING', '[BaseContainerView][vn.momo.cornerstone][cornerstone_widget][][RNWidgetAppContainerView] ' +
    '[Widget] onContentSizeChanged processed, hostId: vn.momo.cornerstone$1, widgetId: nil, currentSize: (345x0), nextSize: (-1x373)'),
  W('11:00:02', 'WARNING', '[BaseContainerView][vn.momo.bank][trans_result_widget_bank][][RNWidgetAppContainerView] ' +
    '[Widget] onContentSizeChanged dropped (invalid payload), hostId: vn.momo.cornerstone$1, widgetId: nil'),
  WT('11:00:02', 'miniapp_js_render_status', 'duration=322, error_code=0'),
  WT('11:00:03', 'miniapp_render_status', 'duration=4, error_code=-1, error_message=render gia'),
  W('11:00:04', 'WARNING', '[vn.momo.cornerstone][cornerstone_widget][][IOSRNWidgetContainerViewModel@3a3199f0] ' +
    'Timeout waiting EVENT_ON_JS_LAYOUT -> Trigger clear splash screen blur...'),
  W('11:00:04', 'WARNING', '[null][null][null][IOSRNWidgetContainerViewModel@11111111] stopSubtitleUpdate called'),
  guiFeedback('11:00:05'),
  '2026-01-02 11:30:00:010 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  '2026-01-02 11:30:01:100 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppVersionRepository] ' +
    '[vn.momo.travel][DefaultVersionRepositoryBackend@31204250] checkUpdatedVersion error 500 - B07 No version found',
  '2026-01-02 11:30:01:200 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppRepository] ' +
    '[NetworkMiniAppRepository@1] get version from remote: nullversion?app_id=vn.momo.travel&timeoutRequest=5000 with timeOut: 5000',
  '2026-01-02 11:30:01:300 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: RNAppContainerView] ' +
    '[vn.momo.cornerstone][cornerstone_widget][][IOSRNWidgetContainerViewModel@3a3199f0] handleTimeoutRamLoading start with delay',
  guiFeedback('11:30:05'),
];

check('widget RN: doc so lan nap, render, chieu cao, loi tracker; khong dem dong "dropped"', () => {
  L.lensState.data = null;
  rows = logWidget.map(makeRow);
  scan();
  const widgets = L.lensState.data.widgets;
  const cs = widgets.find((w) => w.code === 'cornerstone_widget');
  ok(cs, 'co widget cornerstone');
  eq(cs.mounts, 2, 'hai instance @hash');
  eq(cs.renderDone, 1, 'mot lan render xong');
  eq(cs.heights.join(','), '373', 'chieu cao tu dong processed');
  eq(cs.errors.length, 1, 'mot loi tracker error_code != 0');
  eq(cs.layoutTimeouts.length, 1, 'mot lan cho layout JS qua han');
  ok(!widgets.some((w) => w.appId === 'null'), 'bo tag [null][null][null]');
  const bank = widgets.find((w) => w.code === 'trans_result_widget_bank');
  ok(bank && bank.heights.length === 0 && bank.errors.length === 0, 'dong dropped khong thanh loi hay chieu cao');
  const html = L.renderSummaryTab();
  ok(html.indexOf('data-sec="Widget RN"') >= 0, 'muc rieng');
  ok(html.indexOf('js 322ms') >= 0 && html.indexOf('cao 373') >= 0, 'hang widget co js va chieu cao');
  ok(html.indexOf('chờ layout JS quá hạn') >= 0 && html.indexOf('lỗi tracker') >= 0, 'hang con canh bao');
});

check('lan gui feedback truoc: dong ? va chip "sau lan gui truoc", khong lo chu user go', () => {
  const sub = L.lensState.data.feedbackSubmits;
  eq(sub.all.length, 2, 'hai dong gui');
  eq(sub.prior.length, 1, 'dong cuoi la cua chinh feedback nay');
  const r = L.lensState.data.checks.results.find((x) => x.id === 'prior-feedback');
  ok(r && r.status === 'unknown' && r.text.indexOf('11:00:05 · Ý tưởng gia') >= 0, 'dong ?: ' + (r && r.text));
  const html = L.renderSummaryTab();
  ok(html.indexOf('data-act="afterSubmit"') >= 0, 'co chip sau lan gui truoc');
  const ticket = L.buildTicketSummary(L.lensState.data);
  ok((html + ticket).indexOf('TEN-NGUOI-DUNG-KHONG-DUOC-LO') < 0, 'issueDesc la chu user go, khong duoc lo');
  // Prompt cho AI thì ngược lại: chữ user gõ là mục tiêu điều tra (người dùng tool yêu cầu 2026-10-14).
  const prompt = L.buildAgentPrompt(L.lensState.data);
  ok(prompt.indexOf('"TEN-NGUOI-DUNG-KHONG-DUOC-LO" · mục: Ý tưởng gia') >= 0, 'prompt mang chu user go va muc');
  ok(prompt.indexOf('log còn chứa 1 lần gửi trước đó') >= 0, 'prompt noi co lan gui truoc');
});

check('truy vet feature: noi ra tang nao khong co gi, va khong bao loi oan', () => {
  const data = L.lensState.data;
  const khong = L.buildFeatureTrace(data.entries, 'international_widget');
  eq(khong.total, 0, 'khong dong nao');
  L.tabUiState.traceQuery = 'international_widget';
  ok(L.renderTraceResult().indexOf('Log không nhắc tới') >= 0, 'noi thang la khong co');

  const travel = L.buildFeatureTrace(data.entries, 'vn.momo.travel');
  const lane = (t, id) => t.lanes.find((item) => item.id === id);
  eq(lane(travel, 'bundle').count, 2, 'hai dong nap bundle');
  eq(lane(travel, 'bundle').errors.length, 1, 'chi dong B07 la loi — "timeOut: 5000" khong phai loi');
  eq(lane(travel, 'widget').count, 0, 'container widget 0 dong');
  L.tabUiState.traceQuery = 'vn.momo.travel';
  ok(L.renderTraceResult().indexOf('không có dòng nào') >= 0, 'tang 0 dong van hien, ghi ro khong co');

  const cs = L.buildFeatureTrace(data.entries, 'cornerstone_widget');
  const csErr = lane(cs, 'widget').errors.length;
  eq(csErr, 1, 'chi "Timeout waiting" la loi — handleTimeoutRamLoading khong phai');
  eq(L.buildFeatureTrace(data.entries, 'ab'), null, 'duoi 3 ky tu thi chua tra');
  L.tabUiState.traceQuery = '';
  ok(L.renderTraceSection().indexOf('data-act="traceFill" data-value="cornerstone_widget"') >= 0,
    'goi y widget co trong log');
});
renderAll('log co widget RN va lan gui truoc');

/* ------------------------------------------------------- bản build, có gì mới */

// Người dùng không có cách nào biết panel vừa đổi — tính năng mới nằm đó mà không ai dùng. Không gọi mạng
// (README cam kết), nên "mới" = khác bản đã xem lần trước, hoặc bản còn lại cùng tab build sau.
check('ban build: dau build on dinh, co nhat ky thay doi', () => {
  const stamp = JSON.parse(fs.readFileSync(path.join(REPO, 'extension/build-stamp.json'), 'utf8'));
  eq(L.LENS_BUILD.builtTs, stamp.builtTs, 'gio build trong lens.js trung build-stamp.json');
  eq(L.LENS_BUILD.hash, stamp.hash, 'ma bam');
  ok(L.LENS_BUILD.changes.length > 0 && L.LENS_BUILD.changes[0].items.length > 0, 'co it nhat mot muc thay doi');
  ok(L.LENS_BUILD.changes.every((day) => /^\d{4}-\d{2}-\d{2}$/.test(day.date)), 'ngay dang YYYY-MM-DD');
  ok(L.LENS_BUILD.changes.every((day) => day.items.every((item) => item.indexOf('**') < 0)),
    'bo dau markdown truoc khi nhung');
});

check('ban build: chua xem thi co cham bao, xem roi thi tat', () => {
  localStorage.removeItem('fll-seen-build');
  ok(L.isBuildUnseen(), 'chua tung xem = moi');
  ok(L.versionChipHtml(2).indexOf('fll-ver-dot') >= 0, 'chip co cham');
  ok(L.versionPillNote(2).indexOf('bản mới') >= 0, 'pill noi co ban moi');
  L.renderChangelogSheet(2);
  ok(!L.isBuildUnseen(), 'mo "Co gi moi" la danh dau da xem');
  ok(L.versionChipHtml(2).indexOf('fll-ver-dot') < 0, 'chip het cham');
  eq(L.versionPillNote(2), '', 'pill im');
});

check('ban build: ban con lai cung tab build sau thi bao co ban moi hon', () => {
  const html = document.documentElement;
  L.publishBuildStamp(2);
  html.setAttribute('data-fll-build-1', String(L.LENS_BUILD.builtTs - 1000));
  eq(L.newerSiblingBuild(2), 0, 'ban trang cu hon thi im');
  html.setAttribute('data-fll-build-1', String(L.LENS_BUILD.builtTs + 3600000));
  eq(L.newerSiblingBuild(2), L.LENS_BUILD.builtTs + 3600000, 'ban trang moi hon');
  ok(L.versionPillNote(2).indexOf('có bản mới hơn') >= 0, 'pill noi co ban moi hon');
  ok(L.versionChipHtml(2).indexOf('fll-ver-dot') >= 0, 'da xem changelog van con cham vi dang chay ban cu');
  html.removeAttribute('data-fll-build-1');
});

/* ------------------------------------------- cặp HTTP ngược xa hơn một dòng (log 34064) */

// Hình dạng đúng log production autoId=34064, nội dung bịa: response đứng TRƯỚC request của chính nó 2–4 dòng,
// chen giữa là dòng tracker. Cửa sổ một dòng làm FIFO trượt dây chuyền: call ghép với response của lần gọi sau
// (vài phút, có cặp 37 phút), và request cuối mỗi chuỗi bị báo "không có phản hồi".
const HX = (ms, dir, path) => {
  const d = new Date(Date.UTC(2026, 0, 2, 3, 0, 0) + ms + 7 * 3600000);
  const p = (n, w) => String(n).padStart(w || 2, '0');
  return '2026-01-02 ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ':' +
    p(d.getUTCMilliseconds(), 3) + ' GMT+07:00 INFO    [Module: HTTP] [Method: POST] [URL: https://gia.lap' + path +
    '] [' + (dir === 'res' ? 'ResponsePayload: --status: 200 --body: {"resultCode":0}' : 'RequestPayload: --body: {}') + ']';
};
const TX = (ms) => HX(ms, 'req', '/x').replace(/\[Module: HTTP\][\s\S]*$/, '[Module: MoMoTracker] event: ops_receive_be | params: {status=success}');
const logNguocXa = [
  '2026-01-02 10:00:00:000 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK',
  // /loc: ngược 3 dòng, rồi hai lần thường, rồi ngược 2 dòng, rồi ngược 1 dòng, rồi thường.
  HX(1000, 'res', '/loc'), TX(1000), TX(1000), HX(1000, 'req', '/loc'),
  HX(60000, 'req', '/loc'), TX(60000), HX(60001, 'res', '/loc'),
  HX(120000, 'req', '/loc'), HX(120000, 'res', '/loc'),
  HX(180000, 'res', '/loc'), TX(180000), HX(180000, 'req', '/loc'),
  HX(240000, 'res', '/loc'), HX(240000, 'req', '/loc'),
  HX(300000, 'req', '/loc'), TX(300000), HX(300001, 'res', '/loc'),
  // /face: chuỗi hai cặp ngược 4 dòng liền nhau (2107/2111 → 2460/2464), một cặp thường, rồi ngược 4 dòng,
  // response sớm hơn request 10ms.
  HX(70000, 'res', '/face'), TX(70000), TX(70000), TX(70000), HX(70000, 'req', '/face'),
  HX(130000, 'res', '/face'), TX(130000), TX(130000), TX(130000), HX(130000, 'req', '/face'),
  HX(190000, 'req', '/face'), TX(190000), HX(190000, 'res', '/face'),
  HX(310000, 'res', '/face'), TX(310000), TX(310000), TX(310010), HX(310010, 'req', '/face'),
  // Response mồ côi đầu chuỗi rồi một call CHẬM 5s: response mồ côi không được cướp request đó.
  HX(400000, 'res', '/cham'), TX(400000), HX(400100, 'req', '/cham'), TX(402000), HX(405100, 'res', '/cham'),
];
rows = logNguocXa.map(makeRow);
check('cap HTTP nguoc xa 2-4 dong: ghep dung, khong truot day chuyen, khong bao request treo', () => {
  const d = scan();
  const calls = d.httpCalls;
  const of = (path) => calls.filter((call) => call.path === path);
  eq(of('/loc').length, 6, '/loc: 6 request, 6 call (khong sinh call ma)');
  eq(of('/face').length, 4, '/face: 4 call');
  ok(of('/loc').concat(of('/face')).every((call) => call.reqIndex != null && call.resIndex != null),
    'moi call /loc /face co du hai dau');
  ok(of('/loc').concat(of('/face')).every((call) => call.duration == null || call.duration < 1000),
    'khong call nao bi ghep voi response cua lan goi sau (vai phut)');
  const cham = of('/cham');
  eq(cham.length, 2, '/cham: response mo coi + call cham');
  const slow = cham.find((call) => call.reqIndex != null);
  ok(slow && slow.resIndex != null && slow.duration === 5000, 'call cham ghep voi response cua chinh no (5s)');
  ok(cham.some((call) => call.reqIndex == null), 'response mo coi van mo coi, khong cuop request cham');
});

/* ------------------------------------------------------- cửa cho AI agent (04b) */

// Fixture không có dòng nào dài quá ngưỡng cắt; thêm một dòng tiếp nối bịa để thử phần cắt dòng.
rows = fixture.build().concat(['{"duLieuBia":"' + 'x'.repeat(600) + '"}']).map(makeRow);
const agentData = scan();

check('agent: help tra ve huong dan kem doan JS va du cac lenh', () => {
  const reply = L.agentAnswer({ cmd: 'help' });
  ok(reply.ok && reply.guide === L.buildAgentPrompt(L.lensState.data, null, true), 'help = prompt cua nut copy + phan chi cho help');
  ok(L.buildAgentPrompt(L.lensState.data).indexOf(L.AGENT_SNIPPET) < 0, 'prompt copy ra khong mang phu luc code');
  ok(reply.guide.indexOf(L.AGENT_GUIDE) >= 0, 'prompt phai chua ban huong dan');
  ok(reply.guide.indexOf(L.AGENT_SNIPPET) >= 0, 'huong dan phai kem doan JS de goi');
  ['overview', 'groups', 'http', 'timeline', 'search', 'flows', 'lines', 'trace', 'show'].forEach((cmd) => {
    ok(reply.guide.indexOf('\n- ' + cmd + ' ') >= 0, 'thieu lenh ' + cmd + ' trong huong dan');
    ok(L.agentAnswer({ cmd }).error !== 'không có lệnh "' + cmd + '"', 'lenh ' + cmd + ' khai ma khong co');
  });
  // Đoạn JS trong hướng dẫn là thứ agent chạy nguyên văn: sai cú pháp là hỏng cả đường này.
  eq(typeof new Function(L.AGENT_SNIPPET + '\nreturn fll;')(), 'function', 'doan JS phai dinh nghia ham fll');
  // File manifest nạp vào page world phải mang đúng đoạn đó (sinh lúc build, không viết tay).
  const bridge = fs.readFileSync(path.join(REPO, 'extension/agent-bridge.js'), 'utf8');
  ok(bridge.indexOf('window.fll = fll') >= 0 && bridge.indexOf('agentFll(query)') >= 0, 'agent-bridge.js phai sinh tu AGENT_SNIPPET');
  const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'extension/manifest.json'), 'utf8'));
  ok(manifest.content_scripts.some((item) => item.world === 'MAIN' && item.js.indexOf('agent-bridge.js') >= 0),
    'manifest phai nap agent-bridge.js o page world');
});

// AI không có trình duyệt (Claude Code, ChatGPT web) nhận prompt này mà không có link thì hỏi lại link rồi đi
// fetch một trang cần đăng nhập. Prompt phải tự mang link, ảnh chụp kết quả, và đường nhờ user chạy console.
check('agent: prompt copy ra mang link feedback, anh chup ket qua va che do nho user chay console', () => {
  const prompt = L.buildAgentPrompt(agentData);
  ok(/Link \([^)]*\): https:\/\/adminapp\.momocdn\.net\/utilities\/feedback\/detail\?autoId=33112319\n/.test(prompt),
    'phai co link feedback (khong kem hash permalink)');
  // Ảnh chụp ngắn thay khối ticket: prompt phải dán vừa khung chat (bản trước 12.400 ký tự trên log thật).
  ok(prompt.indexOf(L.buildTicketSummary(agentData).trim()) < 0, 'khong con nguyen khoi ticket');
  ok(prompt.length < 7000, 'prompt gon: ' + prompt.length + ' ky tu');
  ok(prompt.indexOf('Chạy lệnh AI') >= 0 && prompt.indexOf('ĐỪNG fetch') >= 0, 'phai co che do B');
  const firstFail = agentData.checks.results.find((result) => result.status === 'fail' && result.lines.length);
  if (firstFail) ok(prompt.indexOf('✗ ' + firstFail.text + ' — dòng i: ' + firstFail.lines[0]) >= 0, 'bang chung kem chi so dong');
  eq(L.buildAgentPrompt(null), L.AGENT_GUIDE, 'chua co log thi chi la ban huong dan');
});

check('agent: overview doc CA LOG va khop voi so lieu cua panel', () => {
  const reply = L.agentAnswer({ cmd: 'overview' });
  eq(reply.lines, agentData.entries.length, 'so dong');
  eq(reply.sessions, agentData.sessionCount, 'so phien');
  eq(reply.badHttpCalls, agentData.badHttpCalls.length, 'so call bat thuong');
  eq(reply.checks.length, agentData.checks.results.length, 'so phep kiem');
  eq(reply.ticket, L.buildTicketSummary(agentData), 'khoi ticket');
  // Bị ép ngân sách thì cắt khối ticket trước (nó lặp lại ảnh chụp đã có trong prompt), giữ các dòng kết luận —
  // đo trên trang demo: thứ tự cũ bớt danh sách trước, cắt mất cả 7 dòng kết luận.
  const ticketLen = reply.ticket.length;
  ok(ticketLen > 900, 'fixture phai co ticket du dai: ' + ticketLen);
  const full = JSON.stringify(reply).length;
  const tight = L.agentAnswer({ cmd: 'overview', budget: full - 300 });
  eq(tight.checks.length, agentData.checks.results.length, 'giu du dong ket luan');
  ok(tight.truncated && tight.truncated.cut.ticket && !tight.truncated.cut.checks, 'cat ticket truoc, khong cat ket luan');
  ok(JSON.stringify(tight).length <= full - 300, 'nam trong ngan sach');
  // Trả lời đi qua một thuộc tính DOM dưới dạng chuỗi: có phần tử DOM hay vòng tham chiếu là ném lỗi.
  JSON.stringify(reply);
});

check('agent: search khong doi bo loc nguoi dung dang bat, va khop voi entryMatches', () => {
  L.applyFilterPayload({ lv: ['WARNING'] });
  const reply = L.agentAnswer({ cmd: 'search', levels: ['error'], limit: 3 });
  const expected = agentData.entries.filter((entry) => entry.level === 'ERROR');
  eq(reply.total, expected.length, 'so dong ERROR');
  ok(reply.rows.length <= 3 && reply.rows[0].indexOf(expected[0].lineNo + ' ') === 0, 'trang dau, dung dong dau');
  ok(L.lensState.filter.levels.has('WARNING') && L.lensState.filter.levels.size === 1, 'bo loc cua nguoi dung con nguyen');
  L.applyFilterPayload({});
  ok(!L.agentAnswer({ cmd: 'search', q: '(' }).ok, 'regex hong phai bao loi chu khong nem');
});

check('agent: lines cat dong dai va tra tron dong khi full', () => {
  const long = agentData.entries.find((entry) => entry.raw.length > 400);
  const cut = L.agentAnswer({ cmd: 'lines', at: long.lineNo, before: 0, after: 0 }).rows[0];
  ok(cut.indexOf(long.lineNo + ' ') === 0, 'mo dau bang chi so dong');
  ok(cut.length < 330 && /…/.test(cut) && cut.indexOf('⟨' + long.raw.trim().length + '⟩') > 0,
    'cat con ~300 ky tu, danh dau … va do dai that: ' + cut.length);
  const full = L.agentAnswer({ cmd: 'lines', at: long.lineNo, before: 0, after: 0, full: true }).rows[0];
  eq(full, long.lineNo + ' ' + long.raw, 'full la nguyen van');
  ok(!L.agentAnswer({ cmd: 'lines' }).ok, 'thieu tham so thi bao loi');
  // Dòng có giờ: bỏ tiền tố ngày + GMT, còn "i giờ mức [module] nội dung".
  const timed = agentData.entries.find((entry) => entry.ts && entry.module && entry.level === 'ERROR');
  const one = L.agentAnswer({ cmd: 'lines', at: timed.lineNo, before: 0, after: 0 }).rows[0];
  ok(one.indexOf(timed.lineNo + ' ' + timed.time + ' E [' + timed.module + '] ') === 0 && one.indexOf('GMT') < 0,
    'dang gon: ' + one.slice(0, 80));
});

// Kết quả dài làm ChatGPT web biến chữ dán vào thành file và hết lượt chat sau vài câu (2026-10-14). Mỗi câu trả
// lời phải nằm trong ngân sách, nói ra đã bớt gì, và search hiện đoạn QUANH chỗ khớp chứ không phải đầu dòng.
check('agent: ngan sach ky tu, doan quanh cho khop, gom mau, flows, noQuery', () => {
  const luu = rows;
  const G = (ms, lv, body) => {
    const d = new Date(Date.UTC(2026, 0, 2, 3, 0, 0) + ms + 7 * 3600000);
    const p = (n, w) => String(n).padStart(w || 2, '0');
    return '2026-01-02 ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ':' +
      p(d.getUTCMilliseconds(), 3) + ' GMT+07:00 ' + lv + ' ' + body;
  };
  const lines = ['2026-01-02 10:00:00:000 GMT+07:00 INFO    [Module: GiaLapDb] MomoDatabase init OK'];
  for (let k = 0; k < 60; k += 1) {
    lines.push(G(1000 + k * 100, 'INFO   ', '[Module: QuetBia] [Flow: quet_anh_bia] gallery QR NBA parse nbaCount:' +
      (k === 30 ? 1 : 0) + ' qrCount:' + (10 + k)));
  }
  lines.push(G(9000, 'INFO   ', '[Module: QuetBia] [Flow: quet_anh_bia] ' + 'x'.repeat(500) + ' typeQR=unknown_qr ' +
    'y'.repeat(300) + ' url=https://gia.lap/api/v1/bia?token=BIA123&a=1 — ? khong phai query'));
  rows = lines.map(makeRow);
  scan();
  try {
  const many = L.agentAnswer({ cmd: 'search', q: 'nba', limit: 300, budget: 1500 });
  ok(JSON.stringify(many).length <= 1500, 'nam trong ngan sach: ' + JSON.stringify(many).length);
  ok(many.truncated && many.truncated.cut.rows > 0, 'noi ra da bot hang');
  eq(many.total, 60, 'total van la so dong khop that');
  ok(many.patterns && many.patterns.common[0].indexOf('×59 i2–61 [QuetBia] {quet_anh_bia} gallery QR NBA parse nbaCount:0 qrCount:#') === 0,
    'gom 60 dong lap thanh mot dang: ' + JSON.stringify(many.patterns));
  ok(Object.keys(many)[0] === 'warning' && many.warning.indexOf('⚠ CHƯA ĐỦ: chỉ hiện ') === 0, 'canh bao dung dau: ' + many.warning);
  // Dòng hiếm giữa đống dòng lặp không được rơi mất khỏi patterns.
  const mixed = L.agentAnswer({ cmd: 'search', q: 'QuetBia', limit: 2 });
  ok(mixed.patterns.total === 3 && mixed.patterns.common.some((row) => row.indexOf('×1 i62 ') === 0),
    'dang hiem (1 lan) van co mat: ' + JSON.stringify(mixed.patterns));
  const grouped = L.agentAnswer({ cmd: 'search', q: 'QuetBia', group: true });
  eq(grouped.patternCount, 3, 'group:true tra moi dang');
  eq(grouped.lines, 61, 'group:true noi so dong that');
  ok(grouped.total === undefined && grouped.rows === undefined, 'group khong dung total/rows (de doc nham thanh so dong)');
  // Số một chữ số không gom: nbaCount=0 và nbaCount=1 là hai dạng (log 6003384 có 4 dòng =1 giữa 52 dòng =0).
  const nba = L.agentAnswer({ cmd: 'search', q: 'nbaCount', group: true });
  ok(nba.patternCount === 2 && nba.patterns.some((row) => row.indexOf('×1 i32 ') === 0 && row.indexOf('nbaCount:1') > 0),
    'nbaCount 0 va 1 la hai dang: ' + JSON.stringify(nba.patterns));
  // lines bị bớt thì giữ quanh dòng `at`, from/to nói đúng đoạn còn lại; logLines là số dòng cả log.
  const around = L.agentAnswer({ cmd: 'lines', at: 30, before: 30, after: 30, budget: 1200 });
  ok(around.rows.some((row) => row.indexOf('30 ') === 0), 'van con dong at');
  eq(around.to - around.from + 1, around.rows.length, 'from/to khop so dong con lai');
  ok(around.from > 0 && around.to < 60, 'bot ca hai dau: ' + around.from + '–' + around.to);
  eq(around.logLines, 62, 'logLines la so dong ca log');
  // help theo phần: đủ cả bản, mỗi phần nhỏ.
  const p1 = L.agentAnswer({ cmd: 'help', part: 1 });
  let joined = '';
  for (let k = 1; k <= p1.parts; k += 1) joined += L.agentAnswer({ cmd: 'help', part: k }).text;
  eq(joined, L.buildAgentPrompt(L.lensState.data, null, true), 'ghep cac phan ra dung ban huong dan');
  ok(p1.text.length <= 900, 'moi phan <= 900 ky tu');
  const deep = L.agentAnswer({ cmd: 'search', q: 'unknown_qr' }).rows[0];
  ok(deep.indexOf('typeQR=unknown_qr') > 0 && deep.length < 320, 'doan quanh cho khop, khong phai 300 ky tu dau: ' + deep.length);
  const flows = L.agentAnswer({ cmd: 'flows' });
  ok(flows.rows[0].indexOf('quet_anh_bia ×61 i2–62') === 0, 'flows: ' + flows.rows[0]);
  eq(L.agentAnswer({ cmd: 'search', flows: ['quet_anh_bia'], limit: 1 }).total, 61, 'search theo flow');
  eq(L.agentAnswer({ cmd: 'search', flows: ['khong_co'], limit: 1 }).total, 0, 'flow khong co thi 0');
  const stripped = JSON.stringify(L.agentAnswer({ cmd: 'lines', at: 62, before: 0, after: 0, full: true, noQuery: true }));
  ok(stripped.indexOf('token=BIA123') < 0 && stripped.indexOf('https://gia.lap/api/v1/bia?…') >= 0, 'cat query sau URL');
  ok(stripped.indexOf('? khong phai query') >= 0, 'khong an dau ? cua noi dung');
  const box = L.runAgentCommands('[{"cmd":"search","q":"nba","limit":300},{"cmd":"search","q":"qr","limit":300}]');
  ok(box.chars <= 8000 + 200, 'o Chay lenh AI: tong ' + box.chars + ' ky tu');
  } finally {
    rows = luu;
    scan();
  }
});

check('agent: groups, http, timeline, trace tra ve du lieu tuan tu hoa duoc', () => {
  const groups = L.agentAnswer({ cmd: 'groups', noise: true });
  eq(groups.total, agentData.groups.length, 'so nhom (ca nhieu)');
  eq(groups.rows[0].count, agentData.groups[0].indices.length, 'nhom dau');
  eq(L.agentAnswer({ cmd: 'http' }).total, agentData.badHttpCalls.length, 'mac dinh chi call bat thuong');
  eq(L.agentAnswer({ cmd: 'http', bad: false }).total, agentData.httpCalls.length, 'bad:false la moi call');
  const timeline = L.agentAnswer({ cmd: 'timeline', limit: 5 });
  eq(timeline.total, L.buildTimelineEvents(agentData).length, 'so moc');
  ok(timeline.rows.length <= 5, 'cat theo limit');
  ok(!L.agentAnswer({ cmd: 'trace', q: 'ab' }).ok, 'tu khoa qua ngan thi bao loi');
  JSON.stringify([groups, timeline, L.agentAnswer({ cmd: 'trace', q: 'momo' })]);
});

check('agent: show dua bo loc len giao dien va tra permalink', () => {
  const target = agentData.entries.find((entry) => entry.level === 'ERROR');
  const reply = L.agentAnswer({ cmd: 'show', levels: ['ERROR'], line: target.lineNo });
  ok(reply.ok, 'show phai chay duoc khi panel chua mo: ' + reply.error);
  ok(L.lensState.filter.levels.has('ERROR'), 'bo loc da len state');
  eq(reply.visible, agentData.entries.filter((entry) => entry.level === 'ERROR').length, 'so dong con hien');
  ok(reply.line.indexOf(target.lineNo + ' ') === 0, 'dong duoc chi toi: ' + reply.line);
  ok(reply.permalink.indexOf(L.PERMALINK_PREFIX) > 0, 'co permalink');
  L.applyFilterPayload({});
  L.applyFilter(false);
  L.setMatches([], '');
});

// Lượt thử 2026-10-14: agent báo "dòng 4954" (chỉ số DOM) mà cột số trên trang ghi 4955. fll nói và nghe theo số
// dòng của trang (lineNo) — kể cả khi trang đánh số không liền với thứ tự hàng.
check('agent: so dong la so dong cua trang, vao lan ra', () => {
  const target = agentData.entries.find((entry) => entry.level === 'ERROR');
  const at = L.agentAnswer({ cmd: 'lines', at: target.lineNo, before: 0, after: 0 });
  eq(at.rows.length, 1, 'mot dong');
  ok(at.rows[0].indexOf(target.lineNo + ' ' + target.time) === 0, 'dung dong, in so cua trang: ' + at.rows[0]);
  eq(at.from, target.lineNo, 'from la so cua trang');
  const ranged = L.agentAnswer({ cmd: 'search', levels: ['error'], from: target.lineNo, to: target.lineNo });
  eq(ranged.total, 1, 'search from/to theo so cua trang');
  const live = L.lensState.data.entries;
  const saved = live.map((entry) => entry.lineNo);
  live.forEach((entry, index) => { entry.lineNo = index + 101; });
  try {
    const shifted = L.agentAnswer({ cmd: 'lines', at: target.domIndex + 101, before: 0, after: 0 });
    ok(shifted.rows && shifted.rows[0].indexOf((target.domIndex + 101) + ' ' + target.time) === 0,
      'trang danh so lech: ' + JSON.stringify(shifted).slice(0, 200));
  } finally {
    live.forEach((entry, index) => { entry.lineNo = saved[index]; });
  }
});

check('agent: anh chup bo ghi chu vung mu trung y voi dong ket luan', () => {
  const prompt = L.buildAgentPrompt(agentData, '', false);
  const conclusions = prompt.split('Kết luận tự động')[1] || '';
  const head = conclusions.split('Log này không trả lời được')[0];
  const blind = conclusions.split('Log này không trả lời được')[1] || '';
  if (/timestamp lùi/.test(head)) ok(!/timestamp lùi/.test(blind.split('## Hướng dẫn')[0]), 'timestamp lui chi noi mot lan');
  ok(/## Hướng dẫn/.test(prompt), 'prompt van du phan');
});

// Skill: plugin/…/scripts/fll.js là lens.js chạy bằng node trên FILE log. Chạy thật nó như agent sẽ chạy, trên log
// fixture ghi ra file tạm: số dòng phải là số dòng trong file (khớp grep -n), lệnh chỉ-có-trên-trang báo lỗi rõ.
check('skill: fll.js chay tren file log, so dong khop file', () => {
  const os = require('os');
  const { execFileSync } = require('child_process');
  const lines = fixture.build();
  const file = path.join(os.tmpdir(), 'fll-skill-' + process.pid + '.txt');
  fs.writeFileSync(file, lines.join('\n') + '\n');
  try {
    const out = execFileSync('node', [path.join(REPO, 'plugin/skills/feedback-log-lens/scripts/fll.js'), file,
      '{"cmd":"search","levels":["error"],"limit":1}', '{"cmd":"snapshot"}', '{"cmd":"show"}', 'help'],
    { encoding: 'utf8' }).trim().split('\n').map((line) => JSON.parse(line));
    const firstError = lines.findIndex((line) => / ERROR /.test(line)) + 1;
    ok(out[0].ok && out[0].rows[0].indexOf(firstError + ' ') === 0, 'dong ERROR dau tien la dong ' + firstError + ': ' + out[0].rows[0]);
    ok(out[1].ok && /Thiết bị/.test(out[1].text), 'snapshot co may');
    ok(!out[2].ok, 'show bao loi');
    ok(out[3].commands.some((item) => item.indexOf('trace') === 0), 'help liet ke lenh');
  } finally {
    fs.unlinkSync(file);
  }
});

// Hai loại prompt: agent có skill (đọc file log bằng skill) và chatbot (prompt tự đủ, gọi fll / ô Chạy lệnh AI).
check('agent: prompt cho agent co skill va cho chatbot', () => {
  const skill = L.buildAgentPrompt(agentData, 'card khong hien', false, 'skill');
  ok(skill.indexOf('feedback-log-lens') >= 0 && skill.indexOf('claude plugin marketplace add HoangTran0410/mm-feedback-log-lens') >= 0 &&
    skill.indexOf('~/.agents/skills') >= 0, 'skill: co cach cai cho Claude Code va Codex');
  ok(skill.indexOf('card khong hien') >= 0 && skill.indexOf('Kết luận tự động') >= 0 || skill.indexOf('Thiết bị') >= 0, 'skill: mang muc tieu va anh chup');
  ok(skill.indexOf('Cách gọi') < 0 && skill.length < 4000, 'skill: khong kem huong dan dai: ' + skill.length);
  const chat = L.buildAgentPrompt(agentData, 'card khong hien', false, 'chat');
  ok(chat.indexOf('Cách gọi') >= 0 && chat.indexOf('Chạy lệnh AI') >= 0 && chat.indexOf('plugin marketplace') < 0, 'chat: prompt tu du');
  eq(L.getAgentMode(), 'skill', 'mac dinh la skill');
  L.setAgentMode('chat');
  eq(L.getAgentMode(), 'chat', 'nho lua chon');
  L.setAgentMode('skill');
  ok(L.renderAgentDescSheet().indexOf('name="fll-agentmode" value="skill" checked') >= 0, 'tam hoi co o chon, dang chon skill');
});

// Ô "Chạy lệnh AI": chỉ nhận JSON, không chạy code. Nhận thêm dạng Console vì AI hay đưa dạng đó.
check('agent: o chay lenh nhan JSON, mang lenh, dang Console; tu choi code', () => {
  const one = JSON.parse(L.runAgentCommands('{"cmd":"search","levels":["ERROR"],"limit":2}').text);
  ok(one.ok && one.cmd === 'search' && one.rows.length <= 2, 'mot lenh ra mot ket qua');
  const many = JSON.parse(L.runAgentCommands('[{"cmd":"http"},{"cmd":"lines","at":0,"after":1}]').text);
  ok(Array.isArray(many) && many.length === 2 && many[1].cmd === 'lines', 'mang lenh ra mang ket qua dung thu tu');
  const consoleForm = L.runAgentCommands('copy(await fll({"cmd":"groups","limit":1}))');
  eq(JSON.parse(consoleForm.text).cmd, 'groups', 'dang Console');
  const pair = JSON.parse(L.runAgentCommands('copy(await Promise.all([fll({"cmd":"http"}), fll({"cmd":"groups"})]))').text);
  ok(Array.isArray(pair) && pair[1].cmd === 'groups', 'Promise.all trong Console ra mang');
  ok(L.runAgentCommands('alert(1)').error, 'code thi tu choi, khong chay');
  ok(L.runAgentCommands('').error && L.runAgentCommands('[1,2]').error, 'rong / khong phai object thi bao loi');
  ok(!JSON.parse(L.runAgentCommands('{"cmd":"nope"}').text).ok, 'lenh la tra loi co cau truc');
});

check('agent: issueDesc co dau phay khong bi cat; mo ta cua dev di vao prompt va nho theo feedback', () => {
  rows = ['2026-01-02 11:00:05:575 GMT+07:00 WARNING [Module: [MiniAppFlow]] [Module: MiniAppErrorContext] ' +
    '[vn.momo.helpcenter][DefaultMiniAppErrorContext@25f12fe8] report error with params: {issueDesc=chuyen tien, ' +
    'bi tru 2 lan, source=screenshot, miniAppId=vn.momo.helpcenter, extraData={"issueType":"feedback"}, ' +
    'issueSuggestLabel=Góp ý khác} baseParams: {requestId=1, issueDesc=, errorCode=, reportId=}'].map(makeRow);
  const d = scan();
  eq(d.feedbackSubmits.all[0].desc, 'chuyen tien, bi tru 2 lan', 'trọn câu user gõ, kể cả dấu phẩy');
  eq(L.agentAnswer({ cmd: 'overview' }).userFeedback.text, 'chuyen tien, bi tru 2 lan', 'overview mang chu user go');
  L.resetTabUiState();
  ok(L.buildAgentPrompt(d).indexOf('(Chưa có — hỏi user lỗi cần tìm') >= 0, 'chua co mo ta thi dan AI hoi lai');
  // Ô mô tả không còn nằm thường trực ở Tổng quan: nút chính mở tấm hỏi mô tả, tấm có "Copy kèm mô tả" và "Bỏ qua".
  ok(L.renderSummaryTab().indexOf('id="fll-agentdesc"') < 0, 'o mo ta khong con nam o Tong quan');
  ok(L.renderSummaryTab().indexOf('data-act="askAgentDesc"') >= 0, 'nut chinh mo tam hoi mo ta');
  const sheet = L.renderAgentDescSheet();
  ok(sheet.indexOf('id="fll-agentdesc"') >= 0 && sheet.indexOf('data-value="with"') >= 0 &&
    sheet.indexOf('data-value="skip"') >= 0, 'tam co o nhap, nut copy kem mo ta va nut copy khong kem mo ta');
  L.setAgentDesc('QC: bam Chuyen tien thi treo');
  ok(L.buildAgentPrompt(d).indexOf('## Lỗi cần tìm (dev / QC mô tả)\nQC: bam Chuyen tien thi treo') >= 0, 'mo ta vao prompt');
  ok(L.buildAgentPrompt(d, '').indexOf('(Chưa có — hỏi user lỗi cần tìm') >= 0, 'bo qua thi prompt khong kem mo ta');
  eq(L.getAgentDesc(), 'QC: bam Chuyen tien thi treo', 'bo qua khong xoa mo ta da luu');
  ok(L.renderAgentDescSheet().indexOf('QC: bam Chuyen tien thi treo') >= 0, 'tam dien san mo ta da luu');
  L.resetTabUiState();
  eq(L.getAgentDesc(), 'QC: bam Chuyen tien thi treo', 'tai lai cung feedback thi con mo ta');
  const search = global.location.search;
  global.location.search = '?autoId=1';
  L.resetTabUiState();
  eq(L.getAgentDesc(), '', 'sang feedback khac thi o trong');
  global.location.search = search;
  L.resetTabUiState();
  rows = fixture.build().concat(['{"duLieuBia":"' + 'x'.repeat(600) + '"}']).map(makeRow);
  scan();
});

check('agent: nut chay lenh nam canh nut chinh, khong tranh accent', () => {
  const html = L.renderSummaryTab();
  const row = html.slice(html.indexOf('fll-cta-row'), html.indexOf('Kết luận'));
  ok(row.indexOf('data-act="askAgentDesc"') >= 0 && row.indexOf('data-act="toggleAgentBox"') >= 0, 'hai nut cung hang');
  eq((html.match(/fll-btn pri/g) || []).length, 1, 'van chi mot nut accent');
  ok(html.indexOf('id="fll-agentq"') < 0, 'o nhap dong mac dinh');
  L.tabUiState.agentBoxOpen = true;
  L.tabUiState.agentInput = '{"cmd":"<x>"}';
  const open = L.renderSummaryTab();
  ok(open.indexOf('id="fll-agentq"') >= 0 && open.indexOf('&lt;x&gt;') >= 0, 'mo thi co o nhap, giu lenh dang go (da escape)');
  L.resetTabUiState();
  ok(!L.tabUiState.agentBoxOpen && L.tabUiState.agentInput === '', 'sang feedback khac thi dong va xoa');
});

check('agent: lenh la va luc chua co log deu tra loi co cau truc', () => {
  ok(!L.agentAnswer({ cmd: 'xoa-het' }).ok, 'lenh la');
  const kept = L.lensState.data;
  L.lensState.data = null;
  ok(!L.agentAnswer({ cmd: 'overview' }).ok, 'chua co log');
  ok(L.agentAnswer({ cmd: 'help' }).ok, 'help khong can log');
  L.lensState.data = kept;
});

// log rỗng
rows = [];
scan();
renderAll('log rong');

/* -------------------------------------------------------------------- kết quả */

const total = passed + failures.length;
if (failures.length) {
  console.error('\n' + failures.length + '/' + total + ' phep thu HONG:\n');
  failures.forEach((f) => console.error('  ✗ ' + f.name + '\n      ' + f.message));
  process.exit(1);
}
console.log(passed + '/' + total + ' phep thu OK');
