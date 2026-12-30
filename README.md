# liberation-data.com

The Liberation Data site: an [Astro](https://astro.build) site, built by `.github/workflows/website.yml` on every push
to `master`, and daily for what it reads from GitHub, and published to the `gh-pages` branch, which GitHub Pages serves at
liberation-data.com.

- `src/pages/index.astro`: the home page, styles included. The hero's graph is drawn by the script at its end.
- `src/pages/mail/`: Liberation Mail's project page (`/mail/`) and its privacy policy (`/mail/privacy/`), which Google's
  sign-in asks for. The app's name and its source link are in `src/lib/mail.ts`, which also reads Mail's latest release
  at build time for the page's downloads, with `GITHUB_TOKEN` if it's set (the anonymous API allows 60 calls an hour).
  `src/lib/mail-downloads.mjs` names the installers, gives the Linux install commands (on x86_64 the package
  repository's, `REPOSITORY`; on arm64 built from the packages' addresses), and in the browser marks the visitor's part
  of the Download section (Linux, Mac and Windows are always all shown), switches its processor and distribution tabs,
  and copies a command. A build that can't read the release links the releases page
  instead, and its log says why. The screenshots, from the prototype's made-up mail, and the hero's picture are in
  `src/assets/mail/`.
- `src/layouts/Base.astro`: the top bar and the footer.
- `shared/elements-footer/`: the footer's elements strip, Liberation Data's projects as the four elements of Embabel
  Worlds. It is the source of the strip on every Liberation Data site: fornax4j.org, drivine.org,
  liberation-data.com/desk/ and /mauna/ each keep a checked copy. Its README says how.
- `src/content/blog/`: one folder per post (see below), served at `/blog/<folder>/`, plus `/blog/rss.xml`.
- `src/docs/docs-for-machines.md`: the text of `/docs-for-machines/`, how the project sites publish docs for assistants and
  other tools. `src/pages/docs-for-machines.md.ts` serves it as `/docs-for-machines.md`, as the page asks of every docs page.
- `src/plugins/`: draws the posts' charts and videos at build time.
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

**Videos** are fenced code blocks marked `video`, with a caption. For a video with sound, give it a `stream`: run
`scripts/stream.sh <video> src/content/blog/<post>/video` (a few minutes of every core) to cut it
into 1080p and 720p segments in the post's folder, and give a still and, if you have them, captions (WebVTT). It plays in
our own player, at full quality from the first view. YouTube serves a new video at 240p for days, until it has views. A
stream may hold up to 200 MB, about eight minutes, since every file stays in the repository; for anything longer, use
YouTube: give the id, then run `npm run posters` to save its still into the post's folder. Either way the page loads the
player only when a reader presses play. For a short silent clip, put an mp4 or webm (up to 25 MB) in the post's folder;
it loops while it's in view, and holds still for readers who ask for less motion.

````md
```video
stream: ./video/
poster: ./still.jpg
captions: ./captions.vtt
caption: Building a second brain
```

```video
youtube: hY6ZFMIJdd4
caption: What it is like talking to the Embabel docs
```

```video
file: ./drag-a-ride.mp4
poster: ./drag-a-ride.jpg
caption: Dragging a ride onto the map
```
````

To publish, set `draft: false` and merge to `master`.

## Copying a post to Medium

`npm run medium -- my-post` writes `medium/my-post/post.html` (not committed). Open it in a browser, select all, copy, and
paste into a new story. Charts become pictures, and YouTube videos become links on their own lines, which Medium turns
into players; a stream becomes a [Video] mark, to link or replace by hand. SVG and WebP pictures become PNG. The command lists what is left to do by hand: clips, tables, embedded HTML, missing
descriptions, the canonical link. The pictures are
also in that folder, numbered, for any that the paste leaves out.

## Tests

`npm test` covers the video block, `npm run posters`, the Medium copy, the Markdown sibling, the Mail page's downloads and what the
Mail pages say about your mail.

The tests get a temp folder of their own for each run. A test that leaves anything in it fails the run, which names what was left. So a test removes what it makes in `after()` or a `finally`.
