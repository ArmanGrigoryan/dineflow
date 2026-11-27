import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";

const creds = z.object({ email: z.string().email(), password: z.string().min(1) });

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 },
  pages: { signIn: "/en/login" },
  trustHost: true,
  providers: [
    Credentials({
      async authorize(raw) {
        const p = creds.safeParse(raw);
        if (!p.success) return null;
        const user = await db.user.findUnique({ where: { email: p.data.email.toLowerCase() } });
        if (!user || !(await bcrypt.compare(p.data.password, user.passwordHash))) return null;
        return { id: user.id, email: user.email, name: user.name, role: user.role } as never;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.role = (user as { role?: string }).role;
        token.uid = user.id;
      }
      return token;
    },
    session({ session, token }) {
      (session.user as { role?: string; id?: string }).role = token.role as string;
      (session.user as { role?: string; id?: string }).id = token.uid as string;
      return session;
    },
  },
});
