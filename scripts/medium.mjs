// Makes a copy of a post to paste into Medium: npm run medium -- <slug>
// Writes medium/<slug>/post.html: open it in a browser, select all, copy, and paste into a new story. Medium can't show
// the site's charts or clips, so charts become pictures, and each YouTube video becomes its link on a line of its own.
// Pictures are numbered in the same folder too, for any the paste leaves out. Prints what is left to do by hand.
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMarkdownProcessor, parseFrontmatter } from '@astrojs/markdown-remark';
import sharp from 'sharp';
import { visit } from 'unist-util-visit';
import { blocks, escape } from '../src/plugins/blocks.mjs';
import { drawChart } from '../src/plugins/remark-charts.mjs';
import { parseVideo } from '../src/plugins/remark-videos.mjs';

const SITE = 'https://liberation-data.com';
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif' }; // the rest become PNG
const LOCAL = /^(?![a-z][a-z\d+.-]*:|\/\/)./i; // an address within the post or the site
const IN_TAG = `(?:[^>"']|"[^"]*"|'[^']*')*`;
const MARKUP = new RegExp(`(<!--.*?(?:-->|$)|<[a-z]${IN_TAG}>)`, 'is'); // a comment or a tag, whole
const IMG_SRC = new RegExp(`^(<img\\b${IN_TAG}?\\ssrc\\s*=\\s*)("[^"]*"|'[^']*'|[^\\s"'>]+)`, 'i');

export async function exportPost(folder, out) {
    const { frontmatter, content } = parseFrontmatter(readFileSync(join(folder, 'index.md'), 'utf8'));
    const todo = [];
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    let n = 0;
    // Pictures, charts and clips are numbered in the order they come in the post, whichever is drawn first.
    const number = (name) => `${String(++n).padStart(2, '0')}-${name}`;
    const save = (file, data) => writeFileSync(join(out, file), data);
    const inline = (data, type) => `data:${type};base64,${data.toString('base64')}`;

    const charts = blocks('chart', async (source, _, node) => {
        const { svg, label, caption } = await drawChart(source, folder);
        const png = await sharp(Buffer.from(svg), { density: 192 }).flatten({ background: '#ffffff' }).png().toBuffer();
        save(node.file, png);
        return `<figure><img src="${inline(png, 'image/png')}" alt="${escape(label)}">${caption ? `<figcaption>${escape(caption)}</figcaption>` : ''}</figure>`;
    });
    const videos = blocks('video', (source, _, node) => {
        const video = parseVideo(source);
        if (video.youtube) {
            const url = `https://www.youtube.com/watch?v=${video.youtube}`;
            todo.push(`Video "${video.caption}": if Medium shows only the link ${url}, put the cursor at its end and press Enter.`);
            return `<p>${url}</p>`;
        }
        if (video.stream) {
            todo.push(`Video "${video.caption}": Medium can't play our stream. Link to the post on liberation-data.com, or a YouTube copy, where the post says [Video].`);
            return `<p>[Video: ${escape(video.caption)}]</p>`;
        }
        const file = node.prefix + video.file;
        copyFileSync(join(folder, video.file), join(out, file));
        todo.push(`Clip "${video.caption}": Medium can't play ${file}. Put a GIF of it, or a YouTube link, where the post says [Clip].`);
        return `<p>[Clip: ${escape(video.caption)}]</p>`;
    });
    // The post's own pictures, inside the page. Runs first, so it also numbers the charts and clips.
    const pictures = () => async (tree) => {
        const jobs = [], targets = new Map();
        const picture = (src, alt) => {
            const path = resolve(folder, decodeURI(src));
            if (!path.startsWith(resolve(folder) + sep) || !existsSync(path)) throw new Error(`no ${src} beside index.md`);
            if (!alt) todo.push(`Picture ${basename(path)} has no description: add one on Medium (Alt text).`);
            const type = TYPES[extname(path).toLowerCase()];
            const file = number(type ? basename(path) : `${basename(path, extname(path))}.png`);
            return async () => {
                const data = type ? readFileSync(path) : await sharp(path, { density: 192 }).png().toBuffer();
                save(file, data);
                return inline(data, type ?? 'image/png');
            };
        };
        visit(tree, 'definition', (node) => { if (!targets.has(node.identifier)) targets.set(node.identifier, node.url); });
        visit(tree, (node) => {
            if (node.type === 'code' && node.lang === 'chart') node.file = number('chart.png');
            else if (node.type === 'code' && node.lang === 'video' && /^\s*file:/m.test(node.value)) node.prefix = number('');
            else if (node.type === 'image' || node.type === 'imageReference') {
                const src = node.url ?? targets.get(node.identifier);
                if (!LOCAL.test(src)) return;
                const data = picture(src, node.alt);
                jobs.push(async () => { node.type = 'html'; node.value = `<img src="${await data()}" alt="${escape(node.alt ?? '')}">`; });
            } else if (node.type === 'html') {
                const parts = node.value.split(MARKUP).map((part) => (part.startsWith('<!--') ? '' : part));
                node.value = parts.join('');
                if (/<(iframe|video|audio|object|embed|svg|table)\b/i.test(node.value)) todo.push(`HTML that Medium may drop: ${node.value.slice(0, 80)}`);
                for (const [i, tag] of parts.entries()) {
                    const [, start, value] = tag.match(IMG_SRC) ?? [];
                    const src = value?.replace(/^["']|["']$/g, '');
                    if (!src || !LOCAL.test(src)) continue;
                    const data = picture(src, /\salt\s*=\s*(?:(["'])(?!\1)|[^\s"'>])/i.test(tag));
                    jobs.push(async () => { parts[i] = `${start}"${await data()}"${tag.slice(start.length + value.length)}`; node.value = parts.join(''); });
                }
            } else if (node.type === 'table') todo.push('Table: Medium has none. Put a picture of it, or a list, in its place.');
        });
        for (const job of jobs) await job();
    };

    const processor = await createMarkdownProcessor({ syntaxHighlight: false, remarkPlugins: [pictures, charts, videos] });
    const { code: drawn } = await processor.render(content, { fileURL: new URL(`file://${resolve(folder, 'index.md')}`) });
    const url = `${SITE}/blog/${basename(folder)}/`;
    const home = frontmatter.canonical ?? url;
    // Links within the site, made absolute in the finished HTML, which also has the footnotes' links and the post's own HTML.
    const code = drawn.replace(/(<a\b(?:[^>"]|"[^"]*")*?\shref=")([^"]*)/g, (all, start, to) => (LOCAL.test(to) || to.startsWith('//') ? start + new URL(to, url).href : all));
    writeFileSync(join(out, 'post.html'), `<!doctype html><meta charset="utf-8"><title>${escape(frontmatter.title)}</title>
<style>body { max-width: 680px; margin: 40px auto; font: 18px/1.6 Georgia, serif } img { max-width: 100% } pre { background: #f2f2f2; padding: 16px; overflow-x: auto }</style>
<h1>${escape(frontmatter.title)}</h1>
${frontmatter.summary ? `<h2>${escape(frontmatter.summary)}</h2>\n` : ''}${code}
<p><em>Originally published at <a href="${escape(home)}">${new URL(home).hostname}</a>.</em></p>
`);
    if (frontmatter.draft) todo.unshift(`The post is a draft: publish it at ${url} first, so its links work.`);
    todo.push(`Canonical link: in the story's settings, Advanced settings, set it to ${home}`);
    return { pictures: n, todo };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const slug = process.argv[2];
    const folder = join(dirname(fileURLToPath(import.meta.url)), '../src/content/blog', slug ?? '');
    if (!slug || !/^[a-z0-9-]+$/.test(slug) || !existsSync(join(folder, 'index.md'))) {
        console.error('usage: npm run medium -- <slug>   (a folder in src/content/blog)');
        process.exit(1);
    }
    const { todo } = await exportPost(folder, join('medium', slug));
    console.log(`medium/${slug}/post.html: open it in a browser, select all, copy, and paste into a new story.\n\nThen, on Medium:`);
    for (const item of todo) console.log(`- ${item}`);
}
