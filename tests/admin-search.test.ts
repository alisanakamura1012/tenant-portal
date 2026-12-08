import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AllPage from "@/app/admin/all/page";
import UnresolvedPage from "@/app/admin/page";
import ResolvedPage from "@/app/admin/resolved/page";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "sid" ? { name, value: "admin" } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({}) }));

beforeEach(() => {
  const { sqlite, d1: fakeD1 } = createFakeDb();
  sqlite.exec(readFileSync("migrations/0002_admin.sql", "utf8"));
  // 有楽町Aビル（1）の解決率は、解決した2 ÷（解決した2＋解決しなかった2＋該当なし1）＝ 40%
  sqlite.exec(`
    INSERT INTO sessions (id, building_id, expires_at, role) VALUES ('admin', 1, datetime('now', '+1 minute'), 'admin');
    INSERT INTO inquiries (building_id, question, answer, urgency, source_page, resolved) VALUES
      (1, '未解決：空調が寒い', '温度を変えられます。', 'low', 3, 0),
      (1, '未回答：土曜日は涼しいですか', '空調の時間は 9:00〜15:00 です。', 'low', 3, NULL),
      (1, '未解決：近くのランチの店', '見つかりませんでした。', 'low', NULL, NULL),
      (1, '未解決：会議室が暑い', '空調の操作盤で変えられます。', 'low', 3, 0),
      (1, '解決：空調の延長', '申請書を出します。', 'low', 3, 1),
      (1, '解決：ゴミの場所', '地下2階です。', 'low', 16, 1),
      (1, '緊急：空調から煙', '119番に通報してください。', 'high', NULL, NULL),
      (2, '大手町：空調が寒い', '大手町の回答です。', 'low', 3, 0),
      (2, '大手町：空調の延長', '大手町の回答です。', 'low', 3, 1);
  `);
  // fake-db の D1 に、何行も読む all を足す
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number | null)[]) => ({
        ...fakeD1.prepare(sql).bind(...values),
        all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
      }),
    }),
  };
  vi.mocked(getDb).mockReturnValue(d1 as unknown as D1Database);
});

type Page = (props: { searchParams: Promise<{ q?: string | string[] }> }) => ReturnType<typeof UnresolvedPage>;
const open = async (page: Page, q?: string | string[]) =>
  renderToStaticMarkup(await page({ searchParams: Promise.resolve({ q }) }));

// 一覧に出ている質問を取り出し、くらべやすいように並べ替える
const questionsIn = (html: string) =>
  [...html.matchAll(/<td[^>]*data-col="question"[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]).sort();

it("条件1：未解決ページで「空調」と検索すると、未解決で、質問か回答に「空調」を含むものだけを出す", async () => {
  expect(questionsIn(await open(UnresolvedPage, "空調"))).toEqual(
    ["未解決：空調が寒い", "未解決：会議室が暑い"].sort(),
  );
});

it("条件2：解決済みページで「空調」と検索すると、解決済みで、質問か回答に「空調」を含むものだけを出す", async () => {
  expect(questionsIn(await open(ResolvedPage, "空調"))).toEqual(["解決：空調の延長"]);
  expect(questionsIn(await open(ResolvedPage, "地下2階"))).toEqual(["解決：ゴミの場所"]);
});

it.each([["検索しない", undefined], ["空調", "空調"], ["寒い", "寒い"], ["合う質問がない", "駐輪場"]])(
  "条件3：未解決ページの解決率は、検索しても変わらない（%s）",
  async (_name, q) => {
    expect(await open(UnresolvedPage, q)).toContain("40%（2/5）");
  },
);

describe.each([
  ["未解決", UnresolvedPage, "/admin", 3],
  ["解決済み", ResolvedPage, "/admin/resolved", 2],
] as const)("%sページ", (_label, page, path, total) => {
  it("条件4：合う質問がなければ「該当する質問はありません」と出す", async () => {
    const html = await open(page, "駐輪場");

    expect(html).toContain("該当する質問はありません");
    expect(questionsIn(html)).toEqual([]);
  });

  it("「すべて」と同じ見た目の検索バーを、見出しと一覧の間に置き、同じページの中を探す", async () => {
    const searchBar = (html: string) => html.match(/<form role="search"[^]*?<\/form>/)?.[0] ?? "検索バーなし";
    const html = await open(page, "空調");

    expect(searchBar(html)).toContain(`action="${path}"`);
    expect(searchBar(html)).toContain('value="空調"');
    expect(searchBar(html)).toBe(searchBar(await open(AllPage, "空調")).replace('action="/admin/all"', `action="${path}"`));
    expect(html.indexOf("</h1>")).toBeLessThan(html.indexOf("<form"));
    expect(html.indexOf("<form")).toBeLessThan(html.indexOf("<table"));
  });

  it.each([["空白だけ", "  "], ["同じ名前が2つ", ["空調", "x"]]])("%s なら、検索しない", async (_name, q) => {
    expect(questionsIn(await open(page, q))).toHaveLength(total);
  });
});
