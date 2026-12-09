import type { Metadata } from "next";
import { connection } from "next/server";
import { CspGuard } from "@/components/password/csp-guard";
import { ConfirmForm, RequestForm } from "./reset-forms";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

// /reset-password asks for the email to send a link to; the emailed link (?token=…) sets a new
// password. Rendered per request: a password page gets the proxy's nonce-based
// Content-Security-Policy.
export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  await connection();
  const { token } = await searchParams;
  return (
    <>
      <CspGuard />
      {typeof token === "string" && token ? <ConfirmForm token={token} /> : <RequestForm />}
    </>
  );
}
