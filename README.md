# liberation-data.com

The Liberation Data site: an [Astro](https://astro.build) site, built by `.github/workflows/website.yml` on every push
to `master` and published to the `gh-pages` branch, which GitHub Pages serves at liberation-data.com.

- `src/pages/index.astro`: the home page, styles included. The hero's graph is drawn by the script at its end.
- `src/layouts/Base.astro`: the top bar and the footer. The footer's elements strip is also on fornax4j.org,
  drivine.org and liberation-data.com/desk/; keep the copies in step, apart from its line of text, which here doesn't
  name Liberation Data, and which element is lit.
- `src/content/blog/`: one folder per post (see below), served at `/blog/<folder>/`, plus `/blog/rss.xml`.
- `src/plugins/remark-charts.mjs`: draws the posts' charts at build time.
- `public/`: the CNAME, `.nojekyll`, the Neo4j certificate, and redirects from the 2018 site's addresses.

Other liberation-data repositories' Pages sites are served beneath this one: Desk is at `/desk/`.

```
npm ci
npx astro build
npx astro preview --port 4334 --host 127.0.0.1
```

## Writing a post

```
npm run new-post -- my-post "My post"   # makes src/content/blog/my-post/index.md, a draft dated today
npm run dev                             # preview at localhost:4321/blog/my-post/, drafts included
```

Write the post in Markdown in `index.md`. Its front matter:

```yaml
title: "My post"
date: 2026-11-29
summary: "One sentence for the blog list and RSS."
series: "Saxeburg Series"          # optional
draft: true                        # drafts show in npm run dev only; false (or remove it) to publish
canonical: https://example.com/... # optional: where it first appeared, if not here
```

**Images** go in the post's folder, next to `index.md`: `![What it shows](./picture.png)`. They are resized and
converted to WebP at build time.

**Charts** are fenced code blocks marked `chart`, holding a [Vega-Lite](https://vega.github.io/vega-lite/examples/)
spec. They are drawn to SVG at build time, in the site's fonts and colours, so the page needs no script.
`"caption"` adds a caption under the chart. Data can be inline (`"values"`) or a CSV or JSON file in the post's
folder (`"url": "results.csv"`). Astro caches a post by its `index.md`, so after changing only a data file, save
`index.md` again (or build with `npx astro build --force`) to redraw the chart:

````md
```chart
{
  "caption": "Latency across runs",
  "data": { "url": "latency.csv" },
  "mark": { "type": "line", "point": true },
  "encoding": {
    "x": { "field": "run", "type": "ordinal" },
    "y": { "field": "ms", "type": "quantitative", "title": "Latency (ms)" },
    "color": { "field": "engine", "type": "nominal", "title": null }
  }
}
```
````

To publish, set `draft: false` and merge to `master`.
