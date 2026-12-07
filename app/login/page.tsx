import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "ログイン｜テナントポータル" };

// ログインの画面
export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <p className="mb-8 text-lg font-semibold tracking-wide">テナントポータル</p>
      <div className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
        <h1 className="text-xl font-semibold">ログイン</h1>
        <LoginForm />
      </div>
      <p className="mt-6 max-w-sm text-center text-xs text-slate-500">
        コードが分からないときは、入居しているビルの管理センターにお問い合わせください。
      </p>
    </main>
  );
}
