import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownSibling } from '../src/lib/markdown-sibling.mjs';

const pageUrl = 'https://liberation-data.com/a/b/';

test('the title heads the body, headings keep their ids, and links are made absolute', () => {
    const body = 'See [c](/c/) and [here](#two).\n\n## Two\n\n![d](/d.svg)\n';
    assert.equal(
        markdownSibling({ title: 'One', body, headings: [{ depth: 2, slug: 'two' }], pageUrl }),
        '# One\n\nSee [c](https://liberation-data.com/c/) and [here](https://liberation-data.com/a/b/#two).\n\n## Two {#two}\n\n![d](https://liberation-data.com/d.svg)\n'
    );
});

test('code fences are left as they are, a longer fence holding a shorter one', () => {
    const body = '````md\n# Not a heading\n```\n[x](/x)\n```\n````\n\n## Real\n';
    const out = markdownSibling({ title: 'T', body, headings: [{ depth: 2, slug: 'real' }], pageUrl });
    assert.match(out, /# Not a heading\n```\n\[x\]\(\/x\)\n```\n````/);
    assert.match(out, /## Real \{#real\}/);
});

test("headings that don't line up with the page's are refused", () => {
    assert.throws(() => markdownSibling({ title: 'T', body: '## A\n', headings: [{ depth: 3, slug: 'a' }], pageUrl }));
    assert.throws(() => markdownSibling({ title: 'T', body: '## A\n', headings: [], pageUrl }));
    assert.throws(() => markdownSibling({ title: 'T', body: 'text\n', headings: [{ depth: 2, slug: 'a' }], pageUrl }));
});

test('relative links and link definitions are made absolute too; mailto: full URLs and footnotes are left as they are', () => {
    const body = 'See [c](c/), [d](../d.md) and [e](mailto:e@example.com), [f](https://f.example/).\n\n[g]: ./g/ "G"\n[^1]: A note.\n';
    assert.equal(
        markdownSibling({ title: 'T', body, headings: [], pageUrl }),
        '# T\n\nSee [c](https://liberation-data.com/a/b/c/), [d](https://liberation-data.com/a/d.md) and [e](mailto:e@example.com), [f](https://f.example/).\n\n[g]: https://liberation-data.com/a/b/g/ "G"\n[^1]: A note.\n'
    );
});

test("a heading's own # is kept; only a closing sequence after a space is dropped", () => {
    const headings = [{ depth: 2, slug: 'using-c' }, { depth: 2, slug: 'closed' }];
    const out = markdownSibling({ title: 'T', body: '## Using C#\n\n## Closed ##\n', headings, pageUrl });
    assert.equal(out, '# T\n\n## Using C# {#using-c}\n\n## Closed {#closed}\n');
});
