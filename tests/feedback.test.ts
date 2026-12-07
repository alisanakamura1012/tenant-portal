import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/feedback/route";
import { FeedbackButtons } from "@/app/ask/feedback-buttons";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";
import { req } from "./helpers";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));

let sqlite: ReturnType<typeof createFakeDb>["sqlite"];
const send = (body: unknown, sid?: string) => POST(req("POST", "/api/feedback", body, sid));
const resolvedOf = (id: number) => sqlite.prepare("SELECT resolved FROM inquiries WHERE id = ?").get(id)?.resolved;

beforeEach(() => {
  const fake = createFakeDb();
  sqlite = fake.sqlite;
  sqlite.exec(`
    INSERT INTO sessions (id, building_id, expires_at) VALUES
      ('yuraku', 1, datetime('now', '+1 minute')),
      ('yuraku-other', 1, datetime('now', '+1 minute')),
      ('otemachi', 2, datetime('now', '+1 minute')),
      ('expired', 1, datetime('now', '-1 second'));
    INSERT INTO inquiries (id, building_id, session_id, question, answer) VALUES
      (12, 1, 'yuraku', '土曜日も空調は使えますか?', 'はい、使えます。'),
      (13, 1, 'yuraku', 'ゴミはどこ?', '地下2階です。'),
      (14, 1, 'expired', '古い質問', '古い回答');
  `);
  vi.mocked(getDb).mockReturnValue(fake.d1 as unknown as D1Database);
});

describe("結果を記録する", () => {
  it.each([
    [true, 1],
    [false, 0],
  ])("resolved が %s なら、その質問だけに %i を残し、204 を返す", async (resolved, expected) => {
    const res = await send({ inquiry_id: 12, resolved }, "yuraku");

    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect(resolvedOf(12)).toBe(expected);
    expect(resolvedOf(13)).toBeNull();
  });

  it.each([
    [true, false, 1],
    [false, true, 0],
  ])("%s のあとに %s を送っても、最初の結果 %i を残して 204 を返す", async (first, second, expected) => {
    await send({ inquiry_id: 12, resolved: first }, "yuraku");
    const res = await send({ inquiry_id: 12, resolved: second }, "yuraku");

    expect(res.status).toBe(204);
    expect(resolvedOf(12)).toBe(expected);
  });

  it("解決した7件、解決しなかった3件、押さなかった5件なら、解決率は 70% と数えられる", async () => {
    sqlite.exec("DELETE FROM inquiries");
    const add = sqlite.prepare("INSERT INTO inquiries (id, building_id, session_id, question) VALUES (?, 1, 'yuraku', '質問')");
    for (let id = 1; id <= 15; id++) add.run(id);
    for (let id = 1; id <= 10; id++) await send({ inquiry_id: id, resolved: id <= 7 }, "yuraku");

    // AVG は、空（NULL）の行を数に入れない
    const row = sqlite.prepare("SELECT AVG(resolved) * 100 AS rate FROM inquiries WHERE building_id = ?").get(1);

    expect(row?.rate).toBeCloseTo(70);
  });
});

describe("うまくいかないとき", () => {
  it.each([
    ["空", {}],
    ["inquiry_id が文字", { inquiry_id: "12", resolved: true }],
    ["inquiry_id が 0", { inquiry_id: 0, resolved: true }],
    ["inquiry_id が小数", { inquiry_id: 1.5, resolved: true }],
    ["resolved が数", { inquiry_id: 12, resolved: 1 }],
    ["resolved がない", { inquiry_id: 12 }],
  ])("送るものの形が違う（%s）なら 400", async (_name, body) => {
    const res = await send(body, "yuraku");

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: { code: "INVALID_FEEDBACK", message: "送る内容が正しくありません。" } });
    expect(resolvedOf(12)).toBeNull();
  });

  it.each([
    ["ログインしていない", undefined, 12],
    ["24時間の期限が切れた", "expired", 14],
  ])("%s なら 401 で、記録しない", async (_name, sid, id) => {
    const res = await send({ inquiry_id: id, resolved: true }, sid);

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: "NOT_LOGGED_IN",
        message: "ログインしていないか、有効期限（24時間）が切れています。もう一度ログインしてください。",
      },
    });
    expect(resolvedOf(id)).toBeNull();
  });

  it.each([
    ["ない質問", "yuraku", 999],
    ["同じビルの、別のログインの質問", "yuraku-other", 12],
    ["ほかのビルの質問", "otemachi", 12],
  ])("%s なら 404 で、記録しない", async (_name, sid, id) => {
    const res = await send({ inquiry_id: id, resolved: true }, sid);

    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: { code: "INQUIRY_NOT_FOUND", message: "この質問が見つかりませんでした。" },
    });
    expect(resolvedOf(12)).toBeNull();
  });

  it("思わぬ失敗なら 500 で、くわしい原因は返さない", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getDb).mockImplementation(() => {
      throw new Error("秘密の原因");
    });

    const res = await send({ inquiry_id: 12, resolved: true }, "yuraku");

    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).toContain("INTERNAL_ERROR");
    expect(text).not.toContain("秘密の原因");
  });
});

it("2つのボタンを、押せる形で出す。押す前は、管理センターの案内を出さない", () => {
  const html = renderToStaticMarkup(createElement(FeedbackButtons, { inquiryId: 12, centerPhone: "03-0000-0000" }));

  expect(html).toContain(">解決した</button>");
  expect(html).toContain(">解決しなかった</button>");
  expect(html).not.toContain("disabled=");
  expect(html).not.toContain("03-0000-0000");
});
