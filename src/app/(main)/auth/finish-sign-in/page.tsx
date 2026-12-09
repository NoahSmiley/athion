import type { Metadata } from "next";
import { FinishForm } from "./finish-form";

export const metadata: Metadata = { title: "Finish signing in", robots: { index: false } };

/**
 * The emailed link after a password set in Flux: /auth/finish-sign-in#t=<token>. The token never
 * reaches a server's logs; only the page reads it, and the password typed here finishes the
 * sign-in (lib/auth/web-key.ts).
 */
export default function FinishSignInPage() {
  return (
    <>
      <h1>Finish signing in</h1>
      <FinishForm />
    </>
  );
}
