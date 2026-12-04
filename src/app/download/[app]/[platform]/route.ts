import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

// /download/volumes/mac, /download/volumes/windows and /download/flux/windows: the
// newest desktop build, read from the manifest the rack serves under /dl, so the
// buttons never point at an old version.
const APPS: Record<string, { dir: string; fallback: Record<string, string> }> = {
  volumes: {
    dir: "athion-music",
    fallback: {
      mac: "https://athion.me/dl/athion-music/Volumes_1.3.1_aarch64.app.tar.gz",
      windows: "https://athion.me/dl/athion-music/Volumes_1.3.1_x64-setup.exe",
    },
  },
  flux: {
    dir: "flux",
    fallback: {
      windows: "https://athion.me/dl/flux/Flux_0.5.3_x64-setup.exe",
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
  // An app without a build for this platform (Flux has no Mac download yet).
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, 302);
}
