# Home server setup (security review M2, M3, M4)

These steps run on the Ubuntu home server that hosts the Telegram worker and the Clash gateway.
The hosted website no longer needs this machine for Telegram: see `HOSTED_TELEGRAM.md`. Run the
worker here only for a self-hosted setup or with its own bot. A worker given a bot that has a
webhook refuses to start, so under `Restart=always` it would restart over and over; check the
journal if it does.
Do them once, in order. Commands that start with `sudo` need your server password, so type them
yourself. Never paste keys or passwords into chat or commit them. This extends the short
systemd notes in `NOTIFICATIONS.md`.

## 1. Lock down the machine (M3)

1. **Updates install themselves.**
   ```bash
   sudo apt update && sudo apt install -y unattended-upgrades
   sudo dpkg-reconfigure -plow unattended-upgrades
   ```
2. **SSH with keys only.** Copy your key first (`ssh-copy-id you@server` from your Mac) and check
   that it logs you in. Then, in `/etc/ssh/sshd_config`, set `PasswordAuthentication no` and
   `PermitRootLogin no`, and run `sudo systemctl restart ssh`.
3. **Firewall.** Allow only SSH in. The worker and gateway need no open ports: the worker uses
   long polling and the gateway listens on 127.0.0.1.
   ```bash
   sudo ufw default deny incoming && sudo ufw default allow outgoing
   sudo ufw allow OpenSSH && sudo ufw enable
   ```
4. **Disk encryption.** This can only be set when Ubuntu is installed. If the disk isn't
   encrypted, keep the server somewhere private: the service role key on it can read every user's
   data.

## 2. A separate user and private settings files (M3)

```bash
sudo useradd --system --home /opt/builderqueue --shell /usr/sbin/nologin builderqueue
sudo mkdir -p /etc/builderqueue /var/backups/builderqueue
sudo chown builderqueue:builderqueue /var/backups/builderqueue
sudo chmod 700 /var/backups/builderqueue
```

Put the app in `/opt/builderqueue` (git clone, then `pnpm install`), owned by root, so the services
can run it but not change it.

Create the settings files, then fill them with the values from your Mac's `apps/worker/.env` and
`.env.coc`:

```bash
sudo install -m 600 -o builderqueue -g builderqueue /dev/null /etc/builderqueue/worker.env
sudo install -m 600 -o builderqueue -g builderqueue /dev/null /etc/builderqueue/coc-gateway.env
sudo install -m 600 -o builderqueue -g builderqueue /dev/null /etc/builderqueue/backup.env
sudo nano /etc/builderqueue/worker.env
```

Mode 600 means only the `builderqueue` user can read them.

## 3. Services that always come back (M4)

```bash
sudo install -m 644 /opt/builderqueue/deploy/builderqueue-*.service \
  /opt/builderqueue/deploy/builderqueue-backup.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now builderqueue-worker builderqueue-coc-gateway
systemctl status builderqueue-worker builderqueue-coc-gateway
```

The units start the programs at boot and restart them 10 seconds after any crash, with no limit
on retries. They run with a read-only system, no access to home folders, no extra privileges and
a 512 MB memory cap.

Logs: `journalctl -u builderqueue-worker -f`.

## 4. Get told when the worker stops (M4)

1. Make a free account at healthchecks.io. Add a check named "BuilderQueue worker" with period
   5 minutes and grace 10 minutes, and turn on email or Telegram alerts for it.
2. Add its ping URL to `/etc/builderqueue/worker.env` as `HEARTBEAT_URL=https://hc-ping.com/…`,
   then run `sudo systemctl restart builderqueue-worker`.

The worker pings after each scheduler pass that worked, at most every 5 minutes. If the server,
power, internet or database goes down, the pings stop and healthchecks.io alerts you.

A small UPS keeps the server and router running through short power cuts.

## 5. Nightly encrypted backups (M2)

**On your Mac** (not the server), make the backup key once and keep it safe, for example in your
password manager. Without it the backups can't be opened.

```bash
brew install age
age-keygen -o ~/builderqueue-backup.key
```

It prints a public key starting with `age1`. Only that goes on the server.

**On the server**, install `age` and a Postgres client at least as new as your Supabase database
(Supabase → Settings → Infrastructure shows the version; 17 below):

```bash
sudo apt install -y age postgresql-client-17
```

Fill `/etc/builderqueue/backup.env`:

```
BACKUP_DB_URL=postgresql://postgres.<ref>:<db-password>@<pooler-host>:5432/postgres
BACKUP_AGE_RECIPIENT=age1...
# Optional: a second healthchecks.io check (period 1 day) that alerts if a backup is missed.
BACKUP_HEARTBEAT_URL=
```

Copy `BACKUP_DB_URL` from Supabase → Connect → "Session pooler". Use the pooler address, because
the direct address needs IPv6.

Turn it on and run one backup now:

```bash
sudo systemctl enable --now builderqueue-backup.timer
sudo systemctl start builderqueue-backup
journalctl -u builderqueue-backup -n 20
ls -l /var/backups/builderqueue
```

It then runs every night around 03:30 and keeps 14 days of backups.

### Test a restore (do this once)

A backup only counts once you've restored one. On your Mac, with Docker running:

```bash
scp you@server:/var/backups/builderqueue/<newest>.sql.gz.age .
cd builderqueue && pnpm exec supabase start && pnpm exec supabase db reset
age -d -i ~/builderqueue-backup.key <newest>.sql.gz.age | gunzip \
  | psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" \
      -v ON_ERROR_STOP=1 -c "set session_replication_role = replica" -f -
```

`db reset` builds the empty tables from the migrations, and the backup fills in the rows. This
replaces your local test data. Then open the local app and check that your villages are there.

## 6. Let Vercel reach the Clash gateway (deployment)

The gateway only listens on 127.0.0.1, so Vercel can't reach it. Cloudflare Tunnel connects them
without opening a port:

1. In Cloudflare → Zero Trust → Networks → Tunnels, create a tunnel and install `cloudflared` on
   the server with the command it shows.
2. Add a public hostname, for example `coc.<your-domain>`, pointing to `http://127.0.0.1:3021`.
3. On Vercel set `COC_GATEWAY_URL=https://coc.<your-domain>/internal/coc` and the same
   `COC_INTERNAL_SECRET` as the gateway. The gateway refuses any request without that secret.
