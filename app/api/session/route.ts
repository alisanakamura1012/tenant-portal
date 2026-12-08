import { z } from "zod";
import { buildCookie, readCookie } from "@/src/lib/cookies";
import { apiError } from "@/src/lib/errors";
import { clearFailures, isLocked, recordFailure } from "@/src/lib/login-attempts";
import {
  createSession,
  deleteSession,
  findBuildingIdByAdminCode,
  findBuildingIdByCode,
  isAdminCode,
} from "@/src/lib/session";
import { LoginSchema } from "@/src/schemas/session";

const DEVICE_MAX_AGE = 365 * 24 * 60 * 60; // 端末の目印の期限（1年）

const invalidCode = () =>
  apiError(401, "INVALID_CODE", "コードが正しくありません。お知らせに書かれたコードを確かめてください。");
const loginLocked = () =>
  apiError(429, "LOGIN_LOCKED", "コードを続けて間違えたため、15分間ログインできません。");

// ログインする。順番は docs/api.md の「POST /api/session の順番」のとおり
export async function POST(request: Request): Promise<Response> {
  try {
    // 端末の目印は、サーバが作った形（UUID）のときだけ使う
    const device = z.uuid().safeParse(readCookie(request, "device_id"));
    if (device.success && (await isLocked(device.data))) return loginLocked();

    const input = LoginSchema.safeParse(await request.json().catch(() => null));
    if (!input.success) return invalidCode();

    const { code } = input.data;
    const isAdmin = isAdminCode(code);
    const buildingId = await (isAdmin ? findBuildingIdByAdminCode(code) : findBuildingIdByCode(code));
    if (buildingId === null) {
      const deviceId = device.success ? device.data : crypto.randomUUID();
      const res = (await recordFailure(deviceId)) ? loginLocked() : invalidCode();
      res.headers.append("Set-Cookie", buildCookie("device_id", deviceId, DEVICE_MAX_AGE));
      return res;
    }

    if (device.success) await clearFailures(device.data);
    const { sid, maxAge } = await createSession(buildingId, isAdmin ? "admin" : "tenant");
    // role は、画面が行き先を決めるためのもの。見てよいかどうかは、ページを開くたびにサーバが確かめる
    const body = isAdmin ? { ok: true, role: "admin" } : { ok: true };
    return Response.json(body, { headers: { "Set-Cookie": buildCookie("sid", sid, maxAge) } });
  } catch (error) {
    console.error("ログインの処理に失敗しました", error);
    return apiError(500, "INTERNAL_ERROR", "ログインできませんでした。時間をおいて、もう一度お試しください。");
  }
}

// ログアウトする。ログインしていなくても 204 を返す
export async function DELETE(request: Request): Promise<Response> {
  try {
    const sid = readCookie(request, "sid");
    if (sid) await deleteSession(sid);
    return new Response(null, { status: 204, headers: { "Set-Cookie": buildCookie("sid", "", 0) } });
  } catch (error) {
    console.error("ログアウトの処理に失敗しました", error);
    return apiError(500, "INTERNAL_ERROR", "ログアウトできませんでした。時間をおいて、もう一度お試しください。");
  }
}
