import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/src/lib/session";
import { AppHeader } from "../app-header";
import { AskPanel } from "./ask-panel";

export const metadata: Metadata = { title: "相談する｜テナントポータル" };

// 相談する画面。ログインしていないか、24時間たっていれば、ログインの画面に移す
export default async function AskPage() {
  const session = await getSession((await cookies()).get("sid")?.value);
  if (!session) redirect("/login");

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/ask" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <AskPanel buildingName={session.building_name} centerPhone={session.center_phone} />
      </main>
    </>
  );
}
