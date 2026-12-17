import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fingerprint } from '../shared/elements-footer/check.mjs';

// shared/elements-footer/: the data, the HTML partial and the Astro component say the same, and the two checks a site
// vendors (check.mjs and check.sh) agree on what a strip says and on what differs.
const dir = new URL('../shared/elements-footer/', import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), 'utf8');
const partial = read('elements-footer.html');
const data = JSON.parse(read('elements.json'));
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');

test("the partial is elements.json's sentence, links and elements", () => {
    assert.deepEqual(fingerprint(partial), [
        `line: ${escape(data.line.text)}`,
        ...data.line.links.map((link) => `link: <a href="${link.url}">${link.text}</a>`),
        ...data.line.links.map((link) => `href="${link.url}"`),
        ...data.elements.flatMap((element) => [
            `href="${element.url}"`,
            'viewBox="0 0 24 24"',
            ...element.paths.map((path) => `d="${path}"`),
            `<b>${element.element}</b>`,
            `<small>${element.name}</small>`
        ])
    ]);
    for (const link of data.line.links) assert.ok(partial.includes(`<a href="${link.url}">${link.text}</a>`), link.text);
    for (const element of data.elements) assert.ok(partial.includes(`<li class="elements-${element.id}">`), element.id);
});

test('the Astro component says what the partial says', () => {
    assert.deepEqual(fingerprint(read('ElementsFooter.astro')), fingerprint(partial));
});

test('the default colours in elements-footer.css are elements.json\'s', () => {
    const css = read('elements-footer.css');
    for (const element of data.elements) assert.ok(css.includes(`--elements-${element.id}, ${element.colour})`), element.id);
});

test("the strip's layout outranks the site's own footer .wrap, whichever stylesheet comes last", () => {
    // A site's footer .wrap sets its own gap and alignment; a bundler may put that rule after this one.
    assert.match(read('elements-footer.css'), /^footer \.wrap\.elements \{[^}]*gap: 20px 40px;[^}]*align-items: center;/m);
});

test('every link in the strip, in the sentence or on an element, shows a focus ring in --elements-hover', () => {
    assert.match(read('elements-footer.css'), /^footer \.elements a:focus-visible \{[^}]*outline: 2px solid var\(--elements-hover, #fff\);/m);
});

const scratch = mkdtempSync(join(tmpdir(), 'elements-footer-'));
after(() => rmSync(scratch, { recursive: true }));
// A local server stands in for raw.githubusercontent.com: the strip at /ok.html, a page with no strip at /none.html.
// It runs in its own process, as the checks run synchronously and would starve a server in this one.
let origin;
let server;
before(async () => {
    const code = `require('node:http').createServer((req, res) => {
        res.statusCode = ['/ok.html', '/none.html'].includes(req.url) ? 200 : 404;
        res.end(req.url === '/ok.html' ? ${JSON.stringify(partial)} : '<p>No strip.</p>');
    }).listen(0, '127.0.0.1', function () { console.log(this.address().port); });`;
    server = spawn('node', ['-e', code], { stdio: ['ignore', 'pipe', 'inherit'] });
    const port = await new Promise((resolve) => server.stdout.once('data', (data) => resolve(String(data).trim())));
    origin = `http://127.0.0.1:${port}`;
});
after(() => server.kill());
const source = new URL('elements-footer.html', dir).pathname;
const run = (check, file, from = source) => {
    const [cmd, args] = check === 'mjs' ? ['node', [new URL('check.mjs', dir).pathname]] : ['bash', [new URL('check.sh', dir).pathname]];
    try {
        execFileSync(cmd, [...args, file, from], { stdio: 'pipe' });
        return 0;
    } catch (error) {
        return error.status;
    }
};
const page = (name, strip) => {
    const file = join(scratch, name);
    writeFileSync(file, `<!doctype html>\n<style>footer { --elements-air: #fff; }</style>\n<footer>\n${strip}</footer>\n`);
    return file;
};

for (const check of ['mjs', 'sh']) {
    test(`check.${check}: a copy with its own lit element passes; a changed sentence, link, mark or name fails`, () => {
        assert.equal(run(check, page('lit.html', partial.replace('<li class="elements-air"><a href="https://liberation-data.com/desk/"', '<li class="elements-air here"><a href="https://liberation-data.com/desk/" aria-current="page"'))), 0);
        assert.equal(run(check, new URL('ElementsFooter.astro', dir).pathname), 0);
        assert.equal(run(check, page('line.html', partial.replace('proud to present', 'proud to provide'))), 1);
        assert.equal(run(check, page('link.html', partial.replace('https://drivine.org', 'https://drivine.org/'))), 1);
        assert.equal(run(check, page('words.html', partial.replace('of <a href="https://worlds.embabel.com">Embabel Worlds</a>', '<a href="https://worlds.embabel.com">of Embabel</a> Worlds'))), 1);
        assert.equal(run(check, page('unlinked.html', partial.replace('<a href="https://worlds.embabel.com">Embabel Worlds</a>', 'Embabel Worlds'))), 1);
        assert.equal(run(check, page('mark.html', partial.replace('m7.2 12 1.8 1.4 1.4-1.2', 'm7.2 12 1.8 1.4'))), 1);
        assert.equal(run(check, page('name.html', partial.replace('<small>Fornax4j</small>', '<small>Fornax</small>'))), 1);
        assert.equal(run(check, page('none.html', '<p>No strip.</p>\n')), 2);
    });

    test(`check.${check}: a strip on one line with the page's own links around it passes (a minified page)`, () => {
        assert.equal(run(check, page('minified.html', `<a href="/before">Before</a>${partial.replace(/\n/g, '')}<a href="/after">After</a>\n`)), 0);
    });

    test(`check.${check}: no file, no source, or no arguments exits 2, not 1 (the strip differs)`, () => {
        assert.equal(run(check, join(scratch, 'missing.html')), 2);
        assert.equal(run(check, page('ok.html', partial), join(scratch, 'missing-source.html')), 2);
        const [cmd, script] = check === 'mjs' ? ['node', 'check.mjs'] : ['bash', 'check.sh'];
        assert.equal(spawnSync(cmd, [new URL(script, dir).pathname]).status, 2);
    });
}

for (const check of ['mjs', 'sh']) {
    test(`check.${check}: a source at a URL is fetched; a source with no strip exits 2`, () => {
        assert.equal(run(check, page('url.html', partial), `${origin}/ok.html`), 0);
        assert.equal(run(check, page('url-differs.html', partial.replace('proud to present', 'proud to provide')), `${origin}/ok.html`), 1);
        assert.equal(run(check, page('url-none.html', partial), `${origin}/none.html`), 2);
    });
}

// check.mjs retries a failed fetch (15 s in all), so only check.sh's failed curl is driven here.
test('check.sh: a source that answers 404 exits 2, not 1', () => {
    assert.equal(run('sh', page('url-404.html', partial), `${origin}/missing.html`), 2);
});


// --ci, as the sites' workflows run it: a copy that differs fails a pull request only; anywhere else, and whenever the
// check can't run, it warns and passes, so a change to the source or an outage never stops a deploy.
const ciArgs = (check, event, ...args) => {
    const [cmd, script] = check === 'mjs' ? ['node', 'check.mjs'] : ['bash', 'check.sh'];
    const env = { ...process.env, GITHUB_EVENT_NAME: event };
    if (event === undefined) delete env.GITHUB_EVENT_NAME;
    const result = spawnSync(cmd, [new URL(script, dir).pathname, ...args], { env, encoding: 'utf8' });
    return { status: result.status, warning: result.stdout.match(/^::warning::.*$/m)?.[0] };
};
const ci = (check, event, file, from = source) => ciArgs(check, event, '--ci', file, from);
const differs = '::warning::Elements footer differs from the shared source at liberation-data.github.io master; re-copy it';
const cannot = "::warning::Elements footer couldn't be checked against the shared source at liberation-data.github.io master";

for (const check of ['mjs', 'sh']) {
    test(`check.${check} --ci: a copy that differs fails a pull request, and only warns on a push, a schedule or by hand`, () => {
        const changed = page('ci-differs.html', partial.replace('proud to present', 'proud to provide'));
        assert.deepEqual(ci(check, 'pull_request', changed), { status: 1, warning: undefined });
        for (const event of ['push', 'schedule', 'workflow_dispatch', undefined]) {
            assert.deepEqual(ci(check, event, changed), { status: 0, warning: differs }, String(event));
        }
    });

    test(`check.${check} --ci: a copy that matches passes without a warning`, () => {
        for (const event of ['pull_request', 'push']) assert.deepEqual(ci(check, event, page('ci-ok.html', partial)), { status: 0, warning: undefined });
    });

    test(`check.${check} --ci: when it can't check (no strip, no file, a 404), it warns and passes, on a pull request too`, () => {
        for (const event of ['pull_request', 'push']) {
            assert.deepEqual(ci(check, event, page('ci-none.html', '<p>No strip.</p>\n')), { status: 0, warning: cannot });
            assert.deepEqual(ci(check, event, join(scratch, 'ci-missing.html')), { status: 0, warning: cannot });
        }
        assert.deepEqual(ci(check, 'pull_request', page('ci-url-none.html', partial), `${origin}/none.html`), { status: 0, warning: cannot });
    });

    test(`check.${check} --ci: the flag may come after the file or the source, and with no file it warns and passes`, () => {
        const status = (...args) => ciArgs(check, 'pull_request', ...args);
        const none = page('ci-late-none.html', '<p>No strip.</p>\n');
        assert.deepEqual(status(none, '--ci', source), { status: 0, warning: cannot });
        assert.deepEqual(status(none, source, '--ci'), { status: 0, warning: cannot });
        const changed = page('ci-late-differs.html', partial.replace('proud to present', 'proud to provide'));
        assert.deepEqual(status(changed, source, '--ci'), { status: 1, warning: undefined });
        assert.deepEqual(status(page('ci-late-ok.html', partial), source, '--ci'), { status: 0, warning: undefined });
        assert.deepEqual(status('--ci'), { status: 0, warning: cannot });
    });
}

// check.mjs retries a failed fetch for 15 s, so only check.sh's 404 under --ci is driven here.
test('check.sh --ci: a source that answers 404 warns and passes on a pull request', () => {
    assert.deepEqual(ci('sh', 'pull_request', page('ci-url-404.html', partial), `${origin}/missing.html`), { status: 0, warning: cannot });
});
