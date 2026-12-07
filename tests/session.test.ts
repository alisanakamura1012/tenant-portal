import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, POST } from "@/app/api/session/route";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";
import { req } from "./helpers";

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("@opennextjs/cloudflare", () => ({
  getCloudflareContext: () => ({ env: { SESSION_DAYS: "1" } }),
}));

let sqlite: ReturnType<typeof createFakeDb>["sqlite"];

beforeEach(() => {
  const fake = createFakeDb();
  sqlite = fake.sqlite;
  vi.mocked(getDb).mockReturnValue(fake.d1 as unknown as D1Database);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// 返ってきた Set-Cookie から、名前の合うものを1つ取り出す
function setCookie(res: Response, name: string) {
  return res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
}

// Cookie の値だけを取り出す（"sid=abc; Path=/" → "abc"）
function cookieValue(res: Response, name: string) {
  return setCookie(res, name)?.split(";")[0].slice(name.length + 1);
}

// 同じ端末（device_id）からログインを試す
function login(code: unknown, deviceId?: string) {
  const request = req("POST", "/api/session", { code });
  if (deviceId) request.headers.set("cookie", `device_id=${deviceId}`);
  return POST(request);
}

// 同じ端末から、つづけて times 回間違える。最後の返事と、端末の目印を返す
async function failTimes(times: number, deviceId?: string) {
  let res = await login("YURAKU-1999", deviceId);
  const id = deviceId ?? cookieValue(res, "device_id")!;
  for (let i = 1; i < times; i++) res = await login("YURAKU-1999", id);
  return { res, deviceId: id };
}

const countSessions = () => sqlite.prepare("SELECT COUNT(*) AS n FROM sessions").get()!.n;

describe("POST /api/session：コードが正しいとき", () => {
  it("200 を返し、そのビルのログインを記録して、sid の Cookie を渡す", async () => {
    const res = await login("YURAKU-2026");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    const session = sqlite
      .prepare("SELECT building_id FROM sessions WHERE id = ?")
      .get(cookieValue(res, "sid")!);
    expect(session?.building_id).toBe(1);
  });

  it("ログインの期限は、Cookie もデータベースも24時間にする", async () => {
    const res = await login("YURAKU-2026");

    expect(setCookie(res, "sid")).toContain("Max-Age=86400");
    const row = sqlite
      .prepare("SELECT unixepoch(expires_at) - unixepoch(created_at) AS seconds FROM sessions")
      .get();
    expect(row?.seconds).toBe(86400);
  });

  it("sid の Cookie は HttpOnly と SameSite=Lax にし、手元では Secure を付けない", async () => {
    const cookie = setCookie(await login("YURAKU-2026"), "sid");

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain("Secure");
  });

  it("本番では、Cookie に Secure を付ける", async () => {
    vi.stubEnv("NODE_ENV", "production");

    expect(setCookie(await login("YURAKU-2026"), "sid")).toContain("Secure");
  });

  it("前後の空白と、小文字で入れたコードも受け付ける", async () => {
    expect((await login("  yuraku-2026 ")).status).toBe(200);
  });
});

describe("POST /api/session：コードが違うとき", () => {
  it("401 INVALID_CODE を返し、ログインさせない", async () => {
    const res = await login("YURAKU-1999");

    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({
      error: {
        code: "INVALID_CODE",
        message: "コードが正しくありません。お知らせに書かれたコードを確かめてください。",
      },
    });
    expect(setCookie(res, "sid")).toBeUndefined();
    expect(countSessions()).toBe(0);
  });

  it.each([
    ["空の文字", { code: "" }],
    ["空白だけ", { code: "   " }],
    ["文字ではない", { code: 2026 }],
    ["code がない", {}],
    ["中身がない", undefined],
  ])("%s なら 401 INVALID_CODE を返し、間違えた回数に数えない", async (_name, body) => {
    const res = await POST(req("POST", "/api/session", body));

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ error: { code: "INVALID_CODE" } });
    expect(sqlite.prepare("SELECT COUNT(*) AS n FROM login_attempts").get()!.n).toBe(0);
  });
});

describe("POST /api/session：つづけて間違えたとき", () => {
  it("4回目までは 401、5回目に 429 LOGIN_LOCKED を返す", async () => {
    const { res: fourth, deviceId } = await failTimes(4);
    expect(fourth.status).toBe(401);

    const fifth = await login("YURAKU-1999", deviceId);
    expect(fifth.status).toBe(429);
    expect(await fifth.json()).toEqual({
      error: {
        code: "LOGIN_LOCKED",
        message: "コードを続けて間違えたため、15分間ログインできません。",
      },
    });
  });

  it("止まっている15分間は、正しいコードでも 429 を返し、ログインさせない", async () => {
    const { deviceId } = await failTimes(5);

    const res = await login("YURAKU-2026", deviceId);

    expect(res.status).toBe(429);
    expect(countSessions()).toBe(0);
    const row = sqlite
      .prepare("SELECT unixepoch(locked_until) - unixepoch(updated_at) AS seconds FROM login_attempts")
      .get();
    expect(row?.seconds).toBe(15 * 60);
  });

  it("15分が過ぎたら、正しいコードでログインできる", async () => {
    const { deviceId } = await failTimes(5);
    sqlite.exec("UPDATE login_attempts SET locked_until = datetime('now', '-1 second')");

    expect((await login("YURAKU-2026", deviceId)).status).toBe(200);
  });

  it("15分が過ぎたら、間違えた回数を0回から数え直す", async () => {
    const { deviceId } = await failTimes(5);
    sqlite.exec("UPDATE login_attempts SET locked_until = datetime('now', '-1 second')");

    expect((await failTimes(4, deviceId)).res.status).toBe(401);
    expect((await login("YURAKU-1999", deviceId)).status).toBe(429);
  });

  it("途中でログインできたら、間違えた回数を0回に戻す", async () => {
    const { deviceId } = await failTimes(4);
    await login("YURAKU-2026", deviceId);

    expect((await login("YURAKU-1999", deviceId)).status).toBe(401);
  });

  it("ほかの端末は止めない", async () => {
    await failTimes(5);

    expect((await login("YURAKU-2026")).status).toBe(200);
  });

  it("端末の目印は、1年つづく HttpOnly の Cookie で渡す", async () => {
    const cookie = setCookie(await login("YURAKU-1999"), "device_id");

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Max-Age=31536000");
  });

  it("サーバが作った形ではない目印は使わず、新しい目印を渡す", async () => {
    const res = await login("YURAKU-1999", "x".repeat(1000));

    expect(cookieValue(res, "device_id")).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("DELETE /api/session", () => {
  it("204 を返し、ログインの記録と Cookie を消す", async () => {
    const sid = cookieValue(await login("YURAKU-2026"), "sid");

    const res = await DELETE(req("DELETE", "/api/session", undefined, sid));

    expect(res.status).toBe(204);
    expect(setCookie(res, "sid")).toContain("Max-Age=0");
    expect(countSessions()).toBe(0);
  });

  it("ほかの人のログインは消さない", async () => {
    const sid = cookieValue(await login("YURAKU-2026"), "sid");
    await login("YURAKU-2026");

    await DELETE(req("DELETE", "/api/session", undefined, sid));

    expect(countSessions()).toBe(1);
  });

  it("ログインしていなくても 204 を返す", async () => {
    expect((await DELETE(req("DELETE", "/api/session"))).status).toBe(204);
  });
});

describe("思わぬ失敗", () => {
  it.each([
    ["POST", () => login("YURAKU-2026")],
    ["DELETE", () => DELETE(req("DELETE", "/api/session", undefined, "abc"))],
  ])("%s：データベースが使えないなら、原因を見せずに 500 INTERNAL_ERROR を返す", async (_name, call) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(getDb).mockImplementation(() => {
      throw new Error("D1 の内部のエラー");
    });

    const res = await call();

    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).toContain('"code":"INTERNAL_ERROR"');
    expect(body).not.toContain("D1");
  });
});
