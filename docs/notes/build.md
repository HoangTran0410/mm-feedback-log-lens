> Ghi chú cho agent sửa repo, tách từ CLAUDE.md. Mọi con số ở đây là số ĐÃ ĐO trên log thật hoặc trên
> trang demo; chỗ nào chỉ là suy luận thì ghi **CHƯA XÁC MINH**. Đọc file này trước khi sửa module
> tương ứng, và ghi số đo mới vào đây chứ không vào CLAUDE.md.

# Build, kiểm kiểu, test, ảnh chụp

File: `build.sh`, `tsconfig.json`, `test/run.js`, `test/fixture.js`, `test/demo-log.js`.

## Log thật và ảnh chụp

**Không commit log thật, không chụp ảnh trang thật.** `.gitignore` chặn `*.yml`, `*.log`, `*.har`,
`*.png` vì log feedback chứa số điện thoại, token, mã giao dịch của người dùng thật — và ảnh chụp thì
lộ nguyên văn. Ngoại lệ duy nhất là `docs/*.png`, chụp trên log **bịa** do `test/demo-log.js` sinh ra.
Muốn cập nhật ảnh:

```sh
node test/demo-log.js /tmp/demo.html && cp extension/lens.js /tmp/lens.js
cd /tmp && python3 -m http.server 8791     # phải qua http, file:// không chạy được extension
```

Chụp thì **thu cửa sổ trình duyệt xuống ~1000px trước đã**. Nếu cửa sổ đang fullscreen macOS và không co
được (đã gặp: `resize_window` báo thành công mà `innerWidth` vẫn 1920) thì mẹo thay thế: phóng riêng panel
bằng CSS `zoom` (`panel.style.zoom = 1920/1568` hoặc nhỏ hơn nếu chiều cao không đủ) rồi đặt nó sát mép
trái — bộ chụp co cả khung về 1568 nên panel về đúng ~1:1. Ảnh `docs/tong-quan.png` hiện tại chụp bằng cách
đó với `zoom = 1.08` (viewport chỉ cao 723px). Bộ chụp màn hình có giới hạn bề ngang
(~1568px); cửa sổ rộng hơn thì ảnh bị thu nhỏ rồi phóng lại — mờ, và vùng cắt lệch đi vì toạ độ đo
bằng px CSS còn ảnh đã bị co. Cửa sổ hẹp hơn giới hạn đó thì tỉ lệ 1:1, cắt đúng khung panel.

Test fixture (`test/fixture.js`) cũng bịa hoàn toàn, nhưng tái tạo đúng những ĐẶC TÍNH đã gặp trên log
thật: ghi lặp, `trace_id` trùng, popup ở mức INFO, giá trị có dấu phẩy bên trong.

## Build lại

```sh
./build.sh
```

Nối `src/*.js` theo thứ tự tên file thành một IIFE rồi xuất **hai** file:

- `extension/lens.js` — bản đọc được. Extension nạp bản này, và mọi phép thử chạy trên nó.
- `extension/lens.min.js` — bản rút gọn, **đây là bản gửi cho WebAdmin**. Trang đó chở file này cho
  người dùng thật nên kích thước là chuyện của họ; còn debug tool thì cần đọc được stack trace.

Đo trên bản build hiện tại: **371 579 → 155 536 bytes** (−58%), gzip **109 630 → 47 243** (−57%),
brotli **89 478 → 41 260** (−54%). Nói rõ vì dễ nhầm: con số "hơn 300KB" là kích thước file chưa nén —
thứ đi qua đường truyền là bản nén, tức ~90–110KB trước khi rút gọn.

Hai đầu ra này KHÁC với `dist/` ngày xưa (một bản sao thủ công, đã bỏ): chúng sinh ra trong cùng một
lần build từ cùng một nguồn nên không lệch nhau được.

Bước rút gọn **không bắt buộc**, cùng lý do với `tsc`: không có `esbuild` (kể cả qua `npx`) thì báo rồi
đi tiếp, `extension/lens.js` vẫn là đầu ra chính. Đã kiểm không có chỗ nào phụ thuộc tên hàm/biến lúc
chạy (`.name` trong `src/` toàn là field của object dữ liệu, không có `eval`/`new Function`), và không
bật `--mangle-props` nên tên thuộc tính giữ nguyên.

**Bộ test KHÔNG chạy được trên bản rút gọn**: harness lấy hàm ra bằng cách chèn một dòng
`globalThis.__LENS={analyzeLog,...}` — toàn tên, mà minify đổi hết tên. Vì vậy bản rút gọn phải được
**thử tay trên trang demo**: mở panel, đi qua cả năm tab, lọc, mở tấm trượt payload, rê chuột trên bảng
log, và xem console có lỗi nào không.

*Một lần suýt kết luận sai, ghi lại kẻo lặp:* lúc thử bản rút gọn, mục Call HTTP hiện mọi call là
"no res" → tưởng minify làm hỏng ghép request/response. Thật ra lúc đó **vẫn còn bộ lọc regex đang
bật**, mà mục HTTP đọc theo view đang lọc — chỉ dòng request khớp bộ lọc đó nên mọi call mất response.
Bisect bằng ba biến thể (`--minify-whitespace`, `--minify-identifiers`, `--minify-syntax`) và cả bản
gốc: cả bốn đều ra **70/70 call có response**. Thử bản rút gọn thì phải thử trên trạng thái SẠCH.

Build kiểm cú pháp (`node --check`), **kiểm kiểu** (`tsc --noEmit`) và chạy bộ test (`node test/run.js`).

Từng có thêm một bước ghi số liệu bản build (KB, số dòng nguồn, số phép thử) vào khối
`<!-- build-stats -->` trong README — sinh ra vì hồi đó số gõ tay: README ghi bookmarklet "~114KB"
trong khi thực tế đã 177KB, sai suốt một thời gian dài mà không ai biết. Nay **README không mang con
số nào** (con số và tên tính năng để trong README thì cũ dần theo từng lần sửa), nên bước đó bỏ luôn.
Cần số liệu thì đọc đầu ra của chính `./build.sh`. Thêm số vào README là quay lại đúng cái bẫy cũ.

**Kiểm kiểu mà không đổi ngôn ngữ.** Mỗi file `src/*.js` mở đầu bằng `// @ts-check`, cấu hình ở
`tsconfig.json` với `noEmit` — nên đây thuần tuý là một lớp kiểm, không có bước biên dịch, `dist/`
không đổi một byte, và mã vẫn là JavaScript đọc thẳng được.

Nó hoạt động được đúng nhờ cùng một tính chất mà `build.sh` dựa vào: các file `src/*.js` **không có
`import`/`export`**, nên TypeScript coi chúng là *script* dùng chung một global scope — khớp y hệt việc
`build.sh` bọc tất cả vào một IIFE. Không cần thêm `import` nào để chúng thấy nhau.

`build.sh` chỉ chạy `tsc` **nếu máy có sẵn**, không có thì báo rồi đi tiếp — build phải chạy được trên
máy chỉ cài `node`. Không thêm `package.json`, không thêm dependency lúc chạy.

Lần bật đầu tiên nó bắt được 8 lỗi trên ~4400 dòng, trong đó hai chỗ đáng sửa thật chứ không phải
nhiễu kiểu: một biến `data` khai báo rồi không dùng, và `origin.committedLeft` được gán thêm sau khi
tạo object thay vì khai báo hẳn trong đó — kiểu gõ sai một chữ là hỏng im lặng. Còn lại là chỗ cần
nói cho trình kiểm biết rằng phần tử đang thao tác là ô nhập.

`build.sh` nối mọi file trong `src/` theo thứ tự tên, nên thêm module chỉ cần đặt tên đúng chỗ.
Hai file trong `test/` không phải test: `test/fixture.js` sinh log bịa cho bộ test, `test/demo-log.js`
sinh log bịa **to hơn nhiều** để chụp ảnh cho README.

## Bản build và "Có gì mới"

`build.sh` gọi `tools/build-stamp.js` trước khi nối: băm `src/*.js` (trừ `00-build.js`) + `CHANGELOG.md`,
sinh `src/00-build.js` (gitignore) chứa `LENS_BUILD = { hash, builtTs, changes }`. `builtTs` nhớ trong
`extension/build-stamp.json` (commit) và chỉ đổi khi mã băm đổi — đo: build hai lần liên tiếp ra
`lens.js` cùng md5. Cố ý KHÔNG dùng hash git: artifact được commit cùng commit với mã nguồn, lúc build
chưa có hash của commit đó.

Panel (`03l-version.js`): chip giờ build ở header, bấm mở tấm "Có gì mới" (3 ngày gần nhất). Chấm báo khi
(1) chưa xem bản này (`localStorage['fll-seen-build']`) hoặc (2) bản còn lại cùng tab build SAU bản đang
chạy — mỗi bản ghi `data-fll-build-<hạng>` lên thẻ html ngay lúc nạp, kể cả bản sẽ thua quyền. Không gọi
mạng. Thử tay trên trang demo: chip có chấm, bấm ra 12 mục / 3 ngày, chấm tắt. Ca (2) trên trang admin
thật (bản trang nạp SAU khi bản extension đã vẽ header) **CHƯA XÁC MINH**: chip vẽ lúc mount, pill tính
lại mỗi lần thu gọn.
