import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/src/lib/session";
import { AppHeader } from "./app-header";

export const metadata: Metadata = { title: "ホーム｜テナントポータル" };

// ホームの画面。ログインしていないか、24時間たっていれば、ログインの画面に移す
export default async function Home() {
  const session = await getSession((await cookies()).get("sid")?.value);
  if (!session) redirect("/login");

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{session.building_name}</h1>
        <div className="mt-6 grid items-start gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-2">
            <h2 className="text-lg font-semibold">ビルのことを相談する</h2>
            <p className="mt-0.5 text-sm text-slate-500">このビルのマニュアルにもとづいて、すぐに回答します。</p>
            <Link
              href="/ask"
              className="mt-5 inline-block rounded-md bg-brand-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
            >
              相談する
            </Link>
          </section>
          {session.center_phone && (
            <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="text-base font-semibold">管理センター</h2>
              <a
                href={`tel:${session.center_phone.replaceAll("-", "")}`}
                className="mt-3 block rounded-md border border-slate-200 bg-slate-50 px-4 py-3 text-xl font-semibold tracking-wide text-brand-800 tabular-nums hover:border-brand-200 hover:bg-brand-50"
              >
                {session.center_phone}
              </a>
            </section>
          )}
        </div>
      </main>
    </>
  );
}
