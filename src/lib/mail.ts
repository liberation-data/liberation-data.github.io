// The app's name, as the app and its Google sign-in (the OAuth consent screen) show it: the two must match exactly. The
// two /mail/ pages and the home page take it from here, so a new name is a change to this line alone.
export const MAIL_NAME = 'Liberation Mail';

// Where the app's source lives, linked from the /mail/ page and the home page.
export const MAIL_SOURCE = 'https://github.com/liberation-data/mail';

// The latest release's page, for its notes. Every download below is the latest release's too: the builds' file names
// carry no version, so these links never change from one release to the next.
export const MAIL_RELEASES = `${MAIL_SOURCE}/releases/latest`;
export const MAIL_CHECKSUMS = `${MAIL_SOURCE}/releases/latest/download/SHA256SUMS`;

export type MailSystem = 'mac' | 'windows' | 'linux';

export interface MailDownload {
    readonly id: string;
    readonly system: MailSystem;
    /** What a visitor picks it by: the system, then the package and processor where there is a choice. */
    readonly label: string;
    /** The same under its system's heading, where the system goes without saying. */
    readonly short: string;
    readonly file: string;
    readonly arm: boolean;
}

const file = (name: string): string => `${MAIL_SOURCE}/releases/latest/download/${name}`;

// Every build, as the release names them. No Intel Mac: Apple silicon only.
const BUILDS: readonly Omit<MailDownload, 'file'>[] = [
    { id: 'mac-arm64.dmg', system: 'mac', label: 'Mac (Apple silicon)', short: 'Apple silicon, .dmg', arm: true },
    { id: 'win-x64.exe', system: 'windows', label: 'Windows (x64)', short: 'x64, .exe', arm: false },
    { id: 'linux-x86_64.AppImage', system: 'linux', label: 'Linux AppImage (x86_64)', short: 'AppImage, x86_64', arm: false },
    { id: 'linux-arm64.AppImage', system: 'linux', label: 'Linux AppImage (arm64)', short: 'AppImage, arm64', arm: true },
    { id: 'linux-x86_64.rpm', system: 'linux', label: 'Linux .rpm (x86_64)', short: '.rpm for Fedora and RHEL, x86_64', arm: false },
    { id: 'linux-aarch64.rpm', system: 'linux', label: 'Linux .rpm (aarch64)', short: '.rpm for Fedora and RHEL, aarch64', arm: true },
    { id: 'linux-amd64.deb', system: 'linux', label: 'Linux .deb (amd64)', short: '.deb for Debian and Ubuntu, amd64', arm: false },
    { id: 'linux-arm64.deb', system: 'linux', label: 'Linux .deb (arm64)', short: '.deb for Debian and Ubuntu, arm64', arm: true }
];

export const MAIL_DOWNLOADS: readonly MailDownload[] = BUILDS.map((b) => ({ ...b, file: file(`liberation-mail-${b.id}`) }));

/** A download's checksum, beside it in the release. */
export const checksumOf = (download: MailDownload): string => `${download.file}.sha256`;

/**
 * The download for the visitor's system, from what the browser says about it, or null when it can't tell (a phone, say):
 * then the page offers them all alike. `platform` is every platform string the browser gives (userAgentData's and
 * navigator.platform), and `touchPoints` its navigator.maxTouchPoints: an iPad says it is a Mac, and a touch screen with
 * a Mac's name is one. A Mac is Apple silicon. Linux gets the AppImage, which runs on any distribution; arm when the
 * browser says so. Windows on arm gets the x64 build, which Windows runs.
 */
export function pickDownload(userAgent: string, platform = '', touchPoints = 0): MailDownload | null {
    const said = `${platform} ${userAgent}`;
    const find = (id: string): MailDownload | null => MAIL_DOWNLOADS.find((d) => d.id === id) ?? null;
    if (/iPhone|iPad|Android/i.test(userAgent)) return null;
    if (/Mac/i.test(said) && touchPoints > 1) return null;
    if (/Mac/i.test(said)) return find('mac-arm64.dmg');
    if (/Win/i.test(said)) return find('win-x64.exe');
    if (/Linux|X11|CrOS/i.test(said)) return find(/aarch64|arm64|armv8/i.test(said) ? 'linux-arm64.AppImage' : 'linux-x86_64.AppImage');
    return null;
}
