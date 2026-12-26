// Liberation Mail's installers, read from its latest release's asset names, and the one that suits a visitor. The
// build reads the release (src/lib/mail.ts) and the /mail/ page shows every installer; the page's script picks from the
// list the build gave it, only to mark the visitor's own, so the visitor's browser never calls GitHub. Plain
// JavaScript, so the page's script and the tests (test/mail-downloads.test.mjs) use it as the build does.
//
// Asset names come from Mail's release workflow and electron/updates.cjs: liberation-mail-<system>-<arch>.<format>,
// each with a <name>.sha256 beside it, and one SHA256SUMS for the lot, which the page links once, at the section's end.
// They are picked up by name, so a new platform appears here as its asset does. A Mac is Apple silicon: an Intel Mac
// build in a release is never offered, and nor are the Mac .zip files, which are the app's own updater's. An asset
// GitHub hasn't finished uploading is left out, as the app's updater leaves it out, and so is an empty one.

const NAME = /^liberation-mail-(mac|win|linux)-([A-Za-z0-9_]+)\.(dmg|exe|rpm|deb|AppImage)$/;

// The release names one processor several ways (x64 and amd64 and x86_64; arm64 and aarch64).
const ARCH = { x64: 'x86_64', x86_64: 'x86_64', amd64: 'x86_64', arm64: 'arm64', aarch64: 'arm64' };

const SYSTEM = { mac: 'Mac', win: 'Windows', linux: 'Linux' };
// Linux first: Mail is Linux first, though the page shows all three alike.
const SYSTEM_ORDER = ['linux', 'mac', 'win'];
const FORMAT_ORDER = ['dmg', 'exe', 'rpm', 'deb', 'AppImage'];
const ARCH_ORDER = ['x86_64', 'arm64'];

/** How a format is shown, and who it is for on Linux, where there is a choice: the command tabs and the file list both say. */
export const FORMAT = {
    dmg: { label: '.dmg' },
    exe: { label: '.exe' },
    rpm: { label: '.rpm', for: 'Fedora, RHEL' },
    deb: { label: '.deb', for: 'Debian, Ubuntu' },
    AppImage: { label: 'AppImage', for: 'any distribution' }
};

/** A processor as its system names it: Apple silicon on a Mac, x64 on Windows. */
export const archLabel = (system, arch) =>
    system === 'mac' ? 'Apple silicon' : system === 'win' && arch === 'x86_64' ? 'x64' : arch;

export const systemLabel = (system) => SYSTEM[system];

/** A size the way a download link shows it: whole megabytes, and never 0 MB. */
const megabytes = (bytes) => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

/**
 * The installers among a release's assets (GitHub's `assets`: name, size, browser_download_url), in the order the page
 * lists them: Linux, Mac, Windows; x86_64 before arm64.
 */
export function downloadsOf(assets) {
    const list = uploaded(assets);
    const downloads = [];
    for (const asset of list) {
        const match = NAME.exec(asset.name);
        const arch = match && ARCH[match[2]];
        if (!arch) continue;
        const [, system, , format] = match;
        if (system === 'mac' && arch !== 'arm64') continue;
        // An empty file is no installer: an upload that went wrong.
        if (asset.size === 0) continue;
        downloads.push({
            system,
            arch,
            format,
            name: asset.name,
            url: asset.browser_download_url,
            size: typeof asset.size === 'number' ? megabytes(asset.size) : undefined
        });
    }
    const rank = (d) => [SYSTEM_ORDER.indexOf(d.system), ARCH_ORDER.indexOf(d.arch), FORMAT_ORDER.indexOf(d.format)];
    return downloads.sort((a, b) => {
        const [x, y] = [rank(a), rank(b)];
        return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    });
}

/**
 * The page's line on platforms, from the installers the release has: "For Linux (x86_64, arm64), Mac (Apple silicon)
 * and Windows (x64).", in the downloads' order. With no installers (a build that couldn't read the release), all three,
 * as Mail is built for them. The unsigned Windows build's warning is the Windows part's (WINDOWS_NOTE).
 */
export function platformsLine(downloads) {
    const list = downloads.length > 0 ? downloads : [{ system: 'linux', arch: 'x86_64' }, { system: 'linux', arch: 'arm64' }, { system: 'mac', arch: 'arm64' }, { system: 'win', arch: 'x86_64' }];
    const systems = [...new Set(list.map((d) => d.system))];
    const named = systems.map((system) =>
        `${systemLabel(system)} (${[...new Set(list.filter((d) => d.system === system).map((d) => archLabel(system, d.arch)))].join(', ')})`
    );
    return `For ${named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`}.`;
}

/** Under the Windows Download button. */
export const WINDOWS_NOTE = 'The Windows build isn’t signed yet, so Windows warns the first time you run it.';

/** The SHA256SUMS file's link, when the release has one. */
export const sumsOf = (assets) => uploaded(assets).find((a) => a.name === 'SHA256SUMS')?.browser_download_url;

/** The assets GitHub serves: named, with a link, and uploaded (an upload in progress, or one that failed, is `open`). */
const uploaded = (assets) =>
    Array.isArray(assets)
        ? assets.filter((a) => typeof a?.name === 'string' && typeof a.browser_download_url === 'string' && (a.state ?? 'uploaded') === 'uploaded')
        : [];

/**
 * What the page's script picks from, as the JSON in its `<script type="application/json">`: the version and the
 * installers, without their names. Every `<` is escaped, so nothing in it (a tag with `</script>` in it,
 * say) can end the script it sits in.
 */
export const picksJson = (release) =>
    JSON.stringify({
        version: release?.version,
        downloads: (release?.downloads ?? []).map(({ system, arch, format, url, size }) => ({ system, arch, format, url, size }))
    }).replace(/</g, '\\u003c');

/**
 * The Download button for an installer: where it goes, what it says, and the line under it ("Version 0.1.1 · Apple
 * silicon · .dmg · 198 MB"). With none, it is the button to `fallback`, the release's page, and no line.
 */
export function downloadButton(main, { version, fallback }) {
    if (!main) return { href: fallback, text: 'Download from the release page', line: null };
    const facts = [version && `Version ${version}`, archLabel(main.system, main.arch), FORMAT[main.format].label, main.size].filter(Boolean);
    return { href: main.url, text: `Download for ${systemLabel(main.system)}`, line: facts.join(' · ') };
}

/**
 * The installer that suits the visitor, from what the browser says about its system; or null when it can't tell (a
 * phone or tablet, say). The page shows every installer either way: the pick only marks the visitor's own (markOf).
 *
 * `said` is what the browser gives: `userAgent`, `platform` (navigator.platform and userAgentData's, which may name the
 * processor), `architecture` (userAgentData's high-entropy value, "arm" or "x86", where Chromium gives it) and
 * `touchPoints` (navigator.maxTouchPoints: an iPad says it is a Mac, and a touch screen with a Mac's name is one).
 * A Mac gets Apple silicon. Windows on arm gets the x64 build, which it runs, unless an arm64 one is out. Linux gets the
 * build for its processor, or none (32-bit arm, or arm with no arm64 build out); the .rpm when the browser names Fedora
 * or a relative, the .deb for Ubuntu, Debian or ChromeOS, else the AppImage.
 */
export function pickDownload(downloads, said = {}) {
    const { userAgent = '', platform = '', architecture = '', touchPoints = 0 } = said;
    const all = `${platform} ${userAgent}`;
    if (/iPhone|iPad|iPod|Android/i.test(userAgent)) return null;
    let system;
    if (/Mac/i.test(all)) system = touchPoints > 1 ? undefined : 'mac';
    else if (/Win/i.test(all)) system = 'win';
    else if (/Linux|X11|CrOS/i.test(all)) system = 'linux';
    if (!system) return null;

    // 32-bit arm Linux (armv7l, as on a Raspberry Pi's 32-bit system) runs neither build: no pick, not the x86_64 one.
    if (system === 'linux' && /armv[67]/i.test(all)) return null;
    const arm = architecture ? /arm/i.test(architecture) : /aarch64|arm64|armv8/i.test(all);
    const ofSystem = downloads.filter((d) => d.system === system);
    const wanted = system === 'mac' ? 'arm64' : arm && ofSystem.some((d) => d.arch === 'arm64') ? 'arm64' : 'x86_64';
    // Windows on arm runs the x64 build; Linux on arm doesn't, so it gets no pick if there's no arm64 build.
    const ofArch = ofSystem.filter((d) => d.arch === wanted && (system !== 'linux' || arm === (wanted === 'arm64')));
    if (ofArch.length === 0) return null;
    if (system !== 'linux') return { main: ofArch[0] };

    const format = /Fedora|Red Hat|RHEL|CentOS|Rocky|Alma/i.test(userAgent)
        ? 'rpm'
        : /Ubuntu|Debian|Mint|CrOS/i.test(userAgent) ? 'deb' : 'AppImage';
    const main = ofArch.find((d) => d.format === format) ?? ofArch.find((d) => d.format === 'AppImage') ?? ofArch[0];
    return { main };
}

// The Download section: a part for each system, Linux, Mac and Windows, always all three and in that order, and in each
// an option for each processor the release has installers for. On a Mac or Windows the option is its Download button.
// On Linux it is a command to paste into a terminal, one for each package format, with the packages themselves as files
// under it: on x86_64 the commands install from Liberation Data's package repository (REPOSITORY), so the system's own
// updates bring each release, and the files are the one-off that doesn't update itself; on arm64, which the repository
// doesn't carry, the commands install the release's own files. A release with no .rpm or .deb has no command, and its
// AppImage is the button. Linux's processors are a switch (x86_64 | arm64) inside its part. The page shows all three
// parts, and without JavaScript every processor and command too, each under its own label, with no tabs or Copy drawn;
// its script turns the switch and the commands into tabs (startTabs), marks the visitor's part (markPage), and on Linux
// starts the switch on their processor (linuxStart) and the commands on their distribution.

/**
 * The command that installs a Linux package from the release, for a processor the package repository doesn't carry
 * (arm64), where it is the one-off install: dnf installs straight from the URL; apt needs the file
 * local first, so curl saves it under its own name (the name in the URL, not the one GitHub redirects to). With -f, an
 * error from the server stops the command, rather than saving its page as the .deb for apt to fail on. Undefined for a
 * format with no package manager (the AppImage).
 */
export function linuxCommand(d) {
    if (d.format === 'rpm') return `sudo dnf install ${d.url}`;
    if (d.format === 'deb') return `curl -fLO ${d.url} && sudo apt install ./${d.url.split('/').pop()}`;
    return undefined;
}

/** Where the package repository's install lines are kept, and REPOSITORY's commands come from: change them there first. */
export const PACKAGES_README = 'https://github.com/liberation-data/packages#readme';

/**
 * Installing from Liberation Data's signed package repository (packages.liberation-data.com), so `dnf upgrade` or `apt
 * upgrade` brings each release: for each package format, the systems it is for and the command that adds the repository
 * and installs Mail's package, liberation-mail. The lines are the packages README's (PACKAGES_README), as Mail's own
 * README gives them ("Installing on Linux"); the page links the README as where they are kept. The repository carries
 * x86_64 alone (`arch`), and the release's own packages, so a command is offered where the release has its package.
 */
export const REPOSITORY = {
    arch: 'x86_64',
    rpm: {
        systems: 'Fedora, RHEL and other dnf systems',
        command: 'sudo curl -fsSLo /etc/yum.repos.d/liberation-data.repo https://packages.liberation-data.com/liberation-data.repo && sudo dnf install liberation-mail'
    },
    deb: {
        systems: 'Ubuntu (22.04+) and Debian (12+)',
        command: 'sudo apt update && sudo apt install -y curl && sudo curl -fsSLo /etc/apt/keyrings/liberation-data.asc https://packages.liberation-data.com/liberation-data.asc && sudo curl -fsSLo /etc/apt/sources.list.d/liberation-data.sources https://packages.liberation-data.com/liberation-data.sources && sudo apt update && sudo apt install liberation-mail'
    }
};

/** An option's key: its system and processor. */
const keyOf = (d) => `${d.system}-${d.arch}`;

/**
 * What to mark for a pick (pickDownload's): the visitor's part (`system`), their option (`key`, its system and
 * processor), and the format whose command the Linux commands start on; null for none, and nothing is marked.
 */
export const markOf = (pick) => (pick ? { system: pick.main.system, key: keyOf(pick.main), format: pick.main.format } : null);

/**
 * Marks the visitor's part in `doc` (the page, or anything with querySelectorAll): each `[data-part]` gets the class
 * is-mine when it is theirs, and its "This computer" label (`[data-mine]`) shows only then. Every other mark is cleared
 * first, so a later pick moves it, and null clears it. Only the mark changes: no part is hidden, shown or moved.
 */
export function markPage(doc, mark) {
    for (const el of doc.querySelectorAll('[data-part]')) {
        const is = el.dataset.part === mark?.system;
        el.classList.toggle('is-mine', is);
        const label = el.querySelector('[data-mine]');
        if (label) label.hidden = !is;
    }
}

/**
 * The Linux processor the switch starts on, of the option `keys` it has: the visitor's when the pick is a Linux one the
 * release has, else x86_64, else the first.
 */
export const linuxStart = (mark, keys) =>
    keys.includes(mark?.key) ? mark.key : keys.includes('linux-x86_64') ? 'linux-x86_64' : keys[0];

/** Copy's glyph, and the check it turns into for a moment once it has copied: stroke paths on a 24 px grid. */
export const COPY_ICON = 'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1';
export const COPIED_ICON = 'M5 12.5l4.5 4.5L19 7.5';

/** A file as the page lists it: its link and format, who it is for, and its size. */
const fileOf = (d) => ({ href: d.url, format: FORMAT[d.format].label, for: FORMAT[d.format].for, size: d.size });

/**
 * Every option, in the downloads' order: its key, its system and processor; on Linux its `commands` ({ format, distro,
 * systems, command }: `distro` the tab's short name, as the file list says it, `systems` the label's full one), and
 * `updates`, true when they install from the package repository (x86_64) and false when they install the release's
 * files (arm64); the Download `button` (downloadButton's) where there is no command; and on Linux its `files`, the
 * packages under the commands.
 */
export function optionsOf(downloads, { version, fallback }) {
    const keys = [...new Set(downloads.map(keyOf))];
    return keys.map((key) => {
        const ofKey = downloads.filter((d) => keyOf(d) === key);
        const { system, arch } = ofKey[0];
        const updates = system === 'linux' && arch === REPOSITORY.arch;
        const commands = system === 'linux'
            ? ofKey.flatMap((d) => {
                const command = linuxCommand(d);
                if (!command) return [];
                const distro = FORMAT[d.format].for;
                return [updates ? { format: d.format, distro, ...REPOSITORY[d.format] } : { format: d.format, distro, systems: distro, command }];
            })
            : [];
        if (commands.length === 0) {
            const main = ofKey.find((d) => d.format === 'AppImage') ?? ofKey[0];
            return { key, system, arch, label: archLabel(system, arch), commands, updates: false, button: downloadButton(main, { version, fallback }), files: [] };
        }
        return { key, system, arch, label: archLabel(system, arch), commands, updates, files: ofKey.map(fileOf) };
    });
}

/**
 * The section's three parts, Linux, Mac and Windows, always all three and in that order: each its `system`, its `name`
 * and its `options` (optionsOf's). A system the release has no installer for has no options, and the page links the
 * release's page there instead. Linux names its processor in the card's head: `archs` is true when it has two, for the
 * switch between them, and `arch` is the one's name when it has only one, shown as plain text where the switch would be.
 */
export function partsOf(downloads, { version, fallback }) {
    const options = optionsOf(downloads, { version, fallback });
    return SYSTEM_ORDER.map((system) => {
        const own = options.filter((o) => o.system === system);
        const linux = system === 'linux';
        return { system, name: systemLabel(system), options: own, archs: linux && own.length > 1, arch: linux && own.length === 1 ? own[0].label : undefined };
    });
}

/**
 * Where an arrow, Home or End key moves in a tab list of `count` tabs, from the tab at `at`, wrapping at either end; or
 * undefined for any other key, which the tab list leaves alone.
 */
export function tabStep(key, at, count) {
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: count - 1 }[key];
    return to === undefined ? undefined : (to + count) % count;
}

/**
 * Chooses `tab` in its tab list (Linux's processors, or a command block's distributions; both work alike): it alone is
 * aria-selected and in the Tab order, and only its panel (its aria-controls) is shown. `doc` is the document.
 */
export function chooseTab(tab, doc) {
    for (const t of tab.parentElement.querySelectorAll('[role="tab"]')) {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = doc.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
    }
}

/**
 * Starts every tab list in `doc` on its selected tab, hiding the other panels. The page renders every panel shown, so
 * without JavaScript every processor's commands and files can still be read. With it, the page's head marks `<html>`
 * with the class `js` before the first paint, and its CSS hides the panels that don't start selected (`data-tab-off`)
 * until this has run, so nothing shows and then folds away; once the panels carry their own `hidden`, it adds
 * `tabs-on`, which ends that rule, and the tabs alone decide.
 */
export function startTabs(doc) {
    for (const list of doc.querySelectorAll('[role="tablist"]')) {
        const tab = list.querySelector('[role="tab"][aria-selected="true"]');
        if (tab) chooseTab(tab, doc);
    }
    doc.documentElement.classList.add('tabs-on');
}

/**
 * The page head's inline script, run before the first paint: it marks `<html>` with `js` (startTabs). The page's own
 * script is a module, and the browser runs it before DOMContentLoaded; so if `tabs-on` isn't set by then, the module
 * failed to load or threw first, and this takes `js` away again: the page falls back to its no-JS form, every panel
 * shown under its own label, rather than tabs that do nothing and panels nothing can reach.
 */
export const JS_MARK =
    "(function(){var h=document.documentElement;h.classList.add('js');" +
    "document.addEventListener('DOMContentLoaded',function(){if(!h.classList.contains('tabs-on'))h.classList.remove('js');});})();";

/**
 * Puts `text` in the live `region` so it is said: the same text twice running (Copy clicked again) gets a no-break
 * space, as a region whose text doesn't change says nothing.
 */
export const announce = (region, text) => {
    region.textContent = region.textContent === text ? `${text}\u00a0` : text;
};

/**
 * Copies `text`, and says whether it did. The clipboard first; outside a secure context, or with its permission denied,
 * the older copy from a hidden text area, after which the focus goes back where it was (Copy), not to the page's start.
 * `clipboard` is navigator.clipboard, which may be undefined; `doc` is the document.
 */
export async function copyText(text, { clipboard, doc }) {
    try {
        await clipboard.writeText(text);
        return true;
    } catch {
        const was = doc.activeElement;
        const area = doc.createElement('textarea');
        area.value = text;
        area.readOnly = true;
        area.style.cssText = 'position: fixed; top: 0; opacity: 0;';
        doc.body.append(area);
        area.select();
        try {
            return doc.execCommand('copy');
        } catch {
            return false;
        } finally {
            area.remove();
            was?.focus?.({ preventScroll: true });
        }
    }
}
