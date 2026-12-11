import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      isOwner: boolean;
      /** In READER_EMAILS eingetragen (z. B. Ausbilder/in): darf lesen und Wochen freigeben. */
      isReader: boolean;
    } & DefaultSession["user"];
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    isOwner?: boolean;
    isReader?: boolean;
  }
}
