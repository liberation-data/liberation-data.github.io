// Charts in blog posts: a fenced code block whose language is `chart` holds a Vega-Lite spec (JSON), and is drawn
// to an SVG when the site builds, so the page carries the chart itself, with no script. The site's fonts and the four
// elements' colours are the defaults; a spec can override any of them. A spec whose "data" has a "url" reads it
// relative to the post's own folder, so a post can keep its CSV or JSON beside its Markdown.
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { visit } from 'unist-util-visit';
import * as vega from 'vega';
import { compile } from 'vega-lite';

const COLOURS = ['#1d6582', '#e07b28', '#0f8a7e', '#7a9a3a', '#5b7fb5', '#a9480c'];
const INK = '#16202e', MUTED = '#4f5b6b', LINE = '#e0dbd2';

const CONFIG = {
    font: 'Ubuntu, system-ui, sans-serif',
    background: null,
    view: { stroke: null },
    range: { category: COLOURS },
    mark: { color: COLOURS[0] },
    axis: { labelColor: MUTED, titleColor: INK, domainColor: LINE, gridColor: LINE, tickColor: LINE, labelFontSize: 12, titleFontSize: 13, titleFontWeight: 500 },
    axisX: { labelAngle: 0 },
    bar: { cornerRadiusEnd: 3 },
    legend: { labelColor: MUTED, titleColor: INK, labelFontSize: 12, titleFontSize: 13 },
    title: { color: INK, fontSize: 16, fontWeight: 700, anchor: 'start' }
};

const escape = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

async function render(source, folder) {
    const spec = JSON.parse(source);
    const caption = spec.caption;
    delete spec.caption;
    spec.width ??= 640;
    spec.height ??= 320;
    const { spec: compiled } = compile(spec, { config: CONFIG });
    const loader = vega.loader();
    // Read data files from the post's folder, not over the network.
    loader.load = async (uri) => readFile(resolve(folder, uri), 'utf8');
    const view = new vega.View(vega.parse(compiled), { renderer: 'none', loader });
    const svg = await view.toSVG();
    view.finalize();
    const label = spec.description ?? caption ?? (typeof spec.title === 'string' ? spec.title : 'Chart');
    return `<figure class="chart">${svg.replace('<svg ', `<svg role="img" aria-label="${escape(label)}" `)}${caption ? `<figcaption>${escape(caption)}</figcaption>` : ''}</figure>`;
}

export default function remarkCharts() {
    return async (tree, file) => {
        const folder = dirname(file.path ?? file.history?.[0] ?? '.');
        const jobs = [];
        visit(tree, 'code', (node, index, parent) => {
            if (node.lang !== 'chart' || !parent) return;
            jobs.push(
                render(node.value, folder)
                    .then((html) => { parent.children[index] = { type: 'html', value: html }; })
                    .catch((error) => { throw new Error(`${file.path}: chart at line ${node.position?.start.line}: ${error.message}`); })
            );
        });
        await Promise.all(jobs);
    };
}
