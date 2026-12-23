import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { copyText, downloadButton, downloadsOf, linuxCommand, optionKey, optionsOf, pickDownload, picksJson, platformsLine, sumsOf, tabStep } from '../src/lib/mail-downloads.mjs';

// The /mail/ page's downloads: which of a release's assets are offered, the one picked for a visitor, and the build's
// fallback when GitHub can't be read. The assets are Liberation Mail 0.1.1's, names and sizes, which still carries an
// Intel Mac build.
const SIZES = {
    'liberation-mail-linux-aarch64.rpm': 163_624_097, 'liberation-mail-linux-amd64.deb': 183_042_740,
    'liberation-mail-linux-arm64.AppImage': 212_868_323, 'liberation-mail-linux-arm64.deb': 176_689_492,
    'liberation-mail-linux-x86_64.AppImage': 212_763_589, 'liberation-mail-linux-x86_64.rpm': 169_962_157,
    'liberation-mail-mac-arm64.dmg': 197_909_370, 'liberation-mail-mac-arm64.zip': 191_423_155,
    'liberation-mail-mac-x64.dmg': 205_126_942, 'liberation-mail-mac-x64.zip': 198_699_110,
    'liberation-mail-win-x64.exe': 199_138_519
};
const NAMES = Object.keys(SIZES);
const asset = (name) => ({ name, size: SIZES[name] ?? 100, browser_download_url: `https://example.test/${name}` });
const ASSETS = [...NAMES.flatMap((name) => [asset(name), asset(`${name}.sha256`)]), asset('SHA256SUMS')];
const DOWNLOADS = downloadsOf(ASSETS);
const names = (list) => list.map((d) => d.name);

const UA = {
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
    windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    fedora: 'Mozilla/5.0 (X11; Fedora; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
    ubuntu: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0',
    linux: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
    fedoraArm: 'Mozilla/5.0 (X11; Fedora; Linux aarch64; rv:146.0) Gecko/20100101 Firefox/146.0',
    iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    android: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'
};

test('every installer is offered, Mac on Apple silicon only, each with its checksum', () => {
    assert.deepEqual(names(DOWNLOADS), [
        'liberation-mail-mac-arm64.dmg',
        'liberation-mail-win-x64.exe',
        'liberation-mail-linux-x86_64.rpm', 'liberation-mail-linux-amd64.deb', 'liberation-mail-linux-x86_64.AppImage',
        'liberation-mail-linux-aarch64.rpm', 'liberation-mail-linux-arm64.deb', 'liberation-mail-linux-arm64.AppImage'
    ]);
    assert.ok(DOWNLOADS.every((d) => !(d.system === 'mac' && d.arch !== 'arm64')));
    for (const d of DOWNLOADS) assert.equal(d.sum, `https://example.test/${d.name}.sha256`);
    assert.deepEqual(DOWNLOADS.map((d) => d.size), ['198 MB', '199 MB', '170 MB', '183 MB', '213 MB', '164 MB', '177 MB', '213 MB']);
    assert.equal(sumsOf(ASSETS), 'https://example.test/SHA256SUMS');
});

test('a new platform appears as its asset does, and an asset that is no installer does not', () => {
    const more = downloadsOf([asset('liberation-mail-win-arm64.exe'), asset('notes.txt'), asset('liberation-mail-linux-riscv64.deb')]);
    assert.deepEqual(names(more), ['liberation-mail-win-arm64.exe']);
    assert.equal(more[0].sum, undefined);
    assert.deepEqual(downloadsOf(undefined), []);
    assert.equal(sumsOf(undefined), undefined);
});

test('a Mac gets the Apple silicon .dmg', () => {
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.mac, platform: 'MacIntel' }).main.name, 'liberation-mail-mac-arm64.dmg');
});

test('Windows gets the x64 build, on arm too', () => {
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.windows, platform: 'Win32' }).main.name, 'liberation-mail-win-x64.exe');
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.windows, platform: 'Win32', architecture: 'arm' }).main.name, 'liberation-mail-win-x64.exe');
});

test('Linux gets the format its distribution uses, with the others for the same processor', () => {
    const fedora = pickDownload(DOWNLOADS, { userAgent: UA.fedora, platform: 'Linux x86_64' });
    assert.equal(fedora.main.name, 'liberation-mail-linux-x86_64.rpm');
    assert.deepEqual(names(fedora.also), ['liberation-mail-linux-amd64.deb', 'liberation-mail-linux-x86_64.AppImage']);
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.ubuntu, platform: 'Linux x86_64' }).main.name, 'liberation-mail-linux-amd64.deb');
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.linux, platform: 'Linux x86_64' }).main.name, 'liberation-mail-linux-x86_64.AppImage');
});

test('Linux on arm gets arm64, from the agent or from Chromium\'s architecture', () => {
    const arm = pickDownload(DOWNLOADS, { userAgent: UA.fedoraArm, platform: 'Linux aarch64' });
    assert.equal(arm.main.name, 'liberation-mail-linux-aarch64.rpm');
    assert.deepEqual(names(arm.also), ['liberation-mail-linux-arm64.deb', 'liberation-mail-linux-arm64.AppImage']);
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.linux, platform: 'Linux x86_64', architecture: 'arm' }).main.name, 'liberation-mail-linux-arm64.AppImage');
    // No arm64 build out: no pick, rather than one that won't run.
    const x86Only = DOWNLOADS.filter((d) => d.arch !== 'arm64');
    assert.equal(pickDownload(x86Only, { userAgent: UA.fedoraArm, platform: 'Linux aarch64' }), null);
});

test('a phone, an iPad or a browser that says nothing gets no pick', () => {
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.iphone, platform: 'iPhone' }), null);
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.android, platform: 'Linux armv8l' }), null);
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.mac, platform: 'MacIntel', touchPoints: 5 }), null);
    assert.equal(pickDownload(DOWNLOADS, {}), null);
    assert.equal(pickDownload([], { userAgent: UA.mac, platform: 'MacIntel' }), null);
});

// mailRelease() reads once per build, so each case loads its own copy of the module.
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });
let copy = 0;
const releaseWith = async (fetch) => {
    globalThis.fetch = fetch;
    const { mailRelease } = await import(`../src/lib/mail.ts?case=${++copy}`);
    return mailRelease();
};
const answer = (status, body) => async () => new Response(JSON.stringify(body), { status });
const RELEASE = { tag_name: 'v0.1.1', html_url: 'https://example.test/releases/tag/v0.1.1', assets: ASSETS };

test('the build reads the latest release', async () => {
    const release = await releaseWith(answer(200, RELEASE));
    assert.equal(release.version, '0.1.1');
    assert.equal(release.url, RELEASE.html_url);
    assert.deepEqual(names(release.downloads), names(DOWNLOADS));
    assert.equal(release.sums, 'https://example.test/SHA256SUMS');
});

test('the build goes on without the release when GitHub is unreachable, refuses, or the release has no installers', async () => {
    assert.equal(await releaseWith(async () => { throw new TypeError('fetch failed'); }), undefined);
    assert.equal(await releaseWith(answer(403, { message: 'rate limited' })), undefined);
    assert.equal(await releaseWith(answer(200, { ...RELEASE, assets: [] })), undefined);
    assert.equal(await releaseWith(answer(200, { ...RELEASE, assets: [asset('SHA256SUMS')] })), undefined);
    assert.equal(await releaseWith(answer(200, { assets: ASSETS })), undefined);
});

test('Linux on 32-bit arm gets no pick, rather than the x86_64 build', () => {
    const pi = 'Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
    assert.equal(pickDownload(DOWNLOADS, { userAgent: pi, platform: 'Linux armv7l' }), null);
    // Chromium on a 64-bit arm board gets arm64 from the platform alone, before it is asked.
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.linux, platform: 'Linux aarch64' }).main.name, 'liberation-mail-linux-arm64.AppImage');
});

test('Windows on arm gets the arm64 build once one is out', () => {
    const withArm = downloadsOf([...ASSETS, asset('liberation-mail-win-arm64.exe')]);
    assert.equal(pickDownload(withArm, { userAgent: UA.windows, platform: 'Win32', architecture: 'arm' }).main.name, 'liberation-mail-win-arm64.exe');
    assert.equal(pickDownload(withArm, { userAgent: UA.windows, platform: 'Win32', architecture: 'x86' }).main.name, 'liberation-mail-win-x64.exe');
});

test('an asset GitHub has not finished uploading is not offered', () => {
    const list = downloadsOf([
        { ...asset('liberation-mail-mac-arm64.dmg'), state: 'open' },
        { ...asset('liberation-mail-win-x64.exe'), state: 'uploaded' },
        { ...asset('liberation-mail-win-x64.exe.sha256'), state: 'open' },
        { ...asset('SHA256SUMS'), state: 'open' }
    ]);
    assert.deepEqual(names(list), ['liberation-mail-win-x64.exe']);
    assert.equal(list[0].sum, undefined);
    assert.equal(sumsOf([{ ...asset('SHA256SUMS'), state: 'open' }]), undefined);
});

test('a release without checksum files still offers its installers, without checksums', () => {
    const bare = NAMES.map(asset);
    const list = downloadsOf(bare);
    assert.equal(list.length, DOWNLOADS.length);
    assert.ok(list.every((d) => d.sum === undefined));
    assert.equal(sumsOf(bare), undefined);
});

test('the picks the page embeds cannot end their script, whatever the release is called', () => {
    const version = '1.0</script><script>alert(1)</script><!--';
    const json = picksJson({ version, downloads: DOWNLOADS });
    assert.ok(!json.includes('<'), json);
    const back = JSON.parse(json);
    assert.equal(back.version, version);
    assert.deepEqual(back.downloads.map((d) => d.url), DOWNLOADS.map((d) => d.url));
    assert.ok(back.downloads.every((d) => !('sum' in d) && !('name' in d)));
    assert.deepEqual(JSON.parse(picksJson(undefined)), { downloads: [] });
});

test('the Download button names the pick, and goes back to the release page when a later answer has none', () => {
    const fallback = 'https://example.test/releases/tag/v0.1.1';
    const fedora = downloadButton(pickDownload(DOWNLOADS, { userAgent: UA.fedora, platform: 'Linux x86_64' }), { version: '0.1.1', fallback });
    assert.equal(fedora.href, 'https://example.test/liberation-mail-linux-x86_64.rpm');
    assert.equal(fedora.text, 'Download for Linux');
    assert.deepEqual(fedora.line, [
        'Version 0.1.1 · x86_64 · .rpm · 170 MB. Or get the ',
        { href: 'https://example.test/liberation-mail-linux-amd64.deb', text: '.deb' }, ' (Ubuntu, Debian) or the ',
        { href: 'https://example.test/liberation-mail-linux-x86_64.AppImage', text: 'AppImage' }, ' (any distribution).'
    ]);
    assert.deepEqual(downloadButton(pickDownload(DOWNLOADS, { userAgent: UA.mac, platform: 'MacIntel' }), { version: '0.1.1', fallback }).line,
        ['Version 0.1.1 · Apple silicon · .dmg · 198 MB']);
    // Chromium on arm Linux says x86_64 at first; asked, it says arm, and with no arm64 build out the button must not keep
    // the x86_64 one.
    const x86Only = DOWNLOADS.filter((d) => d.arch !== 'arm64');
    const said = { userAgent: UA.linux, platform: 'Linux x86_64' };
    assert.equal(downloadButton(pickDownload(x86Only, said), { fallback }).text, 'Download for Linux');
    assert.deepEqual(downloadButton(pickDownload(x86Only, { ...said, architecture: 'arm' }), { fallback }), { href: fallback, text: 'Download from the release page', line: null });
});

test('a build that can\'t read the release says why in its log', async () => {
    const warn = console.warn;
    const said = [];
    console.warn = (...args) => said.push(args.join(' '));
    try {
        assert.equal(await releaseWith(answer(403, { message: 'API rate limit exceeded' })), undefined);
        assert.equal(await releaseWith(async () => { throw new TypeError('fetch failed'); }), undefined);
    } finally {
        console.warn = warn;
    }
    assert.equal(said.length, 2);
    assert.match(said[0], /403/);
    assert.match(said[1], /fetch failed/);
});

test('an empty asset is no installer, and a size is in whole megabytes', () => {
    const list = downloadsOf([
        { ...asset('liberation-mail-mac-arm64.dmg'), size: 0 },
        { ...asset('liberation-mail-win-x64.exe'), size: 499_999 },
        { ...asset('liberation-mail-linux-x86_64.rpm'), size: undefined }
    ]);
    assert.deepEqual(names(list), ['liberation-mail-win-x64.exe', 'liberation-mail-linux-x86_64.rpm']);
    assert.deepEqual(list.map((d) => d.size), ['1 MB', undefined]);
});

test('the platforms line names the systems the release has installers for, and warns of Windows only with a Windows build', () => {
    const all = 'For Mac (Apple silicon), Windows (x64) and Linux (x86_64, arm64). The Windows build isn’t signed yet, so Windows warns the first time you run it.';
    assert.equal(platformsLine(DOWNLOADS), all);
    // A build that couldn't read the release names all three, as Mail is built for them.
    assert.equal(platformsLine([]), all);
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system !== 'win')), 'For Mac (Apple silicon) and Linux (x86_64, arm64).');
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system === 'linux' && d.arch === 'arm64')), 'For Linux (arm64).');
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system === 'win')),
        'For Windows (x64). The Windows build isn’t signed yet, so Windows warns the first time you run it.');
});

// The release's own addresses, as GitHub serves them, for the commands visitors paste.
const REAL = 'https://github.com/liberation-data/mail/releases/download/v0.1.1';
const real = (name) => ({ name, size: SIZES[name], browser_download_url: `${REAL}/${name}` });
const REAL_DOWNLOADS = downloadsOf(NAMES.map(real));
const fallback = 'https://github.com/liberation-data/mail/releases/tag/v0.1.1';

test('Linux installs with one command per package, from the release\'s own address', () => {
    const [rpm, deb, appImage] = REAL_DOWNLOADS.filter((d) => d.system === 'linux' && d.arch === 'x86_64');
    assert.equal(linuxCommand(rpm), `sudo dnf install ${REAL}/liberation-mail-linux-x86_64.rpm`);
    assert.equal(linuxCommand(deb), `curl -fLO ${REAL}/liberation-mail-linux-amd64.deb && sudo apt install ./liberation-mail-linux-amd64.deb`);
    assert.equal(linuxCommand(appImage), undefined);
});

test('the Download section has a button for Mac and Windows, and commands with the packages under them for Linux', () => {
    const options = optionsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback });
    assert.deepEqual(options.map((o) => o.key), ['mac-arm64', 'win-x86_64', 'linux-x86_64', 'linux-arm64']);
    const [mac, win, linux, arm] = options;
    assert.deepEqual(mac.button, { href: `${REAL}/liberation-mail-mac-arm64.dmg`, text: 'Download for Mac', line: ['Version 0.1.1 · Apple silicon · .dmg · 198 MB'] });
    assert.equal(win.button.text, 'Download for Windows');
    assert.deepEqual(mac.commands, []);
    assert.equal(linux.button, undefined);
    assert.deepEqual(linux.commands, [
        { format: 'rpm', distro: 'Fedora, RHEL', command: `sudo dnf install ${REAL}/liberation-mail-linux-x86_64.rpm` },
        { format: 'deb', distro: 'Debian, Ubuntu', command: `curl -fLO ${REAL}/liberation-mail-linux-amd64.deb && sudo apt install ./liberation-mail-linux-amd64.deb` }
    ]);
    assert.deepEqual(linux.packages, [
        'Or download the ', { href: `${REAL}/liberation-mail-linux-x86_64.rpm`, text: '.rpm' },
        ' (170 MB), the ', { href: `${REAL}/liberation-mail-linux-amd64.deb`, text: '.deb' },
        ' (183 MB) or the ', { href: `${REAL}/liberation-mail-linux-x86_64.AppImage`, text: 'AppImage' },
        ' (213 MB, for any distribution).'
    ]);
    assert.deepEqual(arm.commands.map((c) => c.command), [
        `sudo dnf install ${REAL}/liberation-mail-linux-aarch64.rpm`,
        `curl -fLO ${REAL}/liberation-mail-linux-arm64.deb && sudo apt install ./liberation-mail-linux-arm64.deb`
    ]);
});

test('each visitor is shown their own option, on their distribution\'s command', () => {
    const shown = (said) => optionKey(pickDownload(REAL_DOWNLOADS, said));
    assert.deepEqual(shown({ userAgent: UA.mac, platform: 'MacIntel' }), { key: 'mac-arm64', format: 'dmg' });
    assert.deepEqual(shown({ userAgent: UA.windows, platform: 'Win32' }), { key: 'win-x86_64', format: 'exe' });
    assert.deepEqual(shown({ userAgent: UA.fedora, platform: 'Linux x86_64' }), { key: 'linux-x86_64', format: 'rpm' });
    assert.deepEqual(shown({ userAgent: UA.ubuntu, platform: 'Linux x86_64' }), { key: 'linux-x86_64', format: 'deb' });
    assert.deepEqual(shown({ userAgent: UA.fedoraArm, platform: 'Linux aarch64' }), { key: 'linux-arm64', format: 'rpm' });
    // A distribution the browser doesn't name: the Linux option, on its first command.
    assert.deepEqual(shown({ userAgent: UA.linux, platform: 'Linux x86_64' }), { key: 'linux-x86_64', format: 'AppImage' });
    // A phone: none, so the section's button to the release page stays.
    assert.equal(shown({ userAgent: UA.iphone, platform: 'iPhone' }), null);
});

test('a release with no Linux package has no command: its AppImage is the button, and with no Linux build, no option', () => {
    const appImageOnly = REAL_DOWNLOADS.filter((d) => d.system !== 'linux' || d.format === 'AppImage');
    const linux = optionsOf(appImageOnly, { version: '0.1.1', fallback }).find((o) => o.key === 'linux-x86_64');
    assert.deepEqual(linux.commands, []);
    assert.equal(linux.packages, undefined);
    assert.deepEqual(linux.button, {
        href: `${REAL}/liberation-mail-linux-x86_64.AppImage`, text: 'Download for Linux', line: ['Version 0.1.1 · x86_64 · AppImage · 213 MB']
    });
    const noLinux = REAL_DOWNLOADS.filter((d) => d.system !== 'linux');
    assert.deepEqual(optionsOf(noLinux, { version: '0.1.1', fallback }).map((o) => o.key), ['mac-arm64', 'win-x86_64']);
    assert.equal(optionKey(pickDownload(noLinux, { userAgent: UA.fedora, platform: 'Linux x86_64' })), null);
    assert.deepEqual(optionsOf([], { fallback }), []);
});

test('a deb\'s command stops when the download fails, and saves the file under the name apt is given', () => {
    const deb = REAL_DOWNLOADS.find((d) => d.format === 'deb');
    // curl -O names the file from the URL it was given, not the address GitHub redirects to; without -f, a 404's page
    // would be saved as the .deb and the && would go on to apt.
    const [curl, apt] = linuxCommand(deb).split(' && ');
    assert.match(curl, /^curl -fLO /);
    assert.equal(apt, `sudo apt install ./${new URL(deb.url).pathname.split('/').pop()}`);
});

test('the arrows, Home and End move along the tabs, wrapping at either end, and other keys are left alone', () => {
    assert.equal(tabStep('ArrowRight', 0, 2), 1);
    assert.equal(tabStep('ArrowRight', 1, 2), 0);
    assert.equal(tabStep('ArrowLeft', 0, 2), 1);
    assert.equal(tabStep('Home', 1, 3), 0);
    assert.equal(tabStep('End', 0, 3), 2);
    assert.equal(tabStep('ArrowRight', 0, 1), 0);
    assert.equal(tabStep('Tab', 0, 2), undefined);
    assert.equal(tabStep('Enter', 0, 2), undefined);
});

// A document just big enough for copyText's fallback: one focused button, and a text area it adds and takes away.
const fakeDocument = ({ copies }) => {
    const doc = { copied: undefined, body: { children: [], append: (el) => doc.body.children.push(el) } };
    const copy = { focus: () => { doc.activeElement = copy; } };
    doc.copy = copy;
    doc.activeElement = copy;
    doc.createElement = () => {
        const area = { style: {}, select: () => { doc.activeElement = area; }, remove: () => { doc.body.children = doc.body.children.filter((c) => c !== area); } };
        return area;
    };
    doc.execCommand = (command) => {
        if (copies === 'throws') throw new Error('not allowed');
        if (copies) doc.copied = doc.activeElement.value;
        return copies && command === 'copy';
    };
    return doc;
};

test('Copy uses the clipboard when it may, and the older copy when it may not, with the focus back on Copy', async () => {
    const written = [];
    const allowed = fakeDocument({ copies: true });
    assert.equal(await copyText('sudo dnf install x', { clipboard: { writeText: async (t) => { written.push(t); } }, doc: allowed }), true);
    assert.deepEqual(written, ['sudo dnf install x']);
    assert.equal(allowed.copied, undefined);

    // Permission denied, then no clipboard at all (outside a secure context): the hidden text area copies.
    for (const clipboard of [{ writeText: async () => { throw new Error('NotAllowedError'); } }, undefined]) {
        const doc = fakeDocument({ copies: true });
        assert.equal(await copyText('sudo dnf install x', { clipboard, doc }), true);
        assert.equal(doc.copied, 'sudo dnf install x');
        assert.deepEqual(doc.body.children, []);
        assert.equal(doc.activeElement, doc.copy);
    }

    // Neither copies: false, so the page says to select the command, and the focus is still on Copy.
    for (const copies of [false, 'throws']) {
        const doc = fakeDocument({ copies });
        assert.equal(await copyText('x', { clipboard: undefined, doc }), false);
        assert.deepEqual(doc.body.children, []);
        assert.equal(doc.activeElement, doc.copy);
    }
});
