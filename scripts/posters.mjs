// Saves the still each YouTube video block needs into its post's folder: npm run posters
// Run it after adding a block. A still already there is kept, so you can use a picture of your own.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { findVideos } from '../src/plugins/remark-videos.mjs';

const root = 'src/content/blog';
let failed = false;
for (const slug of readdirSync(root)) {
    const index = `${root}/${slug}/index.md`;
    if (!existsSync(index)) continue;
    let videos = [];
    try { videos = await findVideos(parseFrontmatter(readFileSync(index, 'utf8')).content); } catch (error) { console.error(`${index}: ${error.message}`); failed = true; }
    for (const { youtube, poster } of videos) {
        const path = `${root}/${slug}/${poster}`;
        if (!youtube || existsSync(path)) continue;
        if (poster !== `youtube-${youtube}.jpg`) { console.error(`${index}: no ${poster}, the picture a video block names`); failed = true; continue; }
        // maxresdefault is missing for some videos; hqdefault always exists, with bars above and below.
        let still;
        for (const size of ['maxresdefault', 'sddefault', 'hqdefault']) {
            const response = await fetch(`https://i.ytimg.com/vi/${youtube}/${size}.jpg`);
            if (response.ok) { still = Buffer.from(await response.arrayBuffer()); break; }
        }
        if (!still) { console.error(`${index}: YouTube has no still for ${youtube}. Is the id right, and the video public or unlisted?`); failed = true; continue; }
        writeFileSync(path, still);
        console.log(path);
    }
}
if (failed) process.exit(1);
