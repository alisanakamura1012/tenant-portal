import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { getDb } from "@/src/lib/db";
import { createFakeDb } from "./fake-db";

// ブラウザが送ってくる sid の Cookie の代わり
const browser = vi.hoisted(() => ({ sid: undefined as string | undefined }));

vi.mock("@/src/lib/db", () => ({ getDb: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      name === "sid" && browser.sid ? { name, value: browser.sid } : undefined,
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
  const { sqlite, d1 } = createFakeDb();
  sqlite.exec(`
    INSERT INTO sessions (id, building_id, expires_at) VALUES
      ('yuraku', 1, datetime('now', '+1 minute')),
      ('otemachi', 2, datetime('now', '+1 minute')),
      ('expired', 1, datetime('now', '-1 second'));
  `);
  vi.mocked(getDb).mockReturnValue(d1 as unknown as D1Database);
  browser.sid = undefined;
});

it("ログインしたビルの名前と電話番号だけを表示する", async () => {
  browser.sid = "yuraku";

  const html = renderToStaticMarkup(await Home());

  expect(html).toContain("有楽町Aビル");
  expect(html).toContain("03-0000-0000");
  expect(html).not.toContain("大手町Aビル");
  expect(html).not.toContain("03-9999-9999");
});

it("別のビルでログインしたら、そのビルの名前と電話番号を表示する", async () => {
  browser.sid = "otemachi";

  const html = renderToStaticMarkup(await Home());

  expect(html).toContain("大手町Aビル");
  expect(html).toContain("03-9999-9999");
  expect(html).not.toContain("有楽町Aビル");
});

it.each([
  ["ログインしていない", undefined],
  ["24時間の期限が切れた", "expired"],
  ["でたらめな sid を送った", "unknown"],
])("%s なら、ログインの画面に移す", async (_name, sid) => {
  browser.sid = sid;

  await expect(Home()).rejects.toThrow("移動先：/login");
});
