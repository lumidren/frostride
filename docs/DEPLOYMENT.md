# Deployment

One server runs everything: the API and the four apps at `/` (site), `/shipper/`, `/driver/` and `/admin/`. It needs Node.js 22.13 or newer (24 recommended), a persistent disk, and HTTPS in front.

## Accounts the client must open

| Service | Why | Setting |
| --- | --- | --- |
| A domain, for example `frostride.com` | Address of the site and apps | `PUBLIC_URL` |
| A server (any Linux VPS with 1 vCPU, 1 GB RAM to start) or a container host with a persistent volume | Runs Frostride | `DATA_DIR` |
| Twilio (or another SMS provider added to `apps/server/src/sms.js`) with an Egypt-capable sender | Sign-in codes and trip texts. Without it nobody can sign in. | `TWILIO_*` |
| Routing on OpenStreetMap: your own OSRM (see Maps below) | **Needed before launch.** The public OSRM server is for non-commercial use only | `ROUTER_URL` |
| A contact email for OpenStreetMap's address search (Nominatim) | Their policy asks for it; light use is allowed | `GEOCODER_EMAIL` |

## Option A: Linux server with Caddy (recommended to start)

```bash
# 1. Install Node.js 24 and Caddy (from their official packages), then:
sudo useradd --system --home /opt/frostride frostride
sudo mkdir -p /opt/frostride /var/lib/frostride && sudo chown frostride: /opt/frostride /var/lib/frostride
sudo -u frostride git clone https://github.com/lumidren/frostride /opt/frostride
cd /opt/frostride

# 2. Settings
sudo -u frostride cp .env.example .env
sudo -u frostride chmod 600 .env     # secrets: readable by the service user only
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

## Maps (OpenStreetMap)

Frostride uses OpenStreetMap for everything: map tiles, address search (Nominatim) and road routes (OSRM). Each public OpenStreetMap service has its own rules:

| Service | Public server | What its policy allows | What Frostride does |
| --- | --- | --- | --- |
| Road routes | router.project-osrm.org | "Reasonable, non-commercial use" only, 1 request a second, no guarantee | **Run your own OSRM** before launch (below). The server warns at start if production still uses the public one. |
| Address search | nominatim.openstreetmap.org | Light use, 1 request a second, a contact address, results cached, no search-as-you-type | Spaces calls 1.1 s apart, caches results, sends `GEOCODER_EMAIL`. The place picker searches on Enter only. Run your own Nominatim when volume grows. |
| Map tiles | tile.openstreetmap.org | Light use, a real Referer, the "© OpenStreetMap" credit visible, no offline caching; access can be withdrawn | Shows the credit on every map, never caches tiles. For heavy use, run your own tile server or use an OpenStreetMap-based tile host (`VITE_TILE_URL`). |

**Your own OSRM with the Egypt map.** OSRM is open source and runs on OpenStreetMap data. Preparing the Egypt map needs a few GB of memory for a while, more than the 1 GB server has. Prepare it once on a larger machine (or a temporarily larger server) and copy the `egypt-latest.osrm*` files over. Serving routes afterwards needs much less.

```bash
mkdir -p /opt/osrm && cd /opt/osrm
wget https://download.geofabrik.de/africa/egypt-latest.osm.pbf
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-extract -p /opt/car.lua /data/egypt-latest.osm.pbf
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-partition /data/egypt-latest.osrm
docker run -t -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-customize /data/egypt-latest.osrm
docker run -d --name osrm --restart unless-stopped -p 127.0.0.1:5000:5000 -v "$PWD:/data" ghcr.io/project-osrm/osrm-backend osrm-routed --algorithm mld /data/egypt-latest.osrm
```

Then set `ROUTER_URL=http://127.0.0.1:5000` and restart Frostride. Refresh the map data every few months the same way.

## Android apps

The APKs at the top of the repository open a development PC, not your server. Once the server runs on its domain, build them again on a machine with the Android SDK:

```bash
cd android
./gradlew assembleRelease -PfrostrideUrl=https://your-domain
```

The apps load their screens from the server, so later changes to the web apps reach phones without a new APK. A new APK is needed only when the address or the Android code changes. Make a release key before giving the apps to many drivers or to Google Play (android/README.md, "Release key").

## Team accounts

- `npm run admin:create -- --email … --name …` creates an account or resets one. It prints a new password and a new authenticator key once; hand both over in person or through a password manager.
- `--keep-mfa` resets only the password. Resetting signs that person out everywhere.
- To remove someone, reset their account and do not hand over the new password (a delete command is on the open-items list).

## Support: a customer cannot get a sign-in code

Each number gets 10 codes and 10 wrong tries a day, against SMS fraud. Someone else can use these up on purpose. When a shipper or driver calls about it and you have checked it is really them:

```bash
sudo -u frostride npm run sign-in:clear -- --phone "0100 123 4567"
```

It clears today's counts for that number and writes an audit entry. They can ask for a new code straight away, or within the hour if they asked many times in the last hour.

## The server refuses to start in production when

- `APP_SECRET` is missing or shorter than 32 characters,
- `PUBLIC_URL` is missing or not an `https://` address,
- `SECURE_COOKIES` is switched off,
- `SMS_PROVIDER` is not `twilio` or its credentials are incomplete,
- the public OpenStreetMap geocoder is used without `GEOCODER_EMAIL`,
- `ADMIN_MFA` is set to anything but `required`.

In any mode it also refuses an `APP_SECRET` shorter than 32 characters, an `ADMIN_MFA` other than `required` or `optional`, an unknown `SMS_PROVIDER`, `SMS_PROVIDER=twilio` with incomplete credentials, and a database made by a newer release (see Updating). Outside production it refuses a `PUBLIC_URL` that is an `https://` address, so a live server cannot run with development settings by mistake.

## Updating

```bash
cd /opt/frostride && sudo -u frostride git pull && sudo -u frostride npm ci && sudo -u frostride npm run build && sudo systemctl restart frostride
```

Database migrations run by themselves at start. Take a backup first. A release does not run on a database that a newer release has upgraded: going back to the older code after an upgrade, the server refuses to start and says so. Then run the newer release again, or restore the backup taken before the upgrade ([RELEASING.md](RELEASING.md)).

## Backups

A backup holds everything: phone numbers, GPS tracks, licence photos, password hashes and the team's authenticator keys. Keep it encrypted anywhere but the server.

Once, as root:

```bash
install -d -o frostride -g frostride -m 700 /var/backups/frostride   # /var/backups belongs to root
head -c 32 /dev/urandom | base64 > /root/frostride-backup.key && chmod 600 /root/frostride-backup.key
# Keep a copy of this key somewhere safe and offline: without it no backup can be read.
```

Nightly, from root's crontab:

```bash
cd /opt/frostride && sudo -u frostride npm run backup -- --to /var/backups/frostride/today \
  && tar -C /var/backups/frostride -cz today \
     | gpg --batch --symmetric --cipher-algo AES256 --passphrase-file /root/frostride-backup.key \
       -o /var/backups/frostride/frostride-$(date +%F).tar.gz.gpg \
  && rm -rf /var/backups/frostride/today
# Then copy the .gpg file off the server (object storage) and keep 14 to 30 days.
```

`npm run backup` copies the database consistently while running (`VACUUM INTO`) plus all uploaded photos.

Restore, and test this once a month on a copy:

1. `systemctl stop frostride`.
2. Decrypt: `gpg --batch --decrypt --passphrase-file /root/frostride-backup.key frostride-DATE.tar.gz.gpg | tar -xz`.
3. In `DATA_DIR`, delete `frostride.db-wal` and `frostride.db-shm` if they exist, or old changes are replayed onto the restored file. Then put back `frostride.db` and `uploads/`.
4. `chown -R frostride: /var/lib/frostride && chmod 600 /var/lib/frostride/frostride.db`.
5. Keep the same `APP_SECRET` as when the backup was made, or photo links and open sign-in codes stop working.
6. `systemctl start frostride` and check `/api/health`, a trip and a photo.

## Monitoring

- Uptime check on `GET /api/health`.
- `journalctl -u frostride` for errors. Only unexpected faults are logged with a stack trace; expected refusals such as `sms_failed`, `geo_busy` or `busy` get one line. Each 5xx line starts with `[ref]`, the reference the answer carries in `X-Request-Id` and `error.ref`. After an unexpected fault the error message asks the user to give that Ref to Frostride, so `journalctl -u frostride | grep REF` finds what happened. Failed trip texts and map lookups are logged as warnings.
- Watch disk space in `DATA_DIR` (photos grow with trips: roughly 100 KB per delivered trip).
- `Sign-in texts paused for new numbers` in the log means the platform-wide SMS ceiling was reached. New numbers get no text until the hour or day rolls over. Look at Twilio's message log for unusual number ranges before raising `SMS_CODES_PER_HOUR`.
- `Many sign-in texts to existing accounts` means someone may be guessing codes or running up the bill with known numbers. Those texts are never paused; each number is capped at 10 codes and 10 wrong tries a day.
- In Twilio, switch on Geo Permissions for Egypt only and set a spending alert.

## Limits of this setup

- One server process. Rate limits and live update connections are in memory, so run a single instance; to scale out, move them to Redis and the database to PostgreSQL.
- `node:sqlite` is marked experimental by Node.js. It is stable in practice for this load; pin the Node.js major version and run the tests after upgrades.
- Browsers only share GPS while the driver app is open on screen (the app keeps the screen on). Background tracking would need a native driver app.
