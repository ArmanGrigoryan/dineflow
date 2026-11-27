import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { requireUser } from "@/lib/session";
import { signOut } from "@/auth";

// Private operational area: never indexed.
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminLayout({ children, params }: LayoutProps<"/[lang]/admin">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const user = await requireUser(lang);
  const d = await getDictionary(lang);
  const n = d.admin.nav;
  const items = [
    ["", n.dashboard],
    ["/orders", n.orders],
    ["/prep", n.prep],
    ...(user.role === "OWNER" ? [["/products", n.products], ["/zones", n.zones], ["/activity", n.activity]] : []),
  ];
  async function out() {
    "use server";
    await signOut({ redirectTo: `/${lang}/login` });
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 md:grid md:grid-cols-[200px_1fr] md:gap-8">
      <aside className="no-print mb-6 md:mb-0">
        <p className="mb-3 text-sm text-muted">{user.name} · {user.role}</p>
        <nav aria-label="Admin" className="flex flex-wrap gap-2 md:flex-col">
          {items.map(([href, label]) => (
            <Link key={href} href={`/${lang}/admin${href}`} className="rounded border border-line bg-surface px-3 py-2 hover:bg-white">
              {label}
            </Link>
          ))}
          <form action={out}>
            <button className="w-full rounded border border-line px-3 py-2 text-left hover:bg-white">{n.signOut}</button>
          </form>
        </nav>
      </aside>
      <section>{children}</section>
    </div>
  );
}
