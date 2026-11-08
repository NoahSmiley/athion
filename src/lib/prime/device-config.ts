import { ensureUser, issueUserToken, jellyfinLanUrl, jellyfinPublicUrl } from "@/lib/jellyfin/admin";

export interface PrimeMember {
  id: string;
  username: string | null;
  displayName: string | null;
  email: string;
}

/**
 * Operator levers every activated TV honors on its next renew or telemetry
 * flush. PRIME_MIN_BUILD blocks builds below it with a sheet (kill switch
 * for a bad release); PRIME_NOTICE is a one-line message shown once.
 */
export function primeFlags(appVersion: string | null): {
  minBuild: number | null;
  notice: string | null;
  belowMinimum: boolean;
} {
  const minBuild = Number(process.env.PRIME_MIN_BUILD ?? "");
  const notice = process.env.PRIME_NOTICE?.trim() || null;
  // appVersion arrives as "1.0 (57)" or "57"; the build number is the last
  // integer in the string.
  const build = appVersion ? Number((appVersion.match(/(\d+)(?!.*\d)/) ?? [])[1] ?? NaN) : NaN;
  const hasMin = Number.isFinite(minBuild) && minBuild > 0;
  return {
    minBuild: hasMin ? minBuild : null,
    notice,
    belowMinimum: hasMin && Number.isFinite(build) && build < minBuild,
  };
}

/**
 * The full config payload an activated Prime TV runs on. Shared by claim
 * (first activation) and renew (silent recovery), so a renewed device ends
 * up in exactly the state a fresh activation would.
 *
 * Live TV was retired on 2026-11-07, so the payload carries Jellyfin only.
 */
export async function buildPrimeConfig(
  member: PrimeMember,
  deviceId: string
): Promise<Record<string, unknown>> {
  const { jellyfinUsername } = await ensureUser(member.id, member.username);
  const token = await issueUserToken(member.id, jellyfinUsername, deviceId);

  const config: Record<string, unknown> = {
    memberName: member.displayName ?? member.username ?? member.email,
    jellyfin: {
      url: jellyfinPublicUrl(),
      lanUrl: jellyfinLanUrl(),
      accessToken: token.accessToken,
      userId: token.userId,
      username: token.username,
      deviceId,
    },
  };

  return config;
}
