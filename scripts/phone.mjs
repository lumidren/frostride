// Runs the server for the Android apps (android/): the built apps are served by the server
// itself, as in production, so the apps can open <address>/shipper/ and <address>/driver/.
//
//   npm run phone               a phone on the same Wi-Fi as this PC
//   npm run phone -- --emulator the Android emulator on this PC (it reaches the PC at 10.0.2.2)
//   npm run phone -- --address 192.168.1.20   pick the PC's address yourself
//
// Run `npm run build` first. Development settings: texts go to this log, not to phones.

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const emulator = args.includes('--emulator');
const given = args[args.indexOf('--address') + 1];
const port = 8787;

/** This PC's address on the Wi-Fi: a private IPv4, preferring an adapter named like Wi-Fi. */
function lanAddress() {
  const found = [];
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const i of list ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      if (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address)) continue;
      found.push({ name, address: i.address, wifi: /wi-?fi|wlan|wireless/i.test(name) });
    }
  }
  return (found.find((f) => f.wifi) ?? found[0])?.address;
}

const address = emulator ? '10.0.2.2' : args.includes('--address') ? given : lanAddress();
if (!address) {
  console.error('No Wi-Fi address found. Connect to Wi-Fi, or pass --address <this PC\'s address>.');
  process.exit(1);
}
for (const app of ['shipper', 'driver']) {
  if (!existsSync(path.join(root, 'apps', app, 'dist', 'index.html'))) {
    console.error(`apps/${app}/dist is missing. Run "npm run build" first.`);
    process.exit(1);
  }
}

const url = `http://${address}:${port}`;
const env = {
  ...process.env,
  // The emulator reaches this PC's own 127.0.0.1; a phone needs the Wi-Fi address open.
  HOST: emulator ? '127.0.0.1' : '0.0.0.0',
  PORT: String(port),
  SERVE_STATIC: '1',
  PUBLIC_URL: url,
};
console.log(`Apps at ${url}/shipper/ and ${url}/driver/`);
console.log(`In the test APKs, use this address: ${address}:${port}`);
console.log('(If an APK was built for another address, it shows a "Can\'t reach the test server" screen: type the address there once.)');
console.log(`Or build APKs for it: cd android && ./gradlew assembleRelease --offline -PfrostrideUrl=${url}`);
console.log('Sign-in codes are printed below as "[sms to 01…] 123456 is your Frostride code".');
console.log(`A new driver needs approving: open ${url}/admin/ on this PC (no team account yet? npm run admin:create -- --email you@example.com --name "You" --no-mfa).`);
if (!emulator) console.log('Windows may ask whether Node may use private networks: allow it, or phones cannot connect.');

const server = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', '--env-file-if-exists=.env', 'apps/server/src/main.js'], { cwd: root, env, stdio: 'inherit' });
server.on('exit', (code) => process.exit(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.kill(signal));
