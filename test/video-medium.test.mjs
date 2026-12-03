import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, truncateSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkVideos, { findVideos, parseVideo, videoFiles } from '../src/plugins/remark-videos.mjs';
import remarkCharts, { drawChart } from '../src/plugins/remark-charts.mjs';
import { exportPost } from '../scripts/medium.mjs';

const ID = 'hY6ZFMIJdd4';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
// Every folder a test makes goes when the tests end: /tmp may be memory, and a stream's segments add up.
const made = [];
const tempFolder = (prefix) => {
    const folder = mkdtempSync(join(tmpdir(), prefix));
    made.push(folder);
    return folder;
};
after(() => { for (const folder of made) rmSync(folder, { recursive: true, force: true }); });

const post = (body, files = {}) => {
    const folder = join(tempFolder('post-'), 'my-post');
    mkdirSync(folder);
    writeFileSync(join(folder, 'index.md'), `---\ntitle: "A & B"\nsummary: "Why"\n---\n\n${body}`);
    for (const [name, data] of Object.entries(files)) writeFileSync(join(folder, name), data);
    return folder;
};
const block = (...lines) => ['```video', ...lines, '```'].join('\n');
const render = async (folder) => (await (await createMarkdownProcessor({ remarkPlugins: [remarkVideos] })).render(readFileSync(join(folder, 'index.md'), 'utf8').split('---\n\n')[1], { fileURL: new URL(`file://${join(folder, 'index.md')}`) })).code;

test('a YouTube block has a still by default, and a caption may hold colons', () => {
    assert.deepEqual(parseVideo(`youtube: ${ID}\ncaption: Part 1: the start`), { youtube: ID, caption: 'Part 1: the start', poster: `youtube-${ID}.jpg` });
});

for (const [name, source, message] of [
    ['neither', 'caption: x', /one of youtube, file or stream/],
    ['both', `youtube: ${ID}\nfile: a.mp4\ncaption: x`, /one of youtube, file or stream/],
    ['no caption', `youtube: ${ID}`, /give a caption/],
    ['a whole URL', `youtube: https://youtu.be/${ID}\ncaption: x`, /isn't a YouTube id/],
    ['an unknown setting', `youtube: ${ID}\ncaption: x\nautoplay: yes`, /unknown setting "autoplay"/],
    ['a setting twice', `youtube: ${ID}\nyoutube: ${ID}\ncaption: x`, /given twice/],
    ['a file elsewhere', 'file: ../a.mp4\ncaption: x', /beside index.md/],
    ['a file that is no video', 'file: ./a.mov\ncaption: x', /mp4 or webm/],
    ['not a setting', 'hello', /expected "key: value"/],
    ['a stream and a file', 'stream: ./v/\nfile: a.mp4\nposter: a.jpg\ncaption: x', /one of youtube, file or stream/],
    ['a stream without a still', 'stream: ./v/\ncaption: x', /give a stream a poster/],
    ['a stream elsewhere', 'stream: ../v/\nposter: a.jpg\ncaption: x', /isn't a folder beside index.md/],
    ['the post folder itself as a stream', 'stream: /\nposter: a.jpg\ncaption: x', /isn't a folder beside index.md/],
    ['captions on a clip', 'file: a.mp4\ncaptions: a.vtt\ncaption: x', /captions go with a stream/],
    ['captions that are not vtt', 'stream: v\nposter: a.jpg\ncaptions: a.srt\ncaption: x', /captions file \(vtt\)/]
]) test(`refuses ${name}`, () => assert.throws(() => parseVideo(source), message));

const stream = (files) => {
    const folder = post(block('stream: ./film/', 'poster: ./still.png', 'captions: ./film.vtt', 'caption: A & B'), { 'still.png': PNG, 'film.vtt': 'WEBVTT\n' });
    for (const [name, data] of Object.entries(files)) {
        mkdirSync(dirname(join(folder, 'film', name)), { recursive: true });
        writeFileSync(join(folder, 'film', name), typeof data === 'number' ? '' : data);
        if (typeof data === 'number') truncateSync(join(folder, 'film', name), data);   // that many bytes, as a hole: no memory
    }
    return folder;
};

test('a stream publishes its still, captions, playlists and segments, and nothing else in its folder', () => {
    const folder = stream({ 'index.m3u8': '#EXTM3U', '720/index.m3u8': '#EXTM3U', '720/init.mp4': 'i', '720/000.m4s': 's', 'notes.txt': 'n', '720/x.ts': 't' });
    const video = parseVideo('stream: ./film/\nposter: ./still.png\ncaptions: ./film.vtt\ncaption: x');
    assert.deepEqual(videoFiles(video, folder), ['still.png', 'film.vtt', 'film/720/000.m4s', 'film/720/index.m3u8', 'film/720/init.mp4', 'film/index.m3u8']);
});

test('a stream without its playlist, or too big, is refused', () => {
    const video = parseVideo('stream: film\nposter: still.png\ncaption: x');
    assert.throws(() => videoFiles(video, stream({ '720/000.m4s': 's' })), /no film\/index.m3u8 beside index.md/);
    assert.throws(() => videoFiles(video, stream({ 'index.m3u8': '#EXTM3U', '720/000.m4s': 201 * 1048576 })), /201 MB of video, over 200 MB/);
});

test('a stream whose captions are missing is refused', () => {
    const video = parseVideo('stream: film\nposter: still.png\ncaptions: other.vtt\ncaption: x');
    assert.throws(() => videoFiles(video, stream({ 'index.m3u8': '#EXTM3U' })), /no other.vtt beside index.md/);
});

test('a stream draws a still that plays our own player, linking to its playlist', async () => {
    const html = await render(stream({ 'index.m3u8': '#EXTM3U' }));
    assert.match(html, /<a class="play" href="\/blog\/my-post\/film\/index.m3u8" data-stream="\/blog\/my-post\/film\/index.m3u8" data-poster="\/blog\/my-post\/still.png" data-captions="\/blog\/my-post\/film.vtt" data-title="A &#x26; B" aria-label="Play video: A &#x26; B"><img src="\/blog\/my-post\/still.png"/);
    assert.doesNotMatch(html, /youtube/);
});

test('a stream without captions draws no captions track', async () => {
    const folder = post(block('stream: ./film/', 'poster: ./still.png', 'caption: x'), { 'still.png': PNG });
    mkdirSync(join(folder, 'film'));
    writeFileSync(join(folder, 'film/index.m3u8'), '#EXTM3U');
    const html = await render(folder);
    assert.match(html, /data-stream="\/blog\/my-post\/film\/index.m3u8" data-poster="\/blog\/my-post\/still.png" data-title="x"/);
    assert.doesNotMatch(html, /data-captions/);
});

test('a missing still says how to get it', () => {
    assert.throws(() => videoFiles(parseVideo(`youtube: ${ID}\ncaption: x`), tmpdir()), /npm run posters/);
});

test('finds blocks, but not an example inside a longer fence', async () => {
    const md = `${block(`youtube: ${ID}`, 'caption: one')}\n\n\`\`\`\`md\n${block('file: a.mp4', 'caption: example')}\n\`\`\`\`\n`;
    assert.deepEqual((await findVideos(md)).map((v) => v.caption), ['one']);
});

test('YouTube is a link with a still: nothing loads from YouTube, and the caption is escaped', async () => {
    const html = await render(post(block(`youtube: ${ID}`, 'caption: A "B" <C>'), { [`youtube-${ID}.jpg`]: 'x' }));
    assert.match(html, new RegExp(`href="https://www.youtube.com/watch\\?v=${ID}"`));
    assert.match(html, new RegExp(`src="/blog/my-post/youtube-${ID}.jpg"`));
    assert.doesNotMatch(html, /<iframe|src="https?:/);
    assert.match(html, new RegExp(`<a class="play" [^>]*data-youtube="${ID}" .*?aria-label="Play video: A `));
    assert.match(html, /data-title="A &#x22;B&#x22; <C>"/);
    assert.match(html, /<figcaption>A "B" &#x3C;C><\/figcaption>/);
});

test('a clip is muted and can be paused', async () => {
    const html = await render(post(block('file: ./a.mp4', 'caption: x'), { 'a.mp4': 'x' }));
    assert.match(html, /<video class="clip" src="\/blog\/my-post\/a.mp4" aria-label="x" muted loop playsinline controls preload="metadata"/);
    const poster = await render(post(block('file: ./a.mp4', 'poster: p.png', 'caption: x'), { 'a.mp4': 'x', 'p.png': PNG }));
    assert.match(poster, /poster="\/blog\/my-post\/p.png" [^>]*preload="none"/);
});

test('a bad block fails the build, naming the post and its line in index.md', async () => {
    const folder = post(`Hello\n\n${block('caption: x')}`);
    await assert.rejects(render(folder), /index\.md: video at line 8: give one of youtube, file or stream/);
});

test('the Medium copy: YouTube as a bare link, charts and pictures inside the page, links absolute', async () => {
    const chart = '```chart\n{ "caption": "C", "data": { "values": [{ "a": "x", "b": 1 }] }, "mark": "bar", "encoding": { "x": { "field": "a" }, "y": { "field": "b", "type": "quantitative" } } }\n```';
    const folder = post(`See [this](/blog/) and [that](#part).\n\n![](./p.png)\n\n${block(`youtube: ${ID}`, 'caption: V')}\n\n${chart}\n\n${block('file: a.mp4', 'caption: K')}\n\n\`\`\`ts\nconst a = 1 < 2;\n\`\`\`\n`, { 'p.png': PNG, 'a.mp4': 'x' });
    const out = join(folder, 'out');
    const { todo } = await exportPost(folder, out);
    const html = readFileSync(join(out, 'post.html'), 'utf8');
    assert.match(html, /<h1>A &amp; B<\/h1>/);
    assert.match(html, new RegExp(`<p>https://www.youtube.com/watch\\?v=${ID}</p>`));
    assert.equal(html.match(/src="data:image\/png;base64,/g).length, 2);
    assert.doesNotMatch(html, /<svg|<video|src="\.|href="[/#]/);
    assert.match(html, /href="https:\/\/liberation-data.com\/blog\/my-post\/#part"/);
    assert.match(html, /const a = 1 (&lt;|&#x3C;) 2;/);
    assert.match(html, /Originally published at <a href="https:\/\/liberation-data.com\/blog\/my-post\/">/);
    assert.deepEqual(readdirSync(out).map((f) => f.replace(/^\d+-/, '')).sort(), ['a.mp4', 'chart.png', 'p.png', 'post.html']);
    assert.ok(['V', 'K', 'p.png', 'Canonical'].every((w) => todo.some((t) => t.includes(w))), todo.join('\n'));
});

test('the Medium copy refuses a picture outside the post', async () => {
    const folder = post('![x](../secret.png)');
    writeFileSync(join(folder, '../secret.png'), PNG);
    await assert.rejects(exportPost(folder, join(folder, 'out')), /no \.\.\/secret.png beside index.md/);
    assert.ok(!existsSync(join(folder, 'out', 'post.html')));
});

const V = block(`youtube: ${ID}`, 'caption: x');
for (const [name, md, count] of [
    ['CRLF', V.replaceAll('\n', '\r\n'), 1],
    ['tildes, with an info string', V.replaceAll('```', '~~~').replace('video', 'video extra'), 1],
    ['a blockquote', V.replace(/^/gm, '> '), 1],
    ['a list', `10. a\n\n${V.replace(/^/gm, '    ')}`, 1],
    ['no closing fence', V.slice(0, -4), 1],
    ['an indented code block', V.replace(/^/gm, '    '), 0],
    ['an HTML comment', `<!--\n${V}\n-->`, 0]
]) test(`finds what the page draws: ${name}`, async () => assert.equal((await findVideos(md)).length, count));

test("a file's extension may be in capitals", () => {
    assert.equal(parseVideo('file: ./A.MP4\nposter: A.JPG\ncaption: x').file, 'A.MP4');
});

test("a poster of your own is used, and a missing one isn't blamed on npm run posters", () => {
    const video = parseVideo(`youtube: ${ID}\nposter: ./mine.png\ncaption: x`);
    assert.equal(video.poster, 'mine.png');
    assert.throws(() => videoFiles(video, tmpdir()), /no mine.png beside index.md$/);
});

const bars = (caption) => `\`\`\`chart\n${JSON.stringify({ caption, data: { values: [{ a: 1, b: 2 }] }, mark: 'bar', encoding: { x: { field: 'a' } } })}\n\`\`\``;
test("a chart's caption may hold $'", async () => {
    const { code } = await (await createMarkdownProcessor({ remarkPlugins: [remarkCharts] })).render(bars("Cost ($'000)"));
    assert.equal(code.match(/<\/svg>/g).length, 1);
    assert.match(code, /aria-label="Cost \(\$&#x27;000\)" xmlns/);
});

test('posters saves the still a block needs, and nothing under the name of a picture of your own', () => {
    const cwd = tempFolder('posters-');
    const folder = join(cwd, 'src/content/blog/my-post');
    mkdirSync(folder, { recursive: true });
    const run = (md) => {
        writeFileSync(join(folder, 'index.md'), `---\ntitle: x\n---\n\n${md}`);
        const stub = "globalThis.fetch = async (url) => ({ ok: url.includes('/sddefault'), arrayBuffer: async () => new TextEncoder().encode('still') })";
        return spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(stub)}`, join(import.meta.dirname, '../scripts/posters.mjs')], { cwd, encoding: 'utf8' });
    };
    const own = run(block(`youtube: ${ID}`, 'poster: mine.png', 'caption: x'));
    assert.equal(own.status, 1);
    assert.match(own.stderr, /no mine.png/);
    assert.deepEqual(readdirSync(folder), ['index.md']);
    assert.equal(run(V).status, 0);
    assert.equal(readFileSync(join(folder, `youtube-${ID}.jpg`), 'utf8'), 'still');
    writeFileSync(join(folder, `youtube-${ID}.jpg`), 'mine');
    assert.equal(run(V).status, 0);
    assert.equal(readFileSync(join(folder, `youtube-${ID}.jpg`), 'utf8'), 'mine');
    assert.equal(run('```video\nhello\n```').status, 1);
});

const medium = async (body, files, matter) => {
    const folder = post(body, files);
    if (matter) writeFileSync(join(folder, 'index.md'), `---\n${matter}\n---\n\n${body}`);
    const out = join(dirname(folder), 'out');
    const { todo } = await exportPost(folder, out);
    return { html: readFileSync(join(out, 'post.html'), 'utf8'), files: readdirSync(out).sort(), todo: todo.join('\n') };
};

test('the Medium copy: references, footnotes and raw HTML have absolute links and pictures inside the page', async () => {
    const { html } = await medium('[a][r] ![p][i] [b](../other/) [c](/x?a=1&b=2) [d](mailto:a@b.c) [![e](./p.png)](//h.com/) n[^1]\n\n<a href="/raw/">r</a> <img src=\'./p.png\' alt="f">\n\n<!-- <img src="./gone.png"> -->\n\n[r]: /blog/\n[i]: ./p.png\n[^1]: note', { 'p.png': PNG });
    const links = [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    const at = 'https://liberation-data.com';
    assert.deepEqual(links, [`${at}/blog/`, `${at}/blog/other/`, `${at}/x?a=1&#x26;b=2`, 'mailto:a@b.c', 'https://h.com/', `${at}/blog/my-post/#user-content-fn-1`, `${at}/raw/`, `${at}/blog/my-post/#user-content-fnref-1`, `${at}/blog/my-post/`]);
    assert.equal(html.match(/<img src="data:image\/png;base64,/g).length, 3);
    assert.doesNotMatch(html, /__ASTRO_IMAGE_/);
});

test('the Medium copy: what Medium would lose is listed', async () => {
    const { todo } = await medium('|a|\n|-|\n|1|\n\n<iframe src="https://example.com"></iframe>');
    assert.match(todo, /Table: /);
    assert.match(todo, /may drop: <iframe/);
});

test('the Medium copy: SVG and WebP become PNG, and a GIF and a remote picture are left alone', async () => {
    const { html, files } = await medium('![s](./s.svg) ![w](./w.webp) ![g](./g.gif) ![r](https://example.com/r.png)', {
        's.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4"/></svg>',
        'w.webp': await sharp(PNG).webp().toBuffer(),
        'g.gif': 'GIF'
    });
    assert.deepEqual(files, ['01-s.png', '02-w.png', '03-g.gif', 'post.html']);
    assert.equal(html.match(/data:image\/png/g).length, 2);
    assert.match(html, /data:image\/gif;base64,R0lG" alt="g"/);
    assert.match(html, /src="https:\/\/example.com\/r.png"/);
});

test('the Medium copy numbers files in the order of the post', async () => {
    const { files } = await medium(`${bars('one')}\n\n![p](./p.png)\n\n${block('file: a.mp4', 'caption: x')}\n\n${bars('two')}`, { 'p.png': PNG, 'a.mp4': 'x' });
    assert.deepEqual(files, ['01-chart.png', '02-p.png', '03-a.mp4', '04-chart.png', 'post.html']);
});

test('the Medium copy of a CRLF draft that first appeared elsewhere, with no summary', async () => {
    const { html, todo } = await medium(`Hi\r\n\r\n${V.replaceAll('\n', '\r\n')}`, {}, 'title: T\r\ndraft: true\r\ncanonical: https://example.com/x');
    assert.match(html, new RegExp(`<p>https://www.youtube.com/watch\\?v=${ID}</p>`));
    assert.doesNotMatch(html, /<h2>/);
    assert.match(html, /Originally published at <a href="https:\/\/example.com\/x">example.com<\/a>/);
    assert.match(todo, /^The post is a draft/);
    assert.match(todo, /set it to https:\/\/example.com\/x$/);
});

for (const [name, tag, expected] of [
    ['the name also in alt', '<img alt="p.png" src="p.png">', '<img alt="p.png" src="DATA">'],
    ['src= inside alt', '<img alt="x src=\'./q.png\'" src="./p.png">', '<img alt="x src=\'./q.png\'" src="DATA">'],
    ['> inside alt', '<img alt="a > b" src="./p.png">', '<img alt="a > b" src="DATA">'],
    ['no quotes', '<div><img src=./p.png alt=x></div>', '<div><img src="DATA" alt="x"></div>'],
    ['after a comment', '<!-- n --> <img src="./p.png">', ' <img src="DATA">'],
    ['in a comment', '<div><!-- <img src="./gone.png"> <iframe> --></div>', '<div></div>'],
    ['in an attribute', '<div title="<!-- <img src=\'./p.png\'>">a</div>', '<div title="<!-- <img src=\'./p.png\'>">a</div>'],
    ['elsewhere', '<img src="https://example.com/a.png">', '<img src="https://example.com/a.png">']
]) test(`the Medium copy of an HTML picture: ${name}`, async () => {
    const { html } = await medium(tag, { 'p.png': PNG });
    assert.equal(html.match(/<\/h2>\n([^]*)\n<p><em>/)[1].replace(/data:[^"]*/, 'DATA').replaceAll('&#x27;', "'").trim(), expected.trim());
});

test('the Medium copy lists an HTML picture with an empty description, and an HTML table', async () => {
    const { todo } = await medium('<img alt="" src="./p.png">\n\n<table><tr><td>1</td></tr></table>', { 'p.png': PNG });
    assert.match(todo, /Picture p.png has no description/);
    assert.match(todo, /may drop: <table>/);
});

test('the Medium copy escapes words, keeps captions, and leaves links in attributes and code alone', async () => {
    const { html } = await medium(`${bars('1 < 2')}\n\n${block('file: a.mp4', 'caption: 3 < 4')}\n\n<a title="> href=" href="/x">a</a> \`<a href="/y">\``, { 'a.mp4': 'x' }, 'title: "</title> & T"\nsummary: "a < b"');
    assert.match(html, /<title>&lt;\/title&gt; &amp; T<\/title>/);
    assert.match(html, /<h2>a &lt; b<\/h2>/);
    assert.match(html, /<figcaption>1 &#x3C; 2<\/figcaption>/);
    assert.match(html, /\[Clip: 3 &#x3C; 4\]/);
    assert.match(html, /<a title="> href=" href="https:\/\/liberation-data.com\/x">/);
    assert.match(html, /<code>&#x3C;a href="\/y">/);
});

test('the Medium copy: an encoded name, the first of two references, and a chart with no transparency', async () => {
    const folder = post(`![a](./a%20b.png) ![r]\n\n${bars('c')}\n\n[r]: ./p.png\n[r]: ./gone.png`, { 'a b.png': PNG, 'p.png': PNG });
    await exportPost(folder, join(folder, 'out'));
    assert.deepEqual(readdirSync(join(folder, 'out')).sort(), ['01-a b.png', '02-p.png', '03-chart.png', 'post.html']);
    assert.equal((await sharp(join(folder, 'out/03-chart.png')).stats()).isOpaque, true);
});

test('the Medium copy marks a stream and says what to put there', async () => {
    const { html, todo } = await medium(block('stream: ./film/', 'poster: ./still.png', 'caption: 3 < 4'), { 'still.png': PNG });
    assert.match(html, /\[Video: 3 &#x3C; 4\]/);
    assert.match(todo, /Video "3 < 4": Medium can't play our stream/);
});

test('the Medium copy refuses a picture in a folder whose name starts the same', async () => {
    const folder = post('![x](../my-post-2/p.png)');
    mkdirSync(`${folder}-2`);
    writeFileSync(`${folder}-2/p.png`, PNG);
    await assert.rejects(exportPost(folder, join(folder, 'out')), /beside index.md/);
});

test("a chart reads data from its post's folder only, and a missing file fails it", async () => {
    const folder = post('', { 'in.csv': 'a\n1' });
    const draw = (url) => drawChart(JSON.stringify({ data: { url }, mark: 'point', encoding: { x: { field: 'a', type: 'quantitative' } } }), folder);
    writeFileSync(join(folder, '../out.csv'), 'a\n1');
    await draw('./in.csv');
    await assert.rejects(draw('../out.csv'), /isn't in the post's folder/);
    await assert.rejects(draw(join(folder, '../out.csv')), /isn't in the post's folder/);
    mkdirSync(`${folder}-2`);
    writeFileSync(`${folder}-2/out.csv`, 'a\n1');
    await assert.rejects(draw('../my-post-2/out.csv'), /isn't in the post's folder/);
    await assert.rejects(draw('gone.csv'), /ENOENT/);
});
