import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkVideos, { findVideos, parseVideo, videoFiles } from '../src/plugins/remark-videos.mjs';
import { exportPost } from '../scripts/medium.mjs';

const ID = 'hY6ZFMIJdd4';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const post = (body, files = {}) => {
    const folder = join(mkdtempSync(join(tmpdir(), 'post-')), 'my-post');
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
    ['neither', 'caption: x', /either youtube or file/],
    ['both', `youtube: ${ID}\nfile: a.mp4\ncaption: x`, /either youtube or file/],
    ['no caption', `youtube: ${ID}`, /give a caption/],
    ['a whole URL', `youtube: https://youtu.be/${ID}\ncaption: x`, /isn't a YouTube id/],
    ['an unknown setting', `youtube: ${ID}\ncaption: x\nautoplay: yes`, /unknown setting "autoplay"/],
    ['a setting twice', `youtube: ${ID}\nyoutube: ${ID}\ncaption: x`, /given twice/],
    ['a file elsewhere', 'file: ../a.mp4\ncaption: x', /beside index.md/],
    ['a file that is no video', 'file: ./a.mov\ncaption: x', /mp4 or webm/],
    ['not a setting', 'hello', /expected "key: value"/]
]) test(`refuses ${name}`, () => assert.throws(() => parseVideo(source), message));

test('a missing still says how to get it', () => {
    assert.throws(() => videoFiles(parseVideo(`youtube: ${ID}\ncaption: x`), tmpdir()), /npm run posters/);
});

test('finds blocks, but not an example inside a longer fence', () => {
    const md = `${block(`youtube: ${ID}`, 'caption: one')}\n\n\`\`\`\`md\n${block('file: a.mp4', 'caption: example')}\n\`\`\`\`\n`;
    assert.deepEqual(findVideos(md).map((v) => v.caption), ['one']);
});

test('YouTube is a link with a still: nothing loads from YouTube, and the caption is escaped', async () => {
    const html = await render(post(block(`youtube: ${ID}`, 'caption: A "B" <C>'), { [`youtube-${ID}.jpg`]: 'x' }));
    assert.match(html, new RegExp(`href="https://www.youtube.com/watch\\?v=${ID}"`));
    assert.match(html, new RegExp(`src="/blog/my-post/youtube-${ID}.jpg"`));
    assert.doesNotMatch(html, /<iframe|src="https?:/);
    assert.match(html, /data-title="A &#x22;B&#x22; <C>"/);
    assert.match(html, /<figcaption>A "B" &#x3C;C><\/figcaption>/);
});

test('a clip is muted and can be paused', async () => {
    const html = await render(post(block('file: ./a.mp4', 'caption: x'), { 'a.mp4': 'x' }));
    assert.match(html, /<video class="clip" src="\/blog\/my-post\/a.mp4"[^>]* muted loop playsinline controls/);
});

test('a bad block fails the build, naming the post and its line in index.md', async () => {
    const folder = post(`Hello\n\n${block('caption: x')}`);
    await assert.rejects(render(folder), /index\.md: video at line 8: give either youtube or file/);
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
