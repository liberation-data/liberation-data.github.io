// The four elements' marks, as stroke paths on a 24 px grid: the same drawings as the footer's elements strip, from its
// one source (shared/elements-footer/elements.json). The home page's project cards and the Liberation Mail page draw them.
import SHARED from '../../shared/elements-footer/elements.json';

export const ICONS: Record<string, string[]> = Object.fromEntries(SHARED.elements.map((e) => [e.id, e.paths]));
