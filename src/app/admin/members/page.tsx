import { redirect } from "next/navigation";
import { asc } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { getFounderUser } from "@/lib/auth/roles";
import { codeStates, recentEvents } from "@/lib/setup-codes";
import { MembersPanel, type Row } from "./members-panel";

export const dynamic = "force-dynamic";

/**
 * Every account, adding a member (with no password and a setup code to hand over), each one's
 * code, and who did what (lib/setup-codes.ts).
 */
export default async function AdminAccountsPage() {
  const founder = await getFounderUser();
  if (!founder) redirect("/");

  const [accounts, codes, events] = await Promise.all([
    db
      .select({ id: users.id, email: users.email, displayName: users.displayName, username: users.username, role: users.role, createdAt: users.createdAt })
      .from(users)
      .orderBy(asc(users.createdAt)),
    codeStates(),
    recentEvents(),
  ]);

  const rows: Row[] = accounts.map((u) => {
    const code = codes.get(u.id);
    return {
      id: u.id,
      email: u.email,
      name: u.displayName ?? u.username ?? null,
      role: u.role,
      createdAt: u.createdAt.toISOString(),
      isSelf: u.id === founder.id,
      code: code ? { state: code.state, at: code.at.toISOString(), via: code.via } : null,
    };
  });

  return (
    <>
      <h1>Accounts</h1>
      <p className="muted">{rows.length} active account{rows.length === 1 ? "" : "s"}.</p>
      <MembersPanel
        rows={rows}
        events={events.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() }))}
      />
    </>
  );
}
