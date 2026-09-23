// @ts-check
// "user đang ở màn Home nào, Home đã tải gì và hiện những block nào"
//
// Vì sao cần mục riêng: app có BA màn Home khác nhau, và mỗi màn render một bộ block khác nhau. Câu hỏi
// "sao widget X không hiện trên Home" mà không biết user ở màn nào thì đi lạc ngay từ bước đầu. Đã mất
// hai vòng như vậy trên log production (autoId=5973289, 5973339): soi header múi giờ, soi response của
// /v1/home, trong khi cả 359 event roothome_* của log 5973339 đều ghi `home_version=redesign26` — tức
// LiteHome, màn không có block DTMM (widget_miniapp).
//
// Nguồn đọc, đều là dòng đã có sẵn trên log production:
//   - event `roothome_*` của MoMoTracker. Mọi event Home đều mang `home_version` và `key_load` (hàm
//     getParamsRoot() trong TrackingUtil.kt của app). Đo trên log 5973339 (9713 dòng): 359 dòng, 4 loại
//     event. Còn 21 dòng khác cũng mang home_version (service_component_*) nhưng không phải event Home.
//       roothome_screen_displayed  type=open_app|back_from_screen, duration=<ms> (chỉ có ở một số dòng)
//       roothome_block_viewed      block=favorite|recommended|top|discovery_zone_tab|widget_miniapp…
//       roothome_component_impressed / _clicked
//   - request `cornerstone-portal-api/v1/home` — call của CORNERSTONE trên Home (CornerstoneRepository),
//     không phải cấu hình Home. Body mang `version`/`api_version` nhưng đó là HẰNG SỐ mặc định trong
//     CornerstoneModel.kt của app ("0.1.14-rc-55.2", "v2"), tức đi theo bản app chứ không theo BE.
//     Đo trên log 5973339 (iOS 5.15/5.16): 18 request, đúng 1 dòng response và đó là response lỗi.
//   - `ops_receive_be` với api=CORNERSTONE_PORTAL_API_V1_HOME: status, payload_sz, trace_id — thứ duy
//     nhất để nhờ BE tra lại đúng response đó. Đo trên log 5973339: chỉ 1/18 call có dòng này.

// Tên gọi theo LiteHomeUtil.getHomeVersion() của app. Giá trị lạ vẫn hiện nguyên văn, không đoán tên.
const HOME_VERSION_NAMES = { redesign26: 'LiteHome', lite: 'Home user mới', current: 'Home cũ' };
const HOME_EVENT_PREFIX = 'roothome_';
const HOME_API_PATH = 'cornerstone-portal-api/v1/home';
const HOME_OPS_API = 'CORNERSTONE_PORTAL_API_V1_HOME';
// Block của widget miniapp (DTMM). App track nó bằng roothome_block_viewed, component_name là
// feature_code của widget, status là success/fail của lần nạp.
const HOME_DTMM_BLOCK = 'widget_miniapp';
const RE_HOME_CFG_VERSION = /"version":"([^"]+)"/;
const RE_HOME_API_VERSION = /"api_version":"([^"]+)"/;
// Một hàng Home ứng với tối đa vài trăm dòng; chặn trần để thuộc tính data-lines không phình (xem
// docs/notes/giao-dien.md về chuyện nhét danh sách dòng vào HTML).
const HOME_MAX_LINES = 300;

function homeVersionName(value) {
  return HOME_VERSION_NAMES[value] || value;
}

function homeParam(params, key) {
  const value = params ? params[key] : null;
  return value == null || typeof value === 'object' ? '' : String(value);
}

// Đếm theo giá trị, nhớ dòng và giờ gặp đầu/cuối. Giữ thứ tự GẶP LẦN ĐẦU: bản Home đổi giữa log thì
// đọc theo đúng trình tự thời gian.
function homeBump(map, value, entry) {
  let item = map.get(value);
  if (!item) {
    item = { value, count: 0, indices: [], firstTs: entry.ts, lastTs: entry.ts };
    map.set(value, item);
  }
  item.count += 1;
  item.indices.push(entry.domIndex);
  if (entry.ts) {
    if (!item.firstTs) item.firstTs = entry.ts;
    item.lastTs = entry.ts;
  }
  return item;
}

function buildHome(entries, httpCalls) {
  const versions = new Map();
  const opens = new Map();
  const blocks = new Map();
  const dtmm = new Map();
  const cfgVersions = new Map();
  // key_load -> dòng ĐẦU TIÊN mang nó. App sinh key_load mới mỗi lần Home được focus
  // (HomeBodyViewModel.onFocus -> TrackingUtil.updateKeyLoad), nên một key_load = một lượt vào Home.
  // Hàng "Lượt vào Home" trỏ đúng một dòng mỗi lượt; trỏ cả mọi event thì bấm vào ra 359 dòng cho 26 lượt.
  const loadKeys = new Map();
  const receives = [];
  const trackerIndices = [];

  entries.forEach((entry) => {
    const params = entry.eventParams;
    if (entry.event && entry.event.indexOf(HOME_EVENT_PREFIX) === 0 && params) {
      trackerIndices.push(entry.domIndex);
      const version = homeParam(params, 'home_version');
      if (version) homeBump(versions, version, entry);
      const keyLoad = homeParam(params, 'key_load');
      if (keyLoad && !loadKeys.has(keyLoad)) loadKeys.set(keyLoad, entry.domIndex);
      if (entry.event === 'roothome_screen_displayed') {
        const type = homeParam(params, 'type');
        if (type) {
          const item = homeBump(opens, type, entry);
          const duration = Number(homeParam(params, 'duration'));
          if (duration > 0) (item.durations || (item.durations = [])).push(duration);
        }
      }
      if (entry.event === 'roothome_block_viewed') {
        const block = homeParam(params, 'block');
        if (block) homeBump(blocks, block, entry);
        if (block === HOME_DTMM_BLOCK) {
          homeBump(dtmm, [homeParam(params, 'component_name') || '?',
            homeParam(params, 'status') || '?'].join(' · '), entry);
        }
      }
      return;
    }
    if (entry.event === 'ops_receive_be' && homeParam(params, 'api') === HOME_OPS_API) {
      receives.push({ index: entry.domIndex, ts: entry.ts, status: homeParam(params, 'status'),
        payloadSize: Number(homeParam(params, 'payload_sz')) || 0,
        duration: Number(homeParam(params, 'duration')) || 0, traceId: homeParam(params, 'trace_id') });
      return;
    }
    // Version cornerstone nằm trong body request, không phải header nên 02i không đọc tới.
    if (entry.http && entry.http.direction !== 'res' && entry.http.url &&
        entry.http.url.indexOf(HOME_API_PATH) >= 0) {
      const cfg = RE_HOME_CFG_VERSION.exec(entry.raw);
      if (cfg) {
        const api = RE_HOME_API_VERSION.exec(entry.raw);
        homeBump(cfgVersions, cfg[1] + (api ? ' · api ' + api[1] : ''), entry);
      }
    }
  });

  const calls = httpCalls.filter((call) => call.url && call.url.indexOf(HOME_API_PATH) >= 0);
  const callIndices = [];
  calls.forEach((call) => {
    if (call.reqIndex != null) callIndices.push(call.reqIndex);
    else if (call.resIndex != null) callIndices.push(call.resIndex);
  });
  const failed = calls.filter((call) => isBadHttpCall(call, null) && call.resIndex !== null);
  return {
    available: trackerIndices.length > 0 || calls.length > 0,
    versions: Array.from(versions.values()),
    loadCount: loadKeys.size,
    loadIndices: Array.from(loadKeys.values()),
    opens: Array.from(opens.values()),
    blocks: Array.from(blocks.values()),
    dtmm: Array.from(dtmm.values()),
    cfgVersions: Array.from(cfgVersions.values()),
    trackerIndices,
    api: { calls: calls.length, indices: callIndices, failed: failed.length,
      failedIndices: failed.map((call) => call.resIndex), receives },
  };
}

// "LiteHome (redesign26)" — tên đọc được kèm giá trị nguyên văn để search log ra đúng chỗ.
function homeVersionLabel(value) {
  const name = homeVersionName(value);
  return name === value ? value : name + ' (' + value + ')';
}
