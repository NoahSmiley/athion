import type { Metadata } from "next";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { ideAuthCodes } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { IDE_APPS, REAUTH_MAX_ATTEMPTS, isCode } from "@/lib/ide-auth";
import { ApproveButton } from "./approve-button";
import { ReauthForm } from "./reauth-form";

type Search = { code?: string; app?: string };

// The code's row, read once per request: the title and the page both need it.
const findCode = cache(async (code: string) => {
  const [row] = await db
    .select({
      userId: ideAuthCodes.userId,
      expiresAt: ideAuthCodes.expiresAt,
      reauthAction: ideAuthCodes.reauthAction,
      reauthAttempts: ideAuthCodes.reauthAttempts,
    })
    .from(ideAuthCodes)
    .where(eq(ideAuthCodes.code, code))
    .limit(1);
  return row ?? null;
});

export async function generateMetadata({ searchParams }: { searchParams: Promise<Search> }): Promise<Metadata> {
  const { code } = await searchParams;
  const row = isCode(code) ? await findCode(code) : null;
  return { title: row?.reauthAction ? "Confirm it's you" : "Sign in", robots: { index: false } };
}

export default async function IdeLoginPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { code, app } = await searchParams;
  const appName = (app && IDE_APPS[app]) || "an Athion app";
  const valid = isCode(code) ? code : null;
  const row = valid ? await findCode(valid) : null;
  const open = !!row && !row.userId && row.expiresAt > new Date();

  // A re-auth code: the app wants the person to confirm it's them before something
  // sensitive, so it takes the account's password, never one click.
  if (valid && row && row.reauthAction !== null) {
    const dead = open && row.reauthAttempts >= REAUTH_MAX_ATTEMPTS;
    if (!open || dead) {
      return (
        <>
          <h1>{dead ? "Too many tries" : "Link expired"}</h1>
          <p className="muted">
            {dead
              ? "This link stopped working after too many wrong passwords."
              : "This link has expired or was already used."}{" "}
            Start again from {appName}.
          </p>
        </>
      );
    }
    const action = row.reauthAction;
    const user = await getCurrentUser();
    return (
      <>
        <h1>Confirm it&apos;s you</h1>
        <p className="muted">
          {appName.charAt(0).toUpperCase() + appName.slice(1)} wants to confirm it&apos;s you to {action}
          {/[.!?]$/.test(action) ? "" : "."}
        </p>
        <ReauthForm
          code={valid}
          appName={appName}
          account={user ? { name: user.displayName || user.username || user.email, email: user.email } : null}
        />
      </>
    );
  }

  if (!valid || !open) {
    return (
      <>
        <h1>Link expired</h1>
        <p className="muted">This sign-in link has expired or was already used. Start signing in again from {appName}.</p>
      </>
    );
  }

  const user = await getCurrentUser();
  if (!user) {
    const back = `/auth/ide-login?code=${valid}${app ? `&app=${encodeURIComponent(app)}` : ""}`;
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
      <ApproveButton code={valid} appName={appName} />
      <p className="muted" style={{ marginTop: 24 }}>Not you? Sign out from the menu above, then open the link again.</p>
    </>
  );
}
