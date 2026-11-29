// Videos in blog posts: a fenced code block whose language is `video`. `youtube: <id>` shows a still from the post's
// folder and loads YouTube's player only when it's pressed, so a reader who doesn't play it sends YouTube nothing.
// `file: ./clip.mp4` plays a short silent clip from the post's folder. The files are served by
// src/pages/blog/[id]/[file].ts; the player's script is in src/pages/blog/[id].astro.
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { blocks, escape } from './blocks.mjs';

const KEYS = ['youtube', 'file', 'poster', 'caption'];
const TYPES = /\.(mp4|webm)$/;
const STILLS = /\.(jpe?g|png|webp)$/;
const MAX = 25; // MB: GitHub refuses a file over 100, and a Pages site is meant to stay under 1 GB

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
    if (!video.youtube === !video.file) throw new Error('give either youtube or file');
    if (!video.caption) throw new Error('give a caption: it also names the video for screen readers');
    if (video.youtube && !/^[\w-]{11}$/.test(video.youtube)) throw new Error(`"${video.youtube}" isn't a YouTube id (the 11 characters after v= or youtu.be/)`);
    const local = (key, types) => {
        if (!video[key]) return;
        const name = video[key].replace(/^\.\//, '');
        if (!/^[\w.-]+$/.test(name) || !types.test(name)) throw new Error(`"${video[key]}" isn't a ${key === 'file' ? 'video (mp4 or webm)' : 'picture (jpg, png or webp)'} beside index.md`);
        video[key] = name;
    };
    local('file', TYPES);
    local('poster', STILLS);
    if (video.youtube) video.poster ??= `youtube-${video.youtube}.jpg`;
    return video;
}

/** The files a video block needs from its post's folder; throws when one is missing. */
export function videoFiles(video, folder) {
    const files = [video.file, video.poster].filter(Boolean);
    for (const name of files) {
        if (existsSync(join(folder, name))) continue;
        throw new Error(`no ${name} beside index.md${video.youtube && name.startsWith('youtube-') ? ': run npm run posters' : ''}`);
    }
    return files;
}

/** Every video block in a post's Markdown. A block inside a longer fence is an example, so it is passed over. */
export function findVideos(markdown) {
    const found = [];
    let fence = null;
    for (const line of markdown.split('\n')) {
        const [, ticks, info] = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/) ?? [];
        if (!fence && ticks) fence = { ticks, lang: info.trim().split(/\s/)[0], lines: [] };
        else if (fence && ticks && ticks[0] === fence.ticks[0] && ticks.length >= fence.ticks.length && !info.trim()) {
            if (fence.lang === 'video') found.push(parseVideo(fence.lines.join('\n')));
            fence = null;
        } else fence?.lines.push(line);
    }
    return found;
}

export const MAX_BYTES = MAX * 1024 * 1024;

export default blocks('video', (source, folder) => {
    const video = parseVideo(source);
    videoFiles(video, folder);
    const at = (name) => `/blog/${basename(folder)}/${name}`;
    const caption = escape(video.caption);
    const body = video.youtube
        ? `<a class="play" href="https://www.youtube.com/watch?v=${video.youtube}" data-youtube="${video.youtube}" data-title="${caption}" aria-label="Play video: ${caption}"><img src="${at(video.poster)}" alt="" loading="lazy" decoding="async" /><svg viewBox="0 0 68 48" aria-hidden="true"><rect width="68" height="48" rx="12" /><path d="M27 14v20l18-10z" /></svg></a>`
        : `<video class="clip" src="${at(video.file)}"${video.poster ? ` poster="${at(video.poster)}"` : ''} aria-label="${caption}" muted loop playsinline controls preload="${video.poster ? 'none' : 'metadata'}"></video>`;
    return `<figure class="video">${body}<figcaption>${caption}</figcaption></figure>`;
});
