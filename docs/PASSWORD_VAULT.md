# Athion password and the Flux DM vault (contract, rounds 7 to 10)

Updated: 2026-12-11

The Athion account password is the only way a computer gets the keys to a member's Flux direct
messages. Signing in with the password on a new computer unlocks the DMs: no recovery key, no
linking codes. Neither Athion's server nor Flux's ever receives the password, or anything that
opens the keys, with one exception, said plainly: an account from before this scheme (a bcrypt
hash, section 2) sends its password once more, at the sign-in that moves it over (section 3c), so
Athion can check it against the bcrypt hash, as every sign-in did before. From athion.me's page
it goes straight to Athion; from the Flux app it passes through Flux's server, which relays it to
Athion. Both are over TLS, and neither server stores or logs it. After that sign-in, nothing sends
it again. This file is the contract the Athion side (this repository) builds; the Flux
server and app build against the same one. Section 8 lists where this implementation is more
specific than the contract text.

## Accepted risks

Said plainly in these docs and on every page where a password is chosen:

- A weak or reused password can be guessed offline from a stolen database, or used by someone
  who already has it.
- A forgot-password reset by email drops the locked copy of the DM keys: earlier messages carry
  over only through a computer where Flux still has them, and are lost if none has.
- A hacked athion.me could serve a fake sign-in page that copies the password.

## 1. Keys (every client: the Flux app, athion.me's pages, FluxKit)

- `password` -> `password.normalize("NFKC")` -> UTF-8 bytes. Never trimmed.
- `salt`: 16 random bytes per account, base64url without padding on the wire (22 characters).
- `kdf`: `{ "alg": "argon2id", "m": <KiB>, "t": <iterations>, "p": <lanes> }`, Argon2 version 0x13.
  - New passwords get `m = 131072` (128 MiB), `t = 3`, `p = 1`.
  - Every client refuses parameters below `m >= 65536, t >= 3, p >= 1` or above
    `m <= 1048576, t <= 10, p <= 4`, and Athion refuses to store them.
- `master = Argon2id(password, salt, m, t, p, hashLen = 32)`
- `webKey  = HKDF-SHA256(master, salt = empty, info = "athion-auth-web-v1", 32)`: only athion.me's
  own pages send it, only to athion.me's own routes. It never goes to Flux.
- `fluxKey = HKDF-SHA256(master, salt = empty, info = "athion-auth-flux-v1", 32)`: only the Flux
  app sends it, only to Flux's server, which relays it to `/api/auth/flux/*`.
- `unlockKey = HKDF-SHA256(master, salt = empty, info = "athion-dm-unlock-v1", 32)`: an
  AES-256-GCM key. Never leaves the computer, never stored.
- Key hashes, for setting a password for the other audience without handing over its key:
  `webKeyHash = base64url(SHA-256(webKey's 32 bytes))`, `fluxKeyHash` likewise (43 characters).
- `athion-auth-v1` (one key for both) is retired.
- JavaScript: `hash-wasm@4.12.0` (exact pin) `argon2id`, WebCrypto HKDF and SHA-256
  (`src/lib/auth/kdf.ts`). Pages that derive need CSP `script-src 'wasm-unsafe-eval'`.
- Test vectors: `src/lib/auth/kdf.vectors.json` (the shared file Flux and FluxKit check too; salt
  bytes 00..0f; fields password, salt, kdf, master, fluxKey, fluxKeyHash, webKey, webKeyHash,
  unlockKey). The `m = 8192` vector is below the floor and tests the raw function only.
  `src/lib/auth/kdf.test.ts` reproduces every field.

## 2. What Athion stores

Per user (migration `drizzle/0022_password_vault.sql`):

| column | |
| --- | --- |
| `kdf_salt` | base64url, 16 bytes |
| `kdf_params` | JSON exactly `{"alg":"argon2id","m":…,"t":…,"p":…}` |
| `web_auth_key_hash` | the web verifier: `scrypt$32768$8$1$<salt b64url>$<hash b64url>`, Node's `crypto.scrypt` over SHA-256 of the webKey (N = 2^15, r = 8, p = 1, 32-byte output, 16-byte random salt), compared in constant time (`src/lib/auth/auth-key.ts`). Empty after a password set through Flux, until the member's next sign-in on athion.me finishes it (section 3a) |
| `flux_auth_key_hash` | the flux verifier: the same over SHA-256 of the fluxKey. An account has a password once it has this |
| `dm_vault` | nullable, opaque to Athion (section 3) |
| `dm_vault_epoch` | integer, not null, default 0: how many times the vault was dropped |
| `dm_vault_updated_at` | timestamptz |
| `password_hash` | bcrypt, only for accounts not yet upgraded; the upgrade clears it |

To check a presented key, Athion hashes it with SHA-256 and verifies against that audience's
verifier; to set a verifier from a key hash, it decodes the 32-byte digest and scrypts it. A Flux
route only ever checks the flux verifier; athion.me's sign-in, settings and app-confirm page only
the web verifier. athion.me sets both (it sends the fluxKey's hash); Flux sets only the flux one
and clears the web one. The database enforces: salt and parameters together; a web verifier only
with a flux one; verifiers only with a salt; never a bcrypt hash and verifiers together; a vault
only with a flux verifier. `password_reset_tokens` gains `key_hash` and `kdf_salt`, used only by
the "web-key" links of section 3a.

## 3. The vault and its epoch

- `V`: 32 random bytes, made by Flux the first time an account sets up DM keys (or after a drop).
- `dm_vault = "v1." + b64u(iv, 12 bytes) + "." + b64u(AES-256-GCM(unlockKey, iv, V, aad = "athion-dm-vault-v1"))`
  (16 and 64 characters after the dots). Athion checks only this form.
- `dm_vault_epoch` counts the times the vault was DROPPED. It goes up by 1, and `dm_vault` is
  cleared, on every password change (in Flux or on athion.me), every reset by email, the one-time
  upgrade, and a setup code claimed over an existing password. Nothing else changes it. Each drop
  makes every Flux computer move its keys under the new password, and makes Flux end sessions.
- A key change (removing a computer, starting over) REPLACES the vault with a new V through
  `vault-replace`, a compare-and-swap on the current vault string; the epoch stays.

Why `vault-replace` leaves the epoch alone (a deliberate deviation from the reviewers' "any vault
replacement bumps the epoch"): the epoch means "the vault was dropped, every computer must move
its keys, and every session that didn't just prove the password ends". A key change is none of
that. The computer making it seals the new backup key with the new V in the same step, so no other
computer has anything to move; the compare-and-swap on the exact vault string already stops a
computer holding a stale vault from overwriting the new one (it gets 409 `changed` and fetches
again); and bumping would sign everyone out of Flux every time a computer is removed, which is
the moment the owner most needs their other computers. Password changes, resets and the upgrade
still drop and bump, because there the old V's sealing key is gone.

After a restore of Athion's database from a backup, every epoch goes up by 1000 at once
(`docs/OPERATIONS.md`): a restore may undo password changes, and Flux keeps the highest epoch it
saw, so an epoch must never go back. Every session generation (section 3b) goes up by one in the
same statement, for the same reason: athion.me sessions a password change had ended must not come
back.

## 3a. athion.me's key after a password set in Flux

A password set through Flux (`password`, `first-password`) sets ONLY the flux verifier and CLEARS
the web one. Those bodies don't carry `webKeyHash`; one that does is refused (400), so an old app
or a hostile server can't slip one in.

Why: Flux's server relays every member's fluxKey (at each sign-in and confirmation) and holds the
app secret, so if what it relays could set the web verifier, it could choose a webKey of its own
and sign in to the member's athion.me account (review 8, R8-5). Of the two ways out, a key pinned
in the app (so the app could prove to Athion what it sent) or a second channel Flux's server
doesn't have, this takes the second: there is no key to pin, ship and rotate in every app build;
the email channel is already what resets trust; and the cost is one email after a password set in
Flux, which is rare (members change passwords rarely, and the founder uses athion.me).

How the member finishes it (`src/lib/auth/web-key.ts`):

1. On athion.me's sign-in the page derives both keys from the typed password and always sends
   `{ login, authKey: webKey, fluxKey }`. For an account whose web verifier is empty, Athion checks
   the fluxKey against the flux verifier (a wrong one is a 401 and a failure, as any), and then does
   not sign in: it emails the account's address a one-use link, valid 30 minutes, bound to SHA-256
   of the webKey sent and to the account's salt, and answers 202 `{ reason: "email_sent" }`. The
   page says: "You changed your password in Flux. We emailed you a link to finish signing in here."
   An earlier unused link goes. Emails: 10 per address and 3 per account an hour, as resets.
2. The link opens `/auth/finish-sign-in#t=<token>`. The page asks for the password once more,
   derives the webKey, and sends it; Athion sets the web verifier from it only if its SHA-256 is the
   one the link is bound to and the account's salt is unchanged, spends the link and signs the
   browser in. Another password's webKey is a 401 (a wrong password; the link stays); a used,
   expired or outdated link is a 400.

Typing the password on the link's page is more than the contract's "opening the link sets the web
verifier": without it, Flux's server could ask for a link bound to a webKey of its own (it has the
fluxKey) and a member who opens an email they didn't expect would install that webKey. With it,
the link finishes only for the password it was asked with, which Flux's server doesn't have.

When the email doesn't arrive (mail not configured, or lost), the owner's fallback is a command
run on the server by someone with shell access and the production environment
(`scripts/web-key-link.ts`):

    npm run web-key:link -- <email>

The member first signs in on athion.me with the password they set in Flux, which makes the link
(and tries to email it). The command gives that waiting link a fresh token, valid 30 minutes (the
emailed copy stops working), and prints it with the time the sign-in asked for it. Nothing else
changes: the link is still bound to the webKey and salt that sign-in chose, and its page still asks
for the password that derives that webKey.

That is also its limit. The link finishes for whoever made the latest sign-in, and anyone with the
fluxKey can make one, with a webKey of their own: Flux's server sees every fluxKey it relays. Mailed,
the link reaches only the member's mailbox; printed, it reaches whoever the owner gives it to. So
the owner gives it only to the member, over a channel they trust, right after the member says they
have just signed in on athion.me, and only if the time printed matches; never to anyone else, and
never a link whose sign-in the member didn't just make. If the member's password doesn't finish it
(another sign-in made the link), they sign in again and the owner runs the command again.

The command refuses an account that doesn't need it (its password signs in on athion.me directly)
and says so when no link is waiting. This keeps "a password set in Flux stops opening athion.me
until it is finished there", which refusing to clear the web verifier when mail isn't configured
would lose; a failed mail can't lock the founder out, since he has the shell.

## 3c. An account from before moves over at its next sign-in, with the same password

An account from before this scheme has only a bcrypt `password_hash`. It moves over the next time
its member signs in, in Flux or on athion.me, with the password they already have and nothing
else to do (no new password, no extra screen, no trip to athion.me from Flux):

1. The sign-in runs as for any account (pre-login's made-up salt, the key derived from it) and is
   answered 409 `upgrade`.
2. The app or page derives keys from the SAME password with a fresh salt and the issued
   parameters, and sends the password itself, as typed, with them: athion.me's page sends its
   webKey and the fluxKey's hash to `POST /api/auth/login`; the Flux app sends the fluxKey and the
   webKey's hash to Flux's server, which relays them to `POST /api/auth/flux/upgrade` with its app
   secret. No password rules are checked: it is the password the member has, not a new one.
3. Athion checks the password against the bcrypt hash and sets BOTH verifiers from the keys
   (`upgradeLegacy`), so the same password signs in on athion.me and in Flux from then on. It drops
   the vault (there is none; the epoch goes up by one), ends the account's other athion.me
   sessions (section 3b), forgets the bcrypt hash, and logs `upgraded` (`web` or `flux`) in the
   members' events. The sign-in then goes on as any other: athion.me sets its session; Flux's
   server signs the member in and the app sets up the DM keys with the keys it derived.

That request is the one time the password reaches Athion again (from Flux, through Flux's server
too), as every sign-in to Athion sent it before this scheme. Flux's route setting athion.me's
verifier is the one exception to section 3a: the request proves the password itself, which is all
athion.me's own sign-in asks for, so it chooses nothing for athion.me that the password's holder
couldn't choose there. A wrong password, an unknown login, an account without a password and one
already moved over all answer 401 `invalid` after one bcrypt check's worth of time; the request
counts in the same limits as the sign-in it finishes (section 7).

A Flux app from before 0.8.5 can't do this (it never sends the password): it says to sign in on
athion.me once. `/login` shows its sign-in even to a member signed in on such an account, so that
works from the app's "Open athion.me" button too.

## 3b. athion.me sessions end on a password change or reset

Every user has a session generation (`users.session_generation`, migration 0023), and every
athion.me session token carries the generation it was made at (`gen`). A token whose generation
is below the user's is no session: `src/proxy.ts` checks it on every request (pages and APIs) and
`getSession` on every read, so the stateless token dies everywhere at once. Tokens from before
generations carry none and count as 0, so sessions already signed in at deploy keep working.

The generation goes up, in the same write as the new password, on: a password change on athion.me,
a reset by email, the one-time upgrade, a setup code claimed over a password, a password change or
first password through Flux's routes (which clear the web verifier), and every other vault drop
(all of them drop it, through one helper). The browser that changed its own password in Settings
gets a new session at the new generation; one that claimed a setup code, chose a first password,
upgraded or finished the emailed link is signed in afresh. App sessions minted through
`ide/approve` are Flux's, not these, and are unchanged.

## 4. Password rules v1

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

On a change, the page also refuses a new password equal (after NFKC) to the current one. The
one-time upgrade at sign-in (section 3c) keeps the password the member has and checks no rules. No third-party breach APIs. Pages load the list only where a password is chosen.

## 5. Login normalisation (identical in Rust and TypeScript)

trim = strip from both ends every character JavaScript's `String.prototype.trim` strips: Unicode
White_Space except U+0085, plus U+FEFF. Then lowercase (JS `toLowerCase`, Rust `to_lowercase`).
Nothing else (no NFKC on logins). A login with an `@` is an email, else a username. Athion keys
its per-account limits and its made-up salts by the normalized login.

## 6. HTTP API

Every refusal body is `{ error, reason? }`; `error` is for people.

### athion.me's own pages

A request with no `Origin` header, or another site's, is refused 403 (`fromThisSite`).

| route | body | answers |
| --- | --- | --- |
| `POST /api/auth/prelogin` | `{ login }` | 200 `{ salt, kdf }`; 429 (30 per address per 10 min) |
| `POST /api/auth/login` | `{ login, authKey: webKey, fluxKey }` (the page always sends both; `fluxKey` is used only for an account whose web verifier is empty) | 200 session; 202 `{ reason: "email_sent" }` for an account whose password was set in Flux, once its fluxKey checks out (section 3a); 401 "Invalid email or password"; 409 `{ upgrade: true }` for an account not yet upgraded; 400; 429 |
| `POST /api/auth/web-key/check` | `{ token }` | 200 `{ ok, email }` while the link can be used; 400 `{ reason: "gone" }` |
| `POST /api/auth/web-key/confirm` | `{ token, authKey: webKey }` | 200 `{ ok }`, signed in, web verifier set, link spent; 401 `{ reason: "mismatch" }` (another password; the link stays); 400 `{ reason: "gone" }`; 429 |
| `POST /api/auth/ide/approve` | `{ code }` | as before; 429 `{ reason: "busy" }` past 10 approvals per account or 30 per address an hour |
| (the upgrade, section 3c) `POST /api/auth/login` | `{ login, password, salt, kdf, authKey: <webKey>, fluxKeyHash }`, the keys derived from that same password with a fresh salt | 200 session: bcrypt checked the password, both verifiers from the keys, vault dropped, epoch + 1, bcrypt gone; 401 "Invalid email or password"; 400 |
| `POST /api/auth/signup` | `{ email, displayName, inviteCode, salt, kdf, authKey, fluxKeyHash }` | as before |
| `POST /api/auth/setup-code/check` | `{ code }` | 200 adds `username`, and `replaces` (the account has a password) |
| `POST /api/auth/setup-code/claim` | `{ code, salt, kdf, authKey, fluxKeyHash }` | as before; over an existing password it drops the vault (epoch + 1) |
| `POST /api/auth/password/first/check` | `{ token: <credential> }` | 200 `account` adds `username` |
| `POST /api/auth/password/first` | `{ token: <credential>, salt, kdf, authKey, fluxKeyHash }` | as before |
| `POST /api/auth/reset-password/check` | `{ token }` | 200 `{ ok, email, username }`; 400 for a dead link |
| `POST /api/auth/reset-password/confirm` | `{ token, salt, kdf, authKey, fluxKeyHash }` | 200; both verifiers, vault dropped, epoch + 1 |
| `POST /api/me/password` | `{ oldAuthKey: <current webKey>, salt, kdf, authKey, fluxKeyHash }`; an account from before sends `password: <current>` in place of oldAuthKey after a 409 | 200 `{ ok, epoch }`: both verifiers, vault dropped, epoch + 1; 401 `invalid`; 400; 409 `{ upgrade: true }`; 409 `changed`; 429 |
| `POST /api/auth/ide/reauth` | `{ code, authKey: webKey, email? }` | as before; 409 `{ reason: "upgrade" }` for an account not yet upgraded, 409 `{ reason: "finish_sign_in" }` for one whose web verifier is empty (the page sends the member to sign in, where either is finished) |

`POST /api/me/password` answers 409 `{ reason: "finish_sign_in" }` for an account whose web verifier
is empty; Settings tells the member to sign in again first.

`GET /api/me/vault` is gone: a password change no longer rewraps the vault.

Pre-login for a login that names no keyed account (unknown, from before, or without a password):
a salt made with `HMAC-SHA256(PRELOGIN_SECRET, "athion-prelogin-v1:" + login)[0..16]` and the
issued parameters, the same from one ask to the next; nothing is written.

### Flux's server (`POST /api/auth/flux/<route>`, `Authorization: Bearer <secret>`)

The secret is Athion's `IDE_APP_SECRET_FLUX` (Flux's `ATHION_APP_SECRET`). A missing or wrong
one: 401 `{ reason: "app_secret" }` with `WWW-Authenticate: Bearer`; that is the only 401 without
`reason: "invalid"` (a wrong key, `{ error: "Invalid email or password", reason: "invalid" }`).
Every body may carry `clientAddress` (the member's address as Flux saw it, a string of up to 64
characters, else 400; used only to count requests by). Every key-checking route except `login`
takes `session` (required, 400 otherwise): the asking Flux session's id, base64url of the SHA-256
of its session token, 43 characters; `sealed` (optional; true or false, else 400): true only when
that session's computer is sealed in the account's latest key backup; `device` (optional, only
with `sealed: true`, else 400): base64url of the SHA-256 of that computer's id, 43 characters; and
`proven` (optional; true or false, else 400): true when the session proved the password (section
7). `authKey` is always the fluxKey.

| route | body | answers |
| --- | --- | --- |
| `prelogin` | `{ login }` | 200 `{ salt, kdf }`; 429 |
| `login` | `{ login, authKey }` | 200 `{ member: { id, email, displayName, username }, vault: { dmVault, epoch } }`; 401 `invalid`; 409 `upgrade` (the app then sends `upgrade`); 429 `busy` |
| `upgrade` | `{ login, password, salt, kdf, authKey, webKeyHash }`, or `{ email, session, ... }` in place of `login` from a signed-in Flux session (as `confirm`) | section 3c: `password` as typed (1 to 1024 characters), the rest derived from it with a fresh salt. Both verifiers set. 200 as `login` (the epoch now one up); 401 `invalid` (wrong password, unknown login, no password, already moved over); 400; 429. Counted as `login` (as `confirm`, with a session) |
| `confirm` | `{ email, authKey, session }` | 200 `{ vault: { dmVault, epoch } }`; 401; 409 `upgrade`; 400; 429 |
| `vault` | `{ email, authKey, dmVault, epoch, session }` | creates one where there is none: 200 `{ epoch }`; 409 `{ reason: "epoch", epoch }` (the current epoch); 409 `{ reason: "exists", epoch }`; 401; 409 `upgrade`; 400; 429 |
| `vault-replace` | `{ email, authKey, dmVault, current, session }` | `current` = the stored vault string being replaced. 200 `{ epoch }` (unchanged); 409 `{ reason: "changed", epoch }` when the stored vault isn't `current` (none stored included); 401; 409 `upgrade`; 400; 429 |
| `password` | `{ email, oldAuthKey, salt, kdf, authKey, session, sealed? }` | the flux verifier from the new key, the web one CLEARED (section 3a), vault DROPPED, epoch + 1: 200 `{ epoch }` (the new one); 401 (old key wrong); 409 `upgrade`; 409 `changed`; 400 (a `webKeyHash` in the body included); 429. No `dmVault` (one sent is ignored) |
| `first-password` | `{ email, passwordToken, salt, kdf, authKey }` | `passwordToken` is the CREDENTIAL; accepted when SHA-256(passwordToken) is that email's account's commitment; single use (the commitment is deleted). Sets only the flux verifier (section 3a). 200 `{ member }`; 410 `invalid` (no email, or another account's: then nothing is spent); 409 `has_password`; 400 (a `webKeyHash` in the body included); 429 |
| `vault-status` | `{ email }` | 200 `{ epoch, vault, noPassword }` (`noPassword`: the account has no password of any kind, state "none"); an email Athion doesn't know: 200 `{ epoch: 0, vault: false, noPassword: false }`; 400; 429 |

Setup codes: what the app sends at redemption (`/api/auth/setup-code/redeem`, `passwordToken`)
and to the usability check (`/api/auth/setup-code/password`) is the COMMITMENT, hex SHA-256 of
the credential (64 characters); the credential (hex SHA-256 of the token T the app keeps) is
presented only to choose the password, to Flux's `first-password` or in athion.me's
`/auth/password#t=` and `#first=` links. An unused commitment lives 30 days.

A member who joined in Flux before the app kept a commitment (Flux 0.7) has none, and no password:
Flux learns that from `vault-status` (`noPassword`) and asks for a new code from the owner (Admin >
Accounts, New code). Flux's server redeems it for the signed-in account with `email` (the account
its session is for): only that account's code is spent, another account's is refused as a wrong
code (404 `invalid`, a failed try) and left as it was, and nobody is signed in by it. The
commitment sent with it is kept as at any redemption, so the code is what proves the member may
choose the password: a Flux session alone can't.

## 7. Rate limits

In memory; they reset when the server restarts (`src/lib/rate-limit.ts`). The upgrade of section
3c counts as the sign-in it finishes: on athion.me, in the sign-in's buckets; through Flux, as
`login` (as `confirm`, from a signed-in session), a wrong password as a wrong key.

- Per address: every check counts, 10 every 15 minutes for key checks. An IPv6 address counts by
  its /64 (an IPv4-mapped one as its IPv4 address), on athion.me (the request's address) and in
  Flux's routes (`clientAddress`; without one, one shared bucket). Every per-address bucket on
  athion.me (setup codes, resets, invitations, device codes) counts IPv6 by /64.
- Per account: FAILURES only, counted after the address bucket let the request through, and only
  for a wrong key or old password (a malformed body, a 409 or a 429 counts nothing).
  - athion.me (sign-in, upgrade, settings, app confirm, the finishing link): one bucket per
    account, 25 per 15 minutes; a check is refused while it is full.
  - Flux, keyholder checks: a session check (`confirm`, `vault`, `vault-replace`, `password`) with
    `sealed: true` (the session's computer is sealed in the account's latest key backup) or
    `proven: true` (the session proved the password: made by signing in with it, or Athion already
    accepted a key from it). A keyholder check never counts in, nor waits on, the buckets of the
    next item. In order:
    - Own budget: 10 wrong keys per 15 minutes per keyholder, keyed by `device` when sealed and
      given (many sessions minted on one stolen computer are still one computer), else by
      `session`; refused while full.
    - Seen passing: Athion remembers, in memory, the session and (when sealed) the device of every
      session check whose key was right, for 30 days from its latest pass, at most 64 per account
      (the least recent going first) and 10,000 accounts (the account with the least recent pass
      going first). A keyholder whose device or session is remembered is held only by its own
      budget, never by the two caps below. Only a right key adds to this, so nobody without the
      password can, and nobody with one account's password can push another account's computers
      out. A session that passes is recorded whether or not its check said sealed or proven: it
      has proved the password from then on.
    - Hard keyholder cap: 100 wrong keys per 15 minutes per account, across its keyholder checks;
      while full, every keyholder check is refused except from one seen passing. It keeps an app (a
      leaked secret) that invents sealed computers at 100 per account per 15 minutes on this path.
    - Soft keyholder cap: 50 of those 100. It NEVER refuses by itself; while it is full, a keyholder
      that already has a wrong key in the window is refused before the key is looked at, and one
      with none still gets its check.

    So a stolen computer that is still a member, and the computers it writes in (10 new ids a day
    for sessions that haven't proved the password, each announced to the owner), fill the soft 50
    and then get one wrong key each; the owner's computers, which have none, still confirm removing
    it, and those that passed since Athion started are never held. Reaching the hard 100 in one
    window takes at least 55 sealed computers guessing: 5 that fill the soft 50 with their 10 each,
    then 50 more with one each; at 10 new ids a day, that is 6 days of planting, every computer
    announced to the owner.
  - Flux, every other check (`login`, which has no session; sessions neither sealed nor proven):
    the account's shared bucket, 25 per 15 minutes, which NEVER refuses a check by itself. While
    it is full, an address (/64, or an IPv4 address) that already has a wrong key on this account
    in the window is refused before the key is looked at, and so is a /48 with 2 or more; a fresh
    address still gets its check, and a correct key from it goes through. So 25 wrong sign-ins by
    anyone who knows an email hold off only the addresses that made them. The others' cap, 50 per
    15 minutes per account (the shared 25 included), is refused while full: it keeps a leaked app
    secret, which can name any address, at 50 guesses per account per 15 minutes on this path;
    reaching it takes wrong keys from 25 or more /64s in 13 or more /48s (or IPv4 addresses), after
    the 25.
- Flux-wide ceilings count only requests their address bucket let through: key checks 600 a
  minute, prelogin 6000 a minute, `first-password` 120 a minute, `vault-status` 600 a minute. Each
  also counts per IPv6 /48 first: one /48 gets at most a tenth of any ceiling, and a request its
  /48 refused doesn't count toward the ceiling. IPv4 addresses count as before.
- `vault-status`, which checks no key: 120 per `clientAddress` and 120 per account every 15 minutes.
- Pre-login on athion.me: 30 per address every 10 minutes; through Flux, 30 per `clientAddress`.
- `ide/approve` (a signed-in browser approving an app's sign-in code, which mints an app session):
  10 per account and 30 per address an hour.
- The finishing email of section 3a: 10 per address and 3 per account an hour.

## 8. Where this implementation is more specific than the contract text

1. A login that names no account answers 401 `invalid`, like a wrong key; only an account not yet
   upgraded answers 409, and those only get fewer.
2. A wrong password on the upgrade at sign-in answers 401 "Invalid email or password" (on Flux's
   route, `invalid`); in Settings, 401 `invalid`. Malformed credentials 400.
3. `confirm`, `vault`, `vault-replace` and `password` answer 409 `upgrade` for an account not yet
   upgraded; `password` answers 409 `changed` if the password changed while it was checked.
4. `vault`'s and `vault-replace`'s 409s carry the current `epoch`; refusals carry a `reason`
   (`app_secret`, `bad_request`, `busy`, `invalid`, `upgrade`, `epoch`, `exists`, `changed`,
   `has_password`).
5. `kdf` must be a JSON object on the wire, within the floor and ceiling, wherever it is sent.
6. A setup code claimed at the door over an existing password drops the vault, as a reset does.
7. Flux-wide ceilings for `first-password` (120 a minute) and `vault-status` (600 a minute, apart
   from the key checks' so a burst of reconnects can't hold up signing in).
8. The finishing link of section 3a asks for the password once more and finishes only for the
   webKey it was asked with (the contract has opening it set the verifier); athion.me's page sends
   the fluxKey with every sign-in, not only for accounts with an empty web verifier (the page can't
   know which, and asking first would say so).
9. `sealed` that isn't a boolean is a 400; `ide/approve` counts every approval request with a
   well-formed code, used or not.
10. `proven` that isn't a boolean is a 400, and so is a `device` that isn't 43 characters of
    base64url or comes without `sealed: true` (the contract has Flux send it only then).
    `recordAppPasswordFailure` takes the member address as its last parameter (after `device`);
    without one it records no address, so the under-attack rule can't hold that address off.
11. Keyholders seen passing (round 10): every session check whose key was right records its
    session, and its device when sealed and given, through `recordAppPasswordSuccess` (same
    parameters as `recordAppPasswordFailure`, without the address), not only keyholder checks: a
    session that passes has proved the password. A keyholder counts as seen when either its device
    or its session is remembered. Seen keyholders' wrong keys still count toward the two caps, so a
    member's own typos can fill them for computers that haven't passed. When the soft cap refuses
    a keyholder, the Retry-After is the earlier of the two windows (the soft cap's and its own).

## 9. What still says whether an account exists

Pre-login, sign-in and Flux's routes answer the same for an unknown login as for a wrong key. What
remains:

- An account's email and username get the same salt from pre-login, where two unknown logins get
  two different ones: someone who guesses both can tell they belong to one account.
- An account not yet upgraded answers sign-in with 409 `{ upgrade: true }`, which an unknown login
  never gets. These disappear as accounts upgrade.
- An account's salt changes when its password does; a made-up one never changes.
- Sign-in answers 202 for an account whose password was set in Flux, but only to someone whose
  fluxKey checks out, which takes the password.
- Signup says an email is taken (to whoever holds an invitation), and `vault-status` and the
  setup-code routes answer Flux's server, which holds the app secret.

## 10. Where things live

- `src/lib/auth/kdf.ts`: derivation, parameter checks, key hashes, vault seal/open (browser-safe).
- `src/lib/auth/password-rules.ts`: rules v1. `public/passwords/`: the list and its license.
- `src/lib/auth/auth-key.ts`: verifiers; made-up salts; login normalisation.
- `src/lib/auth/accounts.ts`: pre-login, key checks per audience, the upgrade, password changes,
  the vault (create, replace, drop). `src/app/api/auth/flux/upgrade/route.ts`: the upgrade from
  Flux (section 3c).
- `src/lib/auth/web-key.ts`: the emailed link that finishes athion.me's key after a password set
  in Flux; `src/app/(main)/auth/finish-sign-in/`: its page; `scripts/web-key-link.ts`: the owner's
  fallback when the email doesn't arrive.
- `src/lib/auth/session.ts`, `src/lib/auth/session-generation.ts`: session generations.
- `src/lib/rate-limit.ts`: every limit above (no imports: the review's test loads it as is).
- `src/components/password/`: what pages do in the browser, and the risk wording.
- `src/lib/csp.ts`: the Content-Security-Policy every page gets, set by `src/proxy.ts`.
- `scripts/seed-founder.ts`: derives the founder's keys the way a page does.
