import { downloadsOf, sumsOf } from './mail-downloads.mjs';

// The app's name, as the app and its Google sign-in (the OAuth consent screen) show it: the two must match exactly. The
// two /mail/ pages and the home page take it from here, so a new name is a change to this line alone.
export const MAIL_NAME = 'Liberation Mail';

// Where the app's source lives, linked from the /mail/ page and the home page.
export const MAIL_SOURCE = 'https://github.com/liberation-data/mail';

// The latest release's page on GitHub: the /mail/ page's Download button when the build couldn't read the release. (When
// it could, the button leads to that release's own page until the page's script picks an installer.)
export const MAIL_RELEASES = `${MAIL_SOURCE}/releases/latest`;

const MAIL_REPO = 'liberation-data/mail';

/** One installer in the release: its system, processor and format, where GitHub serves it, its size and checksum file. */
export interface MailDownload {
    system: 'mac' | 'win' | 'linux';
    arch: 'x86_64' | 'arm64';
    format: 'dmg' | 'exe' | 'rpm' | 'deb' | 'AppImage';
    name: string;
    url: string;
    size?: string;
    sum?: string;
}

/** Mail's latest release: its version, its page, its installers and the file of all their checksums. */
export interface MailRelease {
    version: string;
    url: string;
    downloads: MailDownload[];
    sums?: string;
}

async function fetchMailRelease(): Promise<MailRelease | undefined> {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
    if (process.env.GITHUB_TOKEN) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }
    // `releases/latest` is GitHub's newest published release that is neither a draft nor a pre-release.
    const response = await fetch(`https://api.github.com/repos/${MAIL_REPO}/releases/latest`, { headers, signal: AbortSignal.timeout(10_000) });
    if (!response.ok) {
        console.warn(`Liberation Mail's latest release: GitHub answered ${response.status}, so /mail/ links the releases page.`);
        return undefined;
    }
    const release = await response.json();
    const version = typeof release?.tag_name === 'string' ? release.tag_name.replace(/^v/, '') : undefined;
    if (!version || typeof release.html_url !== 'string') {
        return undefined;
    }
    const downloads = downloadsOf(release.assets) as MailDownload[];
    // A release with no installer is no download: the page falls back to the releases page.
    return downloads.length > 0 ? { version, url: release.html_url, downloads, sums: sumsOf(release.assets) } : undefined;
}

let release: Promise<MailRelease | undefined> | undefined;

/**
 * Mail's latest release and its installers, read from GitHub once per build (with GITHUB_TOKEN if it's set, given up
 * after 10 s): the daily build keeps it fresh, and a visitor's browser never calls GitHub. If the build can't reach
 * GitHub, or the release has no installers, there is none, and the page's Download button leads to the releases page;
 * the build's log says why, when it couldn't read the release.
 */
export function mailRelease(): Promise<MailRelease | undefined> {
    release ??= fetchMailRelease().catch((error) => {
        console.warn(`Liberation Mail's latest release: ${error?.message ?? error}, so /mail/ links the releases page.`);
        return undefined;
    });
    return release;
}
