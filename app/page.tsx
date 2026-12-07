import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@/src/lib/session";
import { LogoutButton } from "./logout-button";

export const metadata: Metadata = { title: "ホーム｜テナントポータル" };

// ホームの画面。ログインしていないか、24時間たっていれば、ログインの画面に移す
export default async function Home() {
  const session = await getSession((await cookies()).get("sid")?.value);
  if (!session) redirect("/login");

  return (
    <>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-4 sm:px-6">
          <p className="text-sm font-semibold tracking-wide">テナントポータル</p>
          <LogoutButton />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{session.building_name}</h1>
        {session.center_phone && (
          <section className="mt-6 max-w-sm rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="text-base font-semibold">管理センター</h2>
            <a
              href={`tel:${session.center_phone.replaceAll("-", "")}`}
              className="mt-3 block rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xl font-semibold tracking-wide text-brand-800 tabular-nums hover:border-brand-200 hover:bg-brand-50"
            >
              {session.center_phone}
            </a>
          </section>
        )}
      </main>
    </>
  );
}
