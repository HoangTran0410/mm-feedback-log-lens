// @ts-check
// dựng một khối markdown ~25 dòng để dán thẳng vào ticket
//
// Bước trống nhất trong quy trình của dev: đọc log xong vẫn phải gõ tay lại vào ticket. "Copy dòng đang
// hiện" cho ra vài nghìn dòng thô — không ai dán được, mà lại kèm nguyên số điện thoại và token trong
// payload.
//
// LUẬT CỦA KHỐI NÀY: chỉ liệt kê SỰ KIỆN CÓ GIỜ, tuyệt đối không có câu "nguyên nhân là X". Xếp hạng
// nguyên nhân là suy đoán, mà cái này sẽ nằm lại trong ticket cho người khác đọc như sự thật.
// Và chỉ lấy những trường ĐÃ HIỆN trên panel — không nhét payload thô vào.

const SUMMARY_MAX_GROUPS = 5;
const SUMMARY_MAX_CALLS = 5;
const SUMMARY_MAX_STEPS = 8;

function summaryLine(label, value) {
  return value ? '- **' + label + ':** ' + value + '\n' : '';
}

function summaryEnvironment(data) {
  const env = data.environment;
  const context = data.feedback || {};
  let out = '';
  // env.osLabel chứ không ghép cứng chữ "iOS" ở đây: log Android sẽ ra "iOS 9".
  // Mã model đi kèm tên máy: tên thương mại thì không tra ngược được, còn mã model search ra đúng mẫu.
  out += summaryLine('Thiết bị', [env.device + (env.deviceModel ? ' (' + env.deviceModel + ')' : ''),
    env.osLabel, envPerfLabel(env, env.performance),
    env.ram ? 'RAM ' + envGb(env.ram) + ' GB' : '',
    env.storageTotal ? 'trống ' + envGb(env.storageFree) + '/' + envGb(env.storageTotal) + ' GB' : '',
  ].filter(Boolean).join(' · '));
  // Log phủ nhiều ngày thì người dùng có thể đã nâng cấp app giữa chừng. Bản cũ ghi bản HAY GẶP NHẤT
  // rồi dán luôn App Info của feedback vào sau, ra "5.13.1 · build 51310 · 5.15.0 - 51500" — hai bản
  // khác nhau nằm cạnh nhau mà không một chữ nào nói ra đó là hai bản.
  const appLine = env.appVersions.length > 1
    ? env.appVersions.length + ' bản trong log: ' + env.appVersions.map((item) => item.value).join(' / ')
    : [env.appVersion, env.appBuild ? 'build ' + env.appBuild : ''].filter(Boolean).join(' · ');
  out += summaryLine('Bản app', [appLine, env.flavor ? 'build ' + env.flavor : '',
    context['App Info'] ? 'lúc gửi: ' + context['App Info'] : ''].filter(Boolean).join(' · '));
  // Version miniapp là thứ quyết định "chạy đoạn code nào" — thiếu nó thì ticket không tái hiện được.
  out += summaryLine('MiniApp', env.miniApps
    .map((app) => app.appId + ' ' + app.versions.map((item) => item.value).join('/')).join(' · '));
  // Những trường đáng lẽ không đổi mà lại đổi: đây là thứ người đọc ticket cần biết TRƯỚC khi tin mấy
  // con số phía trên, vì chúng đang cộng của cả hai bên.
  out += summaryLine('Đổi giữa chừng', env.changed
    .map((field) => field.label + ' (' + field.values.length + ')').join(' · '));
  // Miniapp nhảy bản giữa log là thứ phải nằm trong ticket: "lỗi ở bản nào" là câu hỏi đầu tiên của
  // team miniapp, mà header chỉ khai được bản cuối.
  out += summaryLine('MiniApp đổi bản giữa log', env.miniApps
    .filter(miniAppChangedBuild)
    .map((app) => app.appId + ' ' + miniAppBuildPath(app))
    .join(' · '));
  // Màn Home quyết định block nào có mặt — thiếu dòng này thì câu "sao Home không hiện X" đi lạc.
  const home = data.home;
  if (home && home.available) {
    out += summaryLine('Home', [home.versions.map((item) => homeVersionLabel(item.value)).join(' → '),
      home.api.calls ? home.api.calls + ' call cornerstone /v1/home' + (home.api.failed ? ' (' + home.api.failed + ' lỗi)' : '') : '',
      home.dtmm.length ? 'widget DTMM: ' + home.dtmm.map((item) => item.value).join(', ') : '',
    ].filter(Boolean).join(' · '));
  }
  out += summaryLine('Mạng', context.Network);
  out += summaryLine('Màn / tính năng', [context.Feature, context.ScreenID, context.MiniApp]
    .filter(Boolean).join(' · '));
  out += summaryLine('Vào từ', context['Entry Point']);
  out += summaryLine('Gửi lúc', context.submittedAt || formatClock(data.lastTs));
  return out;
}

// Những gì log KHÔNG trả lời được cũng phải nằm trong ticket: người đọc sau sẽ biết vì sao không có
// phần đó, thay vì tưởng là "đã kiểm, không có vấn đề".
function summaryBlindSpots(data) {
  const notes = [];
  // LUÔN nhắc, chỉ đổi câu chữ. Trước đây chỗ bật "bỏ khối lặp" thì câu này biến mất — người đọc ticket
  // không còn một dấu hiệu nào rằng file gốc bị nối đôi.
  if (data.duplicate) {
    notes.push(lensState.filter.skipDuplicate
      ? 'file gốc có ' + data.duplicate.length + ' dòng lặp lại nguyên xi; các con số trên đã trừ chúng ra'
      : 'log có ' + data.duplicate.length + ' dòng lặp lại nguyên xi — các con số trên đang tính cả hai lần');
  }
  if (!data.traceIssues.available) {
    notes.push('không có dòng Grafana trace (máy gửi không bật Debug Tool) nên không có nguồn lỗi này');
  }
  if (!data.journey.steps.length) {
    notes.push('không có event MoMoTracker nên không dựng được thao tác của user');
  }
  if (data.outOfOrder) {
    notes.push(data.outOfOrder + ' dòng có timestamp lùi về trước — thứ tự dòng không phải thứ tự thời gian');
  }
  if (data.httpStats && !data.httpStats.noResMeaningful) {
    notes.push('bản app này không ghi ResponsePayload cho call thành công nên "thiếu response" không đếm được');
  }
  if (data.hasOrphanTail) {
    notes.push('đoạn đầu log nằm trước lần khởi động đầu tiên thấy được — không biết phiên đó bắt đầu ' +
      'lúc nào và đã chạy bao lâu trước đó');
  }
  const spanMs = data.lastTs - data.firstTs;
  if (spanMs > 0) {
    notes.push('log chỉ phủ ' + formatDuration(spanMs) + ' (' + formatClock(data.firstTs) + ' → ' +
      formatClock(data.lastTs) + '), thao tác trước đó không nằm trong file');
  }
  return notes;
}

// Ticket mô tả CẢ LOG chứ không mô tả lát cắt người đọc đang mở — nhưng "bỏ khối lặp" không phải một
// lát cắt, nó là sửa dữ liệu về đúng. Nên đây là ngoại lệ duy nhất được lọc.
function summaryData(data) {
  if (!data.duplicate || !lensState.filter.skipDuplicate) return data;
  const entries = data.entries.filter((entry) => !entry.isDuplicate);
  return Object.assign({}, data, deriveStats(entries, data.gaps, data.httpStats), { entries });
}

function buildTicketSummary(fullData) {
  const data = summaryData(fullData);
  const context = data.feedback || {};
  const groups = data.groups
    .filter((group) => group.level === 'ERROR' && !isGroupMuted(group) && !group.noiseLabel)
    .slice(0, SUMMARY_MAX_GROUPS);
  const calls = data.badHttpCalls.slice(0, SUMMARY_MAX_CALLS);
  const steps = data.journey.steps.slice(-SUMMARY_MAX_STEPS);
  const abTags = data.configs.bySource.ab || [];

  let out = '## Feedback' + (context.AgentID ? ' · ' + context.AgentID : '') + '\n\n';
  // Log nhiều ngày thì đây là dòng ĐẦU: mọi con số bên dưới cộng qua từng ấy ngày và từng ấy lần mở
  // app, người đọc phải biết điều đó trước khi tin chúng — cùng lý do với dòng "Đổi giữa chừng".
  if (data.multiDay) {
    out += summaryLine('Log trải ' + data.dayCount + ' ngày (' + formatDate(data.firstTs).slice(0, 5) +
      ' → ' + formatDate(data.lastTs) + ')', data.sessionCount + ' lần mở app');
  }
  out += summaryEnvironment(data);
  out += '\n';

  // Kết luận của các phép kiểm (02n): chỉ dòng ✗ và ? — dòng ✓ là để dev loại trừ trên panel, không phải
  // để ghi vào ticket. Câu chữ vẫn là quan sát, cùng luật với cả khối này.
  const verdicts = (fullData.checks ? fullData.checks.results : []).filter((result) => result.status !== 'ok');
  if (verdicts.length) {
    out += '### Kết luận\n';
    verdicts.forEach((result) => {
      out += '- ' + (result.status === 'fail' ? '✗' : '?') + ' ' + result.text +
        // Dòng phụ (tên API timeout, request đang treo) đi cùng: ticket là chỗ tên API cần nhất.
        (result.detail ? ' _(' + result.detail + ')_' : '') + '\n';
    });
    out += '\n';
  }

  if (groups.length) {
    out += '### ' + groups.length + ' nhóm lỗi nổi bật\n';
    groups.forEach((group) => {
      out += '- `' + (group.module || 'no module') + '` ×' + group.indices.length + ' — ' +
        group.sample.replace(/\s+/g, ' ').slice(0, 120) + ' _(' + formatClock(group.firstTs) + ')_\n';
    });
    out += '\n';
  }

  // Lỗi miniapp tự báo về đứng TRƯỚC mọi nguồn lỗi khác trong ticket: nó là chỗ duy nhất nói thẳng
  // "lỗi gì" bằng câu người đọc được, kèm mã và version của chính miniapp đó.
  if (data.miniAppErrors.rows.length) {
    out += '### Lỗi miniapp báo về\n';
    data.miniAppErrors.rows.slice(0, SUMMARY_MAX_GROUPS).forEach((row) => {
      out += '- `' + (row.appId || 'miniapp') + (row.version ? ' ' + row.version : '') + '`' +
        (row.code ? ' code ' + row.code : '') + ' ×' + row.count + ' — ' +
        row.message.replace(/\s+/g, ' ').slice(0, 120) + ' _(' + formatClock(row.firstTs) + ')_\n';
    });
    out += '\n';
  }

  if (data.traceIssues.fails.length) {
    out += '### Lỗi từ Grafana trace\n';
    data.traceIssues.fails.slice(0, SUMMARY_MAX_GROUPS).forEach((row) => {
      out += '- ×' + row.indices.length + ' — ' + row.key.replace(/\s+/g, ' ').slice(0, 120) + '\n';
    });
    out += '\n';
  }

  if (calls.length) {
    out += '### Call HTTP bất thường (' + data.badHttpCalls.length + '/' + data.httpCalls.length + ')\n';
    calls.forEach((call) => {
      const status = call.resIndex === null ? 'không có response'
        : (call.errorCode != null && call.errorCode !== 0 ? 'errorCode ' + call.errorCode : call.status);
      out += '- `' + call.method + ' ' + call.path + '` → ' + status +
        (call.duration != null ? ' · ' + formatDuration(call.duration) : '') + '\n';
    });
    out += '\n';
  }

  if (steps.length) {
    out += '### ' + steps.length + ' bước cuối trước lúc gửi\n';
    steps.forEach((step) => {
      out += '- `' + formatClock(step.ts) + '` ' + step.label +
        (step.count > 1 ? ' ×' + step.count : '') + (step.detail ? ' — ' + step.detail : '') + '\n';
    });
    out += '\n';
  }

  if (abTags.length) {
    out += '### Nhánh A/B đang bật\n';
    abTags.forEach((item) => {
      out += '- `' + item.key + '` = ' + item.latest.value + '\n';
    });
    out += '\n';
  }

  const blind = summaryBlindSpots(fullData);
  if (blind.length) {
    out += '### Log này không trả lời được\n';
    blind.forEach((note) => {
      out += '- ' + note + '\n';
    });
    out += '\n';
  }

  out += '_Trích bằng Feedback Log Lens từ ' + data.entries.length + ' dòng log. ' +
    'Đây là danh sách sự kiện có giờ, không phải kết luận nguyên nhân._\n';
  return out;
}
