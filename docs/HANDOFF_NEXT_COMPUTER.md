# Moving to another computer

One script does it all: `scripts/setup.sh`. It checks Docker, builds `.env`, creates the volumes,
starts PostgreSQL / Redis / Resource Storage, restores your data, creates the ShadowTools image key,
then builds and starts backend, frontend and free-api.

## On the OLD computer: pack the data

```bash
bash scripts/setup.sh export
```

This writes `data/migration/tool_all_data.tar.gz` with all three databases (`shadowtools`,
`movie`, `shadowtools_free`), the uploaded files (image storage), your `.env` and a manifest.
It contains passwords and all data. By the owner's choice it is committed to git (`data/migration/` is the one
tracked part of `data/`), so a plain `git pull` on the new computer brings the data too. The file has one fixed name, so each export
replaces the old bundle instead of adding a second one. Because the repository is public, anyone can read it:
change the passwords before real use.
Redis is a cache and is not exported, so people sign in again.

## Before you push from the computer you worked on

```bash
git pull origin development      # first: the bundle is one binary file, git cannot merge two versions of it
bash scripts/setup.sh export     # refresh the bundle with your current data (replaces the old file)
git add -A && git commit -m "Update code and data" && git push origin development
```

The same three lines work on macOS (Terminal) and Windows (Git Bash).

Export on the computer that holds the newest data, and only when the stack is healthy (an empty install
would export an empty database). Git history keeps every pushed copy (about 4 MB each), so export when you
move computers, not after every small change.

## On the NEW computer

Needs Docker Desktop (running, at least 6 GB memory), Git, `curl`, `openssl`, and `python3` or `node`.
On Windows use Git Bash.

```bash
git clone https://github.com/Phatmenghor/tool_all.git && cd tool_all && git checkout development
bash scripts/setup.sh          # the bundle comes with the clone (data/migration), the newest one is used
```

Without a bundle the same command still works and starts an empty system: the app creates the tool
catalog itself, but your users, settings and uploads are not there.

Options: `bash scripts/setup.sh install [bundle.tar.gz] [--all] [--keep-data]`
- `--all` also starts the movie site (default is ShadowTools + free-api).
- Restoring replaces the data without asking. What was there is first saved in `~/tool_all_backups`
  (the newest 3 are kept). `--keep-data` skips the restore.
- If the frontend image cannot be built, it runs on the computer with npm on port 3000 instead.

Other commands: `bash scripts/setup.sh status` and `bash scripts/setup.sh down` (stops everything,
data stays in the Docker volumes).

When it finishes it prints the addresses: website `http://localhost:3000`, API `http://localhost:8081`,
images `http://localhost:8390`, how many tools are active, and the admin e-mail (the password is
`APP_ADMIN_PASSWORD` in `.env`).

## Windows, step by step

1. Install **Docker Desktop** (WSL 2 backend) and **Git for Windows** (it includes Git Bash, `curl`, `openssl`, `tar`),
   plus **Node.js** or **Python 3** (the script uses one of them to read JSON). Start Docker Desktop and wait until it says running.
   In Docker Desktop > Settings > Resources give it 8 GB of memory if you can.
2. Open **Git Bash** (not PowerShell, not cmd) and run:
   ```bash
   git clone https://github.com/Phatmenghor/tool_all.git
   cd tool_all && git checkout development
   ```
3. In the same Git Bash window: `bash scripts/setup.sh` (the data bundle came with the clone).
4. Open http://localhost:3000.

Windows notes: the repo's `.gitattributes` keeps `.sh` files on LF line endings (push it before cloning, otherwise bash
shows `\r: command not found`); the script converts temp paths to `C:/...` form for Docker. Not tried on Windows yet.

## What it does, step by step

1. Checks Docker is running, tools exist, and warns about low Docker memory.
2. First time on this computer with a bundle: uses the `.env` from the bundle (keeps yours as
   `.env.before-restore`). Otherwise keeps your `.env` and only fills missing or `change-me` secrets.
3. Creates the Docker volumes `tool_all_shadowtools-pg` and `tool_all_movie-storage`, starts PostgreSQL
   and Redis, creates the three databases.
4. With a bundle: drops and restores each database, then restores the uploaded files.
5. Starts Resource Storage, then reads or creates the `shadowtools` image project and writes its key to
   `SHADOWTOOLS_MEDIA_KEY` in `.env` (the key lives inside the storage database, so this keeps the two in step).
6. Builds the images one at a time (the Java builds need memory), then starts the apps and waits until healthy.
   The backend applies any newer database migrations itself on start (Flyway).

Safe to run again: existing secrets are kept, volumes and databases are reused, and a bundle is only
restored when you give one (it asks first if the computer already has data).

## Verified and not verified

Checked on the old Mac: `export` produces a complete bundle; restoring the real bundle into a scratch
database gave the same tool count, Flyway version, users and translations; restoring the files into a
scratch volume gave an identical file list; the `.env` generator output is accepted by Docker Compose
for every profile; the key lookup and the `.env` helpers pass their checks.

Not run end to end: the full `install` on a computer with empty volumes, and the path that creates the
image project from nothing. Do a first run while the old computer is still available. If a step fails the
script stops with a message that names it; re-running is safe.

## Current state of the project

Every tool family is built, migrated and verified (see `docs/VERIFICATION_REPORT.md`): 3,504 active tools,
migrations V1-V71. Open limits and the security notes are listed in that report. The repository is
public and holds development passwords: change them before any real deployment.
