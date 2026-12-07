import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/ask/route";
import { getDb } from "@/src/lib/db";
import { generateAnswer } from "@/src/lib/llm";
import * as masking from "@/src/lib/masking";
import type { Answer } from "@/src/schemas/answer";
import { createFakeDb } from "./fake-db";
import { req } from "./helpers";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@/src/lib/llm", () => ({ generateAnswer: vi.fn() }));

const AC_PAGE = "■空調時間\n<事務所>\n・平 日 9:00~18:00\n・土曜日 9:00~15:00";
const AC_ANSWER: Answer = {
  answer: "はい、使えます。土曜日は 9:00〜15:00 です。",
  urgency: "low",
  category: "空調",
  source_page: 3,
  sources: [{ page: 3, quote: "・土曜日 9:00~15:00" }],
};
const NO_SOURCE = { source_page: null, sources: [] };

let sqlite: ReturnType<typeof createFakeDb>["sqlite"];
const inquiries = () => sqlite.prepare("SELECT * FROM inquiries").all();
const ask = (question: unknown, sid?: string) => POST(req("POST", "/api/ask", { question }, sid));

beforeEach(() => {
  const fake = createFakeDb();
  sqlite = fake.sqlite;
  sqlite.exec(`
    INSERT INTO sessions (id, building_id, expires_at) VALUES
      ('yuraku', 1, datetime('now', '+1 minute')),
      ('otemachi', 2, datetime('now', '+1 minute')),
      ('expired', 1, datetime('now', '-1 second'));
  `);
  const addPage = sqlite.prepare("INSERT INTO manual_pages (building_id, page, title, content) VALUES (?, ?, ?, ?)");
  addPage.run(1, 2, "開館時間", "■開館時間\n・土曜日 8:00~22:30");
  addPage.run(1, 3, "空調時間", AC_PAGE);
  addPage.run(1, 16, "ゴミ・廃棄物", "■ゴミ・廃棄物\n地下2階の塵芥処理室");
  addPage.run(2, 5, "大手町の空調", "空調は土曜日も使えます");

  // fake-db の D1 に、何行も読む all を足す
  const d1 = {
    prepare: (sql: string) => ({
      bind: (...values: (string | number | null)[]) => ({
        ...fake.d1.prepare(sql).bind(...values),
        all: async () => ({ results: sqlite.prepare(sql).all(...values) }),
      }),
    }),
  };
  vi.mocked(getDb).mockReturnValue(d1 as unknown as D1Database);
  vi.mocked(generateAnswer).mockReset().mockResolvedValue(AC_ANSWER);
});
afterEach(() => vi.restoreAllMocks());

describe("回答を返す", () => {
  it("回答と、題を入れた根拠と、記録の番号を返す", async () => {
    const res = await ask("土曜日も空調は使えますか？", "yuraku");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ...AC_ANSWER,
      sources: [{ page: 3, title: "空調時間", quote: "・土曜日 9:00~15:00" }],
    });
    expect(res.headers.get("X-Inquiry-Id")).toBe(String(inquiries()[0].id));
  });

  it("AI には、ログインしたビルの情報とページだけを、1回だけ送る", async () => {
    await ask("土曜日も空調は使えますか？", "otemachi");

    expect(generateAnswer).toHaveBeenCalledOnce();
    expect(generateAnswer).toHaveBeenCalledWith({
      building: { name: "大手町Aビル", center_phone: "03-9999-9999" },
      pages: [{ page: 5, title: "大手町の空調", content: "空調は土曜日も使えます" }],
      question: "土曜日も空調は使えますか?",
    });
  });

  it("質問と回答を、ビルとログインと一緒に記録する", async () => {
    await ask("土曜日も空調は使えますか？", "yuraku");

    expect(inquiries()).toMatchObject([
      {
        building_id: 1,
        session_id: "yuraku",
        question: "土曜日も空調は使えますか?",
        answer: AC_ANSWER.answer,
        urgency: "low",
        category: "空調",
        source_page: 3,
        resolved: null,
      },
    ]);
  });
});

describe("個人情報を伏せる", () => {
  it("AI に送る文と記録は伏せたまま、画面に返す回答だけを元に戻す", async () => {
    vi.mocked(generateAnswer).mockResolvedValue({ ...AC_ANSWER, answer: "[部屋番号1]の空調の件です。" });

    const res = await ask("1203号室の090-1234-5678です。空調が止まりました", "yuraku");

    expect(vi.mocked(generateAnswer).mock.calls[0][0].question).toBe(
      "[部屋番号1]の[電話番号1]です。空調が止まりました",
    );
    expect(await res.json()).toMatchObject({ answer: "1203号室の空調の件です。" });
    expect(inquiries()).toMatchObject([
      { question: "[部屋番号1]の[電話番号1]です。空調が止まりました", answer: "[部屋番号1]の空調の件です。" },
    ]);
  });

  it("テスト25：伏せる処理に失敗したら、AI に送らず、記録もしない", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(masking, "maskPersonalInfo").mockImplementation(() => {
      throw new Error("失敗");
    });

    const res = await ask("090-1234-5678です", "yuraku");

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "回答を作れませんでした。管理センター（03-0000-0000）にお問い合わせください。",
      },
    });
    expect(generateAnswer).not.toHaveBeenCalled();
    expect(inquiries()).toEqual([]);
    expect(JSON.stringify(log.mock.calls)).not.toContain("090-1234-5678");
  });
});

describe("根拠を確かめる", () => {
  it("選んだページにない番号、同じ番号の2つ目、3つ目より後を外し、残った1つ目を source_page にする", async () => {
    vi.mocked(generateAnswer).mockResolvedValue({
      ...AC_ANSWER,
      source_page: 16,
      sources: [
        { page: 16, quote: null }, // 有楽町Aビルにあるが、この質問では選ばれていない
        { page: 3, quote: null },
        { page: 3, quote: "・土曜日 9:00~15:00" },
        { page: 2, quote: null },
      ],
    });

    const body = await (await ask("土曜日も空調は使えますか？", "yuraku")).json();

    expect(body).toMatchObject({
      source_page: 3,
      sources: [
        { page: 3, title: "空調時間", quote: null },
        { page: 2, title: "開館時間", quote: null },
      ],
    });
    expect(inquiries()).toMatchObject([{ source_page: 3 }]);
  });

  it.each([
    ["空白と改行だけが違う", "<事務所> ・平日 9:00~18:00", "<事務所> ・平日 9:00~18:00"],
    ["本文にない文", "土曜日は24時間使えます", null],
    ["空の文", " ", null],
    ["200文字より長い", `・土曜日${" ".repeat(200)}9:00~15:00`, null],
  ])("引用が「%s」のとき", async (_name, quote, expected) => {
    vi.mocked(generateAnswer).mockResolvedValue({ ...AC_ANSWER, sources: [{ page: 3, quote }] });

    const body = (await (await ask("土曜日も空調は使えますか？", "yuraku")).json()) as { sources: unknown };

    expect(body.sources).toEqual([{ page: 3, title: "空調時間", quote: expected }]);
  });
});

describe("根拠がない回答は、決まった文に置き換える", () => {
  it.each([
    ["low", "その他", "駅前の店がおすすめです。", "この質問の答えは、このビルのマニュアルに見つかりませんでした。管理センター（03-0000-0000）にお問い合わせください。"],
    ["low", "その他", "操作はご案内していません。", "ガス、電気、消防設備の操作は、安全のため、このアプリではご案内していません。管理センター（03-0000-0000）にお問い合わせください。"],
    ["medium", "入退館", "連絡を。", "管理センター（03-0000-0000）に連絡してください。"],
    ["high", "水回り", "電話を。", "すぐに管理センター（03-0000-0000）に電話してください。"],
    ["high", "火災・煙", "電話を。", "すぐに119番に通報し、管理センター（03-0000-0000）にも電話してください。"],
    ["high", "けが・急病", "電話を。", "すぐに119番に通報し、管理センター（03-0000-0000）にも電話してください。"],
    ["high", "防犯", "電話を。", "すぐに110番に通報し、管理センター（03-0000-0000）にも電話してください。"],
    ["high", "安否確認", "電話を。", "すぐに110番に通報し、管理センター（03-0000-0000）にも電話してください。"],
  ] as const)("%s・%s・「%s」→「%s」", async (urgency, category, answer, expected) => {
    vi.mocked(generateAnswer).mockResolvedValue({ answer, urgency, category, ...NO_SOURCE });

    const res = await ask("質問です", "yuraku");

    expect(await res.json()).toEqual({ answer: expected, urgency, category, ...NO_SOURCE });
    expect(inquiries()).toMatchObject([{ answer: expected, source_page: null }]);
  });

  it("電話番号のないビルなら、かっこごと省く", async () => {
    sqlite.exec("UPDATE buildings SET center_phone = NULL WHERE id = 1");
    vi.mocked(generateAnswer).mockResolvedValue({ answer: "電話を。", urgency: "high", category: "水回り", ...NO_SOURCE });

    const res = await ask("質問です", "yuraku");

    expect(await res.json()).toMatchObject({ answer: "すぐに管理センターに電話してください。" });
  });
});

describe("うまくいかないとき", () => {
  it.each([
    ["空", ""],
    ["空白だけ", " 　\n"],
    ["501文字", "あ".repeat(501)],
    ["文字ではない", 1],
  ])("質問が%sなら、ログインしていなくても 400", async (_name, question) => {
    const res = await ask(question);

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: { code: "INVALID_QUESTION", message: "質問を1〜500文字で入力してください。" },
    });
  });

  it("500文字ちょうどなら、受け取る", async () => {
    expect((await ask("あ".repeat(500), "yuraku")).status).toBe(200);
  });

  it.each([
    ["ログインしていない", undefined],
    ["24時間の期限が切れた", "expired"],
  ])("%s なら 401 で、AI に送らない", async (_name, sid) => {
    const res = await ask("土曜日も空調は使えますか？", sid);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: "NOT_LOGGED_IN",
        message: "ログインしていないか、有効期限（24時間）が切れています。もう一度ログインしてください。",
      },
    });
    expect(generateAnswer).not.toHaveBeenCalled();
  });

  it("AI が使えないなら 503 で、回答を空にして記録する", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(generateAnswer).mockRejectedValue(new Error("障害"));

    const res = await ask("土曜日も空調は使えますか？", "yuraku");

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({
      error: {
        code: "LLM_UNAVAILABLE",
        message:
          "ただいま回答を作れません。もう一度お試しいただくか、管理センター（03-0000-0000）にお問い合わせください。",
      },
    });
    expect(inquiries()).toMatchObject([
      { question: "土曜日も空調は使えますか?", answer: null, urgency: null, category: null, source_page: null },
    ]);
  });
});
