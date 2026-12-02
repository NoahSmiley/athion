import type { Metadata } from "next";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { IDE_APPS, isCode } from "@/lib/ide-auth";
import { ApproveButton } from "./approve-button";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function IdeLoginPage({ searchParams }: { searchParams: Promise<{ code?: string; app?: string }> }) {
  const { code, app } = await searchParams;
  const appName = (app && IDE_APPS[app]) || "an Athion app";

  const open =
    isCode(code) &&
    (
      await db
        .select({ id: ideAuthCodes.id })
        .from(ideAuthCodes)
        .where(and(eq(ideAuthCodes.code, code), gt(ideAuthCodes.expiresAt, new Date()), isNull(ideAuthCodes.userId)))
        .limit(1)
    ).length > 0;

  if (!open) {
    return (
      <>
        <h1>Link expired</h1>
        <p className="muted">This sign-in link has expired or was already used. Start signing in again from {appName}.</p>
      </>
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    const back = `/auth/ide-login?code=${code}${app ? `&app=${encodeURIComponent(app)}` : ""}`;
    return (
      <>
        <h1>Sign in to continue</h1>
        <p className="muted">{appName} wants to sign you in with your Athion account.</p>
        <p>
          <a href={`/login?redirect=${encodeURIComponent(back)}`}>Sign in to Athion</a>
        </p>
      </>
    );
  }

  return (
    <>
      <h1>Continue to {appName}</h1>
      <p className="muted">
        {appName} will sign you in as {user.displayName || user.username || user.email} ({user.email}). It receives
        your email and display name, nothing else.
      </p>
      <ApproveButton code={code} appName={appName} />
      <p className="muted" style={{ marginTop: 24 }}>Not you? Sign out from the menu above, then open the link again.</p>
    </>
  );
}
