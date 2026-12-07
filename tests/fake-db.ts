import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

// テスト用の、D1 の代わりのデータベース（メモリの中だけにあり、テストが終わると消える）。
// 表は本物と同じ migrations/0001_init.sql で作り、見本の2つのビルを入れる
export function createFakeDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("migrations/0001_init.sql", "utf8"));

  const addBuilding = sqlite.prepare(
    "INSERT INTO buildings (id, name, access_code_hash, center_phone) VALUES (?, ?, ?, ?)",
  );
  // ハッシュの作り方は scripts/seed.mts と同じ
  const sha256 = (code: string) => createHash("sha256").update(code).digest("hex");
  addBuilding.run(1, "有楽町Aビル", sha256("YURAKU-2026"), "03-0000-0000");
  addBuilding.run(2, "大手町Aビル", sha256("OTEMACHI-2026"), "03-9999-9999");

  // D1 の書き方（prepare → bind → first / run）のうち、アプリで使うものだけをまねる
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number | null)[]) => ({
        first: async () => sqlite.prepare(sql).get(...values) ?? null,
        run: async () => sqlite.prepare(sql).run(...values),
      }),
    }),
  };
  return { sqlite, d1 };
}
