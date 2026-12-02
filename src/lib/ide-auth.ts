import { createHash, randomBytes } from "crypto";

/** How long a sign-in code stays usable, and how long the app's token lives after that. */
export const CODE_TTL_MS = 10 * 60 * 1000;

/** Apps that may ask to sign in. Only these names are shown on the approval page. */
export const IDE_APPS: Record<string, string> = { flux: "Flux" };

export const newSecret = () => randomBytes(32).toString("hex");

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Codes are 64 hex characters; anything else is rejected before touching the database. */
export const isCode = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
