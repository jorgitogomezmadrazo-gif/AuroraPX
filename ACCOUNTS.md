# Aurora accounts and chat

Guests can use the proxy, games, manga and extensions. Accounts add the chat room
(channels, roles, badges, replies, reactions, image uploads, slash commands) and a
staff admin panel. Everything is stored in one SQLite file (`aurora.db`) plus an
`uploads/` folder inside `AURORA_DATA_DIR` (default `./data`, `/data` in Docker).

## Setting it up

1. **Make yourself Owner.** Set `OWNER_EMAIL` to your email. The first account that
   signs up with that exact email gets the Owner role (only if no Owner exists yet).
   Create your account first, right after deploying.
2. **Keep the data.** The database must live on storage that survives restarts.
   - Fly.io: `fly volumes create aurora_data --size 1 --region <your region>`, then
     add the `[mounts]` block from `fly.toml.example` and `fly deploy`.
     Use ONE machine for the site. Volumes are per machine, so two machines would
     have two different account databases.
   - Docker Compose: add `volumes: ["./data:/data"]` to the service.
3. **Optional: Google sign-in.** Create an OAuth "Web" client ID in Google Cloud, add
   your site as an authorized JavaScript origin, then set `GOOGLE_CLIENT_ID`
   (`fly secrets set GOOGLE_CLIENT_ID=...`). Without it, the Continue with Google
   button is hidden.
   Chat messages are never deleted by the server (only moderators remove them, and even then they stay in
   the database marked as deleted). If your history disappears, the data folder is not on a volume. When
   the server sees that, it logs a warning at startup and shows it to Admins in the chat.
4. **Back up.** `fly volumes snapshots list aurora_data` shows daily snapshots, and
   you can copy `aurora.db` (with `aurora.db-wal`) out of `/data` any time.

## Staying signed in

Sessions last 180 days and renew every time you visit (the server pushes the expiry out and re-sends the
cookie, at most once an hour), so active people are not signed out. If people still get signed out after every
deploy or restart, the database is not on persistent storage: `aurora.db` must live on a volume (see step 2).
Without one, every restart wipes all accounts and sessions. Guests and people mid-signup see every ordinary
channel read-only; staff channels and role-gated channels (like #trusted-general) stay hidden.

The Account button under the dock opens aurora://account: your card, display name, password and sign out.

## Roles and permissions

Default roles: Owner (100), Admin (80), Mod (60), Trial Mod (50), Member (10). A role
has a colour, a badge, a rank and permissions; higher ranks win and nobody can act on
someone of equal or higher rank. Channels can allow/deny viewing and sending per role.
All checks happen on the server (`src/server/accounts`).

## Commands

`/help` lists what you can use. Everyone: `/me`, `/shrug`, `/nick`.
Staff: `/mute`, `/unmute`, `/warn`, `/slowmode`, `/clear`, `/kick`, `/ban`, `/unban`,
`/lock`, `/unlock`, `/announce`, `/role add|remove`, `/whois`, `/lockdown on|off`, `/resetpw @user`.
Every moderation action is written to the audit log (Admin panel, Audit log tab).

## Sign in vs create

The card opens in **sign in** mode. The link under it flips between "Create an account" and "Sign in instead",
and the placeholder changes to match. Signing in never creates an account; typing an existing email while in
create mode switches you to the password step for signing in. An unknown email in sign-in mode says so and
points at "Create an account".

## Forgot password

"Forgot password?" on the password step opens a reset screen: email, one-time code, new password. Codes are
8 characters, work once for 30 minutes, and die after 5 wrong guesses. A reset signs out every old session
and logs the person in. The "forgot" reply never reveals whether an email has an account.

Two ways to get the code:

- **Email** (optional): set `RESEND_API_KEY` and `MAIL_FROM` (an address on a domain you verified at
  resend.com, e.g. `Aurora <no-reply@yourdomain.com>`). Free Resend accounts work.
- **From staff** (works with no setup): an admin types `/resetpw @username` in chat, gets the code, and sends it
  to the person privately. Google-only accounts have no password, so they are told to use Google.

## Channels, voice, members and reports

- Default layout: **info** (rules, announcements, updates), **social** (general, general-2,
  trusted-general, casino, playables, art, gen-vc, share-music, share-themes), **suggestions**
  (suggest-games, tag-ideas, suggest-features, report-issues) and **staff**. It is created once;
  after that, channels you edit or delete in the admin panel stay that way.
- `trusted-general` is only visible to the **Trusted** role and staff. `casino` is a plain text channel.
- Every channel row, category, message and member has a "⋯" menu (mark read, mute, copy ID, edit,
  reply, mention, profile, block, report...). Right-click works too.
- **Voice channels** (`gen-vc`, add more in the admin panel with kind "voice"): peer-to-peer WebRTC audio,
  up to 8 people per room, signalling over plain HTTP polling (no WebSockets). Mute, deafen, speaking ring,
  and a pill that stays visible on other Aurora pages. Needs https (or localhost) and microphone
  permission; without a mic you join listen-only. Staff with the mute permission can disconnect people.
  STUN is used by default. For people behind strict networks add a TURN server:
  `AURORA_ICE_SERVERS='[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:host:3478","username":"u","credential":"p"}]'`
- **Members panel**: closable (X or the Members button; the choice is remembered), shows online status and
  what people are doing ("Playing Slope", "Reading X", "Chatting in #general", "Browsing the web", "Away").
  Only the rough activity is shared, never URLs. Everyone can turn it off from the panel's "⋯" menu, then
  others only see that they are online. Private channel names are never shown as an activity.
- **Reports**: "Report message" sends it to the admin panel's Reports tab, where staff can resolve it.
  "Block user" is stored in the member's own browser and hides their messages and voice.

## Limits worth knowing

- Passwords are 12+ characters, hashed with scrypt. Sign-in and sign-up are rate limited.
- There is no email verification. Treat the email as a login
  name. Staff can't see passwords. Owners can see emails with `/whois`.
- Chat refreshes by polling every 2 seconds, which works on school networks that block
  WebSockets. It suits a few hundred people on one small machine.

### If people still look signed out

The server accepts the session from the `au_sid` cookie and, as a backup, from an `x-aurora-session` header
(the page keeps the token from sign-in in this browser's storage). That keeps accounts signed in on browsers
that drop or partition cookies, such as cloaked tabs, school Chromebooks and in-app browsers. A stale duplicate
cookie can no longer hide a live one. Accounts that somehow lost every role are made Members again on their next
visit, which fixes "You cannot chat in this channel". The chat now says why a channel is read-only for you.

## One accounts server for every link

Every Aurora link has its own database unless they all talk to one accounts server. Use this when you keep
making new links (new Fly apps, new domains) and do not want members to lose their accounts.

1. **Pick one permanent home** for accounts, for example `https://accounts.yourdomain.com`. Deploy this project
   there with `AURORA_DATA_DIR` on a Fly volume (one machine only) and set:
   `ACCOUNTS_ORIGINS=https://*.fly.dev,https://yourlinks.example` (the link domains allowed to use it; `*.` matches
   subdomains, a bare `*` is ignored on purpose). Its fixed address is `https://accounts.yourdomain.com/aurora-accounts`.
2. **On every other link**, set this before building (it is baked into the pages at build time):
   `ACCOUNTS_URL=https://accounts.yourdomain.com/aurora-accounts`
   Those links then use the central accounts, chat, roles and profiles. Their own database stays unused.
3. Members sign in once per link with the same email and password. The login is kept as a token in that
   link's browser storage (cookies cannot cross domains), so it does not need cookies at all.

If the central server is down, sign-in and chat are down on every link, so keep it on one machine with a volume
and snapshots. Image uploads (avatars, chat pictures) are stored there too.
