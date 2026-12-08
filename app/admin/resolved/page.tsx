import type { Metadata } from "next";
import { listInquiries } from "@/src/lib/inquiries";
import { ADMIN_LINKS, AppHeader } from "../../app-header";
import { InquiryTable } from "../inquiry-table";
import { requireAdmin } from "../require-admin";

export const metadata: Metadata = { title: "解決済みの質問｜テナントポータル" };

// 管理者用：「解決した」の質問
export default async function ResolvedPage() {
  const session = await requireAdmin();
  const inquiries = await listInquiries(session.building_id);

  return (
    <>
      <AppHeader buildingName={session.building_name} current="/admin/resolved" links={ADMIN_LINKS} />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <h1 className="text-2xl font-semibold tracking-tight">解決済みの質問</h1>
        <InquiryTable
          inquiries={inquiries.filter(({ status }) => status === "解決した")}
          emptyMessage="解決済みの質問はありません。"
        />
      </main>
    </>
  );
}
