import Link from "next/link";
import type { Dictionary } from "@/app/[lang]/dictionaries";
import type { Lang } from "@/lib/site";

export function Footer({ lang, dict }: { lang: Lang; dict: Dictionary }) {
  return (
    <footer className="mt-16 bg-charcoal text-[#e6d5c3]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm">
        <p className="max-w-xl">{dict.footer.demo}</p>
        <nav aria-label="Footer" className="flex flex-wrap gap-4">
          <Link href={`/${lang}/privacy`} className="underline">
            {dict.footer.privacy}
          </Link>
          <Link href={`/${lang}/login`} className="underline">
            {dict.nav.admin}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
