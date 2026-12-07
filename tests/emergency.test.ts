import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ask/route";
import { EmergencyNotice, UrgentNotice } from "@/app/ask/phone-notice";
import { getDb } from "@/src/lib/db";
import { detectEmergency, emergencyNumbers } from "@/src/lib/emergency";
import { generateAnswer } from "@/src/lib/llm";
import { CATEGORIES } from "@/src/schemas/answer";
import { createFakeDb } from "./fake-db";
import { req } from "./helpers";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/src/lib/llm", () => ({ generateAnswer: vi.fn() }));

describe("質問の言葉で、緊急を見分ける", () => {
  // 番号は docs/backlog.md の「決めたこと：緊急の分け方」の番号
  it.each([
    ["1", "天井から水が漏れています", []],
    ["1", "給湯室で水漏れです", []],
    ["1", "天井から水が垂れてきます", []],
    ["2", "トイレの水があふれています", []],
    ["2", "排水が逆流しています", []],
    ["3", "エレベーターに閉じ込められました", []],
    ["3", "エレベーターが止まって出られません", []],
    ["4", "給湯室でボヤです", ["119"]],
    ["4", "事務所から煙が出ています", ["119"]],
    ["4", "火事です", ["119"]],
    ["4", "コピー機が燃えています", ["119"]],
    ["5", "火災報知器が鳴っています。火や煙は見えません", []],
    ["5", "ガス警報器が鳴り止みません", []],
    ["6", "ガス漏れのにおいがします", []],
    ["6", "ガス臭いです", []],
    ["7", "急に停電しました", []],
    ["7", "停電です", []],
    ["8", "断水しています", []],
    ["8", "水が出ません", []],
    ["8", "水道が止まりました", []],
    ["9", "事務所に不審者がいます", ["110"]],
    ["9", "事務所に侵入された跡があります", ["110"]],
    ["9", "パソコンが盗まれました", ["110"]],
    ["10", "連絡がとれない社員がいます", ["110"]],
    ["10", "社員と連絡が取れません", ["110"]],
    ["10", "隣の区画の郵便物がたまっています", ["110"]],
    ["10", "隣の区画から異臭がします", ["110"]],
    ["11", "地震で窓ガラスが割れました", []],
    ["11", "外壁のタイルが落ちてきました", []],
    ["11", "地震で壁にひびが入りました", []],
    ["12", "入館ゲートが開きません", []],
    ["12", "エントランスが施錠できない", []],
    ["13", "機械式駐車場が故障しています", []],
    ["14", "社員が倒れました", ["119"]],
    ["14", "階段でけがをしました", ["119"]],
    ["14", "頭を打って血が出ています", ["119"]],
    ["14", "同僚の意識がありません", ["119"]],
  ])("%s：「%s」は緊急で、あわせて出す番号は %j", (_no, question, numbers) => {
    expect(detectEmergency(question)).toEqual(numbers);
  });

  it("けがと侵入が重なれば、119 と 110 の両方を出す", () => {
    expect(detectEmergency("不審者に押されて、社員がけがをしました")).toEqual(["119", "110"]);
  });

  it("半角のカタカナや、途中の空白があっても見分ける", () => {
    expect(detectEmergency("ｶﾞｽ の におい が します")).toEqual([]);
  });

  it.each([
    "土曜日も空調は使えますか？",
    "ゴミはどこに出せばいいですか？",
    "夜遅くにビルに入るには？",
    "照明が切れました",
    "近くのおすすめのランチの店は？",
    "全館停電はいつありますか？",
    "停電したらどうなりますか？",
    "断水の予定はありますか？",
    "鍵をなくして事務所に入れません",
    "給湯室のお湯が出ません",
    "トイレが流れません。水はあふれていません",
    "分電盤のブレーカーの戻し方を教えて",
    "ガスの元栓の開け方と、消火器の使い方を教えて",
    "コンセントが使えません",
    "喫煙所はどこですか？",
    "たばこの煙が気になります",
    "火災保険の書類はどこですか？",
    "火災報知器の点検はいつですか？",
    "玄関は何時に開きますか？",
    "駐車場の料金は？",
    "ゴミ箱があふれています",
    "棚が倒れました",
    "見かけがよい看板を付けたい",
    "業者さんと連絡が取れません",
    "管理センターと連絡がとれません",
  ])("「%s」は、緊急にしない", (question) => {
    expect(detectEmergency(question)).toBeNull();
  });
});

it("分類から、あわせて出す番号を決める", () => {
  const numbers = Object.fromEntries(CATEGORIES.map((c) => [c, emergencyNumbers(c)]).filter(([, n]) => n.length > 0));

  expect(numbers).toEqual({ "火災・煙": ["119"], "けが・急病": ["119"], 防犯: ["110"], 安否確認: ["110"] });
});

describe("電話番号の表示", () => {
  it("緊急：119 と管理センターの番号を、押すと電話をかけられる形で、大きく出す", () => {
    const html = renderToStaticMarkup(
      createElement(EmergencyNotice, { buildingName: "有楽町Aビル", centerPhone: "03-0000-0000", numbers: ["119"] }),
    );

    expect(html).toContain('href="tel:119"');
    expect(html).toContain('href="tel:0300000000"');
    expect(html).toMatch(/text-3xl[^>]*>03-0000-0000</); // 回答の文字（text-base）より大きい
    expect(html).not.toContain("110");
  });

  it("緊急：電話番号のないビルでも、119 は出す", () => {
    const html = renderToStaticMarkup(
      createElement(EmergencyNotice, { buildingName: "有楽町Aビル", centerPhone: null, numbers: ["119"] }),
    );

    expect(html).toContain('href="tel:119"');
    expect(html).not.toContain("null");
  });

  it("急ぎ：番号は出すが、緊急の大きな表示にはしない", () => {
    const html = renderToStaticMarkup(createElement(UrgentNotice, { centerPhone: "03-0000-0000" }));

    expect(html).toContain('href="tel:0300000000"');
    expect(html).not.toContain("text-3xl");
    expect(html).not.toContain("緊急");
  });
});

describe("POST /api/ask", () => {
  const { sqlite, d1: fakeD1 } = createFakeDb();
  sqlite.exec("INSERT INTO sessions (id, building_id, expires_at) VALUES ('yuraku', 1, datetime('now', '+1 minute'))");

  beforeEach(() => {
    sqlite.exec("DELETE FROM inquiries");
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

  it("緊急の言葉があれば、AI が low と答えても high にし、電話の案内を返して記録する", async () => {
    vi.mocked(generateAnswer).mockResolvedValue({
      answer: "見つかりませんでした。",
      urgency: "low",
      category: "水回り",
      source_page: null,
      sources: [],
    });

    const res = await POST(req("POST", "/api/ask", { question: "天井から水が漏れています" }, "yuraku"));

    const expected = { answer: "すぐに管理センター（03-0000-0000）に電話してください。", urgency: "high" };
    expect(await res.json()).toMatchObject(expected);
    expect(sqlite.prepare("SELECT * FROM inquiries").all()).toMatchObject([expected]);
  });

  it("緊急の言葉がなければ、AI の答えた緊急度のままにする", async () => {
    vi.mocked(generateAnswer).mockResolvedValue({
      answer: "連絡してください。",
      urgency: "medium",
      category: "入退館",
      source_page: null,
      sources: [],
    });

    const res = await POST(req("POST", "/api/ask", { question: "鍵をなくして事務所に入れません" }, "yuraku"));

    expect(await res.json()).toMatchObject({ urgency: "medium" });
  });
});
