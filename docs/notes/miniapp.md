> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# MiniApp: lỗi tự báo, version và bản build

Module: `src/02m-miniapp-error.js`, `src/02l-bundle.js`, mục MiniApp trong `src/04-tabs.js`.

**Lỗi do CHÍNH miniapp báo về: đọc từ `MiniAppErrorContext`, và lớp này ghi BA loại dòng.**

| loại | dạng | mang trường lỗi? |
|---|---|---|
| `add` | `Add error context key: <uuid> {errorMiniAppId=…, errorCode=…, errorMessage=…, errorStack=…` | **có, đủ** |
| `report` | `report error with params: {…} baseParams: {…}` | **có, đủ** (thêm `screenId`, `source`) |
| `remove` | `Remove error context <uuid> true` | không — đây mới là sổ sách |

Đây là một trong số rất ít chỗ trong log nói thẳng "lỗi gì" bằng câu người đọc được, kèm
`errorCode`, `miniAppVersion`, `featureCode`. Đo trên hai log production:

- `autoId=5956827` (8541 dòng): 7 dòng của lớp này = **3 add + 2 report + 2 remove**, xếp theo thời
  gian thành `add → (report) → remove` cho từng sự cố. Ra **2 nhóm**: `cinema/223` (2 add + 2 report =
  **2 sự cố**) và `platform/40000 "Bạn hãy thử lại sau vài phút nhé."` (**chỉ có add**).
- `autoId=5956906` (8357 dòng): cả log **đúng một dòng `add`**, không có `report` nào — lỗi
  `groupfund/1407/223` kèm stack `java.lang.IllegalStateException: addViewAt: failed to insert view
  [1964] into parent [1192] at index 1`.
- Chi phí: **5.2ms** trên 8541 dòng.

- **Một sự cố ghi ra tối đa MỘT dòng add và MỘT dòng report, nên cộng hai loại lại là đếm đôi.** Số lần
  của một nhóm lấy `max(số add, số report)`: log chỉ có add thì ra số add, chỉ có report thì ra số
  report. Chú giải của hàng nói ra cách đếm đó, không thì người đọc đếm dòng trong log rồi thấy lệch.
- **Map cuối không đóng.** Dòng kết thúc ngay ở `errorStack=` hoặc cụt giữa stack (554–559 ký tự — chưa
  chạm ngưỡng cắt 10000 của logger, nên đây là hình dạng bình thường chứ không phải log hỏng).
  `parseKeyValueMap` đòi ký tự cuối là `}` nên phải tự đóng trước khi parse; không thì mất sạch
  `errorCode`/`errorMessage`, tức mất đúng thứ đáng đọc nhất của dòng.
- **Dòng ghi ở mức WARNING** nên nhóm chữ ký có đếm nhưng không bao giờ nêu bật — cùng loại với popup
  ghi ở mức INFO. Vì vậy nó có mục riêng ở tab Vấn đề và một mục riêng trong ticket, đặt TRƯỚC các
  nguồn lỗi khác.
- Gom theo (miniapp, mã lỗi, câu lỗi): hai miniapp cùng dính một câu lỗi vẫn là hai hàng, vì lỗi của
  miniapp nào là chuyện của đội đó. Khác hẳn cách gom của Grafana trace (gom theo `errorMessage` để một
  sự cố hạ tầng ở nhiều app về một hàng). Dòng `report` mang thêm `screenId`/`source` mà dòng `add`
  không có, nên điền bù vào chỗ còn trống của nhóm.
- `errorStack` cắt còn 400 ký tự và chỉ nằm trong chú giải, **không vào ticket** — cùng luật với payload thô.

*Một phép đo đã lừa, ghi lại kẻo lặp:* bản đầu chỉ đọc `report` vì tôi nhìn **220 ký tự đầu** của 5
dòng add/remove rồi kết luận cả 5 là "sổ sách của lớp đó". Thật ra trường lỗi nằm sau ký tự thứ 220.
Hậu quả: mất hẳn lỗi `40000` ở log trên, và log `5956906` thì mục này rỗng trơn dù có lỗi thật. Người
dùng bắt được. **Đọc nguyên văn dòng trước khi phân loại nó** — cắt bớt để nhìn cho gọn là đang tự bịt
mắt mình.

**Version của miniapp: header chỉ thấy bản CUỐI, đường đi nằm ở dòng nạp bundle.** `map_miniAppVersion`
trong header là version tại lúc gọi request, nên một miniapp cập nhật giữa log thì mục MiniApp chỉ hiện
một con số. Dòng `[BundleExecutorManager] [<appId>] execute version: {…}` (Map.toString của Kotlin, đọc
bằng `parseKeyValueMap`) mới nói ra cả `buildNumber`, `size`, `installMode`, `deploymentTarget`,
`trackingFlag`, và quan trọng nhất là `diffChange={fromBuildNumber, toBuildNumber, size}` — tức bản này
được **vá** lên từ bản nào. Đo trên log production (`autoId=5956827`): `vn.momo.expense` đi
**3420 → 3449 → 3494** ngay trong một log; `vn.momo.bank` 10773 → 10808; `vn.momo.financial_hub`
1868 → 1880. Chi phí **6.8ms** trên 8541 dòng.

- **`map_miniAppVersion` trong header và `buildNumber` trong dòng nạp bundle là CÙNG một dãy số.** Đo
  trên log thật (`autoId=5956827`): app duy nhất mang cả hai khai header **3449**, còn bundle log khai
  **3449 và 3494** — tức header nói bản đang chạy lúc gọi request, bundle log nói thêm bản vừa vá lên.
  Panel vì vậy để số version ở cột phải của hàng miniapp và bản build ở hàng con, không đổi tên gọi.
  Nguồn thứ ba nói cùng một điều: dòng `MiniAppErrorContext` của `vn.momo.cinema` khai
  `miniAppVersion=4042`, còn bundle log của chính app đó khai `buildNumber=4042`.
  **CHƯA XÁC MINH trên diện rộng:** mới hai app trong một log có từ hai nguồn trở lên. Vì vậy chữ trên panel chỉ nói mỗi con số ĐẾN TỪ ĐÂU, không khẳng định quan hệ.

  *Một câu đã viết sai và phải rút lại:* dòng chữ đầu mục từng ghi "hai cách đánh số khác nhau" — tôi
  tự nghĩ ra, không đo. Người dùng bắt được vì log demo bịa hai dãy số rời nhau (header 694 nằm cạnh
  build 3420) nên đọc ra như tool tính sai. Log demo nay dùng chung một dãy số cho cùng một miniapp.
- **Phải đòi đúng `execute version:` rồi tới `{`.** Cùng chuỗi "execute version" còn một dòng khác hẳn:
  `execute version.appId: vn.momo.expense loaded event. bridge data: …`. Đo trên log trên: 54 dòng chứa
  chuỗi đó thì **20 dòng là loại này**. Sàng `indexOf` trước cho rẻ, rồi mới regex.
- **Danh sách trắng, y như header.** Cùng map đó có `signature` dài hơn 1000 ký tự, `checksum`,
  `cdnUrl`, `downloadUrls`, `jsBundlePath` — panel rộng 480px không có chỗ, mà ticket thì loãng. Có
  phép thử quét cả panel lẫn ticket để bắt chữ ký lọt ra.
- **Giữ thứ tự GẶP LẦN ĐẦU, đừng sắp theo số lần.** Câu chuyện ở đây là "đi từ bản nào lên bản nào";
  sắp theo số lần là đọc ngược dòng thời gian.
- **Đường đi phải bắt đầu từ `from` của lần nạp ĐẦU.** Trên log thật lần nạp đầu tiên của
  `vn.momo.expense` đã là "3449 vá từ 3420" — liệt kê trơn số build ra "3449 → 3494" và bản gốc 3420
  biến mất khỏi ticket. Cùng lý do, **một lần nạp duy nhất mà là bản vá thì vẫn tính là có đổi bản**.
- **Miniapp chỉ thấy trong log nạp bundle mà chưa gọi request nào vẫn phải có mặt** trong mục MiniApp —
  nó là một miniapp đã chạy. Hàng của nó không bấm được (không có request để duyệt), nên cũng không
  được để con trỏ mời bấm.
- Hàng bundle trỏ bằng `data-envapp="<miniapp>:<bundle>"`, hàng miniapp là `data-envapp="<miniapp>"`.
  Hàng con nằm **phẳng** trong cùng khối `.fll-rank`, thụt lề bằng class `.fll-rk.sub` (lề trái + vạch
  dọc) chứ không lồng thêm div: lồng thì ô tìm nhanh và bước cắt bớt hàng của mục không còn nhận ra
  hàng nữa. Bản đầu chỉ lùi bằng ký tự `↳` — nhìn ra một danh sách phẳng dài thượt, không thấy hàng
  nào thuộc hàng nào.
- **MiniApp là MỤC RIÊNG, không nằm trong "Máy & môi trường".** Lý do đo được: mục chung có **bốn khối
  `.fll-rank`** (bảng, danh sách trường đổi, danh sách miniapp) mà `sectionRowContainer()` chỉ gỡ được
  **đúng một** khối bọc — nhiều khối thì nó đếm ra 4 "hàng", dưới ngưỡng 6 nên mục đó **không bao giờ**
  được chèn ô tìm và cũng không bao giờ bị cắt bớt. Tách ra thì mục MiniApp có đúng một khối, tự có ô
  tìm, tự bị cắt ở 12 hàng, có badge riêng, và **mặc định thu lại** như mọi mục khác.
- **Ô tìm: hàng con đi theo hàng cha, CẢ HAI CHIỀU.** Gõ tên miniapp thì mấy hàng bản build của nó phải
  còn (chữ trong hàng con không hề chứa tên app), mà gõ số build thì hàng miniapp chứa nó cũng phải còn
  — không thì hàng build hiện ra trơ trọi, không biết của app nào. Phải quét **hai lượt**: lượt một
  chưa biết hàng con phía sau có khớp không. Đo trong Chrome: gõ `ngan_hang` ra hàng app + 2 hàng
  build; gõ `3449` ra hàng app `quy_dau_tu` + 2 hàng build có số đó.
