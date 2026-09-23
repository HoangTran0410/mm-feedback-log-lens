// sinh src/00-build.js: dấu bản build và phần "Có gì mới" nhúng vào panel. build.sh gọi file này.
//
// Dấu bản build là MÃ BĂM nội dung src/*.js, không phải git commit: artifact (extension/lens.js) được
// commit CÙNG commit với mã nguồn, nên lúc build chưa có hash của commit đó — nhúng hash HEAD là luôn chậm
// một nhịp. Giờ build chỉ đổi khi mã băm đổi (nhớ trong extension/build-stamp.json, file này commit), nên
// build lại mà không sửa gì thì lens.js ra y hệt, không sinh diff.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = path.join(__dirname, '..');
const STAMP = path.join(REPO, 'extension', 'build-stamp.json');
const OUT = path.join(REPO, 'src', '00-build.js');
const CHANGELOG_DAYS = 3;

const sources = fs.readdirSync(path.join(REPO, 'src'))
  .filter((name) => name.endsWith('.js') && name !== '00-build.js')
  .sort();
const hasher = crypto.createHash('sha256');
sources.forEach((name) => hasher.update(fs.readFileSync(path.join(REPO, 'src', name))));
const changelogText = fs.existsSync(path.join(REPO, 'CHANGELOG.md'))
  ? fs.readFileSync(path.join(REPO, 'CHANGELOG.md'), 'utf8') : '';
hasher.update(changelogText);
const hash = hasher.digest('hex').slice(0, 8);

let stamp = null;
try {
  stamp = JSON.parse(fs.readFileSync(STAMP, 'utf8'));
} catch (error) {
  stamp = null;
}
if (!stamp || stamp.hash !== hash) {
  stamp = { hash, builtTs: Date.now() };
  fs.writeFileSync(STAMP, JSON.stringify(stamp, null, 2) + '\n');
}

// "## YYYY-MM-DD" rồi các dòng "- ". Bỏ dấu ** và ` của markdown: panel in chữ thường.
const days = [];
changelogText.split('\n').forEach((line) => {
  const day = /^##\s+(\d{4}-\d{2}-\d{2})\s*$/.exec(line);
  if (day) {
    days.push({ date: day[1], items: [] });
    return;
  }
  const item = /^-\s+(.+)$/.exec(line);
  if (item && days.length) days[days.length - 1].items.push(item[1].replace(/\*\*|`/g, '').trim());
});

const build = { hash: stamp.hash, builtTs: stamp.builtTs, changes: days.slice(0, CHANGELOG_DAYS) };
fs.writeFileSync(OUT, '// @ts-check\n' +
  '// SINH TỰ ĐỘNG bởi tools/build-stamp.js (build.sh gọi) — đừng sửa tay, không commit.\n' +
  'const LENS_BUILD = ' + JSON.stringify(build, null, 2) + ';\n');
console.log('bản build ' + build.hash + ' · ' + new Date(build.builtTs).toISOString());
