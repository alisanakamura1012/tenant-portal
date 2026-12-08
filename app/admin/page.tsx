import type { Metadata } from "next";
import { formatResolutionRate, listInquiries } from "@/src/lib/inquiries";
import { ADMIN_LINKS, AppHeader } from "../app-header";
import { InquiryTable } from "./inquiry-table";
import { requireAdmin } from "./require-admin";

export const metadata: Metadata = { title: "未解決の質問｜テナントポータル" };

// 管理者用：解決率と、「解決しなかった」「該当なし」の質問
export default async function UnresolvedPage() {
  const session = await requireAdmin();
  const inquiries = await listInquiries(session.building_id);
  const unresolved = inquiries.filter(({ status }) => status === "解決しなかった" || status === "該当なし");

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <section aria-labelledby="rate" className="rounded-lg border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <h2 id="rate" className="text-sm font-medium text-slate-600">解決率</h2>
          <p className="mt-1 text-4xl font-semibold tracking-tight text-brand-800 tabular-nums sm:text-5xl">
            {formatResolutionRate(inquiries)}
          </p>
          <p className="mt-3 text-xs text-slate-500">
            解決した ÷（解決した＋解決しなかった＋該当なし）。緊急と、ボタンが押されていない質問は入れません。
          </p>
        </section>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">未解決の質問</h1>
        <InquiryTable inquiries={unresolved} emptyMessage="未解決の質問はありません。" />
      </main>
    </>
  );
}
