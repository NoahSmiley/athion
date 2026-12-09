import type { Metadata } from "next";
import { connection } from "next/server";
import { CspGuard } from "@/components/password/csp-guard";
import { ChooseForm } from "./choose-form";

export const metadata: Metadata = { title: "Choose a password", robots: { index: false } };

/**
 * Where a member who joined with a setup code chooses their Athion password, from their app
 * (Flux's Settings): /auth/password#t=<token>. The token never reaches a server's logs; only the
 * page reads it (components/first-password.ts). Rendered per request: a password page gets the
 * proxy's nonce-based Content-Security-Policy.
 */
export default async function ChoosePasswordPage() {
  await connection();
  return (
    <>
      <h1>Choose a password</h1>
      <CspGuard />
      <ChooseForm />
    </>
  );
}
