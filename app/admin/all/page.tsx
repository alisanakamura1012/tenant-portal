import type { Metadata } from "next";
import { listInquiries } from "@/src/lib/inquiries";
import { SearchSchema } from "@/src/schemas/admin";
import { ADMIN_LINKS, AppHeader } from "../../app-header";
import { InquiryTable } from "../inquiry-table";
import { requireAdmin } from "../require-admin";

export const metadata: Metadata = { title: "すべての質問｜テナントポータル" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

// 管理者用：すべての質問と検索。検索の言葉は URL の ?q= で受け取る
export default async function AllPage({ searchParams }: Props) {
  const session = await requireAdmin();
  const keyword = SearchSchema.parse((await searchParams).q);
  const inquiries = await listInquiries(session.building_id);

  // 英字の大文字と小文字は、区別しない
  const matches = (text: string | null) => text?.toLowerCase().includes(keyword.toLowerCase()) ?? false;
  const found = inquiries.filter(({ question, answer }) => matches(question) || matches(answer));

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin/all" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">すべての質問</h1>
        <form role="search" action="/admin/all" className="mt-6 flex gap-2">
          <label htmlFor="q" className="sr-only">質問と回答を検索</label>
          {/* key：別の言葉で開き直したとき、欄の中身も入れ替える */}
          <input
            key={keyword}
            id="q"
            name="q"
            type="search"
            maxLength={100}
            defaultValue={keyword}
            placeholder="質問と回答を検索（例：空調）"
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-base focus:border-brand-600"
          />
          <button
            type="submit"
            className="shrink-0 rounded-md bg-brand-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-900"
          >
            検索
          </button>
        </form>
        <InquiryTable
          inquiries={found}
          emptyMessage={keyword ? `「${keyword}」を含む質問はありません。` : "質問はまだありません。"}
        />
      </main>
    </>
  );
}
