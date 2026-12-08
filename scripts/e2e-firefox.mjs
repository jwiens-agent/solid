// Runs the Firefox e2e project headed. On Linux without a display it wraps itself in xvfb-run.
import { spawnSync } from 'node:child_process';

const args = ['playwright', 'test', '--project=firefox', ...process.argv.slice(2)];
const needsXvfb = process.platform === 'linux' && !process.env.DISPLAY;
const [cmd, cmdArgs] = needsXvfb ? ['xvfb-run', ['-a', 'npx', ...args]] : ['npx', args];

const result = spawnSync(cmd, cmdArgs, { stdio: 'inherit' });
if (result.error) {
  console.error(`Could not run ${cmd}: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
