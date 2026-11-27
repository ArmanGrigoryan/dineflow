import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";

export const metadata: Metadata = { robots: { index: false, follow: true } };

export default async function Manage({ params }: PageProps<"/[lang]/manage">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const d = await getDictionary(lang);

  async function open(formData: FormData) {
    "use server";
    const raw = String(formData.get("code") ?? "").trim();
    // Accept either the bare token or a pasted link ending in the token.
    const token = raw.split("/").filter(Boolean).pop() ?? "";
    if (/^[A-Za-z0-9_-]{10,40}$/.test(token)) redirect(`/${lang}/order/${token}`);
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-12">
      <h1 className="text-4xl font-bold">{d.manage.title}</h1>
      <p className="mt-2 text-muted">{d.manage.lead}</p>
      <form action={open} className="card mt-6 grid gap-4">
        <div>
          <label htmlFor="code" className="label">{d.manage.code}</label>
          <input id="code" name="code" className="field" required />
        </div>
        <button className="btn w-fit">{d.manage.go}</button>
      </form>
    </div>
  );
}
