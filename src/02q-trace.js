// @ts-check
// "vì sao X không hiện": truy một appId / featureCode qua từng tầng, và nói ra tầng nào KHÔNG có gì
//
// Sinh ra từ feedback thật (autoId=5973289, 5973339): hỏi vì sao widget international_widget của
// vn.momo.travel không hiện trên Home. Trả lời bằng tay mất ~8 lệnh grep: bundle có trong cache nhưng
// predownload lỗi B07 (7 lần), container widget [vn.momo.travel][international_widget] 0 dòng, tracker hiển
// thị 0 event. Bộ lọc chữ của tab Lọc chỉ tìm ra dòng CÓ MẶT; câu "tầng nào không thấy gì" người đọc vẫn
// phải tự suy — mà chính câu đó mới là câu trả lời.
//
// Luôn chạy trên CẢ LOG (lensState.data), không theo bộ lọc: "không thấy" là khẳng định về cả log.

const TRACE_MIN_QUERY = 3;
// Module của đường nạp bundle / version. Đo trên log 5973339, mọi dòng [vn.momo.travel] ngoài tracker và
// HTTP đều thuộc các module này.
const TRACE_BUNDLE_MODULES = ['BundleLoader', 'MiniAppVersionRepository', 'MiniAppRepository',
  'PreloadMiniAppEngine', 'BackgroundFetchEngine', 'Executor', 'MMContainerJS', 'TimeoutWaiting'];
// Chỉ những cụm NÓI RA là quá hạn, không bắt chữ "timeout" trơn: bản đầu bắt cả tên hàm
// handleTimeoutRamLoading, tham số timeoutRequest=5000 và "with timeOut: 5000" — đo trên log 5973339,
// 14/14 dòng "lỗi" của cornerstone_widget và 8/16 của vn.momo.travel là báo oan như vậy.
const RE_TRACE_ERROR_WORD = /\berror\b|\bfail(?:ed|ure)?\b|timeout has expired|timed out|Timeout waiting|exception/i;

// Thứ tự = thứ tự một feature đi qua: có bundle → dựng container → tracker báo hiển thị → gọi API.
// `key: true` = tầng luôn hiện kể cả khi 0 dòng, vì "0" ở đó là câu trả lời.
const TRACE_LANES = [
  { id: 'bundle', label: 'Nạp bundle / version', key: true },
  { id: 'widget', label: 'Container widget', key: true },
  { id: 'screen', label: 'Container màn hình', key: true },
  { id: 'tracker', label: 'Tracker event', key: true },
  { id: 'http', label: 'Call HTTP', key: true },
  { id: 'other', label: 'Dòng khác', key: false },
];

function traceLaneOf(entry, lower) {
  if (entry.event) return 'tracker';
  if (entry.http) return 'http';
  const raw = entry.raw;
  if (raw.indexOf('Widget') >= 0 && RE_WIDGET_TAG.test(raw)) return 'widget';
  if (raw.indexOf('ContainerViewModel') >= 0 || raw.indexOf('ContainerView]') >= 0) return 'screen';
  if (entry.modules.some((name) => TRACE_BUNDLE_MODULES.indexOf(name) >= 0) || lower.indexOf('predownload') >= 0) {
    return 'bundle';
  }
  return 'other';
}

function buildFeatureTrace(entries, query) {
  const needle = String(query || '').trim().toLowerCase();
  if (needle.length < TRACE_MIN_QUERY) return null;
  const lanes = new Map(TRACE_LANES.map((lane) => [lane.id, Object.assign({}, lane,
    { count: 0, indices: [], errors: [], events: new Map(), firstTs: 0, lastTs: 0 })]));
  let total = 0;
  let errorLines = 0;
  entries.forEach((entry) => {
    const raw = entry.raw;
    if (!raw || entry.kind === 'blank' || entry.kind === 'batch') return;
    const lower = raw.toLowerCase();
    if (lower.indexOf(needle) < 0) return;
    total += 1;
    const lane = lanes.get(traceLaneOf(entry, lower));
    lane.count += 1;
    lane.indices.push(entry.domIndex);
    if (entry.ts) {
      if (!lane.firstTs) lane.firstTs = entry.ts;
      lane.lastTs = entry.ts;
    }
    if (entry.event) lane.events.set(entry.event, (lane.events.get(entry.event) || 0) + 1);
    if (entry.level === 'ERROR' || RE_TRACE_ERROR_WORD.test(entry.message)) {
      lane.errors.push(entry.domIndex);
      errorLines += 1;
    }
  });
  return { query: String(query).trim(), total, errorLines,
    lanes: Array.from(lanes.values()).filter((lane) => lane.key || lane.count) };
}
