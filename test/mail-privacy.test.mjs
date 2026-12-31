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
    assert.match(text, /This is off until you turn on Summarise long conversations in Settings › On-device AI/);
    // When (mail#788): recent conversations ahead of time, older ones when opened, as Settings › On-device AI says.
    assert.doesNotMatch(text, /while you have a long conversation open/);
    assert.match(text, /while Fornax4j is running, \{MAIL_NAME\} summarises long conversations from the last 90 days ahead of time, and older ones when you open them/);
    assert.match(text, /keeps the summary on your computer/);
    assert.match(text, /Turning summaries off deletes the summaries it kept/);
    assert.match(text, /a model running on the same computer, through Fornax4j/);
    assert.match(text, /Nothing is sent off your computer/);
    assert.match(text, /never used to train AI models/);
    // The other AI features.
    assert.match(text, /other AI features come later, and are off until you turn them on/);
    assert.match(text, /use a cloud model only if you choose one\. They never train models/);
});

test('the Mail privacy policy is dated no earlier than summaries written ahead of time (mail#788)', () => {
    const updated = PAGE.match(/const UPDATED = '(\d{4}-\d{2}-\d{2})'/)?.[1];
    assert.ok(updated && updated >= '2026-12-31', `Last updated ${updated}`);
});

test('the Mail privacy policy says that rules move mail in Gmail, and what is kept of it (mail#428)', () => {
    assert.match(text, /Apart from the three changes below, it changes your Gmail only when you act/);
    assert.match(text, /It makes three changes without you acting each time/);
    assert.match(text, /If you choose Always keep in Inbox for a sender, \{MAIL_NAME\} makes a rule/);
    assert.match(text, /what is there now, and new mail as it arrives\. It asks you first/);
    assert.match(text, /puts back in Gmail what no rule keeps any more, unless you have moved it since/);
    assert.match(text, /and the record of what your rules moved in its Gmail/);
});

test('the Mail privacy policy names summaries wherever it says what Mail keeps, uses and deletes', () => {
    // Where mail goes: summaries go to Fornax4j on the same computer, which is no transfer off it.
    assert.match(text, /If you turn on summaries, a long conversation goes to Fornax4j, which runs on the same computer, so it doesn’t leave it: see <a href="#ai">AI<\/a>/);
    assert.match(text, /<h2 id="ai">AI<\/h2>/);
    // What it keeps on the computer, and what signing out deletes.
    assert.match(text, /its search index, its summaries and any contacts/);
    assert.match(text, /mail, files, search index, summaries, contacts and sender pictures/);
    // What Gmail data is used for: meeting invitations and summaries too.
    assert.match(text, /to send meeting invitations you make and count the guests’ replies to them, and, if you turn it on, to summarise long conversations/);
    // What a summary is given, and that nothing leaves the computer.
    assert.match(text, /sender name, whom it was sent to, date and its own words: what it quotes from earlier messages in the conversation, and its signature, are left out\), and the names your mail calls you by, to a model running on the same computer/);
    assert.match(text, /keeps the summary on your computer, with the words of the mail it rests on/);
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
    assert.match(HOME, /It can summarise long conversations on a model that runs there too/);
    assert.match(HOME, /Summaries are off until you turn them on, in Settings › On-device AI/);
    assert.match(HOME, /Summaries already run this way, and the other intelligent features will too, in a later release/);
    assert.match(HOME, /The line-up, with summaries the first to run:/);
    assert.match(HOME, /later: 'Summaries now; search and writing in a later release'/);
    assert.match(HOME, /with conversation summaries on a local model; intelligent search and AI-assisted writing follow in later releases/);
    assert.match(HOME, /Intelligent search and AI-assisted writing follow in later releases/);
});

test('no line of the Mail pages ends in {MAIL_NAME}, where JSX drops the space before the next line\'s word', () => {
    for (const file of ['src/pages/mail/privacy.astro', 'src/pages/mail/index.astro']) {
        const ends = readFileSync(file, 'utf8').split('\n').map((line, i) => [i + 1, line]).filter(([, line]) => /\{MAIL_NAME\}\s*$/.test(line));
        assert.deepEqual(ends, [], `${file}: ${ends.map(([n]) => n).join(', ')}`);
    }
});

test('the Mail pages name what Mail sends to others, and which job names its model today', () => {
    assert.match(text, /never transferred to anyone, but for the mail you send, which goes to the people you send it to, meeting invitations included, and what looking up sender pictures sends/);
    assert.match(HOME, /Each job gets its own model, named beside the result: summaries already do; the others will when they come\./);
    assert.doesNotMatch(HOME, /sized for your machine/);
});

test('the site home page says Mail summarises conversations now, as the /mail/ page does', () => {
    const site = readFileSync('src/pages/index.astro', 'utf8').replace(/\s+/g, ' ');
    assert.doesNotMatch(site, /Intelligent search, summaries and AI-assisted writing/);
    assert.match(site, /An early release is out to try\. It can summarise long conversations on a model that runs on your computer too\. Intelligent search and AI-assisted writing follow in later releases\./);
});

test('the Mail privacy policy names every use of Google contacts that the verification form gives (mail#790)', () => {
    assert.match(text, /to suggest people as you write, to find people when you search, to show their photo beside their mail and, on their card, the name you gave them\. It never changes them\./);
});

test('the Mail privacy policy says how data is protected, how long it is kept, and which model summarises (Google\'s review)', () => {
    assert.match(text, /<h2 id="protection">How your data is protected and how long it is kept<\/h2>/);
    assert.match(text, /talks to Google only over encrypted connections \(HTTPS\)/);
    assert.match(text, /sets it so only your user account can open it: by its permissions on Linux and macOS, and by its access list on Windows/);
    assert.match(text, /doesn’t encrypt these folders itself, so we recommend turning on your computer’s disk encryption/);
    assert.match(text, /A message deleted for good in Gmail, by you or by Gmail emptying its Trash or Spam, is deleted from your computer the next time/);
    assert.match(text, /We hold no copy, so there is nothing for us to delete/);
    assert.match(text, /that file isn’t encrypted/);
    // What signing out deletes beyond the data folder (mail#814, mail#819, mail#826).
    assert.match(text, /the copies \{MAIL_NAME\}’s window kept of that account’s drafts and of its messages waiting to send, the files you opened from that account’s mail, and the window’s cache/);
    assert.match(text, /is erased the first time 0\.1\.10 or later starts/);
    // The model, from its maker, run locally.
    assert.match(text, /The model for summaries is Gemma 4 E4B, made by Google, and run on your computer by Fornax4j/);
    assert.match(text, /never one elsewhere on your network\. Your mail is never shared with the model’s maker, or with anyone else, to run it, and is never used to train a model/);
});
