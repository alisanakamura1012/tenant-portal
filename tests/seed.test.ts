import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

// マニュアルの文字を取り出すのに時間がかかるので、長めに待つ
vi.setConfig({ testTimeout: 30_000 });

// 手元の seed/seed.sql を書き換えないように、seed/ を写した一時フォルダの中で動かす
let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "seed-test-"));
  cpSync("seed", join(dir, "seed"), { recursive: true });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function seed(...args: string[]) {
  const output = execFileSync(process.execPath, [resolve("scripts/seed.mts"), ...args], { cwd: dir, encoding: "utf8" });
  return { output, sql: readFileSync(join(dir, "seed/seed.sql"), "utf8") };
}

const sha256 = (code: string) => createHash("sha256").update(code).digest("hex");
const setsAdminCode = (code: string) => `SET admin_code_hash = '${sha256(code)}'`;

it("2つ目の文字を付けると、管理者用のコードだけを別にできる", () => {
  const { output, sql } = seed("2026", "K7QX2M9RT4WB");

  expect(sql).toContain(sha256("YURAKU-2026"));
  expect(sql).toContain(setsAdminCode("YURAKU-ADMIN-K7QX2M9RT4WB"));
  expect(sql).not.toContain(sha256("YURAKU-ADMIN-2026"));
  expect(output).toContain("YURAKU-ADMIN-K7QX2M9RT4WB");
});

it("小文字で指定しても、ログインの処理に合わせて大文字のコードにする", () => {
  expect(seed("2026", "k7qx2m9rt4wb").sql).toContain(setsAdminCode("YURAKU-ADMIN-K7QX2M9RT4WB"));
});

it("2つ目を書かなければ、いままでどおり同じ文字を付ける", () => {
  expect(seed("2026").sql).toContain(setsAdminCode("YURAKU-ADMIN-2026"));
});
