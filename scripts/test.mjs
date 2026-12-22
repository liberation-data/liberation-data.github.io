// Runs the tests with one temp folder of their own, and fails a run that leaves anything in it (#41): npm test
// Every test makes its scratch folders with mkdtempSync(join(tmpdir(), …)) and removes them in after().
// With TMPDIR pointed at a folder for this run, whatever is still there at the end was left by a test, and is
// named; then the folder goes either way. Folders from a run that was killed are swept at the next start.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PREFIX = 'ld-site-test-run-';
const base = tmpdir();

for (const name of readdirSync(base)) {
    if (!name.startsWith(PREFIX)) continue;
    const pid = Number(name.slice(PREFIX.length).split('-')[0]);
    // Only our own folders, and one that can't be removed is left: it isn't ours to fail on.
    if (pid && pid !== process.pid && !alive(pid) && mine(join(base, name))) try { rmSync(join(base, name), { recursive: true, force: true }); } catch {}
}

const root = mkdtempSync(join(base, `${PREFIX}${process.pid}-`));
const tests = readdirSync('test').filter((name) => name.endsWith('.test.mjs')).map((name) => join('test', name));
// TEMP and TMP too: Windows reads those, not TMPDIR.
const child = spawn(process.execPath, ['--test', ...tests], { stdio: 'inherit', env: { ...process.env, TMPDIR: root, TEMP: root, TMP: root } });
// A signal sent to this runner alone goes on to the tests, so they end before their folder is checked. A hang-up
// goes as SIGTERM: on SIGHUP node --test ends without stopping the test it is running.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal === 'SIGHUP' ? 'SIGTERM' : signal));
const status = await new Promise((resolve) => child.on('exit', (code) => resolve(code)));

const left = existsSync(root) ? readdirSync(root) : [];
rmSync(root, { recursive: true, force: true });
if (left.length) console.error(`\nTests left ${left.length} item${left.length === 1 ? '' : 's'} in the temp folder: ${left.join(', ')}. Remove what a test makes in after() or a finally.`);
process.exitCode = status ?? 1;
if (left.length && !process.exitCode) process.exitCode = 1;

function alive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        return error.code === 'EPERM';
    }
}

// Another user's run on a shared temp folder is theirs to sweep, and its process isn't one we can see.
function mine(path) {
    try {
        return process.getuid === undefined || statSync(path).uid === process.getuid();
    } catch {
        return false;
    }
}
