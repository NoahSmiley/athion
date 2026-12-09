import { NextResponse } from "next/server";
import { findAccountById, vaultOf } from "@/lib/auth/accounts";
import { getCurrentUser } from "@/lib/auth/roles";

/**
 * GET: the signed-in member's Flux DM vault, `{ dmVault, epoch }` (dmVault null when there is
 * none). The password page opens it with the old password's unlockKey and seals it with the new
 * one's, in the browser; Athion can't open it.
 */
export async function GET() {
  const me = await getCurrentUser();
  if (!me) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  const account = await findAccountById(me.id);
  if (!account) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json(vaultOf(account), { headers: { "cache-control": "no-store" } });
}
