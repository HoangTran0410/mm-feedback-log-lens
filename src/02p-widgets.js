// @ts-check
// "widget RN nào đã mount, render xong chưa, cao bao nhiêu" và "log này có chứa lần gửi feedback nào trước"

/* ------------------------------------------------------------------ widget RN */
//
// Hai nguồn, đo trên log production 5973339 (iOS, 9713 dòng):
//   - event `feature_miniapp_load` với `miniapp_type=widget_react_native`: app_id, feature_code, stage
//     (miniapp_load_start / miniapp_render_status / miniapp_js_render_status / first_view_on_layout),
//     duration, error_code. Tracker sinh từ KMP dùng chung nên Android cũng có — CHƯA XÁC MINH trên log
//     Android thật.
//   - dòng của container widget iOS, tag `[appId][featureCode][][IOSRNWidgetContainerViewModel@hash]` hoặc
//     `…[RNWidgetAppContainerView]`: 250 dòng. Mỗi `@hash` là một lần mount (8 hash, trong đó 4 là
//     `[null][null][null]` — bỏ). "onRenderedState done!" = render xong (16 dòng); "onContentSizeChanged
//     processed … nextSize: (-1x180)" = chiều cao; "Timeout waiting EVENT_ON_JS_LAYOUT" (6 dòng, gồm cả
//     container màn hình) = chờ layout JS quá hạn.
// Cố ý KHÔNG đọc "onContentSizeChanged dropped (invalid payload)" (46 dòng): sự kiện kích thước phát cho
// MỌI widget, widget không phải chủ thì bỏ — cùng một mili giây, 1 widget "received" và 2 widget "dropped".
// Đếm nó là báo lỗi oan cho widget đang đứng im.

const RE_WIDGET_TAG =
  /\[([a-z][\w.]*)\]\[(\w+)\]\[[^\]]*\]\[(IOSRNWidgetContainerViewModel|RNWidgetAppContainerView)(@[0-9a-f]+)?\]/;
const RE_WIDGET_HEIGHT = /onContentSizeChanged processed.*?nextSize: \(-?\d+(?:\.\d+)?x(\d+(?:\.\d+)?)\)/;
const WIDGET_TRACKER_TYPE = 'widget_react_native';

function widgetKey(appId, code) {
  return appId + '|' + code;
}

function buildWidgets(entries) {
  const byKey = new Map();
  const get = (appId, code, entry) => {
    const key = widgetKey(appId, code);
    let widget = byKey.get(key);
    if (!widget) {
      widget = { appId, code, instances: new Set(), renderDone: 0, heights: [], layoutTimeouts: [],
        stages: new Map(), errors: [], indices: [], firstTs: entry.ts, lastTs: entry.ts };
      byKey.set(key, widget);
    }
    widget.indices.push(entry.domIndex);
    if (entry.ts) {
      if (!widget.firstTs) widget.firstTs = entry.ts;
      widget.lastTs = entry.ts;
    }
    return widget;
  };

  entries.forEach((entry) => {
    const params = entry.eventParams;
    if (entry.event === 'feature_miniapp_load' && params && params.miniapp_type === WIDGET_TRACKER_TYPE) {
      const appId = homeParam(params, 'app_id');
      const code = homeParam(params, 'feature_code');
      if (!appId || !code) return;
      const widget = get(appId, code, entry);
      const stage = homeParam(params, 'stage') || '?';
      let item = widget.stages.get(stage);
      if (!item) {
        item = { stage, count: 0, durations: [] };
        widget.stages.set(stage, item);
      }
      item.count += 1;
      const duration = Number(homeParam(params, 'duration'));
      if (duration > 0) item.durations.push(duration);
      const code0 = homeParam(params, 'error_code');
      if (code0 && code0 !== '0') {
        widget.errors.push({ index: entry.domIndex, ts: entry.ts, stage, code: code0,
          message: homeParam(params, 'error_message') });
      }
      return;
    }
    const raw = entry.raw;
    if (!raw || raw.indexOf('Widget') < 0) return;
    const tag = RE_WIDGET_TAG.exec(raw);
    if (!tag || tag[1] === 'null') return;
    const widget = get(tag[1], tag[2], entry);
    if (tag[4]) widget.instances.add(tag[4]);
    if (raw.indexOf('onRenderedState done') >= 0) widget.renderDone += 1;
    if (raw.indexOf('Timeout waiting EVENT_ON_JS_LAYOUT') >= 0) widget.layoutTimeouts.push(entry.domIndex);
    const height = RE_WIDGET_HEIGHT.exec(raw);
    if (height) widget.heights.push(Number(height[1]));
  });

  return Array.from(byKey.values()).map((widget) => Object.assign(widget, {
    mounts: widget.instances.size,
    stageList: Array.from(widget.stages.values()),
  }));
}

/* ----------------------------------------------------- các lần gửi feedback */
//
// Chính thao tác gửi feedback để lại một dòng MiniAppErrorContext:
//   report error with params: {issueDesc=<chữ user gõ>, source=screenshot, …, extraData={"issueType":"feedback"},
//   questionId=ILL.00003, issueSuggestLabel=Ý tưởng cải thiện giao diện} baseParams: {…}
// Đo: log 5973289 có đúng 1 dòng (lần gửi của chính nó, là dòng cuối), log 5973339 có 2 — 10:04:37 (chính là
// feedback 5973289) và 10:48:25 (của nó). Tức log gửi sau chứa TRỌN log gửi trước; tester gửi lại sau khi
// làm theo hướng dẫn thì phần đầu log là chuyện đã được xem ở feedback kia.
// `issueDesc` (chữ user gõ) chỉ đọc cho prompt AI (04b) — người dùng tool yêu cầu 2026-10-14, vì thiếu nó thì AI
// không biết user kêu chuyện gì. Panel và ticket vẫn KHÔNG hiện nó (có thể là tên thật) — có phép thử.
// Đọc qua parseKeyValueMap chứ không regex `issueDesc=([^,]*)`: user gõ dấu phẩy là regex cắt cụt câu.

const FEEDBACK_SUBMIT_MARK = '"issueType":"feedback"';
const RE_SUBMIT_LABEL = /issueSuggestLabel=([^,}]+)/;

function buildFeedbackSubmits(entries) {
  const submits = [];
  entries.forEach((entry) => {
    const raw = entry.raw;
    if (!raw || raw.indexOf(FEEDBACK_SUBMIT_MARK) < 0 || raw.indexOf('report error with params') < 0) return;
    const label = RE_SUBMIT_LABEL.exec(raw);
    const head = extractJsonBlock(raw.slice(raw.indexOf('report error with params')));
    const params = head ? parseKeyValueMap(head.text) : null;
    const desc = params && typeof params.issueDesc === 'string' ? params.issueDesc.trim() : '';
    submits.push({ index: entry.domIndex, ts: entry.ts, label: label ? label[1].trim() : '', desc });
  });
  // Dòng gửi CUỐI là của chính feedback đang xem; những dòng trước nó là các lần gửi trước.
  return { all: submits, prior: submits.slice(0, -1) };
}
