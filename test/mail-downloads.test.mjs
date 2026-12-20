import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAIL_CHECKSUMS, MAIL_DOWNLOADS, checksumOf, pickDownload } from '../src/lib/mail.ts';

// The /mail/ page's downloads (site #24): every build is the latest release's, by a name that carries no version.
const LATEST = 'https://github.com/liberation-data/mail/releases/latest/download/';

test('every download is the latest release, by a file name with no version', () => {
    assert.equal(MAIL_DOWNLOADS.length, 8);
    for (const d of MAIL_DOWNLOADS) {
        assert.ok(d.file.startsWith(`${LATEST}liberation-mail-`), d.file);
        assert.doesNotMatch(d.file, /\d+\.\d+\.\d+/, d.file);
        assert.equal(checksumOf(d), `${d.file}.sha256`);
    }
    assert.equal(MAIL_CHECKSUMS, `${LATEST}SHA256SUMS`);
});

test('no Intel Mac build is offered', () => {
    assert.deepEqual(MAIL_DOWNLOADS.filter((d) => d.system === 'mac').map((d) => d.id), ['mac-arm64.dmg']);
    assert.ok(MAIL_DOWNLOADS.every((d) => !/mac-x64|Intel/.test(`${d.id} ${d.label}`)));
});

test('the hero offers the build for the visitor\'s system', () => {
    const pick = (ua, platform) => pickDownload(ua, platform)?.id ?? null;
    assert.equal(pick('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15', 'MacIntel'), 'mac-arm64.dmg');
    assert.equal(pick('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Win32'), 'win-x64.exe');
    assert.equal(pick('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Linux x86_64'), 'linux-x86_64.AppImage');
    assert.equal(pick('Mozilla/5.0 (X11; Linux aarch64; rv:140.0) Gecko/20100101 Firefox/140.0', 'Linux aarch64'), 'linux-arm64.AppImage');
    assert.equal(pick('Mozilla/5.0 (X11; Linux x86_64) Chrome/140', 'Linux'), 'linux-x86_64.AppImage', 'userAgentData says only "Linux"');
    assert.equal(pick('Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/140 Mobile', 'Linux armv81'), null, 'a phone gets the list');
    assert.equal(pick('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iPhone'), null);
    assert.equal(pick('', ''), null);
});

test('without JavaScript the hero\'s Download leads to the full list', () => {
    const page = readFileSync(new URL('../src/pages/mail/index.astro', import.meta.url), 'utf8');
    assert.match(page, /<a class="button primary" href="#download" data-download>Download<\/a>/);
    assert.match(page, /<section class="download" id="download">/);
    assert.match(page, /<p class="picked" data-download-other hidden>/);
});
