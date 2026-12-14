---
title: Docs that machines can read
description: How the Liberation Data project sites publish their docs as Markdown for assistants and other tools, and how a reader should fetch and check them.
---

The Liberation Data project sites publish their docs twice: as pages for people, and as plain Markdown for assistants
and other tools, such as a documents tool that takes a URL and reads what it finds there. This page sets out how. Not
every site does all of it yet, so a reader should check what it gets, as set out below. The page is for two readers:
someone building one of the sites, who needs to know what to publish, and someone, or something, reading one, who
needs to know what to fetch and how to check it.

The paths below are from the site's root. For a site served under a path, such as `liberation-data.com/desk/`, they
are under that path: `/desk/llms.txt`, `/desk/index.md`.

## What a site publishes

### A Markdown copy of every docs page

Every docs page has a `.md` sibling at the same address: `/a/b` is also `/a/b.md`, `/a/b/` is `/a/b.md` too, and `/`
is `/index.md`. It is served with the Content-Type `text/markdown`.

Its body is the page's own Markdown, not a conversion of the HTML:

- the page's title as its one `#` heading;
- none of the site's chrome: no top bar, sidebar, footer or cookie notice;
- every link absolute, so it still works when the text is read somewhere else;
- each heading keeping the id it has on the page, so a reader can link to a section: `## Testing {#testing}`;
- every image and diagram the page shows, so an assistant answering from the docs can show them too.

Images and diagrams are kept like this:

- **An image** stays a Markdown image, with alt text and an absolute URL, followed by its caption on a line of its own.
- **An SVG diagram** stays an SVG file, linked as an image, rather than being written into the text.
- **A Mermaid diagram** stays a fenced `mermaid` block.
- **Nothing is dropped.** A build that can't write a diagram as one of these should fail, not leave it out.

The first lines of `/guide/testing.md`, on a site at example.com, might read:

````markdown
# Testing

How to test an app built with Example, against a real database in a container.

![The test, the database container and Example between them](https://example.com/images/testing.svg)

*The test starts the container and talks to it through Example.*

## Running the tests {#running-the-tests}

See [Building from source](https://example.com/guide/building-from-source/) for the database images.

```mermaid
flowchart LR
    Test --> Example --> Database
```
````

### A link to it in the page's head

Each page's `<head>` points to its Markdown copy, so a reader holding the page's URL doesn't have to guess:

```html
<link rel="alternate" type="text/markdown" href="https://example.com/guide/testing.md">
```

### A sitemap

`/sitemap.xml` lists the docs pages, so a reader can find all of them without following links.

### llms.txt, llms-full.txt and docs.zip

- `/llms.txt` is an index: the project's name, one line on what it is, and a list of the docs pages, each a link to its
  Markdown, with a line on what it holds where its title doesn't say.
- `/llms-full.txt` is every page's Markdown in one file. Where it documents one release, its first line names it.
- `/docs.zip` is the latest release's docs as a zip of the Markdown pages.

A site may split them: `/docs.zip` (and a one-file copy beside it) is the latest release's docs, while `/llms.txt`
and `/llms-full.txt` are the site's current pages, with pages about the next release marked. A reader that wants one
release's docs takes `/docs.zip`.

Each release also carries its own docs as assets, named for the version, so a reader can pin the docs to the version
it uses: `<project>-docs-<version>.zip` and `<project>-docs-<version>.md`, the second being the same text as that
release's `llms-full.txt`.

Mauna's `llms.txt`, shortened:

```markdown
# Mauna

> Realtime voice on your own hardware: live speech to text and text to speech over an API compatible with
> Deepgram's, with open models running on your own GPU through Fornax4j.

These are the docs of Mauna 0.2.0. All of them in one file: llms-full.txt, beside this one, or
https://github.com/liberation-data/mauna/releases/download/v0.2.0/mauna-docs-0.2.0.md; as a zip of Markdown files:
https://github.com/liberation-data/mauna/releases/download/v0.2.0/mauna-docs-0.2.0.zip.

## Docs

- [Mauna](https://raw.githubusercontent.com/liberation-data/mauna/v0.2.0/README.md)
- [Moving a client from Deepgram to Mauna](https://raw.githubusercontent.com/liberation-data/mauna/v0.2.0/docs/switching-from-deepgram.md)
- [Compatibility](https://raw.githubusercontent.com/liberation-data/mauna/v0.2.0/docs/compatibility.md)
```

And the first line of `llms-full.txt`:

```markdown
# Mauna 0.2.0: the docs
```

### A "Download the docs" link

Somewhere a person will see it, such as beside the docs link or in the footer, a link reads "Download the docs" and
fetches the zip. People can then hand the docs to an assistant themselves.

## What a reader fetches, and how to check it

### Check the Content-Type

A reader must check that a `.md` address comes back as `text/markdown`, not only that it comes back. A single-page
app answers an address it doesn't have with its own page: a 200, with HTML. Taken as Markdown, that page is the site's
chrome and nothing else.

```sh
curl -sI https://drivine.org/jvm/building-from-source.md
# HTTP/2 200
# content-type: text/markdown; charset=utf-8

url=https://drivine.org/jvm/building-from-source.md
type=$(curl -sI "$url" | tr -d '\r' | awk -F': ' 'tolower($1) == "content-type" { print $2 }')
case "$type" in
    text/markdown*) echo "Markdown" ;;
    *) echo "Not Markdown ($type): fall back to the page" ;;
esac
```

The same goes for `llms.txt` and `llms-full.txt`, served as `text/plain` or `text/markdown`, and for `docs.zip`,
served as `application/zip`: if they come back as `text/html`, they aren't there.

### How readers find your docs

A reader tries the cheapest complete source first, and falls back one step at a time.

For a whole site:

1. `/docs.zip`. One request brings every page, as Markdown, already split into files.
2. `/llms-full.txt`. Also one request for everything, as a single file to split at each page's `#` heading,
   outside code fences. On a site that splits them, it is the current pages rather than one release's docs, so a
   reader that needs a release's docs stops at step 1.
3. The links in `/llms.txt`. One request for the list, then one per page, each already Markdown.
4. `/sitemap.xml`, then each page's `.md`. The sitemap finds the pages where there is no index, and the copies spare the
   reader the HTML.
5. The HTML. The last resort: the reader has to strip the site's chrome and guess where the text starts and ends.

For one page:

1. The page's `<link rel="alternate" type="text/markdown">`. The site says where the Markdown is, so nothing is guessed.
2. The page's address with `.md`, accepted only if its Content-Type is `text/markdown`. The address is the convention's,
   but a site may not follow it, so the check stands in for the site's word.
3. The HTML. As for a whole site, the last resort.

To notice a new version, a reader compares the release it already holds with the one the site names: the name of
the release's zip (`mauna-docs-0.2.0.zip`), or the first line of `llms-full.txt` (`# Mauna 0.2.0: the docs`). On a site
that splits them, `llms-full.txt` names no version, since it is the live site. There the version is in the zip itself
(as a `version` field in an index file, say) and at the head of its one-file copy. When they differ, it fetches
again.

## Code to copy

Two sites already write a Markdown copy of each page, in two different ways:

- **drivine.org**, a Starlight site, has an Astro endpoint that writes each docs page's Markdown beside the page at build
  time, with its headings' ids:
  [`website/src/pages/[...slug].md.ts`](https://github.com/liberation-data/drivine/blob/master/website/src/pages/%5B...slug%5D.md.ts)
  in liberation-data/drivine.
- **hub.embabel.com**, a Next.js site, writes them after its static export with `scripts/export-markdown.mjs`, which
  turns each page's MDX into plain Markdown, makes its links absolute, marks its headings' ids and writes
  `sitemap.xml`. Its repository isn't public, so there is no link to it here.

For `llms.txt`, `llms-full.txt` and the versioned zip, Fornax4j's
[`website/scripts/docs-markdown.ts`](https://github.com/liberation-data/fornax4j/blob/main/website/scripts/docs-markdown.ts)
writes all three from the docs' sources.

This page follows the convention too: it is also at
[/docs-for-machines.md](/docs-for-machines.md).
