// Liberation Mail's installers, read from its latest release's asset names, and the one to offer a visitor first. The
// build reads the release (src/lib/mail.ts); the /mail/ page's script picks from the list the build gave it, so the
// visitor's browser never calls GitHub. Plain JavaScript, so the page's script and the tests (test/mail-downloads.test.mjs)
// use it as the build does.
//
// Asset names come from Mail's release workflow and electron/updates.cjs: liberation-mail-<system>-<arch>.<format>, each
// with a <name>.sha256 beside it, and one SHA256SUMS for the lot. They are picked up by name, so a new platform appears
// here as its asset does. A Mac is Apple silicon: an Intel Mac build in a release is never offered, and nor are the Mac
// .zip files, which are the app's own updater's. An asset GitHub hasn't finished uploading is left out, as the app's
// updater leaves it out, and so is an empty one.

const NAME = /^liberation-mail-(mac|win|linux)-([A-Za-z0-9_]+)\.(dmg|exe|rpm|deb|AppImage)$/;

// The release names one processor several ways (x64 and amd64 and x86_64; arm64 and aarch64).
const ARCH = { x64: 'x86_64', x86_64: 'x86_64', amd64: 'x86_64', arm64: 'arm64', aarch64: 'arm64' };

const SYSTEM = { mac: 'Mac', win: 'Windows', linux: 'Linux' };
const SYSTEM_ORDER = ['mac', 'win', 'linux'];
const FORMAT_ORDER = ['dmg', 'exe', 'rpm', 'deb', 'AppImage'];
const ARCH_ORDER = ['x86_64', 'arm64'];

/** How a format is shown, and who it is for on Linux, where there is a choice. */
export const FORMAT = {
    dmg: { label: '.dmg' },
    exe: { label: '.exe' },
    rpm: { label: '.rpm', for: 'Fedora' },
    deb: { label: '.deb', for: 'Ubuntu, Debian' },
    AppImage: { label: 'AppImage', for: 'any distribution' }
};

/** A processor as its system names it: Apple silicon on a Mac, x64 on Windows. */
export const archLabel = (system, arch) =>
    system === 'mac' ? 'Apple silicon' : system === 'win' && arch === 'x86_64' ? 'x64' : arch;

export const systemLabel = (system) => SYSTEM[system];

/** A size the way a download link shows it: whole megabytes, and never 0 MB. */
const megabytes = (bytes) => `${Math.max(1, Math.round(bytes / 1_000_000))} MB`;

/**
 * The installers among a release's assets (GitHub's `assets`: name, size, browser_download_url), each with its checksum
 * file's link when the release has one, in the order the page lists them: Mac, Windows, Linux; x86_64 before arm64.
 */
export function downloadsOf(assets) {
    const list = uploaded(assets);
    const url = (name) => list.find((a) => a.name === name)?.browser_download_url;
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
            size: typeof asset.size === 'number' ? megabytes(asset.size) : undefined,
            sum: url(`${asset.name}.sha256`)
        });
    }
    const rank = (d) => [SYSTEM_ORDER.indexOf(d.system), ARCH_ORDER.indexOf(d.arch), FORMAT_ORDER.indexOf(d.format)];
    return downloads.sort((a, b) => {
        const [x, y] = [rank(a), rank(b)];
        return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
    });
}

/**
 * The page's line on platforms, from the installers the release has: "For Mac (Apple silicon), Windows (x64) and Linux
 * (x86_64, arm64).", in the downloads' order, and the unsigned Windows build's warning only when there is a Windows build.
 * With no installers (a build that couldn't read the release), all three, as Mail is built for them.
 */
export function platformsLine(downloads) {
    const list = downloads.length > 0 ? downloads : [{ system: 'mac', arch: 'arm64' }, { system: 'win', arch: 'x86_64' }, { system: 'linux', arch: 'x86_64' }, { system: 'linux', arch: 'arm64' }];
    const systems = [...new Set(list.map((d) => d.system))];
    const named = systems.map((system) =>
        `${systemLabel(system)} (${[...new Set(list.filter((d) => d.system === system).map((d) => archLabel(system, d.arch)))].join(', ')})`
    );
    const line = `For ${named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`}.`;
    return systems.includes('win') ? `${line} The Windows build isn’t signed yet, so Windows warns the first time you run it.` : line;
}

/** The SHA256SUMS file's link, when the release has one. */
export const sumsOf = (assets) => uploaded(assets).find((a) => a.name === 'SHA256SUMS')?.browser_download_url;

/** The assets GitHub serves: named, with a link, and uploaded (an upload in progress, or one that failed, is `open`). */
const uploaded = (assets) =>
    Array.isArray(assets)
        ? assets.filter((a) => typeof a?.name === 'string' && typeof a.browser_download_url === 'string' && (a.state ?? 'uploaded') === 'uploaded')
        : [];

/**
 * What the page's script picks from, as the JSON in its `<script type="application/json">`: the version and the
 * installers, without their names and checksums. Every `<` is escaped, so nothing in it (a tag with `</script>` in it,
 * say) can end the script it sits in.
 */
export const picksJson = (release) =>
    JSON.stringify({
        version: release?.version,
        downloads: (release?.downloads ?? []).map(({ system, arch, format, url, size }) => ({ system, arch, format, url, size }))
    }).replace(/</g, '\\u003c');

/**
 * The Download button for a pick: where it goes, what it says, and the line under it (text, and links to the other
 * formats as `{ href, text }`). With no pick, it is the button to `fallback`, the release's page, and no line.
 */
export function downloadButton(pick, { version, fallback }) {
    if (!pick) return { href: fallback, text: 'Download from the release page', line: null };
    const { main, also } = pick;
    const facts = [version && `Version ${version}`, archLabel(main.system, main.arch), FORMAT[main.format].label, main.size].filter(Boolean);
    // Text and links in turn: the other formats' links, each with who it's for.
    const line = [facts.join(' · ')];
    also.forEach((d, i) => {
        line[line.length - 1] += i === 0 ? '. Or get the ' : i === also.length - 1 ? ' or the ' : ', the ';
        line.push({ href: d.url, text: FORMAT[d.format].label }, ` (${FORMAT[d.format].for})`);
    });
    if (also.length > 0) line[line.length - 1] += '.';
    return { href: main.url, text: `Download for ${systemLabel(main.system)}`, line };
}

/**
 * The installer to offer first, from what the browser says about its system, and on Linux the other formats for the same
 * processor; or null when it can't tell (a phone or tablet, say), and the page offers them all alike.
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
    if (system !== 'linux') return { main: ofArch[0], also: [] };

    const format = /Fedora|Red Hat|RHEL|CentOS|Rocky|Alma/i.test(userAgent)
        ? 'rpm'
        : /Ubuntu|Debian|Mint|CrOS/i.test(userAgent) ? 'deb' : 'AppImage';
    const main = ofArch.find((d) => d.format === format) ?? ofArch.find((d) => d.format === 'AppImage') ?? ofArch[0];
    return { main, also: ofArch.filter((d) => d !== main) };
}

// The Download section's options, one for each system and processor the release has installers for. On a Mac or
// Windows the option is its Download button. On Linux it is a command to paste into a terminal, one for each package
// format, with the packages themselves as downloads under it; a release with no .rpm or .deb has no command, and its
// AppImage is the button. The page renders every option hidden; its script shows the visitor's (optionKey), and with
// none, or without JavaScript, the section's button to the release page stays.

/** Who a package's command is for, by format. */
const DISTRO = { rpm: 'Fedora, RHEL', deb: 'Debian, Ubuntu' };

/**
 * The command that installs a Linux package from the release: dnf installs straight from the URL; apt needs the file
 * local first, so curl saves it under its own name (the name in the URL, not the one GitHub redirects to). With -f, an
 * error from the server stops the command, rather than saving its page as the .deb for apt to fail on. Undefined for a
 * format with no package manager (the AppImage).
 */
export function linuxCommand(d) {
    if (d.format === 'rpm') return `sudo dnf install ${d.url}`;
    if (d.format === 'deb') return `curl -fLO ${d.url} && sudo apt install ./${d.url.split('/').pop()}`;
    return undefined;
}

/** An option's key: its system and processor. */
const keyOf = (d) => `${d.system}-${d.arch}`;

/** The option to show for a pick (pickDownload's), and on Linux the format whose command it starts on; null for none. */
export const optionKey = (pick) => (pick ? { key: keyOf(pick.main), format: pick.main.format } : null);

/**
 * Every option, in the downloads' order: its key, its system and processor; on Linux its `commands` ({ format, distro,
 * command }) and `packages`, the line of downloads under them; and the Download `button` (downloadButton's) where
 * there is no command.
 */
export function optionsOf(downloads, { version, fallback }) {
    const keys = [...new Set(downloads.map(keyOf))];
    return keys.map((key) => {
        const ofKey = downloads.filter((d) => keyOf(d) === key);
        const { system, arch } = ofKey[0];
        const commands = system === 'linux'
            ? ofKey.flatMap((d) => (linuxCommand(d) ? [{ format: d.format, distro: DISTRO[d.format], command: linuxCommand(d) }] : []))
            : [];
        if (commands.length === 0) {
            const main = ofKey.find((d) => d.format === 'AppImage') ?? ofKey[0];
            return { key, system, arch, commands, button: downloadButton({ main, also: [] }, { version, fallback }) };
        }
        return { key, system, arch, commands, packages: packagesLine(ofKey) };
    });
}

/**
 * The line of downloads under the Linux commands, as text and links (`{ href, text }`): "Or download the .rpm
 * (170 MB), the .deb (183 MB) or the AppImage (213 MB, for any distribution)."
 */
function packagesLine(list) {
    const line = ['Or download the '];
    list.forEach((d, i) => {
        if (i > 0) line.push(i === list.length - 1 ? ' or the ' : ', the ');
        const facts = [d.size, d.format === 'AppImage' && `for ${FORMAT.AppImage.for}`].filter(Boolean);
        line.push({ href: d.url, text: FORMAT[d.format].label }, facts.length > 0 ? ` (${facts.join(', ')})` : '');
    });
    line.push('.');
    // Joined, so the text between two links is one string.
    return line.reduce((parts, part) => {
        if (typeof part === 'string' && typeof parts.at(-1) === 'string') parts[parts.length - 1] += part;
        else parts.push(part);
        return parts;
    }, []);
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
