import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/src/lib/db";

// ログインしている人の情報。ビルは、いつもこの building_id で絞る
export type Session = {
  id: string;
  building_id: number;
  building_name: string;
  center_phone: string | null;
};

// コードを SHA-256 のハッシュ（元に戻せない形に変えた文字）にする。scripts/seed.mts と同じ形
export async function hashCode(code: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// コードの合うビルの id を返す。なければ null
export async function findBuildingIdByCode(code: string): Promise<number | null> {
  const building = await getDb()
    .prepare("SELECT id FROM buildings WHERE access_code_hash = ?")
    .bind(await hashCode(code))
    .first<{ id: number }>();
  return building?.id ?? null;
}

// 管理者用のコードの形（YURAKU-ADMIN-2026 など）なら true
export const isAdminCode = (code: string) => code.includes("-ADMIN-");

// 管理者用のコードの合うビルの id を返す。なければ null
export async function findBuildingIdByAdminCode(code: string): Promise<number | null> {
  const building = await getDb()
    .prepare("SELECT id FROM buildings WHERE admin_code_hash = ?")
    .bind(await hashCode(code))
    .first<{ id: number }>();
  return building?.id ?? null;
}

// role を書かないログインは、表の決まりで tenant（入居者）になる
const INSERT_TENANT =
  "INSERT INTO sessions (id, building_id, expires_at) VALUES (?, ?, datetime('now', '+' || ? || ' seconds'))";
const INSERT_ADMIN =
  "INSERT INTO sessions (id, building_id, expires_at, role) VALUES (?, ?, datetime('now', '+' || ? || ' seconds'), 'admin')";

// ログインを記録し、sid（当てられないランダムな文字）と、期限までの秒数を返す
export async function createSession(
  buildingId: number,
  role: "tenant" | "admin" = "tenant",
): Promise<{ sid: string; maxAge: number }> {
  const sid = crypto.randomUUID();
  // SESSION_DAYS がないときや、数ではないときは、決まりどおり1日にする
  const days = Number(getCloudflareContext().env.SESSION_DAYS) || 1;
  const maxAge = days * 24 * 60 * 60;
  await getDb()
    .prepare(role === "admin" ? INSERT_ADMIN : INSERT_TENANT)
    .bind(sid, buildingId, maxAge)
    .run();
  return { sid, maxAge };
}

const SELECT_SESSION = `SELECT sessions.id, sessions.building_id, buildings.name AS building_name, buildings.center_phone
  FROM sessions JOIN buildings ON buildings.id = sessions.building_id
  WHERE sessions.id = ? AND sessions.expires_at > datetime('now')`;

// sid から、期限の切れていないログインと、そのビルの情報を返す。なければ null
export async function getSession(sid: string | undefined): Promise<Session | null> {
  if (!sid) return null;
  return getDb().prepare(SELECT_SESSION).bind(sid).first<Session>();
}

// getSession と同じ。ただし、管理者のログインだけを返す（入居者のログインなら null）
export async function getAdminSession(sid: string | undefined): Promise<Session | null> {
  if (!sid) return null;
  return getDb().prepare(`${SELECT_SESSION} AND sessions.role = 'admin'`).bind(sid).first<Session>();
}

// ログインの記録を消す（ログアウト）
export async function deleteSession(sid: string): Promise<void> {
  await getDb().prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
}
