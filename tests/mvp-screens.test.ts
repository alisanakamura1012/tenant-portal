import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AnswerView } from "@/app/ask/answer-view";
import { EXAMPLES } from "@/app/ask/examples";
import AskPage from "@/app/ask/page";
import Home from "@/app/page";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "sid" ? { name, value: "otemachi" } : undefined) }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({}) }));

beforeEach(() => {
  const { sqlite, d1 } = createFakeDb();
  sqlite.exec("INSERT INTO sessions (id, building_id, expires_at) VALUES ('otemachi', 2, datetime('now', '+1 minute'))");
  vi.mocked(getDb).mockReturnValue(d1 as unknown as D1Database);
});

const linksOf = (html: string) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

describe("ホーム", () => {
  it("質問の例と、緊急のときの案内を出す", async () => {
    const html = renderToStaticMarkup(await Home());

    for (const example of EXAMPLES) expect(html).toContain(example);
    expect(html).toContain("緊急のとき");
  });

  it("リンクは、MVP の画面と電話だけにする", async () => {
    const links = linksOf(renderToStaticMarkup(await Home()));

    for (const link of links) expect(link).toMatch(/^(\/|\/ask(\?q=.+)?|tel:\d+)$/);
  });
});

describe("相談する", () => {
  const open = async (q?: string | string[]) =>
    renderToStaticMarkup(await AskPage({ searchParams: Promise.resolve({ q }) }));

  it("ホームで選んだ質問の例を、入力の欄に入れておく", async () => {
    expect(await open(EXAMPLES[0])).toMatch(new RegExp(`<textarea[^>]*>${EXAMPLES[0]}</textarea>`));
  });

  it.each([["例にない文", "勝手な文"], ["同じ名前が2つ", [EXAMPLES[0], "x"]]])(
    "URL が %s なら、入力の欄は空にする",
    async (_name, q) => {
      expect(await open(q)).toMatch(/<textarea[^>]*><\/textarea>/);
    },
  );

  it.each([
    ["high", "緊急"],
    ["medium", "急ぎ"],
    ["low", null],
  ] as const)("緊急度が %s なら、回答に付ける印は %s", (urgency, badge) => {
    const result = { answer: "回答です。", urgency, category: "水回り" as const, source_page: null, sources: [] };
    const html = renderToStaticMarkup(createElement(AnswerView, { result }));

    expect(html).toContain("水回り");
    expect(["緊急", "急ぎ"].filter((text) => html.includes(text))).toEqual(badge ? [badge] : []);
  });
});
