import type { Metadata } from "next";
import { formatResolutionRate, listInquiries, searchInquiries } from "@/src/lib/inquiries";
import { SearchSchema } from "@/src/schemas/admin";
import { ADMIN_LINKS, AppHeader } from "../app-header";
import { InquiryTable } from "./inquiry-table";
import { requireAdmin } from "./require-admin";
import { SearchBar } from "./search-bar";

export const metadata: Metadata = { title: "未解決の質問｜テナントポータル" };

type Props = { searchParams?: Promise<{ q?: string | string[] }> };

// 管理者用：解決率と、「解決しなかった」「該当なし」の質問。検索の言葉は URL の ?q= で受け取る
export default async function UnresolvedPage({ searchParams }: Props = {}) {
  const session = await requireAdmin();
  const keyword = SearchSchema.parse((await searchParams)?.q);
  const inquiries = await listInquiries(session.building_id);
  const unresolved = inquiries.filter(({ status }) => status === "解決しなかった" || status === "該当なし");

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <section aria-labelledby="rate" className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 id="rate" className="text-sm font-medium text-slate-600">解決率</h2>
          <p className="mt-1 text-4xl font-semibold tracking-tight text-brand-800 tabular-nums sm:text-5xl">
            {/* 検索で絞る前の、すべての質問で計算する */}
            {formatResolutionRate(inquiries)}
          </p>
          <p className="mt-3 text-xs text-slate-500">
            解決した ÷（解決した＋解決しなかった＋該当なし）。緊急と、ボタンが押されていない質問は入れません。
          </p>
        </section>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">未解決の質問</h1>
        <SearchBar action="/admin" keyword={keyword} />
        <InquiryTable
          inquiries={searchInquiries(unresolved, keyword)}
          emptyMessage={keyword ? "該当する質問はありません" : "未解決の質問はありません。"}
        />
      </main>
    </>
  );
}
