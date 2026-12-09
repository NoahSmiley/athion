# Athion password and the Flux DM vault (contract v1)

Updated: 2026-12-08

The Athion account password is the only way a computer gets the keys to a member's Flux direct
messages. Signing in with the password on a new computer unlocks the DMs: no recovery key, no
linking codes. Neither Athion's server nor Flux's ever receives the password, or anything that
opens the keys. This file is the contract the Athion side (this repository) and the Flux side
build against. Section 6 lists where this implementation is more specific than the first draft.

## Accepted risks

Said plainly in these docs and on every page where a password is chosen:

- A weak or reused password can be guessed offline from a stolen database, or used by someone
  who already has it.
- A forgot-password reset by email (or a new setup code at the door, which replaces a forgotten
  password the same way) loses the DM history.
- A hacked athion.me could serve a fake sign-in page that copies the password.

## 1. Derivation (every client: Flux, athion.me's pages, iOS)

- `password` -> `password.normalize("NFKC")` -> UTF-8 bytes. Never trimmed.
- `salt`: 16 random bytes per account, base64url without padding on the wire (22 characters).
- `kdf`: `{ "alg": "argon2id", "m": <KiB>, "t": <iterations>, "p": <lanes> }`, Argon2 version 0x13.
  - New passwords get `m = 131072` (128 MiB), `t = 3`, `p = 1`.
  - Every client refuses parameters below `m >= 65536, t >= 3, p >= 1` or above
    `m <= 1048576, t <= 10, p <= 4`, and Athion refuses to store them.
- `master = Argon2id(password, salt, m, t, p, hashLen = 32)`
- `authKey = HKDF-SHA256(ikm = master, salt = empty, info = "athion-auth-v1", L = 32)`, base64url
  (43 characters). The only thing derived from the password that leaves the device.
- `unlockKey = HKDF-SHA256(ikm = master, salt = empty, info = "athion-dm-unlock-v1", L = 32)`: an
  AES-256-GCM key. Never leaves the device, never stored.
- JavaScript: `hash-wasm@4.12.0` (exact pin) `argon2id`, WebCrypto HKDF
  (`src/lib/auth/kdf.ts`). Pages that derive need CSP `script-src 'wasm-unsafe-eval'`.
- Test vectors: `src/lib/auth/kdf.vectors.json` (salt bytes 00..0f). The `m = 8192` vector is
  below the floor and tests the raw function only. `src/lib/auth/kdf.test.ts` reproduces them.

## 2. What Athion stores

Per user (migration `drizzle/0022_password_vault.sql`):

| column | |
| --- | --- |
| `kdf_salt` | base64url, 16 bytes |
| `kdf_params` | JSON exactly `{"alg":"argon2id","m":…,"t":…,"p":…}` |
| `auth_key_hash` | `scrypt$32768$8$1$<salt b64url>$<hash b64url>`: Node's `crypto.scrypt` over the authKey's 32 decoded bytes, N = 2^15, r = 8, p = 1, 32-byte output, 16-byte random salt, compared in constant time (`src/lib/auth/auth-key.ts`) |
| `dm_vault` | nullable, opaque to Athion (section 4) |
| `dm_vault_epoch` | integer, not null, default 0 |
| `dm_vault_updated_at` | timestamptz |
| `password_hash` | bcrypt, only for accounts not yet upgraded; cleared by the upgrade |

The database enforces: salt and parameters together; an auth key hash only with them; never both
a bcrypt hash and an auth key hash; a vault only with an auth key hash.

## 3. Password rules v1

Checked by every client where a password is set or changed; Athion can't (it never has the
password), and a modified client could only hurt its own account. In order, on
`pw = password.normalize("NFKC")`, `low = pw.toLowerCase()` (`src/lib/auth/password-rules.ts`):

1. 12 to 256 characters, counted in code points. `short` / `long`.
2. `low` is not in `public/passwords/common-passwords.txt` (11,195 entries: SecLists' 10k most
   common, plus every entry of 12 or more characters from the NCSC 100k list; NFKC, lowercased;
   MIT, SecLists, `public/passwords/LICENSE.seclists.txt`). `common`.
3. `low` with leading and trailing characters from this set removed is not in the list either:
   digits `0-9`, the space U+0020, and ASCII punctuation (U+0021-U+002F, U+003A-U+0040,
   U+005B-U+0060, U+007B-U+007E). Skipped if nothing is left. `common`.
4. `low` is not one character repeated, and all of `low` is not a substring of
   `"0123456789"` x4, `"abcdefghijklmnopqrstuvwxyz"` x2, `"qwertyuiopasdfghjklzxcvbnm"` x2, or
   any of those reversed. `pattern`.
5. `low` contains neither the account's username nor its email's local part (each NFKC,
   lowercased, trimmed, and only when 4 or more code points). `personal`.

No third-party breach APIs. Pages load the list only where a password is chosen.

## 4. The DM vault (Flux)

- `V`: 32 random bytes, made by Flux the first time an account sets up DM keys (or after a reset).
  Computers never store V or unlockKey; they hold V only while signing in or confirming a key
  change.
- `dm_vault = "v1." + b64u(iv, 12 bytes) + "." + b64u(AES-256-GCM(unlockKey, iv, V, aad = "athion-dm-vault-v1"))`
  (16 and 64 characters after the dots). Athion checks only this form.
- Each Flux key-backup version's `sealedKey` is the backup key sealed with a key from V (Flux
  internal). A password change rewraps V only; the Flux backup is untouched.
- A password replaced without the old one (a reset by email, a setup code claimed at the door for
  an account that had a password): Athion clears `dm_vault` and adds 1 to `dm_vault_epoch`. The
  next Flux sign-in finds no vault for an account that has a backup and starts a fresh key ring.

## 5. HTTP API

A login (`login`) is an email or a username, case-insensitive, trimmed. Every refusal body is
`{ error, reason? }`; `error` is for people.

### athion.me's own pages (same origin; `Origin` must match `Host` when sent)

| route | body | answers |
| --- | --- | --- |
| `POST /api/auth/prelogin` | `{ login }` | 200 `{ salt, kdf }`; 429 (30 per address per 10 min) |
| `POST /api/auth/login` | `{ login, authKey }`, then once `{ login, authKey, password }` | 200 session (as before); 409 `{ upgrade: true }` for an account not yet upgraded; 401 "Invalid email or password"; 400 (malformed, or an upgrade whose password doesn't derive the authKey); 429 |
| `POST /api/auth/signup` | `{ email, displayName, inviteCode, salt, kdf, authKey }` | as before |
| `POST /api/auth/setup-code/claim` | `{ code, salt, kdf, authKey }` | as before; replaces any password, clearing the vault (section 4) |
| `POST /api/auth/setup-code/check` | `{ code }` | 200 adds `username`, and `replaces` (the account has a password) |
| `POST /api/auth/password/first` | `{ token, salt, kdf, authKey }` | as before |
| `POST /api/auth/password/first/check` | `{ token }` | 200 `account` adds `username` |
| `POST /api/auth/reset-password/check` | `{ token }` | 200 `{ ok, email, username }`; 400 for a dead link |
| `POST /api/auth/reset-password/confirm` | `{ token, salt, kdf, authKey }` | 200; clears the vault, epoch + 1 |
| `GET /api/me/vault` | signed in | 200 `{ dmVault, epoch }` |
| `POST /api/me/password` | `{ oldAuthKey, salt, kdf, authKey, dmVault }` (+ once `password`) | 200 `{ ok }`; 401 `invalid`; 400 `bad_request` / `vault_required` / `no_vault`; 409 `{ upgrade: true }`; 409 `changed`; 429 |
| `POST /api/auth/ide/reauth` | `{ code, authKey, email? }` (+ once `password`) | as before; 409 `{ reason: "upgrade" }` for an account not yet upgraded |

New passwords: the page checks the rules, makes a fresh random salt with the issued parameters,
and sends `{ salt, kdf, authKey }`. Changing the password: the page derives the old keys from the
current password (salt from pre-login), opens the vault (`GET /api/me/vault`) with the old
unlockKey and seals V with the new one. `dmVault` is required when the account has a vault and
refused when it has none.

Pre-login for a login that names no account, or an account with no password: a salt made with
`HMAC-SHA256(PRELOGIN_SECRET, "athion-prelogin-v1:" + login)[0..16]` and the issued parameters,
the same from one ask to the next. An account not yet upgraded gets a random salt, stored the first
time it is asked for.

### Flux's server (`Authorization: Bearer <secret>`, under `/api/auth/flux/`)

The secret is Athion's `IDE_APP_SECRET_FLUX` (Flux's `ATHION_APP_SECRET`), checked as the
setup-code routes check it. A missing or wrong one: 401 `{ reason: "app_secret" }` with
`WWW-Authenticate: Bearer`; that is the only 401 without `reason: "invalid"` (a wrong authKey,
`{ error: "Invalid email or password", reason: "invalid" }`, on every route that checks one).
Accounts are named by `email` except at `prelogin` and `login`. Every body may also carry
`clientAddress`: the member's address as Flux saw it, a string of up to 64 characters (400
otherwise), used only to count requests by.

| route | body | answers |
| --- | --- | --- |
| `prelogin` | `{ login }` | 200 `{ salt, kdf }` as above; 429 |
| `login` | `{ login, authKey }` | 200 `{ member: { id, email, displayName, username }, vault: { dmVault, epoch } }`; 401 `invalid`; 409 `upgrade`; 429 `busy` |
| `confirm` | `{ email, authKey }` | 200 `{ vault: { dmVault, epoch } }`; 401 `invalid`; 409 `upgrade`; 429 |
| `vault` | `{ email, authKey, dmVault, epoch }` | 200 `{ epoch }`; 401 `invalid`; 409 `{ reason: "epoch", epoch }` (the current one); 409 `{ reason: "exists", epoch }`; 409 `upgrade`; 400; 429. Only ever sets a vault where there is none |
| `password` | `{ email, oldAuthKey, salt, kdf, authKey, dmVault }` | 200 `{ ok }`; 401 `invalid`; 400 `bad_request` / `vault_required` / `no_vault`; 409 `upgrade`; 409 `changed`; 429 |
| `vault-status` | `{ email }` (no authKey: Flux asks for a signed-in session of that account, on every start, reconnect and every 10 minutes) | 200 `{ epoch, vault }` (`vault`: whether one is stored); 404 `{ reason: "unknown" }`; 400; 429. After a reset by email the epoch has moved on and `vault` is false, so every computer still holding the keys asks for the new password before anything is lost |
| `first-password` | `{ email, passwordToken, salt, kdf, authKey }` (email: the account Flux's session is for; passwordToken: the SHA-256 hex the setup-code redemption registered) | 200 `{ member }`; 410 `invalid` (unknown, used or expired token, or one that isn't that email's account: then it is left unspent); 409 `has_password`; 400 for malformed credentials; 429 |

Rate limits on everything that checks an authKey, 25 per account and 10 per address every 15
minutes. On athion.me the address is the request's. Through Flux, whose requests all come from
its one server, the address is `clientAddress` (requests without one share a bucket), and both
counts are Flux's own: hammering athion.me's sign-in for an email doesn't lock its member out of
Flux, nor the reverse. Flux as a whole also has a ceiling of 600 checks a minute (what a leaked
secret could try across accounts). Pre-login: 30 per address every 10 minutes (through Flux, per
`clientAddress`, and 300 a minute for Flux); `first-password`: 10 per `clientAddress` every 10
minutes and 120 a minute for Flux; `vault-status`, which checks no password: 120 per account and
120 per `clientAddress` every 15 minutes, and 600 a minute for Flux, all counted apart from the
password checks. The limiter is in memory and resets when the server restarts.

## 6. Where this implementation is more specific than the first draft

1. A login that names no account answers 401 `invalid`, not 409. Under the draft, 401 would have
   meant "an upgraded account exists", an oracle that grows as accounts upgrade; now only an
   account not yet upgraded answers 409, and those only get fewer. Flux's handling of 401 and 409
   doesn't change.
2. On the upgrade step Athion derives the authKey from the password itself (with the salt its
   pre-login stored) and refuses (400) an authKey that doesn't match, so a faulty client can't
   leave an account with a key its password doesn't derive.
3. A setup code claimed at the door for an account that has a password replaces it without the
   old one, so it clears the vault and moves the epoch on, as a reset by email does.
4. `confirm`, `vault` and `password` also answer 409 `upgrade` for an account not yet upgraded.
5. Refusals carry a `reason` (`app_secret`, `bad_request`, `vault_required`, `no_vault`,
   `changed`, `busy`); `vault`'s 409s carry the current `epoch`.
6. Writes are conditional on what was checked: a vault is stored, or a password changed, only
   while the auth key hash (and for a change, the vault) is still the one checked; otherwise 401
   or 409 `changed`.
7. `kdf` must be a JSON object on the wire, within the floor and ceiling, wherever it is sent.
8. From the Flux side's review: Flux's routes count by `clientAddress` and in buckets apart from
   athion.me's; `first-password` names the account by `email` and works only for its token; a
   wrong authKey is always 401 `{ reason: "invalid" }`. `vault-status` was added so Flux learns
   of a reset by email without a password.

## 7. Where things live

- `src/lib/auth/kdf.ts`: derivation, parameter checks, vault seal/open (browser-safe).
- `src/lib/auth/password-rules.ts`: rules v1. `public/passwords/`: the list and its license.
- `src/lib/auth/auth-key.ts`: scrypt of the authKey; made-up salts.
- `src/lib/auth/accounts.ts`: pre-login, key checks, the upgrade, password changes, the vault.
- `src/components/password/`: what pages do in the browser, and the risk wording.
- `src/lib/csp.ts`: the password pages' Content-Security-Policy, set by `src/proxy.ts`.
- `scripts/seed-founder.ts`: derives the founder's authKey the way a page does.
