// What the blog's own blocks (charts, videos) share: a remark plugin that replaces every fenced code block of a language
// with the HTML drawn from it, and fails the build, naming the post and the line, when one can't be drawn.
import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { visit } from 'unist-util-visit';

export const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** A remark plugin that draws each `lang` block with `draw(source, folder, node)`, which returns HTML. */
export const blocks = (lang, draw) => () => async (tree, file) => {
    const folder = dirname(file.path ?? file.history?.[0] ?? '.');
    const jobs = [];
    visit(tree, 'code', (node, index, parent) => {
        if (node.lang !== lang || !parent) return;
        jobs.push(
            Promise.resolve()
                .then(() => draw(node.value, folder, node))
                .then((html) => { parent.children[index] = { type: 'html', value: html }; })
                .catch((error) => { error.line = node.position?.start.line ?? 0; throw error; })
        );
    });
    try {
        await Promise.all(jobs);
    } catch (error) {
        // Astro hands the plugin the Markdown without its front matter, so node positions count from the body.
        // Add the front matter's lines back so the line in the message is the line in index.md.
        const raw = file.path ? await readFile(file.path, 'utf8').catch(() => null) : null;
        const start = raw ? raw.indexOf(String(file.value)) : -1;
        const offset = start > 0 ? raw.slice(0, start).split('\n').length - 1 : 0;
        throw new Error(`${file.path}: ${lang} at line ${error.line + offset}: ${error.message}`);
    }
};
