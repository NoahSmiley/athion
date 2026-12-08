import { NextResponse } from "next/server";
import { claimItem, unclaimItem } from "@/lib/christmas";
import { fromThisSite } from "@/lib/ide-auth";
import { checkRateLimit, clientIp } from "@/lib/rate-limit";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function guard(request: Request, id: string): NextResponse | null {
  if (!fromThisSite(request)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!UUID.test(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!checkRateLimit(`christmas:ip:${clientIp(request)}`, 40, 10 * 60_000).ok) {
    return NextResponse.json({ error: "Too many tries. Wait a few minutes." }, { status: 429 });
  }
  return null;
}

/** POST { by? }: mark the item as yours. `{ token }`, or 409 if someone already has it. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bad = guard(request, id);
  if (bad) return bad;
  const body = await request.json().catch(() => null);
  const by = typeof body?.by === "string" ? body.by.trim().slice(0, 40) || null : null;
  const token = await claimItem(id, by);
  if (!token) return NextResponse.json({ error: "Someone already has this one." }, { status: 409 });
  return NextResponse.json({ token });
}

/** DELETE { token }: unmark an item you marked. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const bad = guard(request, id);
  if (bad) return bad;
  const body = await request.json().catch(() => null);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token || !(await unclaimItem(id, token))) return NextResponse.json({ error: "Only whoever marked it can undo it." }, { status: 403 });
  return NextResponse.json({ ok: true });
}
