import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Liberation Mail's privacy policy must say what the app does with your mail (site#59): Google's verification compares the
// two. Since Mail 0.1.6 a long conversation can be summarised by a model on the same computer, so the policy may no longer
// say Mail sends mail to no AI model; it names the setting as the app labels it (Settings › On-device AI, Summarise long
// conversations), says nothing leaves the computer, and keeps "never used to train AI models".
const PAGE = readFileSync('src/pages/mail/privacy.astro', 'utf8');
const text = PAGE.replace(/\s+/g, ' ');

test('the Mail privacy policy says what summaries send, and to where', () => {
    assert.doesNotMatch(text, /sends your mail to no AI model/);
    assert.match(text, /Summarise long conversations in Settings › On-device AI/);
    assert.match(text, /a model running on the same computer, through Fornax4j/);
    assert.match(text, /Nothing is sent off your computer/);
    assert.match(text, /never used to train AI models/);
    assert.match(text, /use a cloud model only if you choose one/);
});

test('the Mail privacy policy is dated no earlier than Mail 0.1.6, which added summaries', () => {
    const updated = PAGE.match(/const UPDATED = '(\d{4}-\d{2}-\d{2})'/)?.[1];
    assert.ok(updated && updated >= '2026-12-29', `Last updated ${updated}`);
});

test('the Mail privacy policy names summaries wherever it says what Mail keeps, uses and deletes', () => {
    // Where mail goes: summaries go to Fornax4j on the same computer, which is no transfer off it.
    assert.match(text, /a long conversation goes to Fornax4j, which runs on the same computer, so it doesn’t leave it/);
    assert.match(text, /<h2 id="ai">AI<\/h2>/);
    // What it keeps on the computer, and what signing out deletes.
    assert.match(text, /its search index, its summaries and any contacts/);
    assert.match(text, /mail, files, search index, summaries, contacts and sender pictures/);
    // What Gmail data is used for: meeting invitations and summaries too.
    assert.match(text, /to send meeting invitations you make and count the guests’ replies to them, and, if you turn it on, to summarise long conversations/);
    // What a summary is given, and that nothing leaves the computer.
    assert.match(text, /sender name, date and its own words: what it quotes from earlier messages in the conversation, and its signature, are left out/);
    assert.doesNotMatch(text, /without the parts it quotes/);
    assert.match(text, /no cloud model sees it, and no model is trained on it/);
});

// The /mail/ page says the same (site#59): since 0.1.6 summaries are in, off until turned on; the other intelligent
// features still come later.
const HOME = readFileSync('src/pages/mail/index.astro', 'utf8').replace(/\s+/g, ' ');

test('the /mail/ page says summaries are in, off until turned on, and the rest comes later', () => {
    assert.doesNotMatch(HOME, /summaries and AI-assisted writing follow in later releases/);
    assert.doesNotMatch(HOME, /The short summary of where things stand, at its top, comes in a later release/);
    assert.doesNotMatch(HOME, /The intelligent features come in a later release/);
    assert.doesNotMatch(HOME, /intelligent search, summaries and AI-assisted writing, on local models, follow in later releases/);
    assert.doesNotMatch(HOME, /\{ name: 'Catch up on long conversations'/);
    assert.match(HOME, /Settings › On-device AI/);
    assert.match(HOME, /Intelligent search and AI-assisted writing follow in later releases/);
});

test('no line of the Mail pages ends in {MAIL_NAME}, where JSX drops the space before the next line\'s word', () => {
    for (const file of ['src/pages/mail/privacy.astro', 'src/pages/mail/index.astro']) {
        const ends = readFileSync(file, 'utf8').split('\n').map((line, i) => [i + 1, line]).filter(([, line]) => /\{MAIL_NAME\}\s*$/.test(line));
        assert.deepEqual(ends, [], `${file}: ${ends.map(([n]) => n).join(', ')}`);
    }
});
