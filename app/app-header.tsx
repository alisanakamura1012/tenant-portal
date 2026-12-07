import Link from "next/link";
import { LogoutButton } from "./logout-button";

const LINKS = [
  { href: "/", label: "ホーム" },
  { href: "/ask", label: "相談する" },
];

// ログインのあとの画面で共通の、いちばん上の帯。current は、いま開いている画面
export function AppHeader({ buildingName, current }: { buildingName: string; current: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <p className="hidden shrink-0 text-sm font-semibold tracking-wide sm:block">テナントポータル</p>
        <p className="min-w-0 truncate text-sm text-slate-600">{buildingName}</p>
        <nav aria-label="メインメニュー" className="ml-auto flex shrink-0 items-center gap-1">
          {LINKS.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              aria-current={href === current ? "page" : undefined}
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 aria-[current=page]:bg-brand-50 aria-[current=page]:text-brand-800"
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="shrink-0">
          <LogoutButton />
        </div>
      </div>
    </header>
  );
}
