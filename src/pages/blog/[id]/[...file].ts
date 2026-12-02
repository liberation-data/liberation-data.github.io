// The files posts' video blocks use, served beside the post: /blog/<post>/<file>, or /blog/<post>/<stream>/<rendition>/<segment>
// for a stream's. Only files a block names, and the playlists and segments in a stream folder it names, are published.
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { APIContext } from 'astro';
import { getPosts } from '../../../lib/posts';
import { findVideos, videoFiles, MAX_BYTES } from '../../../plugins/remark-videos.mjs';

const TYPES: Record<string, string> = {
    mp4: 'video/mp4', webm: 'video/webm', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    m3u8: 'application/vnd.apple.mpegurl', m4s: 'video/iso.segment', vtt: 'text/vtt'
};

export async function getStaticPaths() {
    const paths = new Map<string, { params: { id: string; file: string }; props: { path: string } }>();
    for (const post of await getPosts()) {
        const folder = join(process.cwd(), 'src/content/blog', post.id);
        for (const video of await findVideos(post.body ?? '')) {
            for (const file of videoFiles(video, folder)) {
                const path = join(folder, file);
                const { size } = await stat(path);
                if (size > MAX_BYTES) throw new Error(`${path} is ${Math.round(size / 1048576)} MB. Over ${MAX_BYTES / 1048576} MB, put it on YouTube.`);
                paths.set(path, { params: { id: post.id, file }, props: { path } });
            }
        }
    }
    return [...paths.values()];
}

export async function GET({ props, params }: APIContext) {
    const type = TYPES[params.file!.split('.').pop()!.toLowerCase()];
    return new Response(new Uint8Array(await readFile(props.path as string)), { headers: { 'Content-Type': type } });
}
