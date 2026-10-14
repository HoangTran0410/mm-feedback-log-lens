> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Máy & môi trường

Module: `src/02i-environment.js`, `renderEnvironmentSection()` trong `src/04-tabs.js`.

**Máy & môi trường đọc từ hai map của dòng request HTTP (và một dòng DeviceInfo), có sáu luật riêng.** Một dòng
`RequestPayload` chở sẵn hai map đáng đọc: `--header:` (hơn chục trường: `device-name`, `device-ip`,
`deviceid`, `device_os`, `device_performance`, `app_code`, `app_version`, `agent_id`, `lang`,
`M-Timezone`, `channel`, `env`, `map_appId`, `map_miniAppVersion`, `User-Agent`) và `--body:`
(`deviceName`, `deviceOS`, `devicePerformance`, `appCode`, `appVer`, `lang`, `channel`).

- **Header KHÔNG phải lúc nào cũng có tên máy, body thì có.** Đo trên log production 9609 dòng
  (`autoId=5956756`): `device-name` trong header **0 dòng**, `deviceName` trong body **153 dòng**, tất
  cả cùng một giá trị "Redmi Note 11". Trước khi đọc body, panel chỉ ghi được mã máy moi từ User-Agent
  — `2201117TG`: đúng, nhưng không ai đọc ra đó là Redmi Note 11. Chi phí của lượt quét body: **13.2ms**
  trên 9609 dòng (so với ~150ms cả lượt khởi động).
- **Giữ CẢ HAI cái tên của cùng một cái máy.** `env.device` là tên người đọc được, `env.deviceModel` là
  mã model trong User-Agent, hiện ra là `Redmi Note 11 (2201117TG)`. Mã model mới là thứ search
  internet ra đúng mẫu máy, tên thương mại thì không tra ngược được — bỏ mã đi là mất khả năng đó.
  Chỉ giữ mã riêng khi nó KHÁC tên, không thì dòng "Thiết bị" lặp lại chính nó.
- **Header đi trước, body chỉ ĐIỀN VÀO CHỖ TRỐNG — cố ý không cộng dồn hai bên.** Một dòng request mang
  cả body lẫn header, gộp lại là mỗi lần xuất hiện bị đếm hai lượt mà số lần đó có hiện ra trên panel.
  Cộng dồn còn xẻ một sự thật thành hai giá trị khi hai bên viết khác kiểu chữ: header ghi `"ANDROID"`,
  body ghi `"android"`.
- **Khối JSON phải nằm NGAY sau nhãn** (`block.start <= 1`). Dòng `--body: null --encryptedBody:
  --header: {…}` có thật — 20/291 dòng trên log trên. Đi tìm dấu `{` đầu tiên kể từ nhãn `--body` là
  vớ luôn map header của chính dòng đó, tức đọc một nguồn rồi ghi vào tên của nguồn kia. Có phép thử:
  bỏ điều kiện đó ra thì `bodyLineCount` nhảy từ 2 lên 3 trên fixture.
- **Không `JSON.parse` được hai map đó.** Header bị làm mờ để lại giá trị trần không có khoá
  (`"agent_id":"73217397","****","****","sessionKey":…`) nên `JSON.parse` ném lỗi ngay. Quét từng cặp
  `"khoá":"giá trị"` thì mấy token trần đó tự bị bỏ qua. Regex phải nhận cả giá trị trần vì header ghi
  `"app_version":"51310"` (có nháy) còn body ghi `"appVer":51310`.
- **Danh sách khoá là DANH SÁCH TRẮNG, cố ý không phải "đọc hết rồi lọc thứ nhạy cảm".** Cùng hai map
  đó có `authorization`, `cvs-token`, `sessionKey`, `M-Signature`, `DEVICE_IMEI`, `SECUREID`,
  `MODELID`, `checkSum` — bỏ sót một cái tên trong danh sách đen là đưa token lên panel và vào ticket
  (ticket đi thẳng ra Jira). Có phép thử quét cả panel lẫn ticket để bắt token lọt ra. Ba thứ trong
  body cố ý không lấy, đều đo trên log trên: `appId` là id của **miniapp** đang gọi (7 giá trị khác
  nhau, trong khi `app_code` chỉ có 2) — lấy nhầm thì dòng "Bản app" ghi tên một miniapp;
  `deviceNameSetting` là tên do chính người dùng đặt cho máy, hoàn toàn có thể là tên thật của họ;
  `buildNumber` bằng 0 ở cả 146/146 dòng.
- **Body chỉ đọc trên dòng `RequestPayload`.** Dòng `ResponsePayload` cũng có `--body:` nhưng không khai
  máy — đọc nó là bóc một khối JSON to cho mỗi call mà không được gì.
- **Cặp (`map_appId`, `map_miniAppVersion`) phải đọc TRONG CÙNG một dòng.** Gom riêng hai danh sách rồi
  ghép lại là gán nhầm version của miniapp này cho miniapp kia.
- **Một khoá nhiều giá trị thì giữ CẢ DANH SÁCH, đừng lấy cái hay gặp nhất — và luật này áp cho MỌI
  trường đáng lẽ không đổi, không riêng bốn cái.** Panel hiện đúng một giá trị thì để trong bảng, từ
  hai giá trị trở lên thì **bảng im** và tách thành danh sách kèm số lần: bảng ghi một giá trị trong
  khi ngay dưới là danh sách hai giá trị thì đọc ra là một khẳng định, còn nó chỉ là cái hay gặp nhất.
  Danh sách trường nằm ở `ENV_WATCHED_FIELDS` (`src/02i`), mỗi trường kèm sẵn câu nói rõ **đổi thì
  nghĩa là gì** — một danh sách trần không gắn với câu hỏi nào thì người đọc chỉ thấy hai dòng chữ:
  tên máy / hệ điều hành / đời máy / bản app / ngôn ngữ / múi giờ / kênh / môi trường / agent_id /
  deviceid / IP. Thêm trường mới thì khai ở đó, renderer tự có — nó chỉ biết một luật, không nhớ tên
  từng trường.

  Bốn chỗ dễ sai, cả bốn đều đã dính:
  - **Mã model chỉ giữ riêng khi tên máy CHƯA CHỨA nó.** Có log ghi `device-name` là `Oppo CPH2083`
    còn User-Agent ghi `CPH2083` — so bằng `!==` thì dòng Thiết bị ra `Oppo CPH2083 (CPH2083)`.
  - **Hệ điều hành phải gộp theo NHÃN, không theo chuỗi User-Agent.** Đo trên log thật: **8 chuỗi UA
    khác nhau mà chỉ một hệ điều hành** — chúng chỉ khác cái đuôi `AgentID/…`. Lấy UA thô làm danh sách
    thì log nào cũng báo "8 giá trị khác nhau".
  - **Đừng bỏ đường dự phòng của từng trường khi gom về một cơ chế.** `lang` còn có `M-Lang` và một
    đường quét chữ trong dòng log, `env` còn có `app_type`, `device_performance` còn có đường quét —
    chúng sinh ra cho log **không có request HTTP nào**. Gom xong mà chỉ đọc đúng một khoá là mất sạch.
    Cùng lý do, `available` phải tính cả `watched.length`, không thì đọc được rồi nhưng mục không hiện.
  - **Cố ý KHÔNG theo dõi:** `map_screen_name` (đổi theo từng request — đó là bản chất của nó, không
    phải "thay đổi"), `map_appId`/`map_miniAppVersion` (đã có mục MiniApp riêng, nhiều miniapp là bình
    thường), `User-Agent` thô (lý do ngay trên).

  Khối ticket có một dòng **"Đổi giữa chừng"** liệt kê những trường này khi chúng đổi: người đọc ticket
  cần biết điều đó TRƯỚC khi tin mấy con số phía trên, vì chúng đang cộng của cả hai bên.

- **RAM và bộ nhớ đọc từ dòng `[Module: DeviceInfo] Performance info: high-end || ram: 7573 ||
  freeStorage: 137564 || totalStorage: 230147`** (đơn vị MB). Đo trên log `autoId=5963565`: đúng **một
  dòng mỗi lần mở app** (11 dòng = 11 phiên), RAM và tổng bộ nhớ giống nhau cả 11 lần, bộ nhớ trống thì
  đổi. Nó là nguồn THỨ BA (`infoTally`), cùng luật với body: chỉ điền vào chỗ header còn trống — đời máy
  có ở cả header (99 dòng) lẫn DeviceInfo (11 dòng) trên cùng log đó, cộng dồn là đếm đôi. RAM và tổng bộ
  nhớ vào `ENV_WATCHED_FIELDS` (đổi = không còn một máy); **bộ nhớ trống cố ý không** — đổi giữa chừng là
  bình thường, panel lấy lần cuối thấy, khoảng min–max nằm trong tooltip. Không thêm hàng vào bảng: RAM và
  bộ nhớ đi chung hàng "Đời máy", và vào dòng "Thiết bị" của ticket. MB → GB bằng `envGb`: dưới 10 GB giữ
  một chữ số thập phân (7573 MB là "7.4", không làm tròn thành "8" — đó là số đo thật).
- **Tên máy trùng mã model trong User-Agent thì là CÙNG một máy** (`foldDeviceNames`). Đo trên log trên:
  header không có `device-name` (0/99), body của bản 5.13.1 ghi `deviceName=CPH2631` còn 5.15.0 ghi
  `Oppo A60`, cùng User-Agent `CPH2631` — panel từng báo "Tên máy: 2 giá trị, đổi giữa chừng", tức nói log
  bị trộn từ hai máy, sai. Toàn bộ giá trị đều là mã model thì để nguyên: lúc đó mã model là cái tên duy
  nhất có.
- **`devicePerformanceV2` khác v1 thì ghi cả hai** (`high-end (v2: mid-end)`), đọc từ dòng
  `DeviceProfileManager >> devicePerformance v2 >> …` — trên log thật hai cách xếp hạng cho hai kết quả.
- **URL DynamicConfig là đường dự phòng** cho hệ điều hành / đời máy / bản build:
  `…?appVersionCode=51500&os=android&osVersion=36&devicePerformance=high-end`. Dòng này ghi ở dòng ~60
  ngay lúc mở app, sớm hơn request HTTP đầu tiên vài trăm dòng, nên log bị cắt sớm vẫn có. **`osVersion` là
  API level** (36 = Android 16), không phải tên phiên bản — bảng `ANDROID_API_LEVELS` đổi ra tên, không
  có trong bảng thì chỉ ghi `Android (API N)`.

**Nhãn hệ điều hành dựng trong `02i`, không ghép chữ ở renderer.** Bản cũ chỉ khớp User-Agent kiểu iOS
(`MoMoPlatform … CFNetwork … Darwin`) rồi renderer tự ghép `'iOS ' + osVersion`. Đo trên một dòng log
Android thật: ra được đúng `device_os` / `device_performance` / `lang`, mất sạch tên máy, `app_code`,
`app_version` — và nếu đoán bừa thì panel ghi "iOS 9" cho máy Oppo. Nay `env.osLabel` do module dựng
(`Android 9` hoặc `iOS 16.7.16`), không đoán được thì chỉ ghi tên hệ điều hành.

**Bộ nhớ trên dòng DeviceInfo khác đơn vị giữa hai hệ điều hành.** Android ghi MB (log `5963565`:
`totalStorage: 230147`), iOS ghi **KB** (log `5973339`, iPhone 14 Pro: `totalStorage: 249869908` ≈ 238 GB,
khớp máy 256 GB; RAM cùng dòng vẫn MB: `5662`). Coi cả hai là MB thì panel và ticket ghi "Tổng bộ nhớ
244014 GB". `envStorageMb` đổi theo độ lớn (> 10 000 000 thì là KB), không theo hệ điều hành. Số liệu đến từ
SDK đóng nên đơn vị iOS là suy từ độ lớn — **CHƯA XÁC MINH** trong code SDK.

**Đơn vị quyết theo TỔNG của cùng dòng, không xét từng số.** Log 6003384 (2026-10-14, iPhone 14 Pro Max gần đầy):
`freeStorage: 3822504` (KB ≈ 3,6 GB) cạnh `totalStorage: 249869908`. Bản cũ xét riêng từng số: 3 822 504 dưới
ngưỡng 10 000 000 nên bị coi là MB — panel và ticket ghi "trống 3733/238 GB". Nay `envStorageMb(value, totalOfLine)`
đổi cả dòng khi tổng vượt ngưỡng. Có phép thử.

**Trường không có trong phiên gửi feedback thì nói ra** (`envStaleFields` ở 02n, dùng cho cả dòng `?` lẫn
mục này). Log `5973339`: "Múi giờ Asia/Ho_Chi_Minh" thấy lần cuối 09:34:47, phiên gửi (10:48:05 → 10:48:25)
có 0 dòng mang nó — header `M-Timezone` chỉ ghi ở request GET — trong khi tester đã đổi sang Asia/Bangkok.
Mọi trường khác có 4–8 dòng trong phiên gửi. Chạy trên hai log thật (5973289, 5973339): cả hai chỉ báo
đúng Múi giờ.
