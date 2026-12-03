import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

// /download/volumes/mac and /download/volumes/windows: the newest desktop build,
// read from the updater manifest the rack serves under /dl, so the buttons never
// point at an old version.
const APPS: Record<string, { dir: string; fallback: Record<string, string> }> = {
  volumes: {
    dir: "athion-music",
    fallback: {
      mac: "https://athion.me/dl/athion-music/Volumes_1.3.1_aarch64.app.tar.gz",
      windows: "https://athion.me/dl/athion-music/Volumes_1.3.1_x64-setup.exe",
    },
  },
};
const PLATFORM: Record<string, string> = { mac: "darwin-aarch64", windows: "windows-x86_64" };
const ROOT = process.env.RELEASES_DIR ?? "/opt/athion/releases";

export async function GET(_req: Request, { params }: { params: Promise<{ app: string; platform: string }> }) {
  const { app, platform } = await params;
  const a = APPS[app], key = PLATFORM[platform];
  if (!a || !key) return new NextResponse("Not found", { status: 404 });
  let url = a.fallback[platform];
  try {
    const latest = JSON.parse(await readFile(`${ROOT}/${a.dir}/latest.json`, "utf8"));
    url = latest.platforms?.[key]?.url ?? url;
  } catch {
    // No manifest on this machine (local development): use the last known build.
  }
  return NextResponse.redirect(url, 302);
}
