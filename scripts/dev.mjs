// Starts the server and every app for local development, with labelled output.
//   npm run dev

import { spawn } from 'node:child_process';

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const parts = [
  ['server', ['run', 'dev', '--workspace', '@frostride/server']],
  ['shipper', ['run', 'dev', '--workspace', '@frostride/shipper']],
  ['driver', ['run', 'dev', '--workspace', '@frostride/driver']],
  ['admin', ['run', 'dev', '--workspace', '@frostride/admin']],
  ['site', ['run', 'dev', '--workspace', '@frostride/site']],
];

const children = parts.map(([name, args]) => {
  const child = spawn(npm, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: process.platform === 'win32' });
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
