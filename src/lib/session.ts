import { redirect } from "next/navigation";
import { auth } from "@/auth";

export type Role = "OWNER" | "BARBER";

/** Server-side guard. Redirects to login when signed out; returns the user otherwise. */
export async function requireUser(lang: string, roles?: Role[]) {
  const session = await auth();
  const user = session?.user as { id?: string; name?: string | null; email?: string | null; role?: Role } | undefined;
  if (!user?.id) redirect(`/${lang}/login`);
  if (roles && (!user.role || !roles.includes(user.role))) redirect(`/${lang}/admin?forbidden=1`);
  return user as { id: string; name: string; email: string; role: Role };
}
