import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getManualPages } from "@/src/lib/manual";
import { getSession } from "@/src/lib/session";
import { AppHeader } from "../app-header";

export const metadata: Metadata = { title: "マニュアル｜テナントポータル" };

// マニュアルの画面。ログインしたビルの全ページを表示する。/manual#p3 で開くと、ブラウザが p.3 まで動かす
export default async function ManualPage() {
  const session = await getSession((await cookies()).get("sid")?.value);
  if (!session) redirect("/login");
  const pages = await getManualPages(session.building_id);

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/manual" />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">{session.building_name} マニュアル</h1>
        <details className="mt-6 rounded-lg border border-slate-200 bg-white shadow-xs">
          <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">目次</summary>
          <nav aria-label="目次" className="border-t border-slate-100 p-2">
            <ul>
              {pages.map(({ page, title }) => (
                <li key={page}>
                  <a
                    href={`#p${page}`}
                    className="flex gap-2 rounded-md px-2.5 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
                  >
                    <span className="w-8 shrink-0 text-slate-500 tabular-nums">p.{page}</span>
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </details>
        <div className="mt-4 space-y-4">
          {pages.map(({ page, title, content }) => (
            // target:…：アドレスの #p3 で選ばれたページに、枠を付ける
            <article
              key={page}
              id={`p${page}`}
              className="scroll-mt-18 rounded-lg border border-slate-200 bg-white p-5 shadow-xs target:border-brand-600 target:ring-2 target:ring-brand-200 sm:p-6"
            >
              <h2 className="text-base font-semibold">
                <span className="mr-2 text-brand-700 tabular-nums">p.{page}</span>
                {title}
              </h2>
              <p className="mt-3 text-base leading-7 break-words whitespace-pre-line text-slate-800">{content}</p>
            </article>
          ))}
        </div>
      </main>
    </>
  );
}
