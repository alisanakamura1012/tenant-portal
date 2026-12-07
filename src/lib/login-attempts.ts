import { getDb } from "@/src/lib/db";

// つづけてこの回数を間違えたら、LOCK_MINUTES 分間ログインを止める
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;

// この端末のログインを、いま止めているか
export async function isLocked(deviceId: string): Promise<boolean> {
  const row = await getDb()
    .prepare("SELECT 1 AS locked FROM login_attempts WHERE device_id = ? AND locked_until > datetime('now')")
    .bind(deviceId)
    .first();
  return row !== null;
}

// 間違えた回数を1増やし、これでログインを止めることになったら true を返す。
// 同時に送られても数え落とさないように、読むのと書くのを1つの SQL で行う。
// 前に止めた15分が過ぎていたら、1回目から数え直す
export async function recordFailure(deviceId: string): Promise<boolean> {
  const row = await getDb()
    .prepare(
      `INSERT INTO login_attempts (device_id, failed_count) VALUES (?, 1)
       ON CONFLICT (device_id) DO UPDATE SET
         failed_count = CASE WHEN locked_until <= datetime('now') THEN 1 ELSE failed_count + 1 END,
         locked_until = CASE
           WHEN locked_until <= datetime('now') THEN NULL
           WHEN failed_count + 1 >= ? THEN datetime('now', '+' || ? || ' minutes')
         END,
         updated_at = datetime('now')
       RETURNING locked_until`,
    )
    .bind(deviceId, MAX_FAILURES, LOCK_MINUTES)
    .first<{ locked_until: string | null }>();
  return row?.locked_until != null;
}

// 間違えた回数を0に戻す（ログインできたとき）
export async function clearFailures(deviceId: string): Promise<void> {
  await getDb()
    .prepare(
      "UPDATE login_attempts SET failed_count = 0, locked_until = NULL, updated_at = datetime('now') WHERE device_id = ?",
    )
    .bind(deviceId)
    .run();
}
