import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AllPage from "@/app/admin/all/page";
import UnresolvedPage from "@/app/admin/page";
import ResolvedPage from "@/app/admin/resolved/page";
import { POST } from "@/app/api/session/route";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";
import { req } from "./helpers";

// ブラウザが送ってくる sid の Cookie の代わり
const browser = vi.hoisted(() => ({ sid: undefined as string | undefined }));

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { SESSION_DAYS: "1" } }),
}));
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

let sqlite: ReturnType<typeof createFakeDb>["sqlite"];

beforeEach(() => {
  const fake = createFakeDb();
  sqlite = fake.sqlite;
  sqlite.exec(readFileSync("migrations/0002_admin.sql", "utf8"));
  sqlite
    .prepare("UPDATE buildings SET admin_code_hash = ? WHERE id = 1")
    .run(createHash("sha256").update("YURAKU-ADMIN-2026").digest("hex"));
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
  browser.sid = undefined;
});

// ログインし、渡された sid をブラウザに覚えさせる
async function login(code: string) {
  const res = await POST(req("POST", "/api/session", { code }));
  browser.sid = res.headers
    .getSetCookie()
    .find((c) => c.startsWith("sid="))
    ?.split(";")[0]
    .slice("sid=".length);
  return res;
}

type Row = {
  building_id?: number;
  question: string;
  answer?: string | null;
  urgency?: "high" | "medium" | "low" | null;
  source_page?: number | null;
  resolved?: 0 | 1 | null;
  created_at?: string;
};

function addInquiry(row: Row) {
  const r = {
    building_id: 1,
    answer: "回答です。",
    urgency: "low",
    source_page: 3,
    resolved: null,
    created_at: "2026-12-07 01:00:00",
    ...row,
  };
  sqlite
    .prepare(
      `INSERT INTO inquiries (building_id, question, answer, urgency, source_page, resolved, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(r.building_id, r.question, r.answer, r.urgency, r.source_page, r.resolved, r.created_at);
}

// できたと言える条件の2つ目の質問（解決した3、解決しなかった1、該当なし1、緊急2）と、ボタンを押していない1件
function addSamples() {
  for (const n of [1, 2, 3]) addInquiry({ question: `解決の質問${n}`, resolved: 1 });
  addInquiry({ question: "未解決の質問", resolved: 0 });
  addInquiry({ question: "根拠なしの質問", source_page: null });
  addInquiry({ question: "緊急の質問1", urgency: "high", source_page: null });
  addInquiry({ question: "緊急の質問2", urgency: "high", resolved: 1 });
  addInquiry({ question: "押していない質問" });
}

const openUnresolved = async () => renderToStaticMarkup(await UnresolvedPage());
const openResolved = async () => renderToStaticMarkup(await ResolvedPage());
const openAll = async (q?: string | string[]) =>
  renderToStaticMarkup(await AllPage({ searchParams: Promise.resolve({ q }) }));

const PAGES = [
  ["未解決", openUnresolved],
  ["解決済み", openResolved],
  ["すべて", openAll],
] as const;

// 一覧に出ている質問を、上から順に取り出す
const questionsIn = (html: string) =>
  [...html.matchAll(/<td[^>]*data-col="question"[^>]*>([^<]*)<\/td>/g)].map((m) => m[1]);

describe("条件1：管理者のログイン", () => {
  it("管理者用のコードなら、画面が行き先を決めるための role を返す", async () => {
    const res = await login("yuraku-admin-2026");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, role: "admin" });
  });

  it.each(PAGES)("管理者は「%s」のページを開け、3つのタブが出る", async (label, open) => {
    await login("YURAKU-ADMIN-2026");

    const html = await open();

    expect(html).toContain("有楽町Aビル");
    for (const href of ["/admin", "/admin/resolved", "/admin/all"]) expect(html).toContain(`href="${href}"`);
    expect(html).toMatch(new RegExp(`aria-current="page"[^>]*>${label}</a>`));
  });

  it.each(PAGES)("入居者が「%s」のページを開くと、ログインの画面に戻す", async (_label, open) => {
    await login("YURAKU-2026");
    expect(browser.sid).toBeDefined();

    await expect(open()).rejects.toThrow("移動先：/login");
  });

  it.each(PAGES)("ログインしないで「%s」のページを開くと、ログインの画面に移す", async (_label, open) => {
    await expect(open()).rejects.toThrow("移動先：/login");
  });

  it("24時間の期限が切れた管理者は、ログインの画面に移す", async () => {
    await login("YURAKU-ADMIN-2026");
    sqlite.exec("UPDATE sessions SET expires_at = datetime('now', '-1 second')");

    await expect(openUnresolved()).rejects.toThrow("移動先：/login");
  });

  it("間違えた管理者用のコードは 401 にし、5回つづけたら 429 で止める", async () => {
    const deviceId = crypto.randomUUID();
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) {
      const request = req("POST", "/api/session", { code: "YURAKU-ADMIN-1999" });
      request.headers.set("cookie", `device_id=${deviceId}`);
      statuses.push((await POST(request)).status);
    }

    expect(statuses).toEqual([401, 401, 401, 401, 429]);
  });
});

describe("条件2：解決率", () => {
  beforeEach(() => login("YURAKU-ADMIN-2026"));

  it("解決した3、解決しなかった1、該当なし1、緊急2なら、一覧より上に 60%（3/5）と出す", async () => {
    addSamples();

    const html = await openUnresolved();

    expect(html).toContain("60%（3/5）");
    expect(html.indexOf("60%（3/5）")).toBeLessThan(html.indexOf("<table"));
  });

  it("分母が0なら「—」と出す（緊急と、押していない質問だけのとき）", async () => {
    addInquiry({ question: "緊急の質問", urgency: "high", resolved: 0 });
    addInquiry({ question: "押していない質問" });

    const html = await openUnresolved();

    expect(html).toContain("—");
    expect(html).not.toContain("%（");
  });

  it("ほかのビルの質問は、解決率に入れない", async () => {
    addSamples();
    addInquiry({ building_id: 2, question: "大手町の質問", resolved: 0 });

    expect(await openUnresolved()).toContain("60%（3/5）");
  });
});

describe("条件3：未解決と解決済みの一覧", () => {
  beforeEach(async () => {
    await login("YURAKU-ADMIN-2026");
    addSamples();
  });

  it("未解決には「解決しなかった」と「該当なし」だけを出す", async () => {
    expect(questionsIn(await openUnresolved()).sort()).toEqual(["未解決の質問", "根拠なしの質問"].sort());
  });

  it("解決済みには「解決した」だけを出す", async () => {
    expect(questionsIn(await openResolved()).sort()).toEqual(["解決の質問1", "解決の質問2", "解決の質問3"]);
  });
});

describe("条件4：すべての質問の検索", () => {
  beforeEach(async () => {
    await login("YURAKU-ADMIN-2026");
    addInquiry({ question: "空調が寒い", answer: "温度を変えられます。" });
    addInquiry({ question: "土曜日は涼しいですか", answer: "土曜日の空調は 9:00〜15:00 です。" });
    addInquiry({ question: "ゴミはどこですか", answer: "地下2階です。" });
    addInquiry({ question: "AI が答えられなかった質問", answer: null, urgency: null, source_page: null });
    addInquiry({ building_id: 2, question: "大手町の空調" });
  });

  it("「空調」で検索すると、質問か回答に「空調」を含むものだけを出す", async () => {
    expect(questionsIn(await openAll("空調")).sort()).toEqual(["土曜日は涼しいですか", "空調が寒い"].sort());
  });

  it("検索した言葉を、一覧の上の検索バーに残す", async () => {
    const html = await openAll("空調");

    expect(html).toMatch(/<input[^>]*value="空調"/);
    expect(html.indexOf("<input")).toBeLessThan(html.indexOf("<table"));
  });

  it.each([
    ["言葉なし", undefined],
    ["空白だけ", "  "],
    ["同じ名前が2つ", ["空調", "x"]],
  ])("%s なら、自分のビルの質問をすべて出す", async (_name, q) => {
    expect(questionsIn(await openAll(q))).toHaveLength(4);
  });

  it("% や _ は、ふつうの文字として探す", async () => {
    addInquiry({ question: "湿度が80%です" });

    expect(questionsIn(await openAll("%"))).toEqual(["湿度が80%です"]);
    expect(questionsIn(await openAll("_"))).toEqual([]);
  });

  it("合うものがなければ、0件だと伝える", async () => {
    expect(await openAll("駐輪場")).toContain("「駐輪場」を含む質問はありません");
  });
});

describe("一覧の1行", () => {
  beforeEach(() => login("YURAKU-ADMIN-2026"));

  it("新しい順に並べ、日時は日本時間で出す", async () => {
    addInquiry({ question: "古い", created_at: "2026-12-06 01:00:00" });
    addInquiry({ question: "新しい", created_at: "2026-12-07 15:05:00" });
    addInquiry({ question: "中くらい", created_at: "2026-12-07 01:00:00" });

    const html = await openAll();

    expect(questionsIn(html)).toEqual(["新しい", "中くらい", "古い"]);
    expect(html).toContain("2026/12/08 00:05");
  });

  it.each<[string, Omit<Row, "question">]>([
    ["解決した", { resolved: 1 }],
    ["解決しなかった", { resolved: 0 }],
    ["該当なし", { source_page: null }],
    ["緊急", { urgency: "high", resolved: 1 }],
    ["未回答", { resolved: null }],
    ["未回答", { answer: null, urgency: null, source_page: null }],
  ])("状態「%s」を出す：%o", async (status, row) => {
    addInquiry({ question: "質問", ...row });

    expect(await openAll()).toMatch(new RegExp(`<td[^>]*data-col="status"[^>]*><span[^>]*>${status}</span>`));
  });

  it("長い回答は、最初の60文字だけを出す", async () => {
    addInquiry({ question: "質問", answer: "あ".repeat(61) });

    const html = await openAll();

    expect(html).toContain(`${"あ".repeat(60)}…`);
    expect(html).not.toContain("あ".repeat(61));
  });

  it("質問の中の HTML は、文字として出す", async () => {
    addInquiry({ question: "<script>alert(1)</script>" });

    expect(await openAll()).not.toContain("<script>");
  });
});
