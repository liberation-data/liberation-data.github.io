import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { COPIED_ICON, COPY_ICON, FORMAT, JS_MARK, PACKAGES_README, REPOSITORY, WINDOWS_NOTE, announce, chooseTab, copyText, downloadButton, downloadsOf, linuxCommand, linuxStart, markOf, markPage, optionsOf, partsOf, pickDownload, picksJson, platformsLine, startTabs, sumsOf, tabStep } from '../src/lib/mail-downloads.mjs';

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

test('every installer is offered, Linux first, Mac on Apple silicon only', () => {
    assert.deepEqual(names(DOWNLOADS), [
        'liberation-mail-linux-x86_64.rpm', 'liberation-mail-linux-amd64.deb', 'liberation-mail-linux-x86_64.AppImage',
        'liberation-mail-linux-aarch64.rpm', 'liberation-mail-linux-arm64.deb', 'liberation-mail-linux-arm64.AppImage',
        'liberation-mail-mac-arm64.dmg',
        'liberation-mail-win-x64.exe'
    ]);
    assert.ok(DOWNLOADS.every((d) => !(d.system === 'mac' && d.arch !== 'arm64')));
    // The checksums are SHA256SUMS's, linked once: no installer carries its own.
    assert.ok(DOWNLOADS.every((d) => !('sum' in d) && !('sha256' in d)));
    assert.deepEqual(DOWNLOADS.map((d) => d.size), ['170 MB', '183 MB', '213 MB', '164 MB', '177 MB', '213 MB', '198 MB', '199 MB']);
    assert.equal(sumsOf(ASSETS), 'https://example.test/SHA256SUMS');
});

test('a new platform appears as its asset does, and an asset that is no installer does not', () => {
    const more = downloadsOf([asset('liberation-mail-win-arm64.exe'), asset('notes.txt'), asset('liberation-mail-linux-riscv64.deb')]);
    assert.deepEqual(names(more), ['liberation-mail-win-arm64.exe']);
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

test('Linux gets the format its distribution uses', () => {
    const fedora = pickDownload(DOWNLOADS, { userAgent: UA.fedora, platform: 'Linux x86_64' });
    assert.equal(fedora.main.name, 'liberation-mail-linux-x86_64.rpm');
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.ubuntu, platform: 'Linux x86_64' }).main.name, 'liberation-mail-linux-amd64.deb');
    assert.equal(pickDownload(DOWNLOADS, { userAgent: UA.linux, platform: 'Linux x86_64' }).main.name, 'liberation-mail-linux-x86_64.AppImage');
});

test('Linux on arm gets arm64, from the agent or from Chromium\'s architecture', () => {
    const arm = pickDownload(DOWNLOADS, { userAgent: UA.fedoraArm, platform: 'Linux aarch64' });
    assert.equal(arm.main.name, 'liberation-mail-linux-aarch64.rpm');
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
    assert.equal(sumsOf([{ ...asset('SHA256SUMS'), state: 'open' }]), undefined);
});

test('a release without SHA256SUMS still offers its installers, and links no checksums', () => {
    const bare = NAMES.map(asset);
    assert.equal(downloadsOf(bare).length, DOWNLOADS.length);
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
    const fedora = downloadButton(pickDownload(DOWNLOADS, { userAgent: UA.fedora, platform: 'Linux x86_64' }).main, { version: '0.1.1', fallback });
    assert.deepEqual(fedora, { href: 'https://example.test/liberation-mail-linux-x86_64.rpm', text: 'Download for Linux', line: 'Version 0.1.1 · x86_64 · .rpm · 170 MB' });
    assert.equal(downloadButton(pickDownload(DOWNLOADS, { userAgent: UA.mac, platform: 'MacIntel' }).main, { version: '0.1.1', fallback }).line,
        'Version 0.1.1 · Apple silicon · .dmg · 198 MB');
    // Chromium on arm Linux says x86_64 at first; asked, it says arm, and with no arm64 build out the button must not keep
    // the x86_64 one.
    const x86Only = DOWNLOADS.filter((d) => d.arch !== 'arm64');
    const said = { userAgent: UA.linux, platform: 'Linux x86_64' };
    assert.equal(downloadButton(pickDownload(x86Only, said).main, { fallback }).text, 'Download for Linux');
    assert.equal(pickDownload(x86Only, { ...said, architecture: 'arm' }), null);
    assert.deepEqual(downloadButton(null, { fallback }), { href: fallback, text: 'Download from the release page', line: null });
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
    assert.deepEqual(names(list), ['liberation-mail-linux-x86_64.rpm', 'liberation-mail-win-x64.exe']);
    assert.deepEqual(list.map((d) => d.size), [undefined, '1 MB']);
});

test('the platforms line names the systems the release has installers for, Linux first', () => {
    const all = 'For Linux (x86_64, arm64), Mac (Apple silicon) and Windows (x64).';
    assert.equal(platformsLine(DOWNLOADS), all);
    // A build that couldn't read the release names all three, as Mail is built for them.
    assert.equal(platformsLine([]), all);
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system !== 'win')), 'For Linux (x86_64, arm64) and Mac (Apple silicon).');
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system === 'linux' && d.arch === 'arm64')), 'For Linux (arm64).');
    assert.equal(platformsLine(DOWNLOADS.filter((d) => d.system === 'win')), 'For Windows (x64).');
    // The unsigned build's warning is the Windows part's own.
    assert.match(WINDOWS_NOTE, /isn’t signed/);
});

// The package repository's lines, as the packages README and Mail's README ("Installing on Linux") give them.
const DNF_LINE = 'sudo curl -fsSLo /etc/yum.repos.d/liberation-data.repo https://packages.liberation-data.com/liberation-data.repo && sudo dnf install liberation-mail';
const APT_LINE = 'sudo apt update && sudo apt install -y curl && sudo curl -fsSLo /etc/apt/keyrings/liberation-data.asc https://packages.liberation-data.com/liberation-data.asc && sudo curl -fsSLo /etc/apt/sources.list.d/liberation-data.sources https://packages.liberation-data.com/liberation-data.sources && sudo apt update && sudo apt install liberation-mail';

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

test('the Download section has a button for Mac and Windows, and commands with the files under them for Linux', () => {
    const options = optionsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback });
    assert.deepEqual(options.map((o) => o.key), ['linux-x86_64', 'linux-arm64', 'mac-arm64', 'win-x86_64']);
    const [linux, arm, mac, win] = options;
    assert.deepEqual(mac.button, { href: `${REAL}/liberation-mail-mac-arm64.dmg`, text: 'Download for Mac', line: 'Version 0.1.1 · Apple silicon · .dmg · 198 MB' });
    assert.equal(mac.label, 'Apple silicon');
    assert.equal(win.button.text, 'Download for Windows');
    assert.equal(win.button.line, 'Version 0.1.1 · x64 · .exe · 199 MB');
    assert.deepEqual([mac.files, win.files], [[], []]);
    assert.deepEqual(mac.commands, []);
    assert.equal(linux.button, undefined);
    // x86_64 installs from the package repository, so it updates; dnf's first.
    assert.equal(linux.updates, true);
    assert.deepEqual(linux.commands, [
        { format: 'rpm', distro: 'Fedora, RHEL', systems: 'Fedora, RHEL and other dnf systems', command: DNF_LINE },
        { format: 'deb', distro: 'Debian, Ubuntu', systems: 'Ubuntu (22.04+) and Debian (12+)', command: APT_LINE }
    ]);
    // Under the commands, every package as a file: the one-off install, and the AppImage for any distribution.
    assert.deepEqual(linux.files, [
        { href: `${REAL}/liberation-mail-linux-x86_64.rpm`, format: '.rpm', for: 'Fedora, RHEL', size: '170 MB' },
        { href: `${REAL}/liberation-mail-linux-amd64.deb`, format: '.deb', for: 'Debian, Ubuntu', size: '183 MB' },
        { href: `${REAL}/liberation-mail-linux-x86_64.AppImage`, format: 'AppImage', for: 'any distribution', size: '213 MB' }
    ]);
    assert.deepEqual([linux.label, arm.label], ['x86_64', 'arm64']);
    assert.deepEqual(arm.files.map((f) => f.format), ['.rpm', '.deb', 'AppImage']);
    // The tabs name the distributions as the file list does.
    assert.deepEqual(linux.commands.map((c) => c.distro), [FORMAT.rpm.for, FORMAT.deb.for]);
    // The repository has no arm64: arm64 installs the release's own files, and says so.
    assert.equal(arm.updates, false);
    assert.deepEqual(arm.commands.map((c) => c.systems), ['Fedora, RHEL', 'Debian, Ubuntu']);
    assert.deepEqual(arm.commands.map((c) => c.command), [
        `sudo dnf install ${REAL}/liberation-mail-linux-aarch64.rpm`,
        `curl -fLO ${REAL}/liberation-mail-linux-arm64.deb && sudo apt install ./liberation-mail-linux-arm64.deb`
    ]);
});

test('each visitor\'s own part and processor is the one marked, on their distribution\'s command', () => {
    const marked = (said) => markOf(pickDownload(REAL_DOWNLOADS, said));
    assert.deepEqual(marked({ userAgent: UA.mac, platform: 'MacIntel' }), { system: 'mac', key: 'mac-arm64', format: 'dmg' });
    assert.deepEqual(marked({ userAgent: UA.windows, platform: 'Win32' }), { system: 'win', key: 'win-x86_64', format: 'exe' });
    assert.deepEqual(marked({ userAgent: UA.fedora, platform: 'Linux x86_64' }), { system: 'linux', key: 'linux-x86_64', format: 'rpm' });
    assert.deepEqual(marked({ userAgent: UA.ubuntu, platform: 'Linux x86_64' }), { system: 'linux', key: 'linux-x86_64', format: 'deb' });
    assert.deepEqual(marked({ userAgent: UA.fedoraArm, platform: 'Linux aarch64' }), { system: 'linux', key: 'linux-arm64', format: 'rpm' });
    // A distribution the browser doesn't name: no tab of its own, so the commands stay on their first.
    assert.deepEqual(marked({ userAgent: UA.linux, platform: 'Linux x86_64' }), { system: 'linux', key: 'linux-x86_64', format: 'AppImage' });
    // A phone: nothing is marked.
    assert.equal(marked({ userAgent: UA.iphone, platform: 'iPhone' }), null);
});

test('the section has three parts, Linux, Mac and Windows, always all three and in that order', () => {
    const parts = partsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback });
    assert.deepEqual(parts.map((p) => [p.system, p.name]), [['linux', 'Linux'], ['mac', 'Mac'], ['win', 'Windows']]);
    assert.deepEqual(parts.map((p) => p.options.map((o) => o.key)), [['linux-x86_64', 'linux-arm64'], ['mac-arm64'], ['win-x86_64']]);
    // A release without a system's build still has its part, with no options: the page links the release page there.
    const noWin = partsOf(REAL_DOWNLOADS.filter((d) => d.system !== 'win'), { version: '0.1.1', fallback });
    assert.deepEqual(noWin.map((p) => [p.system, p.options.length]), [['linux', 2], ['mac', 1], ['win', 0]]);
    assert.deepEqual(partsOf([], { fallback }).map((p) => p.options.length), [0, 0, 0]);
});

// A page just big enough for markPage: the three parts, each with its "This computer" label.
const fakePage = () => {
    const el = (part) => {
        const label = { hidden: true };
        const classes = new Set();
        return { dataset: { part }, hidden: false, label, classes, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) }, querySelector: () => label };
    };
    const all = [el('linux'), el('mac'), el('win')];
    return { all, querySelectorAll: () => all };
};
const mine = (page) => page.all.filter((e) => e.classes.has('is-mine')).map((e) => e.dataset.part);
const labelled = (page) => page.all.filter((e) => !e.label.hidden).map((e) => e.dataset.part);

test('the detection only marks the visitor\'s part, with one "This computer": it never hides, shows or moves one', () => {
    const page = fakePage();
    const order = page.all.map((e) => e.dataset.part);
    markPage(page, markOf(pickDownload(REAL_DOWNLOADS, { userAgent: UA.fedoraArm, platform: 'Linux aarch64' })));
    assert.deepEqual([mine(page), labelled(page)], [['linux'], ['linux']]);
    // A later answer moves the mark; none takes it away.
    markPage(page, markOf(pickDownload(REAL_DOWNLOADS, { userAgent: UA.mac, platform: 'MacIntel' })));
    assert.deepEqual([mine(page), labelled(page)], [['mac'], ['mac']]);
    markPage(page, null);
    assert.deepEqual([mine(page), labelled(page)], [[], []]);
    // Every part is still shown, in its order.
    assert.ok(page.all.every((e) => e.hidden === false));
    assert.deepEqual(page.all.map((e) => e.dataset.part), order);
});

test('Linux\'s processor switch starts on the visitor\'s processor, or on x86_64 when the browser doesn\'t say', () => {
    const keys = ['linux-x86_64', 'linux-arm64'];
    const start = (said) => linuxStart(markOf(pickDownload(REAL_DOWNLOADS, said)), keys);
    assert.equal(start({ userAgent: UA.fedoraArm, platform: 'Linux aarch64' }), 'linux-arm64');
    assert.equal(start({ userAgent: UA.linux, platform: 'Linux x86_64', architecture: 'arm' }), 'linux-arm64');
    assert.equal(start({ userAgent: UA.fedora, platform: 'Linux x86_64' }), 'linux-x86_64');
    // Not Linux, or no pick: x86_64.
    assert.equal(start({ userAgent: UA.mac, platform: 'MacIntel' }), 'linux-x86_64');
    assert.equal(start({ userAgent: UA.iphone, platform: 'iPhone' }), 'linux-x86_64');
    // A release with arm64 alone starts there.
    assert.equal(linuxStart(null, ['linux-arm64']), 'linux-arm64');
});

// The page itself: the parts in their order, nothing folded, one checksum line, Copy's glyph, and a script that only
// marks.
const PAGE = readFileSync(new URL('../src/pages/mail/index.astro', import.meta.url), 'utf8');
const SCRIPT = PAGE.slice(PAGE.indexOf('<script>'), PAGE.indexOf('</script>', PAGE.indexOf('<script>')));
const SECTION = PAGE.slice(PAGE.indexOf('id="download"'), PAGE.indexOf('<section', PAGE.indexOf('id="download"')));

test('the page folds nothing: no details, every part rendered from partsOf, and its script never hides one', () => {
    assert.doesNotMatch(PAGE, /<details|<summary/);
    assert.match(PAGE, /partsOf\(downloads/);
    // The parts are rendered without `hidden`; only their "This computer" labels start hidden.
    for (const line of PAGE.split('\n').filter((l) => /data-part=/.test(l))) assert.doesNotMatch(line, /\bhidden\b/, line);
    // Within Linux, the processors are a tab list, its panels the options: a switch, not a hidden platform.
    assert.match(SECTION, /class="archs" role="tablist" aria-label="Processor"/);
    assert.match(SECTION, /data-option=\{o\.key\}[^>]*role=\{archs \? 'tabpanel'/);
    // The script hides nothing but tab panels (choose) and labels (markPage); it moves nothing.
    assert.doesNotMatch(SCRIPT, /\.(hidden|style)\s*=(?!\s*!on)/);
    assert.doesNotMatch(SCRIPT, /\b(append|prepend|insertBefore|before|after|remove)\(/);
    assert.match(SCRIPT, /markPage\(document, pick\)/);
    assert.match(SCRIPT, /linuxStart\(pick/);
});

test('the checksums are one line at the section\'s end, not one per file', () => {
    assert.doesNotMatch(SECTION, /sha-?256(?!sums)|class="sum"/i);
    assert.equal(SECTION.match(/SHA256SUMS/g).length, 1);
    assert.match(SECTION, /Checksums: <a href=\{mail\.sums\}>SHA256SUMS<\/a>/);
    assert.match(SECTION, /part\.system === 'win' && <p class="info">\{WINDOWS_NOTE\}<\/p>/);
});

test('Copy is an icon button named Copy, with a tooltip, its glyph turning to a check once it has copied', () => {
    assert.match(SECTION, /<button type="button" class="copy" data-copy aria-label="Copy" title="[^"]+">\s*<svg viewBox="0 0 24 24" aria-hidden="true"><path d=\{COPY_ICON\} \/><\/svg>/);
    assert.match(COPY_ICON, /^M9 9h10/);
    assert.equal(COPIED_ICON, 'M5 12.5l4.5 4.5L19 7.5');
    assert.match(SCRIPT, /setAttribute\('d', ok \? COPIED_ICON : COPY_ICON\)/);
    assert.match(SCRIPT, /2000\)/);
});

test('a release with no Linux package has no command: its AppImage is the button, and with no Linux build, no option', () => {
    const appImageOnly = REAL_DOWNLOADS.filter((d) => d.system !== 'linux' || d.format === 'AppImage');
    const linux = optionsOf(appImageOnly, { version: '0.1.1', fallback }).find((o) => o.key === 'linux-x86_64');
    assert.deepEqual(linux.commands, []);
    assert.deepEqual(linux.files, []);
    assert.deepEqual(linux.button, {
        href: `${REAL}/liberation-mail-linux-x86_64.AppImage`, text: 'Download for Linux', line: 'Version 0.1.1 · x86_64 · AppImage · 213 MB'
    });
    const noLinux = REAL_DOWNLOADS.filter((d) => d.system !== 'linux');
    assert.deepEqual(optionsOf(noLinux, { version: '0.1.1', fallback }).map((o) => o.key), ['mac-arm64', 'win-x86_64']);
    assert.equal(markOf(pickDownload(noLinux, { userAgent: UA.fedora, platform: 'Linux x86_64' })), null);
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

test('without JavaScript every panel is shown, so every processor\'s commands and files can be read', () => {
    // No panel is rendered hidden: the script hides the others when it starts each tab list on its selected tab.
    for (const line of SECTION.split('\n').filter((l) => /role=\{archs \? 'tabpanel'|<pre role="tabpanel"/.test(l))) {
        assert.doesNotMatch(line, /\bhidden\b/, line);
    }
    assert.match(SCRIPT, /startTabs\(document\)/);
});

// A tab list just big enough for chooseTab and startTabs: tabs that each control a panel, by id.
const fakeTabs = (keys, selected = 0) => {
    const panels = Object.fromEntries(keys.map((k) => [`panel-${k}`, { hidden: false }]));
    const list = { tabs: [] };
    list.tabs = keys.map((k, i) => {
        const attrs = { 'aria-controls': `panel-${k}`, 'aria-selected': String(i === selected) };
        return { key: k, parentElement: list, tabIndex: i === selected ? 0 : -1, attrs, getAttribute: (a) => attrs[a], setAttribute: (a, v) => { attrs[a] = v; } };
    });
    list.querySelectorAll = () => list.tabs;
    list.querySelector = () => list.tabs.find((t) => t.attrs['aria-selected'] === 'true') ?? null;
    return { list, panels };
};
const fakeDoc = (...groups) => {
    const classes = new Set(['js']);
    return {
        classes,
        documentElement: { classList: { add: (c) => classes.add(c) } },
        getElementById: (id) => groups.map((g) => g.panels[id]).find(Boolean) ?? null,
        querySelectorAll: () => groups.map((g) => g.list)
    };
};
const state = ({ list, panels }) => list.tabs.map((t) => [t.key, t.attrs['aria-selected'], t.tabIndex, panels[t.attrs['aria-controls']].hidden]);

test('a tab is chosen alone: aria-selected, the one tab in the Tab order, and the only panel shown', () => {
    const archs = fakeTabs(['linux-x86_64', 'linux-arm64']);
    const distros = fakeTabs(['rpm', 'deb']);
    const doc = fakeDoc(archs, distros);
    assert.equal(doc.classes.has('tabs-on'), false);
    startTabs(doc);
    // Once the panels carry their own hidden, the first paint's rule (data-tab-off) is ended.
    assert.deepEqual([...doc.classes], ['js', 'tabs-on']);
    assert.deepEqual(state(archs), [['linux-x86_64', 'true', 0, false], ['linux-arm64', 'false', -1, true]]);
    assert.deepEqual(state(distros), [['rpm', 'true', 0, false], ['deb', 'false', -1, true]]);
    // Both lists are switched the same way, and one doesn't touch the other's.
    chooseTab(archs.list.tabs[1], doc);
    chooseTab(distros.list.tabs[1], doc);
    assert.deepEqual(state(archs), [['linux-x86_64', 'false', -1, true], ['linux-arm64', 'true', 0, false]]);
    assert.deepEqual(state(distros), [['rpm', 'false', -1, true], ['deb', 'true', 0, false]]);
});

test('the visitor\'s distribution is the tab every Linux processor starts on, not only their own processor\'s', () => {
    // So switching an Ubuntu visitor to arm64 still shows, and copies, the apt command.
    assert.match(SCRIPT, /querySelectorAll<HTMLButtonElement>\(`\[data-part="linux"\] \[role="tab"\]\[data-format="\$\{pick\.format\}"\]`\)/);
    // Copy copies the command its own block shows.
    assert.match(SCRIPT, /button\.closest\('\[data-code\]'\)!\.querySelector<HTMLElement>\('\[role="tabpanel"\]:not\(\[hidden\]\)'\)/);
});

test('Copy clicked twice says "Copied" twice: the live region changes each time, so it is announced again', () => {
    const region = { textContent: '' };
    announce(region, 'Copied');
    const first = region.textContent;
    announce(region, 'Copied');
    assert.notEqual(region.textContent, first);
    assert.equal(region.textContent.trim(), 'Copied');
    announce(region, 'Copied');
    assert.equal(region.textContent, first);
    assert.match(SCRIPT, /announce\(copied, ok \? 'Copied'/);
});

test('a release with one Linux processor names it where the switch would be; with two, the switch, and Mac and Windows neither', () => {
    for (const [arch, label] of [['x86_64', 'x86_64'], ['arm64', 'arm64']]) {
        const one = partsOf(REAL_DOWNLOADS.filter((d) => d.system !== 'linux' || d.arch === arch), { version: '0.1.1', fallback });
        assert.deepEqual(one.map((p) => [p.system, p.archs, p.arch]), [['linux', false, label], ['mac', false, undefined], ['win', false, undefined]]);
    }
    const both = partsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback });
    assert.deepEqual(both.map((p) => [p.system, p.archs, p.arch]), [['linux', true, undefined], ['mac', false, undefined], ['win', false, undefined]]);
    assert.deepEqual(partsOf([], { fallback }).map((p) => [p.archs, p.arch]), [[false, undefined], [false, undefined], [false, undefined]]);
    // The page shows the one's name in the card's head, before the switch's place, and the switch only for two.
    const head = SECTION.slice(SECTION.indexOf('<div class="part-head">'), SECTION.indexOf('{part.options.length === 0'));
    assert.match(head, /\{part\.arch && <span class="arch">\{part\.arch\}<\/span>\}\s*\{archs && \(\s*<div class="archs" role="tablist"/);
    assert.match(SECTION, /const \{ archs \} = part;/);
});

test('without JavaScript each panel has its own label and no tabs or Copy are drawn; with it, nothing shows and then folds', () => {
    const STYLE = PAGE.slice(PAGE.indexOf('<style>'));
    // The class is set in the head, inline, before the first paint; the page's own script is a module, run after it.
    assert.match(PAGE, /<script is:inline slot="head" set:html=\{JS_MARK\} \/>/);
    assert.equal((PAGE.match(/<script is:inline/g) ?? []).length, 1);
    assert.ok(PAGE.indexOf('slot="head"') < PAGE.indexOf('<header class="hero">'));
    // Each processor's panel is headed by its name, and each command by its distribution, for the no-JS page.
    assert.match(SECTION, /\{archs && <h4 class="nojs">\{o\.label\}<\/h4>\}/);
    assert.match(SECTION, /<p class="nojs code-label">For \{c\.systems\}<\/p>\s*<pre role="tabpanel"/);
    // Without JS the tab bars (the processor switch, and the bar with the distributions and Copy) aren't drawn; with
    // it the labels go, and the panels that don't start selected are hidden until the script starts the tabs.
    assert.match(STYLE, /:global\(html:not\(\.js\)\) \.archs, :global\(html:not\(\.js\)\) \.code-bar \{ display: none; \}/);
    assert.match(STYLE, /:global\(html\.js\) \.nojs, :global\(html\.js:not\(\.tabs-on\)\) \[data-tab-off\] \{ display: none; \}/);
    // Copy and the distributions are inside the bar, so both go with it.
    const bar = SECTION.slice(SECTION.indexOf('<div class="code-bar">'), SECTION.indexOf('{o.commands.map((c, n) => (', SECTION.indexOf('class="copy"')));
    assert.match(bar, /role="tablist" aria-label="Distribution"/);
    assert.match(bar, /class="copy" data-copy/);
    // Only the panels after each list's first start off: the first is the one its tab starts selected.
    assert.match(SECTION, /data-tab-off=\{archs && i > 0 \? '' : undefined\}/);
    assert.match(SECTION, /aria-selected=\{i === 0 \? 'true' : 'false'\}/);
    assert.match(SECTION, /<pre role="tabpanel"[^>]*data-tab-off=\{n > 0 \? '' : undefined\}/);
    assert.match(SECTION, /aria-selected=\{n === 0 \? 'true' : 'false'\}/);
});

// The head's script, run against a page whose own module script starts the tabs, or doesn't.
const headRun = () => {
    const classes = new Set();
    const listeners = {};
    const document = {
        documentElement: { classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) } },
        addEventListener: (type, fn) => { (listeners[type] ??= []).push(fn); }
    };
    new Function('document', JS_MARK)(document);
    return { classes, document, loaded: () => (listeners.DOMContentLoaded ?? []).forEach((fn) => fn()) };
};

test('the head marks the page js before the first paint, and keeps it once the module script has started the tabs', () => {
    const page = headRun();
    assert.deepEqual([...page.classes], ['js']);
    startTabs({ documentElement: page.document.documentElement, querySelectorAll: () => [] });
    page.loaded();
    assert.deepEqual([...page.classes], ['js', 'tabs-on']);
});

test('if the module script fails to load or throws before it starts the tabs, the page falls back to its no-JS form', () => {
    // No tabs-on by DOMContentLoaded (the module runs before it): js goes, so the tabs and Copy that would do nothing
    // aren't drawn, and every panel shows under its own label rather than staying hidden (data-tab-off) for good.
    const page = headRun();
    page.loaded();
    assert.deepEqual([...page.classes], []);
    // The page's own script is a module (Astro's plain <script>), run before DOMContentLoaded as the fallback counts
    // on, and it starts the tabs at its top level, before anything it waits for.
    assert.match(PAGE, /\n<script>\n/);
    const start = SCRIPT.indexOf('\n    startTabs(document);');
    assert.ok(start > 0 && start < SCRIPT.indexOf('await'));
});

test('the package repository\'s commands are the packages README\'s, for liberation-mail, kept in one place in the site', () => {
    assert.equal(PACKAGES_README, 'https://github.com/liberation-data/packages#readme');
    assert.deepEqual(REPOSITORY, {
        arch: 'x86_64',
        rpm: { systems: 'Fedora, RHEL and other dnf systems', command: DNF_LINE },
        deb: { systems: 'Ubuntu (22.04+) and Debian (12+)', command: APT_LINE }
    });
    // Nowhere else in the site's code spells them out.
    const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const path = `${dir}/${e.name}`;
        return e.isDirectory() ? files(path) : /\.(astro|mjs|ts|js|md|mdx)$/.test(e.name) ? [path] : [];
    });
    const src = new URL('../src', import.meta.url).pathname;
    const spelled = files(src).filter((f) => readFileSync(f, 'utf8').includes('packages.liberation-data.com'));
    assert.deepEqual(spelled, [`${src}/lib/mail-downloads.mjs`]);
});

test('Linux x86_64 leads with the repository, which updates, and offers the files as a one-off; the page links the README', () => {
    const [linux] = optionsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback });
    assert.deepEqual(linux.commands.map((c) => c.command), [DNF_LINE, APT_LINE]);
    assert.deepEqual(linux.files.map((f) => f.format), ['.rpm', '.deb', 'AppImage']);
    // The tabs keep the formats, so a Fedora or Ubuntu visitor still starts on their own.
    assert.deepEqual(linux.commands.map((c) => c.format), ['rpm', 'deb']);
    // The page says the repository updates, links where the commands are kept, and labels the files as a one-off.
    assert.match(SECTION, /<a [^>]*href=\{PACKAGES_README\}>packages README<\/a>/);
    assert.match(SECTION, /dnf upgrade<\/span>, or <span class="nowrap">apt update<\/span> and <span class="nowrap">apt upgrade<\/span>, brings\s+each release/);
    assert.match(SECTION, /o\.updates \? 'Or download a file, just this once: it doesn’t update itself\.'/);
    // arm64, which the repository lacks, says its commands install this release only.
    assert.match(SECTION, /The package repository is for x86_64, so on \{o\.label\}/);
    // A release whose x86_64 build has only its .rpm still offers the repository's dnf line, and no apt one.
    const rpmOnly = optionsOf(REAL_DOWNLOADS.filter((d) => d.format !== 'deb'), { version: '0.1.1', fallback });
    assert.deepEqual(rpmOnly[0].commands.map((c) => c.command), [DNF_LINE]);
    // And one with only its .deb the apt line alone, on the deb tab an Ubuntu visitor starts on.
    const debOnly = optionsOf(REAL_DOWNLOADS.filter((d) => d.format !== 'rpm'), { version: '0.1.1', fallback });
    assert.deepEqual(debOnly[0].commands.map((c) => [c.format, c.command]), [['deb', APT_LINE]]);
    assert.equal(debOnly[0].updates, true);
    // A Mac or Windows option never says it updates through the repository.
    assert.ok(optionsOf(REAL_DOWNLOADS, { version: '0.1.1', fallback }).filter((o) => o.system !== 'linux').every((o) => o.updates === false));
});

test('on a phone the link inside the repository sentence stays in its line, the section\'s other links 44 px', () => {
    assert.match(SECTION, /<a class="in-text" href=\{PACKAGES_README\}>/);
    const phone = PAGE.slice(PAGE.lastIndexOf('@media (max-width: 640px)'), PAGE.lastIndexOf('</style>'));
    assert.match(phone, /\.info a \{ display: inline-flex; align-items: center; min-height: 44px; \}/);
    assert.match(phone, /\n\s*\.info a\.in-text \{ display: inline; min-height: 0; \}/);
});
