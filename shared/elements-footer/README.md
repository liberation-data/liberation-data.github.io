# The elements strip

The strip at the foot of every Liberation Data site: a line, and its four projects as the four elements of
[Embabel Worlds](https://worlds.embabel.com), each with its mark and link.

> I’m proud to present these Liberation Data projects as four elements of Embabel Worlds

| Element | Project  | Link                                |
|---------|----------|-------------------------------------|
| Fire    | Fornax4j | https://fornax4j.org                |
| Water   | Drivine  | https://drivine.org                 |
| Air     | Desk     | https://liberation-data.com/desk/   |
| Earth   | Mauna    | https://liberation-data.com/mauna/  |

This folder is its one source. Each site keeps a copy, and a check in its CI fails when the copy no longer says what
this folder says on `master`.

| File                   | What it is                                                                          |
|------------------------|-------------------------------------------------------------------------------------|
| `elements.json`        | The line, its links, and each element: name, project, link, mark (SVG paths) and default colour. |
| `elements-footer.html` | The strip as plain HTML, for a page with no build step.                             |
| `elements-footer.css`  | Its styles, coloured by custom properties.                                          |
| `ElementsFooter.astro` | The strip as an Astro component, for an Astro site. It imports `elements-footer.css`. |
| `check.mjs`            | The check, in JavaScript (Node 24).                                                 |
| `check.sh`             | The same check, in bash, for a repository without Node.                              |

`test/elements-footer.test.mjs` keeps these in step: the partial and the component say what `elements.json` says, and
the two checks agree.

## Using it on a site

**An Astro site** copies `ElementsFooter.astro` and `elements-footer.css` into one folder of its own (such as
`src/components/elements-footer/`), and `check.mjs` beside its other scripts, as `check-elements-footer.mjs`. It puts the
strip at the end of its `<footer>`, lighting its own element:

```astro
<ElementsFooter lit="air" />
```

**A plain page** pastes `elements-footer.html` at the end of its `<footer>`, from the `<!-- elements-footer` comment to
`<!-- /elements-footer -->`, and `elements-footer.css` into its styles. To light its own element, it adds `here` to that
element's `<li>` class (`elements-earth`, and so on: prefixed, so the site's own classes can't reach in) and `aria-current="page"` to its link:

```html
<li class="elements-earth here"><a href="https://liberation-data.com/mauna/" aria-current="page">…
```

It copies `check.sh` beside its other scripts, as `check-elements-footer.sh`.

In each copied file, replace `COMMIT` in its header comment with the commit of this repository it was copied from.

The home site uses this folder as it is, with every element in its own colour and none lit
(`<ElementsFooter tinted />`, or `class="wrap elements tinted"`).

### Colours

The strip takes the site's colours from custom properties set on its `<footer>`, each falling back to the home site's:

| Property             | Colours                                                    |
|----------------------|------------------------------------------------------------|
| `--elements-rule`    | the line above the strip                                   |
| `--elements-quiet`   | the line's text, and the marks not lit                     |
| `--elements-text`    | the line's links, and the projects' names                  |
| `--elements-hover`   | a link under the pointer or focused, and its focus ring    |
| `--elements-lit-text`| the lit project's name                                     |
| `--elements-fire`, `--elements-water`, `--elements-air`, `--elements-earth` | each element's mark, when lit or tinted (defaults in `elements.json`) |

```css
footer { --elements-quiet: #93a09a; --elements-text: #c9cec6; --elements-rule: rgba(201, 206, 198, 0.14); }
```

The strip's class is `wrap elements`: `wrap` is the site's own centred column. Its styles are written for `footer .wrap.elements`,
so they outrank the site's own `footer .wrap` whichever stylesheet comes last; the strip belongs inside the site's `<footer>`.

### The check

One step in the site's workflow, with `--ci`:

```
node scripts/check-elements-footer.mjs --ci src/components/elements-footer/ElementsFooter.astro
scripts/check-elements-footer.sh --ci site/index.html
```

It takes the strip in the named file, from `<!-- elements-footer` to `<!-- /elements-footer -->`, and compares it with
`elements-footer.html` here on `master`, fetched from `raw.githubusercontent.com`: the line's text, its links with the
words each is on, every link, and each element's mark, name and project, in order. Colours and the lit element may
differ from site to site, so it doesn't compare them. A last argument names another source, a URL or a path, to try a
change before it is on `master`.

Both checks exit 0 when the strip matches, 1 when it differs, and 2 when they can't check: no arguments, a file or source
that can't be read or fetched, or a page with no strip in it.

With `--ci` they follow the sites' policy, reading the event from `GITHUB_EVENT_NAME`:

| The copy…           | On a pull request | On a push, a schedule or a manual run |
|---------------------|-------------------|---------------------------------------|
| matches             | passes            | passes                                |
| differs             | **fails**         | passes, with a warning to copy it again |
| can't be checked    | passes, with a warning | passes, with a warning           |

So a pull request that changes a site's copy has to match the source, but a change here, or GitHub being out of reach,
never stops a site's build or deploy, its daily builds included. The warning is a GitHub annotation on the run:
"Elements footer differs from the shared source at liberation-data.github.io master; re-copy it".

## Changing it

Change this folder, keeping `elements.json`, `elements-footer.html` and `ElementsFooter.astro` in step (`npm test`
checks them), and merge. Every site's check then warns on its builds, and fails its pull requests (any that run it)
until the copy is up to date: copy the files as above, with the new commit in their headers, and open a pull request there.
