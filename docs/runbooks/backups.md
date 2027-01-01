# Database backups and restore (D-076)

The database holds every account, Service, Request, Project and billing record. This runbook covers what is backed up, how to make and test our own backups, and how to restore.

Files are not in the database. Public images and private Brief files live in Cloudflare R2, which these backups don't cover (see [What isn't covered](#what-isnt-covered)).

## What Supabase backs up

From Supabase's documentation ([Database backups](https://supabase.com/docs/guides/platform/backups), checked 29 December 2026):

| Plan | Automatic backups |
| --- | --- |
| Free | None. Supabase recommends regular `db dump` exports kept off-site. |
| Pro | Daily, last 7 days |
| Team | Daily, last 14 days |
| Enterprise | Daily, up to 30 days |

- Point-in-Time Recovery (restore to any second, worst case two minutes lost) is a paid add-on on Pro and above. It replaces the daily backups.
- Restoring a backup from the dashboard makes the project unavailable while it runs, and replaces the current data.
- Deleting the project deletes its backups too.

**Before launch:** run the hosted project on Pro or above, so there are daily backups. Also make our own backups (below), because they survive even if the project is deleted.

## Our own backups

```bash
pnpm db:backup            # the hosted project
pnpm db:restore-check     # proves the newest backup restores
```

`pnpm db:backup` reads `SUPABASE_DB_URL` from `.env.local`: the **session pooler** connection string from the Supabase dashboard (Connect). It writes `backups/<time>-hosted/`:

| File | What it holds |
| --- | --- |
| `roles.sql`, `schema.sql`, `data.sql` | Supabase's documented dump: roles, tables and functions, and all rows, accounts included |
| `privileges.sql` | The exact permissions of every table, column, sequence and function, and the defaults for new ones |
| `platform-triggers.sql` | Our triggers on Supabase's auth tables (`on_auth_user_saved`, which creates a profile at sign-up) |
| `migration-history-*.sql` | Which migrations have run |
| `manifest.json` | Row counts, a security fingerprint and checksums, used by the restore check |

Supabase's three documented files alone are **not** a safe restore. A new project gives anonymous visitors full rights on every table it creates, including `TRUNCATE`, which ignores row level security, and the dump never takes those rights away. The dump also leaves out our auth trigger, so sign-up would stop creating profiles. `privileges.sql` and `platform-triggers.sql` fix both.

`pnpm db:restore-check` restores a backup into a throwaway local container prepared like a new Supabase project. It then checks two things: every table has the same number of rows, and every permission, row level security setting, policy, function and trigger matches the source. It never touches a real project. It needs Docker and local Supabase (`pnpm db:start`), and it uses the local stack's Postgres image and auth tables. If it fails only because of auth columns, update the Supabase CLI (`pnpm up supabase`) so the local stack matches the hosted project's version.

### Stored files (D-080)

`pnpm files:backup` copies both R2 buckets into a folder, so files survive an accidental or malicious deletion in R2:

- It only lists and downloads. Give it its own **read-only** R2 token (Object Read on the two buckets), set in `.env.local` as `R2_BACKUP_ENDPOINT`, `R2_BACKUP_ACCESS_KEY_ID`, `R2_BACKUP_SECRET_ACCESS_KEY` and `R2_BACKUP_BUCKETS` (the two bucket names, comma separated). The app's own token can delete; this one can't.
- Each run downloads only new or changed files. Temporary uploads (`incoming/`) are skipped.
- A file deleted from R2 stays in the copy for 90 days, then the next run removes it, so the privacy notice's 3-month backup retention holds.
- `index.json` in the folder remembers what was copied and when each file disappeared. Keep the folder between runs: set `FILES_BACKUP_DIR` to a folder on an encrypted drive (for example a BitLocker or VeraCrypt volume) rather than copying it elsewhere each week.
- It exits with an error if any file couldn't be copied; run it again and only the missing ones are tried.
- `pnpm files:backup --local` runs it against local storage (`pnpm files:start`), for testing.

To restore files, upload the folder's `<bucket>/` contents back to a bucket of that name with any S3 tool (for example `rclone copy`), using a token that can write.

### Schedule

- **Weekly,** and before any risky migration: `pnpm db:backup`, then `pnpm db:restore-check`, then `pnpm files:backup`.
- **Keep** the last 4 weekly backups and the last 3 monthly ones. Delete older ones.

### Handling backups

`data.sql` holds personal data: emails, phone numbers, payment instructions and Briefs.

- Store backups encrypted, somewhere only the operator can reach. Never in the repository (`backups/` is ignored by git), shared drives or email.
- Delete the local `backups/` folder once the encrypted copy is stored.
- A deleted account stays in older backups until they expire. Keep to the schedule above, so the privacy notice's backup retention holds.

## Restoring

### A. From Supabase's own backups (Pro and above)

Dashboard → Database → Backups, then choose the day, or a time if Point-in-Time Recovery is on. The project is unavailable while it restores, and anything written after that point is lost. If you're unsure, restore into a new project first and compare.

### B. From our backup files, into a new project

1. Create a Supabase project in the same region, with the same Postgres major version as `manifest.json` → `postgres`.
2. Run `pnpm db:restore-check` on the backup you'll use. Don't continue unless it passes.
3. Restore, from the backup folder, with the new project's **session pooler** URL in `RESTORE_DB_URL`. The command is the same sequence the check runs:

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --file privileges.sql --file platform-triggers.sql \
     --file migration-history-schema.sql --file migration-history-data.sql \
     --dbname "$RESTORE_DB_URL"
   ```

   No local psql? Run it from the Supabase image, passing the URL through the environment. Run this in the backup folder:

   ```bash
   docker run --rm -e RESTORE_DB_URL -v "$PWD:/backup" -w /backup <image from manifest> \
     sh -c 'psql --single-transaction -v ON_ERROR_STOP=1 -f roles.sql -f schema.sql -c "SET session_replication_role = replica" -f data.sql -f privileges.sql -f platform-triggers.sql -f migration-history-schema.sql -f migration-history-data.sql -d "$RESTORE_DB_URL"'
   ```

4. Set up the new project as in the ROADMAP launch list. A restore doesn't carry these over:
   - Auth settings: site URL and redirect allowlist, email confirmation, anonymous sign-ins, rate limits, Brevo SMTP, and the templates in `supabase/templates/`.
   - API keys.
5. In Vercel, point `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` at the new project, then redeploy.
6. Check:
   - signing in works with an existing account;
   - a new sign-up gets a profile;
   - a public profile and Service load;
   - one Creative and one Client see their Requests.

Sessions from before the restore end, so people sign in again. Passwords still work: they are in `auth.users`.

## What isn't covered

- **Files in R2** are not in the database backups; `pnpm files:backup` copies them (above). A restored database still points at the same R2 object names, so restore the files to buckets with the same names.
- **Settings outside the database:** Vercel environment variables, Supabase Auth settings, Brevo, Paystack, Termii and Sentry. They are listed in ROADMAP, and the email templates are in the repository.
