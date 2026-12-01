# Deployment

One server runs everything: the API and the four apps at `/` (site), `/shipper/`, `/driver/` and `/admin/`. It needs Node.js 22.13 or newer (24 recommended), a persistent disk, and HTTPS in front.

## Accounts the client must open

| Service | Why | Setting |
| --- | --- | --- |
| A domain, for example `frostride.com` | Address of the site and apps | `PUBLIC_URL` |
| A server (any Linux VPS with 1 vCPU, 1 GB RAM to start) or a container host with a persistent volume | Runs Frostride | `DATA_DIR` |
| Twilio (or another SMS provider added to `apps/server/src/sms.js`) with an Egypt-capable sender | Sign-in codes and trip texts. Without it nobody can sign in. | `TWILIO_*` |
| Optional: a map tile provider (MapTiler, Stadia, Mapbox…) | The public OpenStreetMap tiles are for light use only | `VITE_TILE_URL`, `VITE_TILE_ATTRIBUTION`, `CSP_IMG_HOSTS` |
| Optional: own or paid Nominatim and OSRM | Public servers have strict limits (1 search per second, no heavy use) | `GEOCODER_URL`, `ROUTER_URL` |

## Option A: Linux server with Caddy (recommended to start)

```bash
# 1. Install Node.js 24 and Caddy (from their official packages), then:
sudo useradd --system --home /opt/frostride frostride
sudo mkdir -p /opt/frostride /var/lib/frostride && sudo chown frostride: /opt/frostride /var/lib/frostride
sudo -u frostride git clone https://github.com/lumidren/frostride /opt/frostride
cd /opt/frostride

# 2. Settings
sudo -u frostride cp .env.example .env
sudo -u frostride nano .env          # fill PUBLIC_URL, APP_SECRET, DATA_DIR=/var/lib/frostride, TWILIO_*, GEOCODER_EMAIL, VITE_CONTACT_*

# 3. Build
sudo -u frostride npm ci
sudo -u frostride npm run build
sudo -u frostride npm test           # optional, takes a few seconds

# 4. First team account: prints a password and an authenticator key once.
#    Add the key in an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password).
sudo -u frostride npm run admin:create -- --email ops@your-domain --name "Operations"

# 5. Service and HTTPS
sudo cp deploy/frostride.service /etc/systemd/system/ && sudo systemctl daemon-reload && sudo systemctl enable --now frostride
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # set your domain first
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
sudo ufw allow 22,80,443/tcp && sudo ufw enable  # only SSH and web open; 8787 stays private
curl https://your-domain/api/health
```

## Option B: Docker

```bash
docker build -t frostride \
  --build-arg VITE_CONTACT_EMAIL=hello@your-domain \
  --build-arg VITE_CONTACT_PHONE="+20 2 0000 0000" .
docker run -d --name frostride -p 127.0.0.1:8787:8787 -v frostride-data:/data --env-file .env --restart unless-stopped frostride
docker exec -it frostride node apps/server/bin/create-admin.js --email ops@your-domain --name "Operations"
```

Put HTTPS in front (Caddy, a load balancer, or the host's TLS) and never publish port 8787 to the internet. Set `TRUST_PROXY` to the number of proxies that add `X-Forwarded-For` (1 for Caddy alone).

## Team accounts

- `npm run admin:create -- --email … --name …` creates an account or resets one. It prints a new password and a new authenticator key once; hand both over in person or through a password manager.
- `--keep-mfa` resets only the password. Resetting signs that person out everywhere.
- To remove someone, reset their account and do not hand over the new password (a delete command is on the open-items list).

## The server refuses to start in production when

- `APP_SECRET` is missing or shorter than 32 characters,
- `PUBLIC_URL` is missing,
- `SMS_PROVIDER` is not `twilio` or its credentials are incomplete,
- the public OpenStreetMap geocoder is used without `GEOCODER_EMAIL`.

It also refuses to start outside production when `PUBLIC_URL` is an `https://` address, so a live server cannot run with development settings by mistake.

## Updating

```bash
cd /opt/frostride && sudo -u frostride git pull && sudo -u frostride npm ci && sudo -u frostride npm run build && sudo systemctl restart frostride
```

Database migrations run by themselves at start. Take a backup first.

## Backups

```bash
sudo -u frostride npm run backup -- --to /var/backups/frostride
```

Copies the database consistently while running (`VACUUM INTO`) plus all uploaded photos. Run it nightly from cron, copy the result off the server (object storage), keep at least 14 days, and test a restore: stop the service, put `frostride.db` and `uploads/` back into `DATA_DIR`, start.

## Monitoring

- Uptime check on `GET /api/health`.
- `journalctl -u frostride` for errors (5xx are logged with stack traces; SMS and map failures are logged as warnings).
- Watch disk space in `DATA_DIR` (photos grow with trips: roughly 100 KB per delivered trip).
- `Sign-in texts paused` in the log means the platform-wide SMS ceiling was reached. Look at Twilio's message log for unusual number ranges before raising `SMS_CODES_PER_HOUR`.
- In Twilio, switch on Geo Permissions for Egypt only and set a spending alert.

## Limits of this setup

- One server process. Rate limits and live update connections are in memory, so run a single instance; to scale out, move them to Redis and the database to PostgreSQL.
- `node:sqlite` is marked experimental by Node.js. It is stable in practice for this load; pin the Node.js major version and run the tests after upgrades.
- Browsers only share GPS while the driver app is open on screen (the app keeps the screen on). Background tracking would need a native driver app.
