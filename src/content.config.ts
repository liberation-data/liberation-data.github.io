import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// The blog: one folder per post in src/content/blog, holding index.md and the post's images and data; the folder's
// name is the post's address under /blog/. `draft: true` keeps a post off the site.
const blog = defineCollection({
    loader: glob({ pattern: '*/index.md', base: './src/content/blog' }),
    schema: z.object({
        title: z.string(),
        date: z.coerce.date(),
        series: z.string().optional(),
        summary: z.string().optional(),
        tags: z.array(z.string()).default([]),
        draft: z.boolean().default(false),
        /** The post's copy on Medium, when it was published there too: the post then says so, linking to Jasper's Medium page. */
        medium: z.string().url().optional(),
        canonical: z.string().url().optional()
    })
});

export const collections = { blog };
