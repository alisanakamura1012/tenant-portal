import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerView } from "@/app/ask/answer-view";
import AskPage from "@/app/ask/page";
import ManualPage from "@/app/manual/page";
import Home from "@/app/page";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";

// ブラウザが送ってくる sid の Cookie の代わり
const browser = vi.hoisted(() => ({ sid: undefined as string | undefined }));

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "sid" && browser.sid ? { name, value: browser.sid } : undefined),
  }),
}));
// 本物の redirect と同じように、エラーを投げて、そこで画面を作るのをやめる
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`移動先：${path}`);
  },
  useRouter: () => ({}),
}));

beforeEach(() => {
  const { sqlite, d1: fakeD1 } = createFakeDb();
  sqlite.exec(`
    INSERT INTO sessions (id, building_id, expires_at) VALUES
      ('yuraku', 1, datetime('now', '+1 minute')),
      ('expired', 1, datetime('now', '-1 second'));
    INSERT INTO manual_pages (building_id, page, title, content) VALUES
      (1, 16, 'ゴミ・廃棄物', '地下2階の塵芥処理室'),
      (1, 3, '空調時間', '<事務所>土曜日 9:00~15:00'),
      (2, 24, '13-1 定期停電の作業内容', '大手町の本文');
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
  browser.sid = "yuraku";
});

describe("マニュアルの画面", () => {
  it("ログインしたビルの全ページを、番号の順に、#p3 で開ける形で表示する", async () => {
    const html = renderToStaticMarkup(await ManualPage());

    expect(html).toContain("有楽町Aビル");
    expect(html).toContain('id="p3"');
    expect(html).toContain("地下2階の塵芥処理室");
    expect(html.indexOf('id="p3"')).toBeLessThan(html.indexOf('id="p16"'));
  });

  it("ほかのビルのページは表示しない", async () => {
    const html = renderToStaticMarkup(await ManualPage());

    expect(html).not.toContain("定期停電");
    expect(html).not.toContain("大手町");
  });

  it("本文の < > は、文字として表示する", async () => {
    expect(renderToStaticMarkup(await ManualPage())).toContain("&lt;事務所&gt;土曜日 9:00~15:00");
  });
});

describe("ログインしていないとき", () => {
  it.each([
    ["相談する", AskPage, undefined],
    ["相談する", AskPage, "expired"],
    ["マニュアル", ManualPage, undefined],
    ["マニュアル", ManualPage, "expired"],
  ])("%s の画面を開くと、ログインの画面に移す", async (_name, page, sid) => {
    browser.sid = sid;

    await expect(page()).rejects.toThrow("移動先：/login");
  });
});

it("ホームから、相談する画面に進める", async () => {
  expect(renderToStaticMarkup(await Home())).toContain('href="/ask"');
});

it("相談する画面に、ログインしたビルの名前と電話番号と、質問の欄を出す", async () => {
  const html = renderToStaticMarkup(await AskPage());

  expect(html).toContain("有楽町Aビル");
  expect(html).toContain("03-0000-0000");
  expect(html).toContain("<textarea");
  expect(html).not.toContain("大手町Aビル");
});

describe("回答の表示", () => {
  const answer = {
    answer: "土曜日は 9:00〜15:00 です。",
    urgency: "low" as const,
    category: "空調" as const,
    source_page: 3,
    sources: [{ page: 3, title: "空調時間", quote: "・土曜日 9:00~15:00" }],
  };

  it("回答と、根拠の番号・題・引用と、新しいタブで開くリンクを出す", () => {
    const html = renderToStaticMarkup(createElement(AnswerView, { result: answer }));

    expect(html).toContain("土曜日は 9:00〜15:00 です。");
    expect(html).toContain("p.3");
    expect(html).toContain("空調時間");
    expect(html).toContain("・土曜日 9:00~15:00");
    expect(html).toMatch(/<a [^>]*href="\/manual#p3"[^>]*target="_blank"|<a [^>]*target="_blank"[^>]*href="\/manual#p3"/);
    expect(html).toContain("マニュアルの p.3 を開く");
  });

  it("引用が null でも、リンクは出す", () => {
    const result = { ...answer, sources: [{ page: 3, title: "空調時間", quote: null }] };
    const html = renderToStaticMarkup(createElement(AnswerView, { result }));

    expect(html).not.toContain("<blockquote");
    expect(html).toContain("/manual#p3");
  });

  it("根拠がなければ「なし」と出し、マニュアルへのリンクは出さない", () => {
    const result = { ...answer, source_page: null, sources: [] };
    const html = renderToStaticMarkup(createElement(AnswerView, { result }));

    expect(html).toContain("根拠");
    expect(html).toContain("なし");
    expect(html).not.toContain("/manual");
  });

  it("AI の回答の中の HTML は、文字として表示する", () => {
    const result = { ...answer, answer: "<script>alert(1)</script>" };

    expect(renderToStaticMarkup(createElement(AnswerView, { result }))).not.toContain("<script>");
  });
});
