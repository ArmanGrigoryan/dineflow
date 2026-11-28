import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { getDictionary, hasLocale } from "../dictionaries";
import { signIn } from "@/auth";

export async function generateMetadata({ params }: PageProps<"/[lang]/login">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const d = await getDictionary(lang);
  return { title: d.login.title, robots: { index: false, follow: false } };
}

export default async function Login({ params, searchParams }: PageProps<"/[lang]/login">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const sp = await searchParams;
  const d = await getDictionary(lang);

  async function login(formData: FormData) {
    "use server";
    try {
      await signIn("credentials", {
        email: String(formData.get("email") ?? ""),
        password: String(formData.get("password") ?? ""),
        redirect: false,
      });
    } catch (e) {
      if (e instanceof AuthError) redirect(`/${lang}/login?error=1`);
      throw e;
    }
    redirect(`/${lang}/admin`);
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14">
      <h1 className="text-4xl font-bold">{d.login.title}</h1>
      <form action={login} className="card mt-6 grid gap-4">
        <div>
          <label htmlFor="email" className="label">{d.login.email}</label>
          <input id="email" name="email" type="email" autoComplete="username" className="field" required />
        </div>
        <div>
          <label htmlFor="password" className="label">{d.login.password}</label>
          <input id="password" name="password" type="password" autoComplete="current-password" className="field" required />
        </div>
        {sp.error && <p className="err" role="alert">{d.login.invalid}</p>}
        <button className="btn">{d.login.submit}</button>
      </form>
      <p className="mt-4 text-sm text-muted">{d.login.demoHint}</p>
    </div>
  );
}
