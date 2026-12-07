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

// ログインを記録し、sid（当てられないランダムな文字）と、期限までの秒数を返す
export async function createSession(buildingId: number): Promise<{ sid: string; maxAge: number }> {
  const sid = crypto.randomUUID();
  // SESSION_DAYS がないときや、数ではないときは、決まりどおり1日にする
  const days = Number(getCloudflareContext().env.SESSION_DAYS) || 1;
  const maxAge = days * 24 * 60 * 60;
  await getDb()
    .prepare(
      "INSERT INTO sessions (id, building_id, expires_at) VALUES (?, ?, datetime('now', '+' || ? || ' seconds'))",
    )
    .bind(sid, buildingId, maxAge)
    .run();
  return { sid, maxAge };
}

// sid から、期限の切れていないログインと、そのビルの情報を返す。なければ null
export async function getSession(sid: string | undefined): Promise<Session | null> {
  if (!sid) return null;
  return getDb()
    .prepare(
      `SELECT sessions.id, sessions.building_id, buildings.name AS building_name, buildings.center_phone
       FROM sessions JOIN buildings ON buildings.id = sessions.building_id
       WHERE sessions.id = ? AND sessions.expires_at > datetime('now')`,
    )
    .bind(sid)
    .first<Session>();
}

// ログインの記録を消す（ログアウト）
export async function deleteSession(sid: string): Promise<void> {
  await getDb().prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
}
