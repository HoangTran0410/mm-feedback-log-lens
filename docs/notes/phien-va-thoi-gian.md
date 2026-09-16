> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Phiên app, thời gian, khoảng lặng

Module: `src/01-analyzer.js` (phiên, gap), `src/02a-insights.js`, `src/03a-state.js` (định dạng giờ), `src/03f-minimap.js` (thước ngày).

**Một lần mở app = một CHÙM mốc, không phải một mốc.** `RE_SESSION` cũ khớp ba chuỗi và cả ba đều nổ
trong cùng một lần khởi động, cách nhau vài trăm ms — đếm từng mốc thì một lần mở app thành ba phiên.
Đo trên ba log thật: khoảng cách trong cùng một chùm là 369–2078ms, giữa hai lần khởi động thật là
75 440ms và 163 029ms. Ngưỡng `SESSION_BURST_MS = 5000` nằm giữa khoảng trống 36 lần đó. Điều kiện phụ
"gặp lại đúng loại mốc đã thấy trong chùm" bắt trường hợp mở lại ngay — nhưng mới dựa trên bốn chùm
quan sát được, nên từng ghi CHƯA XÁC MINH rằng không log nào lặp một loại mốc giữa cùng một lần chạy.

**Đã xác minh là CÓ, và đã sửa.** Log production 8848 dòng (`autoId=5963565`): 11 lần mở app mà tool đếm
**16 phiên**. Trong một lần chạy, `[PERF] SyncAppFeature, start` đến **20s** sau `syncStartApp` (đúng bằng
timeout HTTP — sync feature chỉ chạy sau khi fetch `features` timeout; 3 lần trong log đó), và
`syncStartApp` lặp lại **19 phút** sau khi mở app (1 lần); một lần khác `syncStartApp` đến 5.2s sau
`MomoDatabase init OK` — vượt ngưỡng 5s. Hậu quả: khối kết luận tính trên đuôi **35s / 349 dòng** thay vì
cả lần chạy **57s / 817 dòng**. Nới ngưỡng không giải quyết được — mốc phụ đơn giản không phải là "mở app".
Nay `SESSION_MARKERS` có cờ `primary`: `MomoDatabase init OK` là mốc CHÍNH (luôn mở phiên theo luật chùm),
`syncStartApp` / `SyncAppFeature start` là mốc PHỤ, chỉ mở phiên khi phiên hiện tại chưa có mốc chính (giữ
chúng vì bản app không ghi `MomoDatabase init OK` thì vẫn còn đường nhận ra lần mở app). Chạy luật mới trên
chính log đó: **11** lần mở app, phiên cuối 09:32:21 → 09:33:18, 817 dòng, 57s. Có phép thử cho cả hai ca.

**Dòng đứng TRƯỚC mốc khởi động đầu tiên không thuộc phiên 1.** Chúng là đuôi của một lần chạy trước
đó mà log không còn giữ điểm bắt đầu (file bị cắt bớt, hoặc app đã chạy từ lâu). Gộp vào phiên 1 là
nói rằng chúng xảy ra SAU lần khởi động đó — sai cả thứ tự lẫn việc ta thật sự biết gì. Chúng mang
`SESSION_ORPHAN_INDEX`, hiện ra là **"Đuôi phiên trước"** (không phải "Phiên -1"), chip có viền đứt
bên trái, chú giải nói rõ là không có điểm bắt đầu trong file, và `summaryBlindSpots()` ghi nó vào mục
"Log này không trả lời được" của ticket.

Ba chỗ dễ sai khi sửa lại:
- **Chỉ số âm chứ không phải 0.** `filter.session` được kiểm theo kiểu truthy ở rất nhiều chỗ
  (`hasAnyFilterFacet`, `compiled.session`, `getVisibleTimeRange`, `Number(value) || null`), nên phiên 0
  sẽ bị đọc thành "không lọc phiên nào" — lọc vào đúng đoạn đó thành ra không lọc gì.
- **`buildSessions` phải đánh theo Map, không theo vị trí mảng.** `sessions[index - 1]` với index âm ghi
  ra một *thuộc tính* chứ không phải phần tử, và `filter(Boolean)` sau đó nuốt luôn cả phiên.
- **`sessionCount` đếm cả đoạn mồ côi** (nó là một lần chạy khác thật, chỉ là không thấy điểm đầu). Log
  không có mốc nào vẫn ra đúng 1 như trước, chỉ khác ở chỗ đoạn đó nay tự khai là không rõ điểm đầu.

**Dòng không có giờ thừa hưởng giờ của dòng trên nó — nhưng chỉ cho cửa sổ thời gian.** Đo trên ba log
thật: **240 / 180 / 85** dòng không có timestamp (dòng tiếp nối của stack trace, dòng trống, "END OF
BATCH"). Cửa sổ thời gian từng loại thẳng chúng, tức bật cửa sổ quanh đúng lúc lỗi nổ ra thì mất luôn
phần dưới của chính stack trace đó. Giá trị nằm ở `entry.windowTs`, **không** nhập vào `entry.ts`: `ts`
đi vào khoảng lặng, minimap và phiên app — thêm giờ giả vào đó là đổi số liệu.

**Log có thể trải NHIỀU NGÀY — mốc giờ phải mang ngày khi đó, và chỉ khi đó.** Một log production
(`autoId=5963565`, 8848 dòng) đi **12 ngày, 11 lần mở app** (04/09 → 16/09); mọi mốc trên panel chỉ ghi
`HH:mm:ss` nên "Lỗi nổi bật 20:30:16 → 20:05:37" đọc như đi ngược thời gian, và người đọc — kể cả người
viết tool — tưởng cả log nằm trong một ngày. Nay `data.dayCount` / `data.multiDay` tính trong `analyzeLog`
(ngày lịch theo GMT+7, `dayKeyOf`), và:

- **`formatClock(ts, data)` là điểm tựa duy nhất**: 32 chỗ gọi rải ở 7 file (bảng, chip, ticket, minimap,
  thanh xuyên thấu) đều đi qua nó. Log một ngày ra `HH:mm:ss` y như cũ; log nhiều ngày ra `dd/MM HH:mm:ss`.
  Mặc định đọc cờ từ `lensState.data` — sửa 32 chỗ gọi là sót; tham số `data` chỉ dành cho chỗ chạy TRƯỚC
  khi `lensState.data` được gán (các phép kiểm trong `attachInsights`, xem `ket-luan.md`). **Không ép ngày
  lên log một ngày**: ba log thật đo trước dài 234–572s, thêm 6 ký tự vào mọi mốc của panel 480px mà không
  thêm gì.
- **Tooltip luôn đủ ngày-tháng-năm-giờ-phút-giây.mili** (`formatStamp`), kể cả log một ngày — tooltip không
  tốn chỗ. Mọi mốc trong hàng đi qua `whenSpan()` (bốn kiểu hàng từng tự ghép chuỗi này riêng).
- **Phụ đề panel mở đầu bằng ngày**, kể cả log một ngày (`16/09/2026 · 8848 dòng …`); nhiều ngày thì ghi
  khoảng và số ngày (`04/09 → 16/09/2026 (12 ngày) · …`). Đây là chỗ người đọc bị lừa nên ngày đứng đầu.
- **Thước ngày trên minimap** (`renderDayRuler`, `.fll-mapdays`) chỉ khi nhiều ngày: mỗi ngày lịch một
  đoạn tỉ lệ theo thời gian trong khoảng đang vẽ (phóng vào một ngày thì còn một đoạn), nhãn `dd/MM` khi
  đoạn ≥ 30px. Không vẽ chữ vào dải minimap 36px — chật. Rỗng thì `:empty` không chiếm chỗ.
- **Nhãn hai đầu minimap phải `white-space:nowrap`**: mốc dài thêm 6 ký tự từng gãy thành hai hàng, dòng
  nhãn từ 18.3px thành ~30px và đẩy cả phần dưới. Chữ giữa nhường chỗ (cắt bằng …), không phải hai đầu.
  Đo lại sau khi sửa: 18.32px.
- **Tab Diễn biến chèn hàng đầu ngày** (`Thứ Ba 16/09/2026`) khi mốc kế tiếp sang ngày khác. Mốc không
  có giờ đứng đầu và không mở ngày nào.
- **Ticket của log nhiều ngày mở đầu bằng `Log trải N ngày (… → …): K lần mở app`** — người đọc phải biết
  điều đó TRƯỚC khi tin mấy con số cộng dồn, cùng lý do với dòng "Đổi giữa chừng". `formatDuration` học
  thêm đơn vị ngày (`11d13h`), ticket từng ghi "log chỉ phủ 279h30m".
- Log demo (`test/demo-log.js`) nay có một lần mở app vào **sáng hôm sau** để chụp được mấy thứ trên. Bẫy
  đã dính: cộng 14h từ 09:14 vẫn là 23:35 cùng ngày — phải +22h.

**Khoảng lặng ≠ app treo.** Trạng thái app chỉ nằm ghép trong dòng MQTT (`... - appState: BACKGROUND -`)
— không có dòng lifecycle riêng nào (`didEnterBackground`, `willEnterForeground`, `onPause` đều **0 lần**
trên cả ba log). `markBackgroundGaps()` gắn nhãn khoảng lặng nào là do user rời app. Đo trên ba log
thật: log `33112319` có 22 khoảng lặng, **hai cái dài nhất** (2m23s và 3m52s) đều là app ở nền — bỏ ra
thì khoảng im lặng thật dài nhất chỉ còn **8.5s**. Trước đó tool báo cả hai loại như nhau, tức nói
"app đứng im 4 phút" trong khi user chỉ bấm Home.

Hai chỗ dễ sai khi sửa lại: (1) mốc đổi trạng thái nằm **sớm hơn** `gap.before.ts` vài chục ms, vì ba
module MQTT cùng ghi một lúc và dòng cuối trước khoảng lặng là dòng thứ ba — chặn cứng
`mốc >= gap.before.ts` thì trượt hết; (2) phải có **cả hai** đầu (xuống nền *và* trở lại), chỉ thấy một
đầu thì không kết luận — có thể app xuống nền rồi bị giết hẳn.
