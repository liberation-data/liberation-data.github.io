// The blog as an RSS feed, newest first.
import { getPosts } from '../../lib/posts';
import type { APIContext } from 'astro';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function GET({ site }: APIContext) {
    const posts = await getPosts();
    const items = posts.map((p) => {
        const link = new URL(`/blog/${p.id}/`, site).href;
        return `<item><title>${esc(p.data.title)}</title><link>${link}</link><guid>${link}</guid><pubDate>${p.data.date.toUTCString()}</pubDate>${p.data.summary ? `<description>${esc(p.data.summary)}</description>` : ''}</item>`;
    });
    const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Liberation Data</title><link>${new URL('/blog/', site).href}</link><description>Writing by Jasper Blues on graph databases and AI.</description>${items.join('')}</channel></rss>`;
    return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
