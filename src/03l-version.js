// @ts-check
// "đang chạy bản nào, có gì mới, và có bản mới hơn không"
//
// Tool đến tay người dùng qua hai đường: WebAdmin nhúng sẵn bản rút gọn, và bản extension của người đang
// sửa tool. Không đường nào báo cho người dùng rằng panel vừa đổi — tính năng mới nằm đó mà không ai biết
// để dùng. Không gọi mạng để hỏi "có bản mới không" (README cam kết tool không gọi API), nên "mới" có hai
// nghĩa đo được ngay trên máy:
//   1. bản đang chạy khác bản người dùng đã xem "Có gì mới" lần trước (localStorage) — chấm báo;
//   2. bản còn lại cùng tab (trang vs extension) build SAU bản đang chạy — tức đang dùng bản cũ hơn cái
//      trang chở sẵn. Mỗi bản ghi giờ build của mình lên thẻ html, kể cả bản thua quyền (xem 05-boot).
// LENS_BUILD do tools/build-stamp.js sinh ra ở src/00-build.js.

const BUILD_SEEN_KEY = 'fll-seen-build';
const BUILD_ATTR_PREFIX = 'data-fll-build-';

function readSeenBuild() {
  try {
    return Number(localStorage.getItem(BUILD_SEEN_KEY)) || 0;
  } catch (error) {
    return 0;
  }
}

function markBuildSeen() {
  try {
    localStorage.setItem(BUILD_SEEN_KEY, String(LENS_BUILD.builtTs));
  } catch (error) {
    // Chế độ ẩn danh / storage bị chặn: chấm báo sẽ còn đó, không hỏng gì khác.
  }
}

// Chưa từng xem cũng tính là mới: người dùng lần đầu thấy panel đổi cũng cần biết chỗ xem có gì mới.
function isBuildUnseen() {
  return readSeenBuild() < LENS_BUILD.builtTs;
}

// Hạng truyền vào chứ không đọc LENS_RANK: hằng đó khai ở 05-boot, file nối SAU file này.
function publishBuildStamp(rank) {
  document.documentElement.setAttribute(BUILD_ATTR_PREFIX + rank, String(LENS_BUILD.builtTs));
}

// Giờ build của bản còn lại nếu nó MỚI HƠN bản đang chạy, không thì 0.
function newerSiblingBuild(rank) {
  const other = Number(document.documentElement.getAttribute(BUILD_ATTR_PREFIX + (rank === 2 ? 1 : 2)));
  return other > LENS_BUILD.builtTs ? other : 0;
}

// "23/09 11:29" — đủ để so hai bản bằng mắt; ngày đầy đủ và mã băm nằm trong chú giải.
function buildShortLabel(ts) {
  return formatStamp(ts).slice(0, 5) + ' ' + formatStamp(ts).slice(11, 16);
}

function versionChipHtml(rank) {
  const unseen = isBuildUnseen();
  const newer = newerSiblingBuild(rank);
  const tip = 'Bản build ' + formatStamp(LENS_BUILD.builtTs).slice(0, 16) + ' · ' + LENS_BUILD.hash +
    (newer ? '\nBản ' + (rank === 2 ? 'nhúng trong trang' : 'extension') + ' build lúc ' +
      formatStamp(newer).slice(0, 16) + ' — mới hơn bản đang chạy.' : '') +
    '\nBấm để xem có gì mới.';
  return '<button class="fll-ver" data-act="showChangelog" data-tip="' + escapeHtml(tip) + '">' +
    escapeHtml(buildShortLabel(LENS_BUILD.builtTs)) +
    (unseen || newer ? '<i class="fll-ver-dot"></i>' : '') + '</button>';
}

// Chữ gắn thêm vào pill khi có gì đáng mở. Pill là thứ duy nhất người dùng thấy khi panel thu gọn.
function versionPillNote(rank) {
  if (newerSiblingBuild(rank)) return ' · <b style="color:var(--acc)">có bản mới hơn</b>';
  return isBuildUnseen() ? ' · <b style="color:var(--acc)">bản mới</b>' : '';
}

function renderChangelogSheet(rank) {
  const seen = readSeenBuild();
  const seenDate = seen ? formatDate(seen).split('/').reverse().join('-') : '';
  const newer = newerSiblingBuild(rank);
  const note = newer
    ? '<div class="fll-note"><span>&#9888;</span><div>Bản ' +
      (rank === 2 ? 'nhúng trong trang' : 'extension') + ' build lúc <b>' +
      escapeHtml(formatStamp(newer).slice(0, 16)) + '</b>, mới hơn bản đang chạy (' +
      escapeHtml(formatStamp(LENS_BUILD.builtTs).slice(0, 16)) + ').' +
      (rank === 2 ? ' Kéo code mới rồi chạy ./build.sh và reload extension.' : '') + '</div></div>'
    : '';
  const days = LENS_BUILD.changes.map((day) => {
    const isNew = !seenDate || day.date > seenDate;
    return '<div class="fll-subh"><b>' + escapeHtml(day.date.split('-').reverse().join('/')) + '</b>' +
      (isNew ? ' <i class="fll-chg-new">mới</i>' : '') + '</div>' +
      '<ul class="fll-chg">' + day.items.map((item) => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul>';
  }).join('');
  openSheet('Có gì mới', 'Bản build ' + formatStamp(LENS_BUILD.builtTs).slice(0, 16) + ' · ' + LENS_BUILD.hash,
    note + (days || '<div class="fll-empty">Bản build này không mang nhật ký thay đổi.</div>'));
  markBuildSeen();
}
