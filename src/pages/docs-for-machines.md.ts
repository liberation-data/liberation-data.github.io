// /docs-for-machines.md: the page's Markdown sibling, served as text/markdown, as the page itself asks of every docs page.
import type { APIRoute } from 'astro';
import * as page from '../docs/docs-for-machines.md';
import { markdownSibling } from '../lib/markdown-sibling.mjs';

export const GET: APIRoute = ({ site }) =>
    new Response(
        markdownSibling({
            title: page.frontmatter.title,
            body: page.rawContent(),
            headings: page.getHeadings(),
            pageUrl: new URL('/docs-for-machines/', site).href
        }),
        { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } }
    );
