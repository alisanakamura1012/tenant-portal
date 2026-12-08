import type { Metadata } from "next";
import { listInquiries, searchInquiries } from "@/src/lib/inquiries";
import { SearchSchema } from "@/src/schemas/admin";
import { ADMIN_LINKS, AppHeader } from "../../app-header";
import { InquiryTable } from "../inquiry-table";
import { requireAdmin } from "../require-admin";
import { SearchBar } from "../search-bar";

export const metadata: Metadata = { title: "解決済みの質問｜テナントポータル" };

type Props = { searchParams?: Promise<{ q?: string | string[] }> };

// 管理者用：「解決した」の質問。検索の言葉は URL の ?q= で受け取る
export default async function ResolvedPage({ searchParams }: Props = {}) {
  const session = await requireAdmin();
  const keyword = SearchSchema.parse((await searchParams)?.q);
  const inquiries = await listInquiries(session.building_id);
  const resolved = inquiries.filter(({ status }) => status === "解決した");

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin/resolved" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">解決済みの質問</h1>
        <SearchBar action="/admin/resolved" keyword={keyword} />
        <InquiryTable
          inquiries={searchInquiries(resolved, keyword)}
          emptyMessage={keyword ? "該当する質問はありません" : "解決済みの質問はありません。"}
        />
      </main>
    </>
  );
}
