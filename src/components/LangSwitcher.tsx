"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { locales, type Lang } from "@/lib/site";

export function LangSwitcher({ lang, label }: { lang: Lang; label: string }) {
  const pathname = usePathname() ?? `/${lang}`;
  const rest = pathname.replace(/^\/(en|nl|fr)/, "");
  return (
    <nav aria-label={label} className="flex gap-1">
      {locales.map((l) => (
        <Link
          key={l}
          href={`/${l}${rest}`}
          hrefLang={l}
          lang={l}
          aria-current={l === lang ? "true" : undefined}
          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded text-sm font-semibold uppercase ${
            l === lang ? "bg-charcoal text-white" : "border border-line hover:bg-white"
          }`}
        >
          {l}
        </Link>
      ))}
    </nav>
  );
}
