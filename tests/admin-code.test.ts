import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 30_000 });

// 手元の seed/ に書き出さないように、一時フォルダの中で動かす
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "admin-code-test-"));
  mkdirSync(join(dir, "seed"));
  cpSync("seed/buildings.json", join(dir, "seed/buildings.json"));
  cpSync("seed/manuals", join(dir, "seed/manuals"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const run = (script: string, ...args: string[]) =>
  spawnSync(process.execPath, [resolve(`scripts/${script}.mts`), ...args], { cwd: dir, encoding: "utf8" });
const sqlPath = () => join(dir, "seed/admin-code.sql");
const sha256 = (code: string) => createHash("sha256").update(code).digest("hex");

const adminHashes = (suffix: string) => [
  { name: "有楽町Aビル", hash: sha256(`YURAKU-ADMIN-${suffix}`) },
  { name: "大手町Aビル", hash: sha256(`OTEMACHI-ADMIN-${suffix}`) },
  { name: "丸の内Aビル", hash: sha256(`MARUNOUCHI-ADMIN-${suffix}`) },
];

// 本物と同じ表を作り、npm run seed -- 2026 の SQL を入れたデータベース
function seededDb() {
  const db = new DatabaseSync(":memory:");
  for (const file of ["0001_init", "0002_admin"]) db.exec(readFileSync(`migrations/${file}.sql`, "utf8"));
  expect(run("seed", "2026").status).toBe(0);
  db.exec(readFileSync(join(dir, "seed/seed.sql"), "utf8"));
  return db;
}
const readAdmin = (db: DatabaseSync) =>
  db.prepare("SELECT name, admin_code_hash AS hash FROM buildings ORDER BY id").all().map((row) => ({ ...row }));
const readOthers = (db: DatabaseSync) =>
  ["SELECT id, name, access_code_hash, center_phone FROM buildings", "SELECT * FROM manual_pages", "SELECT * FROM faqs"].map(
    (sql) => db.prepare(sql).all(),
  );

it("npm run seed は、3つのビルのすべてに管理者用のコードを付ける", () => {
  expect(readAdmin(seededDb())).toEqual(adminHashes("2026"));
});

it("npm run admin-code は、3つのビルの管理者用のコードだけを変える（小文字は大文字にそろえる）", () => {
  const db = seededDb();
  const before = readOthers(db);

  expect(run("admin-code", "example-Moji99").status).toBe(0);
  db.exec(readFileSync(sqlPath(), "utf8"));

  expect(readAdmin(db)).toEqual(adminHashes("EXAMPLE-MOJI99"));
  expect(readOthers(db)).toEqual(before);
});

it("決めた文字は、画面にも SQL にも出さない", () => {
  const { stdout, stderr } = run("admin-code", "EXAMPLEMOJI99");

  expect(stdout).toContain("OTEMACHI-ADMIN-");
  expect(stdout + stderr + readFileSync(sqlPath(), "utf8")).not.toMatch(/EXAMPLEMOJI99/i);
});

it.each([
  ["書き忘れ", []],
  ["空白が入っている", ["ABC 123"]],
  ["全角の文字", ["あいう"]],
  ["長すぎる", ["A".repeat(65)]],
  ["2つに分かれている", ["ABC", "123"]],
])("%s なら、SQL を作らずに使い方を出す", (_name, args) => {
  const { status, stderr } = run("admin-code", ...args);

  expect(status).toBe(1);
  expect(stderr).toContain("使い方");
  expect(existsSync(sqlPath())).toBe(false);
});

it("12文字より短ければ、本番では長くするように注意を出す", () => {
  expect(run("admin-code", "2026").stdout).toContain("注意");
  expect(run("admin-code", "EXAMPLEMOJI99").stdout).not.toContain("注意");
});
