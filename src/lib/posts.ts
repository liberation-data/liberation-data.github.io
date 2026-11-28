import { getCollection, type CollectionEntry } from 'astro:content';

export type Post = CollectionEntry<'blog'>;

// The posts to show, newest first. Drafts show while writing (astro dev) and never on the built site.
export async function getPosts(): Promise<Post[]> {
    const posts = await getCollection('blog', (p) => import.meta.env.DEV || !p.data.draft);
    return posts.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

export const postDate = (d: Date) => d.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
