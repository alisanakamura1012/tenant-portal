import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/src/lib/session";
import { AppHeader } from "./app-header";
import { EXAMPLES } from "./ask/examples";
import { Icon } from "./icon-set";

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
        <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
          <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-2">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
                <Icon name="chat" />
              </span>
              <div>
                <h2 className="text-lg font-semibold">ビルのことを相談する</h2>
                <p className="mt-0.5 text-sm text-slate-500">このビルのマニュアルにもとづいて、すぐに回答します。</p>
              </div>
            </div>
            <Link
              href="/ask"
              className="mt-5 flex items-center gap-3 rounded-md border border-slate-300 bg-white px-4 py-3 text-base text-slate-500 hover:border-brand-600"
            >
              <span className="flex-1 truncate">例：会議室の空調が寒すぎます</span>
              <span className="shrink-0 rounded-md bg-brand-800 px-3.5 py-1.5 text-sm font-semibold text-white">
                相談する
              </span>
            </Link>
            <h3 className="mt-4 text-xs font-medium text-slate-500">質問の例</h3>
            <ul className="mt-2 flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <li key={example}>
                  <Link
                    href={`/ask?q=${encodeURIComponent(example)}`}
                    className="inline-block rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-700 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-800"
                  >
                    {example}
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <div className="space-y-6">
            {session.center_phone && (
              <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-base font-semibold">管理センター</h2>
                <a
                  href={`tel:${session.center_phone.replaceAll("-", "")}`}
                  className="mt-3 flex items-center gap-3 rounded-md border border-slate-200 bg-slate-50 px-4 py-3 hover:border-brand-200 hover:bg-brand-50"
                >
                  <span className="grid size-9 place-items-center rounded-full bg-white text-brand-700 ring-1 ring-slate-200">
                    <Icon name="phone" />
                  </span>
                  <span className="text-xl font-semibold tracking-wide text-brand-800 tabular-nums">
                    {session.center_phone}
                  </span>
                </a>
              </section>
            )}
            <section className="rounded-lg border border-red-200 bg-red-50 p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-red-800">
                <Icon name="alert" />
                緊急のとき
              </h2>
              <p className="mt-2 text-sm leading-6 text-red-900">
                水漏れ、煙、エレベーターの閉じ込め、ガスのにおいなどは、すぐに管理センターへ電話してください。火災・急病は119番へ。
              </p>
            </section>
          </div>
        </div>
      </main>
    </>
  );
}
