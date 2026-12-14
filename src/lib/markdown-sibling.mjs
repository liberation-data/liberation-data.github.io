// A page's Markdown sibling, as /docs-for-machines/ sets out: the page's own Markdown under its title as the one `#`
// heading, every link absolute, and each heading carrying the id it has on the page, `## Testing {#testing}`.

const FENCE = /^\s{0,3}(`{3,}|~{3,})/;
const HEADING = /^(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
// A link's or image's target, or a link definition's, bare or in <angle brackets>, unless it already has a scheme
// (https:, mailto:).
const LINK = /(\]\(|^\s{0,3}\[(?!\^)[^\]]+\]:\s*)(<?)(?![a-z][a-z0-9+.-]*:)((?<=<)[^>\n]+|[^<)\s][^)\s]*)/gi;

/**
 * The Markdown sibling of the page at pageUrl, from its title, its Markdown body, and the headings the page renders
 * ({ depth, slug }, in order, as Astro's getHeadings() gives them). Lines inside code fences are left as they are. Should
 * the body's headings not line up with the page's, it throws, rather than give a heading the wrong id.
 */
export function markdownSibling({ title, body, headings, pageUrl }) {
    const page = new URL(pageUrl);
    let fence;
    let next = 0;
    const lines = body.trim().split('\n').map((line) => {
        const opening = FENCE.exec(line)?.[1];
        if (fence) {
            if (opening && opening[0] === fence[0] && opening.length >= fence.length && line.trim() === opening) fence = undefined;
            return line;
        }
        if (opening) {
            fence = opening;
            return line;
        }
        const heading = HEADING.exec(line);
        if (heading) {
            const id = headings[next++];
            if (id?.depth !== heading[1].length) throw new Error(`The heading "${heading[2]}" isn't the page's heading at its place`);
            line = `${heading[1]} ${heading[2]} {#${id.slug}}`;
        }
        return line.replace(LINK, (_, open, angle, target) => open + angle + new URL(target, page).href);
    });
    if (next !== headings.length) throw new Error(`The page has ${headings.length} headings, the Markdown ${next}`);
    return `# ${title}\n\n${lines.join('\n')}\n`;
}
