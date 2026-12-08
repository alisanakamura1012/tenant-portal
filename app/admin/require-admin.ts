import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAdminSession, type Session } from "@/src/lib/session";

// 管理者のログインを返す。入居者か、ログインしていないか、24時間たっていれば、ログインの画面に移す
export async function requireAdmin(): Promise<Session> {
  const session = await getAdminSession((await cookies()).get("sid")?.value);
  if (!session) redirect("/login");
  return session;
}
