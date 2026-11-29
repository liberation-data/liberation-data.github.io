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
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

export async function exportPost(folder, out) {
    const { frontmatter, content } = parseFrontmatter(readFileSync(join(folder, 'index.md'), 'utf8'));
    const todo = [];
    rmSync(out, { recursive: true, force: true });
    mkdirSync(out, { recursive: true });
    let n = 0;
    const keep = (name, data) => { const file = `${String(++n).padStart(2, '0')}-${name}`; writeFileSync(join(out, file), data); return file; };
    const inline = (data, type) => `data:${type};base64,${data.toString('base64')}`;

    const charts = blocks('chart', async (source) => {
        const { svg, label, caption } = await drawChart(source, folder);
        const png = await sharp(Buffer.from(svg), { density: 192 }).flatten({ background: '#ffffff' }).png().toBuffer();
        keep('chart.png', png);
        return `<figure><img src="${inline(png, 'image/png')}" alt="${escape(label)}">${caption ? `<figcaption>${escape(caption)}</figcaption>` : ''}</figure>`;
    });
    const videos = blocks('video', (source) => {
        const video = parseVideo(source);
        if (video.youtube) {
            const url = `https://www.youtube.com/watch?v=${video.youtube}`;
            todo.push(`Video "${video.caption}": if Medium shows only the link ${url}, put the cursor at its end and press Enter.`);
            return `<p>${url}</p>`;
        }
        const file = `${String(++n).padStart(2, '0')}-${video.file}`;
        copyFileSync(join(folder, video.file), join(out, file));
        todo.push(`Clip "${video.caption}": Medium can't play ${file}. Put a GIF of it, or a YouTube link, where the post says [Clip].`);
        return `<p>[Clip: ${escape(video.caption)}]</p>`;
    });
    // The post's own pictures, inside the page; and its links within the site, made absolute.
    const links = () => (tree) => visit(tree, (node) => {
        if (node.type === 'link' && /^\/(?!\/)/.test(node.url)) node.url = SITE + node.url;
        else if (node.type === 'link' && /^#/.test(node.url)) node.url = `${SITE}/blog/${basename(folder)}/${node.url}`;
        else if (node.type === 'image' && !/^[a-z]+:/i.test(node.url)) {
            const path = resolve(folder, decodeURI(node.url));
            if (!path.startsWith(resolve(folder) + sep) || !existsSync(path)) throw new Error(`no ${node.url} beside index.md`);
            const data = readFileSync(path), type = TYPES[extname(path).toLowerCase()];
            if (!type) throw new Error(`Medium can't take ${node.url}`);
            keep(basename(path), data);
            node.type = 'html';
            node.value = `<img src="${inline(data, type)}" alt="${escape(node.alt ?? '')}">`;
            if (!node.alt) todo.push(`Picture ${basename(path)} has no description: add one on Medium (Alt text).`);
        }
    });

    const processor = await createMarkdownProcessor({ syntaxHighlight: false, remarkPlugins: [links, charts, videos] });
    const { code } = await processor.render(content, { fileURL: new URL(`file://${resolve(folder, 'index.md')}`) });
    const url = `${SITE}/blog/${basename(folder)}/`;
    writeFileSync(join(out, 'post.html'), `<!doctype html><meta charset="utf-8"><title>${escape(frontmatter.title)}</title>
<style>body { max-width: 680px; margin: 40px auto; font: 18px/1.6 Georgia, serif } img { max-width: 100% } pre { background: #f2f2f2; padding: 16px; overflow-x: auto }</style>
<h1>${escape(frontmatter.title)}</h1>
${frontmatter.summary ? `<h2>${escape(frontmatter.summary)}</h2>\n` : ''}${code}
<p><em>Originally published at <a href="${url}">liberation-data.com</a>.</em></p>
`);
    todo.push(`Canonical link: in the story's settings, Advanced settings, set it to ${url}`);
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
