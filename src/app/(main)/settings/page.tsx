import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getCurrentUser } from "@/lib/auth/roles";
import { ProfileForm } from "./profile-form";
import { PasswordForm } from "./password-form";
import { CspGuard } from "@/components/password/csp-guard";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const me = await getCurrentUser();
  if (!me) redirect("/login");

  const rows = await db
    .select({
      username: users.username,
      displayName: users.displayName,
      email: users.email,
      passwordHash: users.passwordHash,
      authKeyHash: users.authKeyHash,
    })
    .from(users)
    .where(eq(users.id, me.id))
    .limit(1);
  const u = rows[0];

  return (
    <>
      <h1>Settings</h1>
      <p className="muted">Manage the identity used by Athion services.</p>

      <h2 style={{ marginTop: 24 }}>Profile</h2>
      <ProfileForm
        initial={{
          username: u.username ?? "",
          displayName: u.displayName ?? "",
        }}
      />

      <h2 style={{ marginTop: 32 }}>Account</h2>
      <table>
        <tbody>
          <tr><td className="muted" style={{ width: 120 }}>Email</td><td>{u.email}</td></tr>
        </tbody>
      </table>

      <h2 id="password" style={{ marginTop: 32 }}>Password</h2>
      <CspGuard />
      {u.passwordHash || u.authKeyHash ? (
        <PasswordForm email={u.email} username={u.username} />
      ) : (
        <p className="muted">
          You haven&apos;t chosen a password yet. <a href="/reset-password">Set one by email</a>, or choose one in Flux.
        </p>
      )}
    </>
  );
}
