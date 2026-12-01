// Starts the server and every app for local development, with labelled output.
//   npm run dev

import { spawn } from 'node:child_process';

// Run npm through Node itself when npm started this script, so no shell is needed.
// Otherwise (for example `node scripts/dev.mjs`) go through the shell with one
// command string: passing an argument list with `shell` is deprecated (DEP0190).
const npmCli = /npm-cli\.js$/.test(process.env.npm_execpath ?? '') ? process.env.npm_execpath : null;
const run = (args) =>
  npmCli
    ? spawn(process.execPath, [npmCli, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
    : spawn(`npm ${args.join(' ')}`, { stdio: ['ignore', 'pipe', 'pipe'], shell: true });

const parts = [
  ['server', ['run', 'dev', '--workspace', '@frostride/server']],
  ['shipper', ['run', 'dev', '--workspace', '@frostride/shipper']],
  ['driver', ['run', 'dev', '--workspace', '@frostride/driver']],
  ['admin', ['run', 'dev', '--workspace', '@frostride/admin']],
  ['site', ['run', 'dev', '--workspace', '@frostride/site']],
];

const children = parts.map(([name, args]) => {
  const child = run(args);
  const prefix = `[${name}]`.padEnd(10);
  const relay = (stream, out) => {
    let buf = '';
    stream.on('data', (chunk) => {
      buf += chunk;
      const lines = buf.split(/\r?\n/);
      buf = lines.pop();
      for (const line of lines) if (line.trim()) out.write(`${prefix}${line}\n`);
    });
  };
  relay(child.stdout, process.stdout);
  relay(child.stderr, process.stderr);
  child.on('exit', (code) => console.log(`${prefix}exited with ${code}`));
  return child;
});

const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
