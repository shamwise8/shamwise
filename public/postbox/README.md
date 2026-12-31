# Postbox

Write posts and threads as a team, get them approved, and publish them to X. It runs in any
browser and installs on iPhone, Android and desktop as an app.

There are three places: **Posts**, **Calendar** and **Settings**. A post moves from draft to
review to ready to posted, and the red button in the editor is always the next step. Dates are a
plan for the team; Postbox never publishes by itself.

Built by Sam (@shamwise8) for team1 Thailand. Any chapter is welcome to run their own copy.

## Try it as a chapter (no setup at all)

The hosted planner at **shamwise.com/postbox** supports many chapters on one link —
each chapter is a workspace.

- **Chapter leads:** sign in with your **@team1.network** email → you'll be offered a
  "Create your chapter" screen → name it and you're in as admin. Add your team in
  **Settings → Team** (any email works for members).
- **No team1.network email?** Send Sam (@shamwise8) your chapter name + lead email and
  he'll set it up.

No deployment, no Supabase, no config. Joining an existing chapter is always
invite-only — leads add members; nobody can browse into another chapter.

## Run your chapter's own copy (optional, for your own domain)

The whole app is this folder, with no build step. Host it anywhere that serves static files
(Vercel, Netlify). Link cards, public links and review links also need the `api/` folder and the
rewrites in `vercel.json`.

1. Copy this folder into your site as `/postbox`. Paths inside the app assume that name.
2. Edit `config.js` → set `chapterName` (e.g. `"team1 vietnam"`).
3. That's it for **local mode** — everyone's drafts stay in their own browser.

### Team mode (shared drafts + sign-in)

One Supabase project ("postbox") can host many brands — each brand/team is a
**workspace** with its own member list and drafts, fully isolated by row-level
security. team1 thailand, your personal brand, another chapter: same project,
different `workspace` slug in `config.js`.

The planner lives in its own `postbox` Postgres schema, so it can share a Supabase
project with an existing app without touching that app's tables or auth.

1. Use any Supabase project — an existing one is fine (the project name is only a
   dashboard label).
2. SQL editor → paste and run `schema.sql` (it only creates/replaces the `postbox`
   schema — nothing outside it is touched).
3. Project Settings → API → **Exposed schemas** → add `postbox` (required).
4. Still in the SQL editor, seed your workspace and members:
   ```sql
   insert into postbox.workspaces (id, name) values ('team1th', 'team1 thailand');
   insert into postbox.members (workspace_id, email, name) values ('team1th', 'you@email.com', 'You');
   ```
   The members list is the access control — nobody else can sign in or read anything.
5. Project Settings → API → copy the Project URL and anon public key into `config.js`,
   and set `workspace` to your slug (e.g. `'team1th'`).
6. Authentication → URL Configuration → **add** your planner URL
   (e.g. `https://yoursite.com/postbox`) to the Redirect URLs allowlist. If the
   project is shared with an app, leave the Site URL as the app has it.

Adding another workspace later = two inserts (see the bottom of `migrate-roles.sql`);
its admin then manages members in Settings → Team. The `workspace` value in
`config.js` is only a default — after sign-in, users land in the workspace they belong
to, and get a switcher if they belong to several.

On first sign-in, the planner offers to import any drafts you made in local mode.

## Install it on a phone or computer

- **iPhone / iPad:** open it in Safari → Share → **Add to Home Screen**.
- **Android / desktop Chrome or Edge:** Settings → Get the app → **Install**. On Android, Postbox
  then appears in the share sheet, so photos can be sent to it from the gallery.

The app opens offline. Anything typed without a connection stays on the device and saves when it returns.

## Upgrading an existing install to v2

1. Run `migrate-v2.sql` in the SQL editor (posting times, resolvable notes). It only adds columns.
2. Deploy the two changed functions: `supabase functions deploy rewrite` and `supabase functions deploy x-post`.

The app works before either step. Until then posting times stay at the defaults, notes can't be
resolved, and AI is limited to Fit 280, Punchier, Clearer and To Thai.

## Notes

- **Files:** `app.js` is the interface, `store.js` talks to the database, `text.js` holds the counting,
  splitting and importing rules, `sw.js` handles offline and sharing.
- **Threads** are stored as one text, split by `---` on its own line. In the editor, two empty lines or
  Ctrl/Cmd+Enter start the next post, and Backspace at the start of a post joins it to the one above.
- **Media:** per post, up to 4 images, or one GIF (15 MB), or one video (50 MB).
- **Character counts** follow X's rules approximately: links = 23, CJK/emoji = 2, Thai = 1.
- Removing a row from `members` revokes access.
- The page is `noindex` and shows nothing without sign-in (team mode). Add `?local` to try it without one.
