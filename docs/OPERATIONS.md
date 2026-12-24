# Athion operations

Updated: 2026-12-11

## Scope

This repository serves only:

- the `athion.me` service index;
- Athion account login, recovery, settings, and administrator-issued access codes;
- members the founder adds (Admin > Accounts): an account with no password and a one-time
  setup code that signs them in to Flux (redeemed by Flux's server with `IDE_APP_SECRET_FLUX`)
  or at the door, where they choose a password (`src/lib/setup-codes.ts`, migration 0018);
- passwords Athion never receives: pages and apps send an authKey derived from the password, and
  Athion stores Flux's DM vault without being able to open it (`docs/PASSWORD_VAULT.md`,
  migration 0022);
- the Prime authentication and media proxy APIs;
- a small public status page;
- Quinn's Routebook (`/routebook`, open to anyone): Quinn's file in `content/routebook/index.html`
  with the files `src/app/routebook/route.ts` lists (looks, drawing, phones, shared plans, controls),
  the game's art in `public/routebook`, and `services/routebook`, the small Rust WebSocket server; and
- health checks.

Minecraft content lives at `minecraft.athion.me`. Prime lives at
`prime.athion.me`.

OpenDock, Ledger, the collective/application system, billing, public profiles,
chat, central documentation, and the old service directory are archived. Their
production database rows and source history were intentionally not destroyed.

## Local checks

```sh
npm install
npm run build
npm audit --omit=dev
```

Database-backed pages require a reachable Postgres instance through
`DATABASE_URL`. Do not point ordinary local development at production data.

Tests run with Node's runner:

```sh
npm run typecheck
node --import tsx --test src/lib/*.test.ts src/lib/auth/*.test.ts src/lib/rack/*.test.ts \
  "src/app/download/*/*/route.test.ts" src/app/api/auth/ide/initiate/*.test.ts
node --test src/lib/review8-ratelimit.test.ts   # the review's own check, with Node alone
```

The end-to-end suites (`src/app/api/auth/password-vault.test.ts`, `flux/flux.test.ts`,
`ide/reauth.test.ts`, `setup-code/setup-code.test.ts`) need a running Athion and a throwaway
Postgres on this machine with every migration applied; they skip themselves otherwise. Start the
server with `IDE_APP_SECRET_FLUX` and `JWT_SECRET` set, then pass the same values:

```sh
ATHION_TEST_URL=http://127.0.0.1:4860 \
ATHION_TEST_DATABASE_URL=postgres://athion@127.0.0.1:4861/athion_test \
ATHION_TEST_APP_SECRET=<IDE_APP_SECRET_FLUX> ATHION_TEST_JWT_SECRET=<JWT_SECRET> \
node --import tsx --test --test-concurrency=1 src/app/api/auth/password-vault.test.ts \
  src/app/api/auth/flux/flux.test.ts src/app/api/auth/ide/reauth.test.ts \
  src/app/api/auth/setup-code/setup-code.test.ts
```

`next start` connects to Postgres over TLS (NODE_ENV=production), so a local test database needs
`ssl=on` with any self-signed certificate; `next dev` doesn't. The setup-code suite uses up the
server's failed-code budget for the hour and the Flux suite one account's sign-in limit: restart
the server to run them again.

## Production

The Next.js app runs as `athion.service` in the Athion web container. Caddy
terminates local HTTP routing and Cloudflare Tunnel handles public ingress.

Deployments should:

1. build before replacing the running release;
2. restart `athion.service` only after a successful build;
3. verify `/api/health`, `/`, `/login`, `/status`, and Prime authentication;
4. verify removed routes return 404; and
5. retain a rollback copy of the previous release and proxy configuration.

Secrets belong only in the production environment file or secret manager. No
passwords, API keys, tokens, or private keys belong in this repository.

### Routebook's shared plans

`routebook-live.service` (`services/routebook/routebook-live.service`) listens on 127.0.0.1:3002;
Caddy sends `/ws/routebook` on athion.me to it. Everyone on the page shares the same plans,
`/var/lib/routebook/board.json`. Anyone can edit or empty them, so copies are set aside in
`/var/lib/routebook/history/` (named by Unix time): every three minutes while they change for the
newest 200, then one a day for 60 days.

The owner locks plans and brings copies back on the page itself, under Plans. A browser becomes the
owner's by opening `https://athion.me/routebook#owner=<key>` once; the key is `ROUTEBOOK_OWNER` in
`/etc/routebook.env` (root only). To print the link: `sed 's|.*=|https://athion.me/routebook#owner=|'
/etc/routebook.env`. To take it back from everyone, change the key and restart the service.

To bring a copy back by hand (open pages follow by themselves):

```sh
cd /var/lib/routebook && ls -l history/ && systemctl stop routebook-live
cat history/<time>.json > board.json && systemctl start routebook-live
```

After a change in `services/routebook`:

```sh
runuser -u athion -- bash -c 'cd /opt/athion/app/services/routebook && ~/.cargo/bin/cargo build --release --locked'
install -m 755 /opt/athion/app/services/routebook/target/release/routebook-live /usr/local/bin/
systemctl restart routebook-live   # open boards reconnect by themselves
curl -s http://127.0.0.1:3002/health
```

## Deploying the password change (migration 0022)

Athion stops receiving passwords (`docs/PASSWORD_VAULT.md`). Athion goes first: Flux's new
sign-in calls `/api/auth/flux/*`, which only this release has. Flux releases from before keep
working against it for what they did before (their sign-in codes, setup codes and confirm links
are unchanged on the wire; the pages those links open now derive the password in the browser).

1. Back up the users table: `pg_dump "$DATABASE_URL" -t users -Fc -f users-before-0022.dump`.
   It holds every member's bcrypt hash: keep it only until step 6, on the database host, readable
   by root only.
2. Apply the migrations, in order (the running release ignores the new columns, so they can go
   first):
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f drizzle/0022_password_vault.sql`, then
   `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f drizzle/0023_session_generation.sql`.
   0022 adds `kdf_salt`, `kdf_params`, `web_auth_key_hash`, `flux_auth_key_hash`, `dm_vault`,
   `dm_vault_updated_at` (null on every existing row) and `dm_vault_epoch` (0), with five check
   constraints. `password_hash` is left as it is. 0023 adds `session_generation` (0 on every row):
   athion.me sessions end when the password changes (`docs/PASSWORD_VAULT.md`, section 3b).
3. Environment: `PRELOGIN_SECRET` (new, optional): the key for the made-up salts that pre-login
   gives logins with no keyed account. If set it must be 32 or more characters
   (`openssl rand -hex 32`); if unset, Athion derives one from `JWT_SECRET` with HKDF-SHA256 (info
   `athion-prelogin-secret-v1`), which is stable as long as `JWT_SECRET` is. Decide once: changing
   it (or `JWT_SECRET` while it is unset) changes every made-up salt, which lets someone who
   recorded them before tell real accounts from made-up ones. `IDE_APP_SECRET_FLUX` must be set
   (32+ characters), as for setup codes.
4. `npm ci` (adds `hash-wasm` 4.12.0), `npm run build`, then restart `athion.service`.
5. Verify, besides the usual checks:
   - `curl -sI https://athion.me/login` and `curl -sI https://athion.me/privacy` both show a
     `content-security-policy` with a nonce and `'wasm-unsafe-eval'` (every page has it), and
     `/rack` still draws its 3D rack;
   - signing in on athion.me with the founder account moves it over with the same password (the
     upgrade; since 2026-12-11 no new password is asked for), then signs in: `select password_hash is null, web_auth_key_hash is not null,
     flux_auth_key_hash is not null, dm_vault_epoch, session_generation from users where role =
     'founder'` gives `t, t, t, 1, 1`, and a browser that was signed in as the founder before the
     upgrade is sent to sign in on its next page;
   - `curl -s -X POST https://athion.me/api/auth/flux/prelogin -H "Authorization: Bearer $IDE_APP_SECRET_FLUX" -H 'content-type: application/json' -d '{"login":"nobody@example.com"}'`
     answers `{ salt, kdf }`, and the same without the header answers 401;
   - `/api/auth/flux/vault-status` with the same header and `{"email":"nobody@example.com"}`
     answers `{ "epoch": 0, "vault": false }`, and with the founder's email `{ "epoch": 1, "vault": false }`;
   - a POST to `/api/auth/login` without an `Origin` header answers 403.
6. Once all of that checks out, delete the backup: `shred -u users-before-0022.dump` (or `rm` it
   where shred can't reach the disk). Restoring it would bring back the bcrypt hashes the upgrade
   removes.
7. Then deploy Flux's server and app.

What members see: website sessions already signed in keep working until that account's password
next changes (the upgrade included, which ends its other sessions). Since 2026-12-11 each account
upgrades the next time its member signs in, on athion.me or in Flux 0.8.5 or later, with the
password they already have and nothing else to do (`docs/PASSWORD_VAULT.md`, section 3c): the
password goes to Athion this last time (from Flux, relayed by Flux's server) to be checked
against the bcrypt hash, and Athion keeps only verifiers of keys derived from it, athion.me's and
Flux's both. Changing the password in Settings also upgrades. Confirming an app's request on
athion.me, and Flux apps 0.8.0 to 0.8.4, send such a member to sign in on athion.me first; `/login`
shows its sign-in even to a member already signed in on such an account, and signing in there
does it.

## Deploying the same-password upgrade (2026-12-11)

No migration and no new environment. Athion goes first: Flux's server 0.8.5 relays the upgrade to
`/api/auth/flux/upgrade`, which only this release has; Flux servers and apps from before are
unaffected (their sign-in still answers 409 `upgrade` for such accounts). Deploy as usual (build,
restart, the checks above), then:

- `curl -s -X POST https://athion.me/api/auth/flux/upgrade -H "Authorization: Bearer $IDE_APP_SECRET_FLUX" -H 'content-type: application/json' -d '{"login":"nobody@example.com"}'`
  answers 400 `bad_request` (no password), and the same without the header 401 `app_secret`;
- the accounts still from before: `select email from users where password_hash is not null and
  flux_auth_key_hash is null`. Each disappears from that list as its member signs in.

Rolling back: the previous release has no `/api/auth/flux/upgrade` (Flux's server then answers
the app 502 and the app says to try again) and asks for a new password on athion.me's upgrade.
Accounts already upgraded stay upgraded, with the password they had.

A member who sets their password in Flux next signs in on athion.me with one extra step: Athion
emails them a link, and they type the password once more on its page (athion.me's key is never
set through Flux; `docs/PASSWORD_VAULT.md`, section 3a). Those emails go out through `sendMail`
like resets, so `RESEND_API_KEY` must be set for them to arrive.

When one doesn't arrive (mail unset or lost; the founder too), have the member sign in on
athion.me once with the password they set in Flux, then on the server, in the release directory
with the production environment loaded (`DATABASE_URL`, `NEXT_PUBLIC_SITE_URL`; a `.env.local`
there is read if present):

    npm run web-key:link -- member@example.com

It prints a fresh copy of the waiting link, valid 30 minutes and once (the emailed copy stops
working), and the time the sign-in that made it asked for it. It says so when no link is waiting
or the account doesn't need one.

The link finishes for whoever made that latest sign-in: its page wants the password whose key that
sign-in chose. Anyone with the member's fluxKey can make such a sign-in with a key of their own,
and Flux's server sees fluxKeys. So give the link only to the member, over a channel you trust,
right after they tell you they have just signed in on athion.me, and only when the printed time
matches; never to anyone else, and never a link whose sign-in the member didn't just make. If
their password doesn't finish it, another sign-in made the link: have them sign in again and run
the command again.

A password changed or reset anywhere (athion.me, Flux, a reset email, a setup code at the door)
ends every athion.me session of that account, on every browser; the browser that changed it in
Settings stays signed in with a new session. Every request with a session cookie now reads the
user's `session_generation` (one primary-key lookup); if the database can't answer, the request is
treated as signed out.

Flux's password-check limits live in memory (`docs/PASSWORD_VAULT.md`, section 7), and so does
the list of computers and sessions Athion has seen pass a check: a restart empties both. Right
after one, no computer counts as seen until it next passes; meanwhile the soft keyholder cap still
lets a computer with no wrong key of its own through.

Rolling back: the previous release ignores the new columns, but it signs in only with
`password_hash`, which upgraded and new accounts no longer have. After a rollback those members
need a reset by email or a setup code (or the backup, while it exists, restored for them). The
Flux DM vaults stay in the table untouched. Session tokens the previous release signs carry no
generation, so after rolling forward again they count as 0: accounts whose generation went up are
signed out and sign in again.

## Restoring Athion's database from a backup

Right after any restore of the users table, before Athion serves again, move every vault epoch on
by 1000, and every session generation on by one, in one statement:

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c 'UPDATE users SET dm_vault_epoch = dm_vault_epoch + 1000, session_generation = session_generation + 1'
```

The session generations go back with a restore too, which would bring back athion.me sessions that
a password change since the backup had ended; moving every one on ends every athion.me session
instead, and everyone signs in again.

Why: a restore can undo password changes, resets and vault drops made since the backup, putting
epochs back to older numbers. Flux keeps the highest epoch it has seen for each account and only
acts when Athion's goes above it, so an epoch that went back would hide every change after the
restore from Flux until it climbed past the old number again. 1000 is far more than any account's
drops between a backup and a restore. Flux then sees each account's epoch go up, ends its sessions
and asks for the password, which matches what the restored database knows.
