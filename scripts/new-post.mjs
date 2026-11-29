// Starts a blog post: npm run new-post -- <slug> ["Title"]
// Makes src/content/blog/<slug>/index.md, a draft dated today, ready to write in. Put the post's images (and any
// CSV or JSON its charts read) in the same folder.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const [slug, title = 'Untitled'] = process.argv.slice(2);
if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    console.error('usage: npm run new-post -- <slug> ["Title"]   (slug: lower-case words joined by hyphens)');
    process.exit(1);
}
const folder = `src/content/blog/${slug}`;
if (existsSync(folder)) {
    console.error(`${folder} already exists`);
    process.exit(1);
}
mkdirSync(folder, { recursive: true });
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
writeFileSync(`${folder}/index.md`, `---
title: ${JSON.stringify(title)}
date: ${today}
summary: ""
draft: true
---

Start here.

<!-- An image: put it beside this file, then ![What it shows](./picture.png) -->

A chart (a Vega-Lite spec; see the README):

\`\`\`chart
{
  "caption": "What the chart shows",
  "data": { "values": [ { "label": "A", "value": 3 }, { "label": "B", "value": 5 } ] },
  "mark": "bar",
  "encoding": { "x": { "field": "label", "type": "nominal", "title": null }, "y": { "field": "value", "type": "quantitative" } }
}
\`\`\`

<!-- A video is a block too, marked video: see the README -->
`);
console.log(`${folder}/index.md: a draft. Preview it with npm run dev; set draft: false to publish.`);
