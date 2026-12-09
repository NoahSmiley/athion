import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";

// /download/<app>/mac and /download/<app>/windows, for Volumes and Flux: the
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
      mac: "https://athion.me/dl/flux/Flux_0.7.1_aarch64.dmg",
      windows: "https://athion.me/dl/flux/Flux_0.7.1_x64-setup.exe",
    },
  },
};
const PLATFORM: Record<string, string> = { mac: "darwin-aarch64", windows: "windows-x86_64" };
const ROOT = process.env.RELEASES_DIR ?? "/opt/athion/releases";

/** `table[key]` if the table has that entry itself: "toString" or "__proto__" from a URL is no app or platform. */
function own<T>(table: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

export async function GET(_req: Request, { params }: { params: Promise<{ app: string; platform: string }> }) {
  const { app, platform } = await params;
  const a = own(APPS, app);
  const key = own(PLATFORM, platform);
  if (!a || !key) return new NextResponse("Not found", { status: 404 });
  let url = own(a.fallback, platform);
  try {
    const latest = JSON.parse(await readFile(`${ROOT}/${a.dir}/latest.json`, "utf8"));
    url = latest.platforms?.[key]?.url ?? url;
  } catch {
    // No manifest on this machine (local development): use the last known build.
  }
  // An app without a build for this platform.
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, 302);
}
