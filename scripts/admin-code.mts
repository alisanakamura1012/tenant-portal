// 使い方：npm run admin-code -- 決めた文字
// seed/buildings.json のビルごとに、管理者用のコード（YURAKU-ADMIN-決めた文字 など）を入れる SQL を、seed/admin-code.sql に書き出す。
// 変えるのは管理者用のコードだけ。入居者用のコード、マニュアル、よくある質問は変えない。
// 入れるのは wrangler：npx wrangler d1 execute tenant-portal-db --local --file=seed/admin-code.sql（本番は --remote）
// 決めた文字は秘密の値なので、画面にも SQL にも出さない（SQL に入るのは、元に戻せない形のハッシュだけ）。
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const SAFE_LENGTH = 12; // 本番で使うときの、短くてもこれだけの長さ（docs/backlog.md の14番）

const args = process.argv.slice(2);
// ログインの処理（src/schemas/session.ts）は、入れたコードを大文字にそろえるので、ここでも大文字にする
const suffix = (args[0] ?? "").toUpperCase();
if (args.length !== 1 || !/^[A-Z0-9-]{1,64}$/.test(suffix)) {
  console.error("使い方：npm run admin-code -- 決めた文字（半角の英数字と - だけで、64文字まで。空白は使えません）");
  process.exit(1);
}

const { buildings } = JSON.parse(readFileSync("seed/buildings.json", "utf8")) as {
  buildings: { name: string; code_prefix: string }[];
};
const sql = buildings.map(({ name, code_prefix }) => {
  const hash = createHash("sha256").update(`${code_prefix}-ADMIN-${suffix}`).digest("hex");
  return `UPDATE buildings SET admin_code_hash = '${hash}' WHERE name = '${name.replaceAll("'", "''")}';`;
});
writeFileSync(
  "seed/admin-code.sql",
  ["-- npm run admin-code で作ったファイル（手で直さない）。管理者用のコードのハッシュだけを変える", ...sql, ""].join("\n"),
);

console.log("seed/admin-code.sql を作りました（まだデータベースには入っていません）");
for (const { name, code_prefix } of buildings) console.log(`  ${name}：${code_prefix}-ADMIN-（決めた文字）`);
if (suffix.length < SAFE_LENGTH) {
  console.log(`注意：決めた文字が短いです。本番では、当てられないように${SAFE_LENGTH}文字以上にしてください`);
}
