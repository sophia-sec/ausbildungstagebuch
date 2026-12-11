import NextAuth from "next-auth";
import Authentik from "next-auth/providers/authentik";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { authConfig } from "@/auth.config";
import { authMode } from "@/lib/authMode";
import { verifyLocalLogin } from "@/lib/localLogin";
import { clientKey, isBlocked, recordFailure } from "@/lib/rateLimit";

function buildProviders(): Provider[] {
  if (authMode() === "oidc") return [Authentik];
  return [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize(credentials, request) {
        const key = `login:${clientKey(request.headers)}`;
        if (isBlocked(key, 8) || isBlocked("login:global", 100)) return null;
        const email = verifyLocalLogin(
          String(credentials?.email ?? ""),
          String(credentials?.password ?? ""),
        );
        if (!email) {
          recordFailure(key);
          recordFailure("login:global");
          return null;
        }
        return { id: email, email, name: email };
      },
    }),
  ];
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: buildProviders(),
  session: { strategy: "jwt" },
});
