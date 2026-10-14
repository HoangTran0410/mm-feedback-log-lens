# CLAUDE.md — tài liệu cho agent sửa repo này

Đọc file này trước khi sửa. `README.md` là tài liệu cho **người dùng tool**; file này là bản chỉ mục cho
agent: nguyên tắc, luật bất biến, cách build, và **mục nào của code thì đọc ghi chú nào trước**. Phần đo
đạc chi tiết (từng con số, từng kết luận đã sai rồi sửa) nằm ở `docs/notes/*.md` — đọc đúng file của
module đang sửa, không cần đọc hết.

Nguyên tắc bao trùm: **mọi khẳng định về lúc chạy phải có bằng chứng lúc chạy.** Đọc code tĩnh trả lời
được "đoạn này làm gì", không trả lời được "nó chạy khi nào, mấy lần, theo thứ tự nào". Với những câu
sau, hoặc đo rồi mới viết, hoặc dán nhãn **CHƯA XÁC MINH** ngay tại chỗ. Commit message chỉ chứa thứ
đã verify — giả thuyết để trong hội thoại, message sai nằm lại vĩnh viễn.

---

## Sửa chỗ nào → đọc ghi chú nào

| Đang sửa | Đọc trước | Vì sao |
|---|---|---|
| phiên app, khoảng lặng, mốc giờ, ngày, thước ngày trên minimap | `docs/notes/phien-va-thoi-gian.md` | một lần mở app là một CHÙM mốc; đuôi phiên trước; `windowTs`; log nhiều ngày |
| call HTTP, request/response, timeout, `ops_receive_be` | `docs/notes/http.md` | ghép theo thứ tự dòng + lùi 1 dòng; có bản app không ghi response thành công |
| bộ lọc, cửa sổ thời gian, permalink, `hide()` của tab | `docs/notes/loc-va-permalink.md` | preset phải nhớ riêng; link chở cả thứ đang thấy; lọc trước rồi mới đổi tab |
| khối "Kết luận", phép kiểm mới (`02n`) | `docs/notes/ket-luan.md` | chỉ quan sát, không nguyên nhân; thêm phép kiểm chỉ khi đã tìm ra bug thật bằng đường đó |
| máy, hệ điều hành, bản app, `ENV_WATCHED_FIELDS` | `docs/notes/may-va-moi-truong.md` | ba nguồn điền chỗ trống, không cộng dồn; danh sách trắng; tên máy trùng mã model |
| miniapp: lỗi tự báo, version, bản build | `docs/notes/miniapp.md` | `MiniAppErrorContext` ghi ba loại dòng; đường đi bản build từ `diffChange` |
| mục Home: `home_version`, key_load, call cornerstone `/v1/home`, widget DTMM | `docs/notes/home.md` | `redesign26` = LiteHome, không có DTMM; `/v1/home` là call cornerstone, `version` trong body là hằng số của app |
| widget RN, lần gửi feedback trước, truy vết feature | `docs/notes/widget-va-truy-vet.md` | bỏ dòng "dropped (invalid payload)"; dòng gửi cuối là của chính feedback; "timeout" trơn là báo oan |
| parse dòng log: JSON nhiều dòng, mã lỗi, log nối đôi, tên bước | `docs/notes/doc-log.md` | không nhập gì vào `entry.raw`; chỉ dòng có giờ mới bỏ phiếu "nối đôi" |
| khối ticket | `docs/notes/ticket.md` | chỉ sự kiện có giờ, không payload thô; macOS chặn dán vào Terminal — không phải lỗi tool |
| CSS, mục đóng/mở, tooltip, minimap, mũi tên, xuyên thấu, tấm trượt | `docs/notes/giao-dien.md` | một accent; `data-tip` không `title`; sticky đo bằng số; badge ngoài khoá nhớ |
| build, tsc, test, minify, ảnh chụp README | `docs/notes/build.md` | không commit log thật; bản rút gọn phải thử tay; README không mang con số |
| selector DOM, SPA watcher, hai bản cùng chạy, Escape | `docs/notes/trang-admin.md` | `data-fll-owner` có hạng; script chỉ chạy một lần lúc tải tài liệu |
| cửa cho AI agent: lệnh, giao thức `fll:ask`, bản hướng dẫn | `docs/notes/ai-agent.md` | đi qua thuộc tính trên thẻ html, không qua `window`; đọc cả log; chỉ `show` đụng giao diện |
| lọc 10k dòng, kéo panel, khởi động | `docs/notes/hieu-nang.md` | đánh dấu theo phía ÍT hơn; không đụng thuộc tính kế thừa trên `<body>` khi kéo |

Thiết kế: `docs/superpowers/specs/`; kế hoạch thực thi: `docs/superpowers/plans/`.

---

## Luật bất biến (phá là hỏng thật)

Mỗi luật một dòng; lý do và số đo nằm trong ghi chú tương ứng.

- **Đổi gì người dùng THẤY được thì thêm một dòng vào `CHANGELOG.md`** (trên cùng, dưới `## YYYY-MM-DD`), viết
  cho người dùng tool. Panel hiện nó ở tấm "Có gì mới". → `build.md`

- **Không commit log thật, không chụp ảnh trang thật.** `.gitignore` chặn `*.yml`, `*.log`, `*.har`,
  `*.png`; ngoại lệ duy nhất là `docs/*.png` chụp trên log bịa của `test/demo-log.js`. → `build.md`
- **Comment tiếng Việt CÓ DẤU.** Không `// AI-GENERATED`, không khối `File: / Created By:` đầu file.
- **Không `import`/`export` trong `src/`.** `build.sh` nối thành MỘT IIFE; `// @ts-check` cũng dựa vào đó.
- **Chú giải dùng `data-tip`, không `title`.** Có phép thử quét cả năm tab. → `giao-dien.md`
- **Chữ hướng dẫn trên giao diện: một câu; Tổng quan không còn câu nào** (tooltip của tiêu đề mục).
- **Panel và ticket chỉ nói điều QUAN SÁT được**, không "nguyên nhân là X". Có phép thử. → `ket-luan.md`, `ticket.md`
- **`hide()` của tab, khối kết luận, ticket đọc `lensState.data` (cả log)**, không đọc view đang lọc.
  "Log này không có X" là khẳng định về cả log. → `loc-va-permalink.md`
- **Không nhập gì vào `entry.raw` / `entry.ts`** — chúng đi vào tìm kiếm, chữ ký, khoảng lặng, phiên. Giờ
  thừa hưởng nằm ở `windowTs`, JSON nối dòng chỉ cho đường mở payload. → `doc-log.md`
- **Ba nguồn của máy & môi trường ĐIỀN CHỖ TRỐNG, không cộng dồn**; khoá đọc là DANH SÁCH TRẮNG (map header
  có token). → `may-va-moi-truong.md`
- **Mọi mốc giờ đi qua `formatClock(ts, data)`**; log nhiều ngày thì mọi mốc mang ngày, log một ngày giữ
  `HH:mm:ss`. → `phien-va-thoi-gian.md`
- **Thêm thứ dùng chung cho MỌI mục thì làm bằng một lượt quét sau khi vẽ**, không sửa từng renderer;
  cắt bớt hàng cũng sau khi vẽ. → `giao-dien.md`
- **Đánh dấu dòng theo phía ÍT hơn** (`.fll-keep` / `.fll-drop`); `entry.isMarked` phải khớp DOM. → `hieu-nang.md`
- **Nhận quyền trước, dọn sau; tự dọn chính mình; rút lui thì không đụng class trên bảng log.** → `trang-admin.md`

---

## Build lại

```sh
./build.sh
```

Nối `src/*.js` theo thứ tự tên thành một IIFE, xuất `extension/lens.js` (bản đọc được — extension nạp,
test chạy trên nó) và `extension/lens.min.js` (bản gửi cho WebAdmin). Kiểm cú pháp, kiểm kiểu (`tsc
--noEmit` nếu máy có), chạy `node test/run.js`. **Bộ test không chạy được trên bản rút gọn** — bản đó
phải thử tay trên trang demo, ở trạng thái SẠCH (không bộ lọc). Chi tiết, bẫy đã dính, cách chụp ảnh:
`docs/notes/build.md`.

`build.sh` nối theo thứ tự tên, nên thêm module chỉ cần đặt tên đúng chỗ. Hai file trong `test/` không
phải test: `test/fixture.js` sinh log bịa tối thiểu cho bộ test, `test/demo-log.js` sinh log bịa to hơn
để chụp ảnh cho README.

| File | Việc |
|---|---|
| `src/00-build.js` | SINH TỰ ĐỘNG bởi `tools/build-stamp.js` (không commit): `LENS_BUILD` = mã băm, giờ build, vài ngày của `CHANGELOG.md` |
| `src/01-analyzer.js` | đọc DOM → entry có cấu trúc, phiên, gom chữ ký, ghép HTTP, `httpStats`, tính gap |
| `src/02a-insights.js` | thời lượng, ID liên kết, phiên app, metadata feedback |
| `src/02b-payload.js` | tách khối JSON trong dòng log; lớp `k=v` dùng chung cho tracker lẫn Grafana |
| `src/02c-journey.js` | dựng lại thao tác của user từ event MoMoTracker |
| `src/02d-trace.js` | lỗi đọc từ Grafana trace, nhận diện nhiễu của lớp đo lường |
| `src/02e-derive.js` | gom mọi thống kê phụ thuộc "đang nhìn những dòng nào"; `attachInsights` |
| `src/02f-theme.js` | CSS |
| `src/02g-config.js` | rút cấu hình app nhận từ BE / webadmin / CDN / A-B testing |
| `src/02h-duplicate.js` | dò log bị nối đôi |
| `src/02i-environment.js` | máy & môi trường: header, body, DeviceInfo, URL DynamicConfig |
| `src/02j-summary.js` | khối tóm tắt cho ticket |
| `src/02k-errorcodes.js` | mọi mã lỗi, một regex trên text |
| `src/02l-bundle.js` | dòng nạp bundle: bản build, đường vá của miniapp |
| `src/02m-miniapp-error.js` | lỗi do chính miniapp báo về (`MiniAppErrorContext`) |
| `src/02n-checks.js` | thư viện phép kiểm → khối "Kết luận"; xếp nhóm lỗi theo độ hiếm |
| `src/02o-home.js` | màn Home nào (`home_version`), lượt tải, block đã hiện, widget DTMM, call `/v1/home` |
| `src/02p-widgets.js` | vòng đời widget RN (tracker `widget_react_native` + container iOS); các lần gửi feedback trong log |
| `src/02q-trace.js` | truy vết một appId / featureCode qua từng tầng, nói ra tầng nào không có gì |
| `src/03a-state.js` | hằng dùng chung, `lensState`, tắt tiếng chữ ký, hàm định dạng giờ/ngày |
| `src/03b-nav.js` | nhảy tới dòng log, duyệt kết quả khớp, thanh điều hướng dưới |
| `src/03c-filter.js` | lõi bộ lọc: biến điều kiện thành hàm, lọc tập dòng, dựng view |
| `src/03d-permalink.js` | permalink qua hash URL, mẫu bộ lọc lưu sẵn |
| `src/03e-filterbar.js` | thanh bộ lọc thường trú: chip facet, cửa sổ thời gian, gỡ từng điều kiện |
| `src/03f-minimap.js` | minimap mật độ log, thước ngày, kéo chọn khoảng |
| `src/03g-panel.js` | kéo thả panel, đổi kích thước, nhớ vị trí |
| `src/03h-aim.js` | mũi tên từ hàng đang rê chuột lên vị trí của nó trên minimap |
| `src/03i-sections.js` | biến `.fll-sec` thành mục đóng/mở được, nhớ trạng thái qua `localStorage` |
| `src/03j-tooltip.js` | tooltip tự vẽ cho `data-tip` |
| `src/03k-xray.js` | đọc xuyên qua panel khi chuột ở trên bảng log |
| `src/03l-version.js` | giờ build ở header, tấm "Có gì mới", chấm báo khi có bản mới / bản còn lại cùng tab mới hơn |
| `src/04-sheet.js` | tấm trượt chi tiết: payload JSON và chuỗi theo ID |
| `src/04-tabs.js` | nội dung 5 tab, khối "Kết luận" |
| `src/04b-agent.js` | cửa cho AI agent: trả lời câu hỏi `fll:ask` bằng kết quả phân tích, bản hướng dẫn `AGENT_GUIDE`, `window.fll`; `tools/agent-bridge.js` sinh `extension/agent-bridge.js` (page world) từ đây |
| `src/05-boot.js` | gắn panel, uỷ quyền sự kiện, watcher trang, quyền sở hữu |

---

## Trang admin bám vào gì (tóm tắt)

Mỗi dòng log là `div[class*="logRow"]`, `children[1]` là trọn dòng; mức độ parse từ text, không từ class;
~4000–10000 dòng nằm sẵn trong DOM, không virtual scroll; log cuộn trong một div lồng. WebAdmin là SPA
React — content script chạy một lần, `startPageWatcher()` nhịp 1s thường trú; trang tự gỡ node của tool
khi nhận Escape. WebAdmin còn nhúng thẳng `extension/lens.js` vào trang nên có thể có HAI bản cùng chạy
(page world hạng 1, extension hạng 2) — nhường quyền qua `data-fll-owner`. Đo đạc và ba chi tiết sai một
cái là hỏng: `docs/notes/trang-admin.md`.

## Ghi số đo mới vào đâu

Vào `docs/notes/<module>.md`, đúng khối của luật liên quan, theo đúng giọng: đã đo thì ghi số, chưa đo thì
ghi **CHƯA XÁC MINH**. File này chỉ thêm dòng khi có luật bất biến mới hoặc module mới.
