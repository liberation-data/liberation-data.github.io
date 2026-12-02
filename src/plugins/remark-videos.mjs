// Videos in blog posts: a fenced code block whose language is `video`. `youtube: <id>` shows a still from the post's
// folder and loads YouTube's player only when it's pressed, so a reader who doesn't play it sends YouTube nothing.
// `file: ./clip.mp4` plays a short silent clip from the post's folder. `stream: ./video/` plays a longer video with sound
// from a folder of HLS segments beside index.md (index.m3u8 and the renditions it names; scripts/stream.sh makes one),
// shown as a still with a play button, like YouTube's, that loads our own player only when pressed. YouTube serves a new
// video at low quality, 240p for days, until it has views; ours plays in full from the first frame. The files are served
// by src/pages/blog/[id]/[...file].ts; the player's script is in src/pages/blog/[id].astro.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { visit } from 'unist-util-visit';
import { blocks, escape } from './blocks.mjs';

const KEYS = ['youtube', 'file', 'stream', 'poster', 'captions', 'caption'];
const TYPES = /\.(mp4|webm)$/i;
const STILLS = /\.(jpe?g|png|webp)$/i;
const SEGMENTS = /\.(m3u8|mp4|m4s)$/i;
const MAX = 25; // MB: GitHub refuses a file over 100, and a Pages site is meant to stay under 1 GB
const STREAM_MAX = 200; // MB, a stream's files together: every one of them is in the repository for good

/** A video block's settings, checked, but not its files. */
export function parseVideo(source) {
    const video = {};
    for (const line of source.split('\n').filter((l) => l.trim())) {
        const [, key, value] = line.match(/^\s*(\w+):\s*(.*?)\s*$/) ?? [];
        if (!key) throw new Error(`expected "key: value", found "${line.trim()}"`);
        if (!KEYS.includes(key)) throw new Error(`unknown setting "${key}" (use ${KEYS.join(', ')})`);
        if (key in video) throw new Error(`"${key}" is given twice`);
        if (value) video[key] = value;
    }
    if ([video.youtube, video.file, video.stream].filter(Boolean).length !== 1) throw new Error('give one of youtube, file or stream');
    if (!video.caption) throw new Error('give a caption: it also names the video for screen readers');
    if (video.youtube && !/^[\w-]{11}$/.test(video.youtube)) throw new Error(`"${video.youtube}" isn't a YouTube id (the 11 characters after v= or youtu.be/)`);
    const local = (key, types) => {
        if (!(key in video)) return; // given, even if trimming left it empty
        const name = video[key].replace(/^\.\//, '');
        if (!/^[\w.-]+$/.test(name) || !types.test(name)) throw new Error(`"${video[key]}" isn't a ${WHAT[key]} beside index.md`);
        video[key] = name;
    };
    const WHAT = { file: 'video (mp4 or webm)', poster: 'picture (jpg, png or webp)', captions: 'captions file (vtt)', stream: 'folder' };
    local('file', TYPES);
    local('poster', STILLS);
    local('captions', /\.vtt$/i);
    if (video.stream) video.stream = video.stream.replace(/\/$/, '');
    local('stream', /^[\w-]+$/);
    if (video.stream && !video.poster) throw new Error('give a stream a poster: the still shown until it is played');
    if (video.captions && !video.stream) throw new Error('captions go with a stream: clips are silent, and YouTube has its own');
    if (video.youtube) video.poster ??= `youtube-${video.youtube}.jpg`;
    return video;
}

/** The files a video block needs from its post's folder; throws when one is missing. */
export function videoFiles(video, folder) {
    const files = [video.file, video.poster, video.captions].filter(Boolean);
    for (const name of files) {
        if (existsSync(join(folder, name))) continue;
        throw new Error(`no ${name} beside index.md${video.youtube && name.startsWith('youtube-') ? ': run npm run posters' : ''}`);
    }
    return video.stream ? [...files, ...streamFiles(join(folder, video.stream))] : files;
}

/** A stream folder's playlists and segments, as paths from the post's folder; throws when there's no index.m3u8, or too much. */
function streamFiles(stream) {
    if (!existsSync(join(stream, 'index.m3u8'))) throw new Error(`no ${basename(stream)}/index.m3u8 beside index.md: run scripts/stream.sh`);
    const files = readdirSync(stream, { recursive: true }).map(String).filter((name) => SEGMENTS.test(name)).sort();
    const bytes = files.reduce((sum, name) => sum + statSync(join(stream, name)).size, 0);
    if (bytes > STREAM_MAX * 1048576) throw new Error(`${basename(stream)}/ holds ${Math.round(bytes / 1048576)} MB of video, over ${STREAM_MAX} MB: encode it smaller, or put it on YouTube`);
    return files.map((name) => relative(join(stream, '..'), join(stream, name)));
}

/** Every video block in a post's Markdown, found by the parser that draws them, so neither sees a block the other misses. */
export async function findVideos(markdown) {
    const found = [];
    const collect = () => (tree) => visit(tree, 'code', (node) => { if (node.lang === 'video') found.push(parseVideo(node.value)); });
    await (await createMarkdownProcessor({ syntaxHighlight: false, remarkPlugins: [collect] })).render(markdown);
    return found;
}

export const MAX_BYTES = MAX * 1024 * 1024;

export default blocks('video', (source, folder) => {
    const video = parseVideo(source);
    videoFiles(video, folder);
    const at = (name) => `/blog/${basename(folder)}/${name}`;
    const caption = escape(video.caption);
    const button = `<img src="${at(video.poster)}" alt="" loading="lazy" decoding="async" /><svg viewBox="0 0 68 48" aria-hidden="true"><rect width="68" height="48" rx="12" /><path d="M27 14v20l18-10z" /></svg>`;
    const stream = () => `<a class="play" href="${at(`${video.stream}/index.m3u8`)}" data-stream="${at(`${video.stream}/index.m3u8`)}" data-poster="${at(video.poster)}"${video.captions ? ` data-captions="${at(video.captions)}"` : ''} data-title="${caption}" aria-label="Play video: ${caption}">${button}</a>`;
    const body = video.youtube
        ? `<a class="play" href="https://www.youtube.com/watch?v=${video.youtube}" data-youtube="${video.youtube}" data-title="${caption}" aria-label="Play video: ${caption}">${button}</a>`
        : video.stream ? stream() : `<video class="clip" src="${at(video.file)}"${video.poster ? ` poster="${at(video.poster)}"` : ''} aria-label="${caption}" muted loop playsinline controls preload="${video.poster ? 'none' : 'metadata'}"></video>`;
    return `<figure class="video">${body}<figcaption>${caption}</figcaption></figure>`;
});
