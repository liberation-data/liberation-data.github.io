import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { downloadsOf, pickDownload, sumsOf } from '../src/lib/mail-downloads.mjs';

// The /mail/ page's downloads: which of a release's assets are offered, the one picked for a visitor, and the build's
// fallback when GitHub can't be read. The assets are Liberation Mail 0.1.1's, which still carries an Intel Mac build.
const NAMES = [
    'liberation-mail-linux-aarch64.rpm', 'liberation-mail-linux-amd64.deb', 'liberation-mail-linux-arm64.AppImage',
    'liberation-mail-linux-arm64.deb', 'liberation-mail-linux-x86_64.AppImage', 'liberation-mail-linux-x86_64.rpm',
    'liberation-mail-mac-arm64.dmg', 'liberation-mail-mac-arm64.zip', 'liberation-mail-mac-x64.dmg', 'liberation-mail-mac-x64.zip',
    'liberation-mail-win-x64.exe'
];
const asset = (name) => ({ name, size: 198_000_000, browser_download_url: `https://example.test/${name}` });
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
    assert.equal(DOWNLOADS[0].size, '198 MB');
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
