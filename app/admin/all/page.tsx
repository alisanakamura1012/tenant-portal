import type { Metadata } from "next";
import { listInquiries, searchInquiries } from "@/src/lib/inquiries";
import { SearchSchema } from "@/src/schemas/admin";
import { ADMIN_LINKS, AppHeader } from "../../app-header";
import { InquiryTable } from "../inquiry-table";
import { requireAdmin } from "../require-admin";
import { SearchBar } from "../search-bar";

export const metadata: Metadata = { title: "すべての質問｜テナントポータル" };

type Props = { searchParams: Promise<{ q?: string | string[] }> };

// 管理者用：すべての質問と検索。検索の言葉は URL の ?q= で受け取る
export default async function AllPage({ searchParams }: Props) {
  const session = await requireAdmin();
  const keyword = SearchSchema.parse((await searchParams).q);
  const inquiries = await listInquiries(session.building_id);

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin/all" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">すべての質問</h1>
        <SearchBar action="/admin/all" keyword={keyword} />
        <InquiryTable
          inquiries={searchInquiries(inquiries, keyword)}
          emptyMessage={keyword ? `「${keyword}」を含む質問はありません。` : "質問はまだありません。"}
        />
      </main>
    </>
  );
}
