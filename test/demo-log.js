// sinh một log GIẢ đủ lớn để chụp ảnh màn hình cho README
//
// Vì sao không chụp trên log thật: .gitignore cấm commit *.yml VÀ cấm cả *.png, cùng một lý do —
// log feedback thật chứa số điện thoại, token, mã giao dịch của người dùng thật, và ảnh chụp màn hình
// thì lộ nguyên văn những thứ đó. Mọi dòng dưới đây đều bịa; tên app, tên màn, mã lỗi không lấy từ đâu.
//
// Khác test/fixture.js ở chỗ: fixture cố ý tối thiểu và từng dòng đều ứng với một phép thử. File này
// ngược lại — cần DÀY và ĐA DẠNG để mọi tab trong ảnh chụp đều có gì để xem.
//
//   node test/demo-log.js /duong/dan/demo.html
// rồi mở trang đó (qua http, không phải file://) — extension/lens.js tự bung panel lên.

const fs = require('fs');
const path = require('path');

let clock = Date.UTC(2026, 8, 9, 2, 12, 0); // 09:12:00 GMT+7
const lines = [];

function stamp(ms) {
  const d = new Date(ms + 7 * 3600000);
  const p = (n, w) => String(n).padStart(w || 2, '0');
  return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + ' ' +
    p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) + ':' +
    p(d.getUTCMilliseconds(), 3) + ' GMT+07:00';
}

function line(level, body, advanceMs) {
  clock += advanceMs == null ? 40 : advanceMs;
  lines.push(stamp(clock) + ' ' + level.padEnd(7) + ' ' + body);
}

function tracker(event, params, advanceMs) {
  line('INFO', '[Module: MoMoTracker] event: ' + event + ' | params: {' + params + '}', advanceMs);
}

function grafana(verb, params, advanceMs) {
  line('INFO', '[Module: Grafana] @@ grafana >> ' + verb +
    ' >> generateParams >> parameter: TraceParameter(' + params + ')', advanceMs);
}

const SCREENS = ['ManHinhChinh', 'ManHinhChuyenTien', 'ManHinhViDemo', 'ManHinhHoaDon',
  'ManHinhQuaTang', 'ManHinhTaiKhoan', 'ManHinhLichSu'];
const BUTTONS = ['nut_chuyen_tien', 'nut_nap_the', 'nut_quet_ma', 'nut_hoa_don', 'nut_qua_tang',
  'nut_lich_su', 'nut_dong_y'];
const APIS = ['API_DANH_SACH_VI', 'API_CHUYEN_TIEN', 'API_HOA_DON', 'API_QUA_TANG', 'API_LICH_SU'];
const MODULES = ['ViDemo', 'ChuyenTienDemo', 'HoaDonDemo', 'QuaTangDemo', 'DongBoDemo', 'MangDemo'];

let traceSeq = 1000;
function nextId(prefix) {
  traceSeq += 7;
  return prefix + '-' + traceSeq.toString(36).toUpperCase();
}

function boot(sessionIndex) {
  // Ba mốc khởi động nổ sát nhau y như log thật — để ảnh chụp chứng minh luôn rằng một lần mở app
  // vẫn chỉ đếm thành MỘT phiên.
  line('INFO', '[Module: CoSoDuLieuDemo] MomoDatabase init OK in ' + (11 + sessionIndex) + 'ms', 900);
  line('INFO', '@@ appSync >> syncStartApp', 369);
  line('INFO', '[Module: CoSoDuLieuDemo] [PERF] SyncAppFeature, start', 382);
  line('INFO', '@@SdkProvider ::1. All 3 SDK providers registered');
  line('INFO', '@@DynamicConfig :: DynamicConfigManager initialized');
  // Mỗi lần mở app khai máy đúng một dòng như log thật (đơn vị MB); bộ nhớ trống vơi dần qua từng phiên.
  line('INFO', '[Module: DeviceInfo] Performance info: low-end || ram: 7573 || freeStorage: ' +
    (137564 - sessionIndex * 812) + ' || totalStorage: 230147 ');
  line('INFO', '@@DynamicConfig :: Fetching config for appId: vn.demo.nentang');
  line('INFO', '@@DynamicConfig :: Attempting to fetch https://cau-hinh.demo/v1/configs/vn.demo.nentang' +
    '?appVersionCode=51500&os=android&osVersion=28&devicePerformance=low-end from endpoint 1');
  line('INFO', '[Module: DeviceProfileManager] DeviceProfileManager >> devicePerformance v2 >> ' +
    'devicePerformance: low-end >> devicePerformanceV2: mid-end');
  line('INFO', '@@DynamicConfig :: responseBody: {"response_info":{"error_message":"Successfully retrieved ' +
    'configurations","error_code":200},"items":{"main_setting":{"keyName":"main_setting","masterConfigData":' +
    '{"owner":"DemoTeam"},"value":{"so_lan_thu_lai":3,"cho_toi_da_ms":8000,"bat_che_do_moi":true}}}}');
  line('INFO', '@@DynamicConfig :: Transformed config for vn.demo.nentang with 8 namespaced keys');
  line('INFO', '[Module: BaoLoiDemo] Persist SentryRemoteConfig key=sentry_remote_config raw=' +
    '{"enable":true,"handledRate":0.3,"unhandledRate":0.3,"anrRate":1.0,"enableANR":false,"ignoreList":[],' +
    '"tracesSampleRate":0.001,"enableAutoSessionTracking":true,"sessionTrackingIntervalMillis":30000}');
  line('INFO', '@@SentryKMP :: options tracesSampleRate=0.001 hasPersistedRemoteConfig=true');
  line('INFO', '@@SentryKMP :: iOS init done enabled=true tracesSampleRate=0.001 profilesSampleRate=0.0 ' +
    'performanceV2=true autoPerformance=true fileIOTracing=false userInteraction=false appHang=true');
  line('INFO', '@@ abTesting >> getABTestFlow :: getAndSaveRemoteAllConfigs...');
  [['MAN_CHINH_BO_CUC_MOI', 'bo_cuc_moi', 'bo_cuc.2', 'nhanh_moi'],
    ['O_TIM_GOI_Y', 'goi_y_tim_kiem', 'goi_y_tim_kiem.1', 'co_goi_y'],
    ['XAC_THUC_SINH_TRAC', '', '', 'DEFAULT_GROUP'],
    ['THANH_TOAN_MOT_CHAM', 'mot_cham', 'mot_cham.3', 'doi_chung']]
    .forEach(([ns, def, name, tag]) => {
      line('INFO', '@@ abTesting >> getABTestFlow :: namespace: ' + ns + ' - config: ABTestingExpTag(namespace=' +
        ns + ', exp_definition=' + def + ', exp_name=' + name + ', tag=' + tag +
        ', last_updated=1780000000000000) - defaultFlow: mac_dinh - cacheOnly: false');
      line('INFO', '@@ abTesting >> logTagConfig :: config: ABTestingExpTag(namespace=' + ns +
        ', exp_definition=' + def + ', exp_name=' + name + ', tag=' + tag + ', last_updated=1780000000000000)');
    });
  ['bang_loi_ngan_hang.json', 'he_thong_thiet_ke.json', 'phi_giao_dich.json', 'nhom_giao_dich.json',
    'anh_dem_san.json'].forEach((name) => {
    line('INFO', '[Module: KhoCauHinhDemo] @@ configs >> fetchConfig >> url: https://tinh-tai.demo/json/' + name);
  });
  ['tabbar_trangchu', 'tabbar_lichsu', 'tabbar_taikhoan'].forEach((key) => {
    line('INFO', '[Module: SYNC, FEATURE] reddotFlow getLocalized > webadmin config ' + key + ' ');
  });
  line('INFO', '[Module: CapNhatTinhNang] [AppFeatureUpdater.getFeatureConfigurations()] Config -> min:120, ' +
    'mustHave:[tabbar_trangchu,tabbar_lichsu,tabbar_taikhoan,chuyen_tien,quet_ma,hoa_don], useDefault:[true,false]');
  line('INFO', '[Module: DEFAULT] ApiSpamDetector: isEnabled: true - ApiSpamDetector: Config: enablePopup: true - ' +
    'blacklistAppIds: [vn.demo.nentang] - blackListApis: [] - Window: 5000ms - maxPoints: 100- apiWeights: 34 entries');
}

// Map header của request. Bịa hoàn toàn, nhưng tái tạo đúng những đặc tính đã gặp trên log thật:
// không parse được bằng JSON.parse (giá trị bị làm mờ để lại chuỗi trần không khoá), User-Agent kiểu
// Android, và IP đổi giữa chừng — để mục "Máy & môi trường" trong ảnh chụp có đủ thứ để xem.
function demoHeader(appId, version, ip, timezone) {
  return '--header: {"deviceid":"6a1f0d9c44b7e25839ac71d0f6b3e88c4d9021fa77bc3e5610a4d8f2b93c07e5",' +
    '"device-name":"Oppo CPH2083","device-ip":"' + ip + '","authorization":"---MoMo---",' +
    '"map_appId":"' + appId + '","map_miniAppVersion":"' + version + '","device_os":"ANDROID",' +
    '"device_performance":"low-end","app_version":"51500","app_code":"5.15.0","channel":"APP",' +
    '"lang":"vi","User-Agent":"momotransfer/5.15.0.51500 Dalvik/2.1.0 (Linux; U; Android 9; ' +
    'CPH2083 Build/PPR1.180610.011)","agent_id":"70000001","****","****",' +
    '"sessionKey":"---MoMo---","M-Timezone":"' + timezone + '","env":"production"}';
}

// Nạp bundle của miniapp: bản đầu tải trọn gói, hai bản sau vá dần lên — để mục MiniApp trong ảnh
// chụp có đường đi version thật chứ không chỉ một con số.
function bundleExec(appId, build, vaTu) {
  line('WARNING', '[Module: [MiniAppFlow]] [Module: BundleLoader] [BundleExecutorManager][e@14ffac7] ' +
    '[' + appId + '] execute version: {deploymentTarget=150, ' +
    'cdnUrl=https://miniapp.demo/mini-apps/' + appId + '/android/' + build + '_android.zip, url=, ' +
    'trackingFlag=device_start, downloadUrls=[https://miniapp.demo/a.zip, https://cdn2.demo/a.zip], ' +
    'debugHost=, jsBundlePath=/data/user/0/vn.demo/files/apps/' + appId + '/android/main.jsbundle, ' +
    'buildNumber=' + build + ', platform=android, bridgeMode=1, size=' + (1419017 + build * 37) + ', ' +
    'bundleSize=4096, appId=' + appId + ', checksum=22458c689f50ebbc84124572c0232568, ' +
    'signature=---MoMo---, installMode=1, isDebugRemote=false, permissions=[], isShowedPopup=false, ' +
    'devicePermissions=null' +
    (vaTu ? ', diffChange={url=https://demo/patch_' + vaTu + '_to_' + build + '.zip, ' +
      'signature=---MoMo---, fromBuildNumber=' + vaTu + ', toBuildNumber=' + build +
      ', size=' + (344980 + build * 11) + '}' : '') + '}');
}

// Lỗi do chính miniapp báo về. Dòng thật kết thúc ngay ở "errorStack=" (map thứ hai không đóng) và
// ghi ở mức WARNING — giữ nguyên hai đặc tính đó.
function miniAppError(appId, version, code, message) {
  line('WARNING', '[Module: [MiniAppFlow]] [Module: MiniAppErrorContext] [' + appId + '][b@d15d18f] ' +
    'report error with params: {source=background, miniAppId=' + appId + ', featureCode=demo_mini, ' +
    'screenId=ManHinhDemo, miniAppVersion=' + version + '}  baseParams: {requestId=1789119131841, ' +
    'issueDesc=' + code + ' - M01 - ' + message + ', timestamp=1789119131842, errorMiniAppId=' + appId +
    ', errorMiniAppVersion=' + version + ', errorFeatureCode=demo_mini, errorCode=' + code +
    ', errorMessage=' + message + ', errorStack=');
  // Sổ sách của chính lớp đó, không phải lỗi — trên log thật 5/7 dòng là loại này.
  line('WARNING', '[Module: [MiniAppFlow]] [Module: MiniAppErrorContext] [DefaultMiniAppErrorContext]' +
    '[b@c73c9bc] Remove error context 95c3f166-4e63-4544-9999-fd68dc111967 true');
}

function apiCall(api, screen, ok, ms) {
  const traceId = nextId('TRACE');
  const cmdId = nextId('CMD');
  const url = 'https://api.demo/' + api.toLowerCase().replace(/_/g, '/');
  // Đổi miniapp và đổi IP giữa chừng để mục Máy & môi trường có danh sách chứ không chỉ một giá trị.
  const appId = traceSeq % 3 === 0 ? 'vn.demo.quy_dau_tu' : 'vn.demo.nentang';
  // map_miniAppVersion trong header và buildNumber trong dòng nạp bundle là CÙNG một cách đánh số —
  // đo trên log thật (autoId=5956827): app duy nhất có cả hai khai header 3449, bundle 3449/3494.
  // Log demo từng bịa hai dãy số rời nhau (694 cạnh 3420) nên đọc ra như tool tính sai.
  const version = traceSeq % 3 === 0 ? '3449' : (traceSeq % 7 === 0 ? '1902' : '1901');
  const ip = traceSeq % 11 === 0 ? '10.20.30.40' : '42.118.185.199';
  // Múi giờ đổi MỘT LẦN giữa chừng (không xen kẽ như IP): đó là hình dạng thật của việc người dùng
  // bay sang múi giờ khác hoặc máy đồng bộ lại giờ.
  // traceSeq bắt đầu từ 1000 và cộng 7 mỗi lần, nên mốc phải là 1500 chứ không phải một số nhỏ —
  // để 12 thì mọi dòng đều rơi vào vế sau và log demo không còn chỗ nào đổi múi giờ.
  const timezone = traceSeq > 1500 ? 'Asia/Bangkok' : 'Asia/Ho_Chi_Minh';
  tracker('ops_request_be', 'api=' + api + ', api_path=' + api.toLowerCase() + ', trace_id=' + traceId +
    ', screen_name=' + screen + ', miniapp_track_timestamp=' + (clock + 3));
  line('INFO', '[Module: HTTP] [Method: POST] [URL: ' + url + '] [RequestPayload: --encrypted: false --body: ' +
    '{"cmdId":"' + cmdId + '","user":"nguoi-dung-demo","so_tien":' + (10000 + (traceSeq % 90) * 1000) + '} ' +
    demoHeader(appId, version, ip, timezone) + ']');
  grafana('startTrace', 'flow=http_request_v2, step=' + api.toLowerCase() + '_start, appId=vn.demo.nentang, ' +
    'errorCode=null, errorMessage=null', ms);
  if (ok) {
    // Thỉnh thoảng trả về JSON in nhiều dòng: trang admin render mỗi dòng vật lý thành một logRow
    // riêng, tức khối JSON bị tách ra và dòng mở khối không bao giờ đóng trong chính nó. Gặp thật
    // trên log production, nên ảnh chụp và bản thử tay phải có ít nhất một khối như vậy.
    if (traceSeq % 13 === 0) {
      line('INFO', '[Module: HTTP] [Method: POST] [URL: ' + url + '] [ResponsePayload: --encrypted: false ' +
        '--status: 200 --body: {');
      lines.push('"cmdId": "' + cmdId + '",');
      lines.push('"errorCode": 0,');
      lines.push('"lstCountry": [');
      lines.push('{');
      lines.push('"countryName": "Việt Nam",');
      lines.push('"flagUrl": "https://static.demo/img_flag_vn.png",');
      lines.push('"timezone": [');
      lines.push('"Asia/Ho_Chi_Minh",');
      lines.push('"Asia/SaiGon"');
      lines.push('],');
      lines.push('"regionCode": "VN"');
      lines.push('}');
      lines.push('],');
      lines.push('"message": "Thành công"');
      lines.push('}]');
    } else {
      line('INFO', '[Module: HTTP] [Method: POST] [URL: ' + url + '] [ResponsePayload: --encrypted: false ' +
        '--status: 200 --body: {"cmdId":"' + cmdId + '","errorCode":0,"result":true,"message":"Thành công"}]');
    }
    tracker('ops_receive_be', 'api=' + api + ', trace_id=' + traceId + ', status=success, error_code=0, duration=' +
      ms + '.0, screen_name=' + screen);
    grafana('traceSuccess', 'flow=http_request_v2, step=' + api.toLowerCase() + '_success, appId=vn.demo.nentang, ' +
      'errorCode=null, errorMessage=null');
    return;
  }
  line('INFO', '[Module: HTTP] [Method: POST] [URL: ' + url + '] [ResponsePayload: --encrypted: false ' +
    '--status: 500 --body: {"cmdId":"' + cmdId + '","errorCode":-2001,"message":"Hệ thống bận, thử lại sau"}]');
  tracker('ops_receive_be', 'api=' + api + ', trace_id=' + traceId + ', status=fail, error_code=-2001, duration=' +
    ms + '.0, screen_name=' + screen);
  grafana('traceFail', 'flow=http_request_v2, step=' + api.toLowerCase() + '_fail, appId=vn.demo.nentang, ' +
    'errorCode=500.0, errorMessage=500 - Hệ thống bận, thử lại sau');
  line('ERROR', '[Module: ' + MODULES[traceSeq % MODULES.length] + '] gọi ' + api + ' thất bại sau ' + ms +
    'ms, mã -2001');
}

// Mỗi lần browse bắt đầu từ Home: event roothome_* mang home_version, và một call /v1/home — để mục
// Home trên tab Tổng quan có gì để xem. Hình dạng giống log thật, giá trị bịa.
function homeVisit() {
  const keyLoad = String(clock);
  const root = 'service_name=root_home, screen_name=home, appId=vn.demo.home, key_load=' + keyLoad +
    ', home_version=redesign26';
  tracker('roothome_screen_displayed', root + ', type=open_app, duration=' + (300 + (traceSeq * 53) % 700));
  ['top', 'favorite', 'recommended'].forEach((block) => tracker('roothome_block_viewed', root + ', block=' + block));
  line('WARNING', '[Module: HTTP] [Method: POST] [URL: https://m.demo.vn/cornerstone-portal-api/v1/home] ' +
    '[RequestPayload: --encrypted: false --body: {"ref_id":"HomeScreen","api_version":"v2","version":"0.1.9-demo"}]');
}

// Widget cornerstone trên Home: tracker widget_react_native + dòng container iOS, cho mục Widget RN.
function homeWidget() {
  const wt = (stage, rest) => tracker('feature_miniapp_load', 'app_id=vn.demo.goc_home, feature_code=goc_widget, ' +
    'miniapp_type=widget_react_native, stage=' + stage + (rest ? ', ' + rest : ''));
  const tag = '[Module: [MiniAppFlow]] [Module: RNAppContainerView] [vn.demo.goc_home][goc_widget][]';
  wt('miniapp_load_start', 'type=device_start');
  line('WARNING', tag + '[IOSRNWidgetContainerViewModel@' + (0x351944f0 + traceSeq).toString(16) + '] loadMiniApp start');
  wt('miniapp_js_render_status', 'duration=' + (120 + (traceSeq * 71) % 400) + ', error_code=0');
  line('WARNING', '[Module: [MiniAppFlow]] [Module: RNAppContainerView] [BaseContainerView][vn.demo.goc_home]' +
    '[goc_widget][][RNWidgetAppContainerView] onRenderedState done!');
  line('WARNING', '[Module: [MiniAppFlow]] [Module: RNAppContainerView] [BaseContainerView][vn.demo.goc_home]' +
    '[goc_widget][][RNWidgetAppContainerView] [Widget] onContentSizeChanged processed, hostId: vn.demo.goc_home$1, ' +
    'widgetId: nil, currentSize: (345x0), nextSize: (-1x' + (300 + traceSeq % 80) + ')');
  if (traceSeq % 2) {
    line('WARNING', tag + '[IOSRNWidgetContainerViewModel@' + (0x351944f0 + traceSeq).toString(16) +
      '] Timeout waiting EVENT_ON_JS_LAYOUT -> Trigger clear splash screen blur...', 2000);
  }
}

// Dòng mà chính thao tác gửi feedback để lại (MiniAppErrorContext). Log thật mang TRỌN log của lần gửi
// trước — demo có một lần gửi giữa log và một lần ở cuối.
function feedbackSubmit() {
  line('WARNING', '[Module: [MiniAppFlow]] [Module: MiniAppErrorContext] [vn.demo.nentang][DefaultMiniAppErrorContext@1] ' +
    'report error with params: {issueDesc=demo, source=screenshot, miniAppId=vn.demo.nentang, screenId=Home, ' +
    'featureCode=tabbar_home, miniAppVersion=0, extraData={"issueType":"feedback"}, questionId=DEMO.1, ' +
    'issueSuggestLabel=Màn hình trống}  baseParams: {requestId=1, errorCode=, reportId=}', 300);
}

function browse(count) {
  homeVisit();
  homeWidget();
  for (let i = 0; i < count; i += 1) {
    const screen = SCREENS[(traceSeq + i) % SCREENS.length];
    const prev = SCREENS[(traceSeq + i + 6) % SCREENS.length];
    tracker('auto_screen_navigated', 'app_id=vn.demo.nentang, screen_name=' + screen +
      ', pre_screen_name=' + prev + ', action=push', 120);
    tracker('auto_screen_displayed', 'screen_name=' + screen + ', state=load, duration=' +
      (280 + ((traceSeq * 37 + i * 91) % 3400)) + ', component_name=Screen');
    tracker('component_impressed', 'screen_name=' + screen + ', component_id=the_' + (i % 5) +
      ', component_name=The gioi thieu ' + (i % 5));
    tracker('service_button_clicked', 'service_name=dich_vu_demo, screen_name=' + screen +
      ', button_name=' + BUTTONS[(traceSeq + i) % BUTTONS.length] + ', duration=' + (200 + (i % 9) * 55));
    if (i % 3 === 0) {
      apiCall(APIS[(traceSeq + i) % APIS.length], screen, i % 9 !== 0, 90 + ((traceSeq + i * 13) % 900));
    }
    if (i % 7 === 3) {
      line('WARNING', '[Module: ' + MODULES[(i + 2) % MODULES.length] + '] danh sách trả về rỗng, dùng bản đệm');
    }
    if (i % 11 === 5) {
      tracker('auto_popup_displayed', 'app_id=vn.demo.nentang, screen_name=' + screen +
        ', action=open, title=Không kết nối được, thử lại nhé');
    }
    if (i % 13 === 9) {
      line('ERROR', '[Module: Grafana] @@ grafana >> DefaultRequestQueue >> handleError >> error: kotlin.Exception');
    }
    if (i % 17 === 4) {
      line('ERROR', '[Module: ' + MODULES[(i + 1) % MODULES.length] + '] không tải được mục ' +
        (40 + i) + ' từ kho dữ liệu');
    }
    if (i % 23 === 12) {
      tracker('feature_miniapp_load', 'app_id=vn.demo.quatang, miniapp_type=miniapp_rn, feature_code=qua_tang, ' +
        'stage=scr_fail_loading_miniapp');
    }
    if (i % 29 === 17) line('INFO', '[Module: NhanRoiDemo] không có gì xảy ra', 4200);
  }
}

function build() {
  lines.length = 0;
  clock = Date.UTC(2026, 8, 9, 2, 12, 0);
  boot(1);
  browse(96);
  line('INFO', '[Module: NhanRoiDemo] app vào nền, chờ người dùng quay lại', 7600);
  boot(2);
  bundleExec('vn.demo.quy_dau_tu', 3420, 0);
  browse(30);
  bundleExec('vn.demo.quy_dau_tu', 3449, 3420);
  browse(44);
  bundleExec('vn.demo.quy_dau_tu', 3494, 3449);
  // nentang cũng vá một lần, để số trong header (1901/1902) khớp với bản build của chính nó.
  bundleExec('vn.demo.nentang', 1901, 0);
  bundleExec('vn.demo.nentang', 1902, 1901);
  // Vài miniapp khác chỉ nạp một bản: mục MiniApp phải đủ dài để có ô tìm nhanh (ngưỡng 6 hàng).
  bundleExec('vn.demo.rap_phim', 4042, 0);
  miniAppError('vn.demo.rap_phim', 4042, 223, "Cannot read property 'status' of undefined");
  bundleExec('vn.demo.ngan_hang', 10773, 0);
  bundleExec('vn.demo.ngan_hang', 10808, 10773);
  miniAppError('vn.demo.rap_phim', 4042, 223, "Cannot read property 'status' of undefined");
  // Cấu hình đổi giữa chừng phiên — đúng thứ mà tab Cấu hình đánh dấu "2 giá trị khác nhau".
  line('INFO', '[Module: BaoLoiDemo] Persist SentryRemoteConfig key=sentry_remote_config raw=' +
    '{"enable":true,"handledRate":1.0,"unhandledRate":1.0,"anrRate":1.0,"enableANR":true,"ignoreList":[],' +
    '"tracesSampleRate":0.05,"enableAutoSessionTracking":true,"sessionTrackingIntervalMillis":15000}');
  browse(38);
  // Một lần mở app nữa vào SÁNG HÔM SAU: log feedback thật có thể trải nhiều ngày (một log production
  // đi 12 ngày, 11 lần mở app), và đó là lúc panel phải in ngày lên mọi mốc, chia ngày trên minimap,
  // chèn hàng đầu ngày ở Diễn biến. Demo một ngày thì không chụp được mấy thứ đó.
  feedbackSubmit();
  line('INFO', '[Module: NhanRoiDemo] người dùng tắt app, mai mở lại', 22 * 3600000 + 1234567);
  boot(3);
  // Phiên gửi feedback bị "chết theo host" y như log thật: hai host không bao giờ trả lời, host khác vẫn
  // trả lời (api.demo trong browse()), config phải qua endpoint dự phòng — để khối kết luận có ✗ để chụp.
  line('INFO', '@@DynamicConfig :: All attempts failed for endpoint 1: Failed to fetch config: ' +
    'io.ktor.client.plugins.HttpRequestTimeoutException', 3000);
  line('INFO', '@@DynamicConfig :: Attempting to fetch https://cau-hinh-du-phong.demo/v1/configs/vn.demo.nentang' +
    '?appVersionCode=51500&os=android&osVersion=28&devicePerformance=low-end from endpoint 2');
  line('INFO', '@@DynamicConfig :: Successfully fetched from endpoint 2', 400);
  line('WARNING', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/cornerstone-portal-api/v1/home] ' +
    '[RequestPayload: --encrypted: false --body: {"appCode":"5.15.0"} --header: {"device_os":"ANDROID"}]');
  line('WARNING', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get] ' +
    '[RequestPayload: --encrypted: false --body: {"appCode":"5.15.0"} --header: {"device_os":"ANDROID"}]', 2000);
  browse(10);
  // User chụp màn gửi feedback khi hai request trên còn treo — đúng hình dạng log thật (chụp 09:32:32, các
  // request timeout lúc 09:32:43).
  tracker('feature_app_platform', 'action=user_screenshot, app_id=vn.demo.nentang, feature_code=tabbar_home, screen_name=Home', 300);
  line('ERROR', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/cornerstone-portal-api/v1/home] ' +
    '[ResponsePayload: --error: Request timeout has expired [url=https://m.chet.demo/cornerstone-portal-api/v1/home, ' +
    'request_timeout=20000 ms]]', 12000);
  line('ERROR', '[Method: CORNERSTONE] get cornerstone server failed === java.lang.Throwable: ' +
    'io.ktor.client.plugins.HttpRequestTimeoutException');
  line('ERROR', '[Module: HTTP] [Method: POST] [URL: https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get] ' +
    '[ResponsePayload: --error: Request timeout has expired [url=https://m.chet.demo/hydra-noti-xbanner-app/v1/xbanner/get, ' +
    'request_timeout=20000 ms]]', 2000);
  line('ERROR', '[Module: NotificationRepository] Request timeout has expired ' +
    '[url=https://m.chet.demo/hydra/v3/user/noti, request_timeout=20000 ms]', 500);
  browse(14);
  feedbackSubmit();
  return lines.slice();
}

function writePage(target) {
  const esc = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rows = build().map((text) => '<div class="logRow_demo">' + esc(text) + '</div>').join('\n');
  const html = '<!doctype html><meta charset="utf-8"><title>Log demo (dữ liệu bịa)</title>' +
    '<style>body{margin:0;background:#0f0f12;color:#d9d9e3;font:12px ui-monospace,Menlo,monospace}' +
    '#log{height:100vh;overflow:auto;padding:10px}' +
    '.logRow_demo{padding:2px 6px;border-bottom:1px solid #1c1c22;white-space:pre-wrap;word-break:break-all}' +
    '</style><div id="log">' + rows + '</div><script src="lens.js"><\/script>';
  fs.writeFileSync(target, html);
  return { file: target, lines: lines.length };
}

module.exports = { build, writePage };

if (require.main === module) {
  const target = process.argv[2] || path.join(__dirname, '..', 'demo.html');
  const result = writePage(target);
  process.stdout.write(result.file + ' — ' + result.lines + ' dòng log bịa\n');
}
