// The four elements' marks, as stroke paths on a 24 px grid: the same drawings as the footer's elements strip
// (src/layouts/Base.astro). The home page's project cards and the Liberation Mail page draw them.
export const ICONS: Record<string, string[]> = {
    fire: ['M12 2.5c.6 3.4 4.8 5.6 4.8 10.6a4.8 4.8 0 0 1-9.6 0c0-2.3 1-3.8 2.2-5 .2 1.6.9 2.6 1.9 3.1-.6-3.2-.1-6.2.7-8.7Z', 'M12 21.5a2.4 2.4 0 0 1-2.4-2.4c0-1.6 1.4-2.4 2.4-3.9 1 1.5 2.4 2.3 2.4 3.9a2.4 2.4 0 0 1-2.4 2.4Z'],
    water: ['M2.5 9c1.6 0 2.4-1.5 3.9-1.5S8.7 9 10.3 9s2.4-1.5 3.8-1.5S16.5 9 18 9s2.4-1.5 3.5-1.5', 'M2.5 13.5c1.6 0 2.4-1.5 3.9-1.5s2.3 1.5 3.9 1.5 2.4-1.5 3.8-1.5 2.4 1.5 3.9 1.5 2.4-1.5 3.5-1.5', 'M2.5 18c1.6 0 2.4-1.5 3.9-1.5S8.7 18 10.3 18s2.4-1.5 3.8-1.5S16.5 18 18 18s2.4-1.5 3.5-1.5'],
    air: ['M3 8.5h11.5a2.7 2.7 0 1 0-2.7-2.7', 'M3 12.5h16a2.7 2.7 0 1 1-2.7 2.7', 'M3 16.5h7.5a2.2 2.2 0 1 1-2.2 2.2'],
    earth: ['M2.5 19.5 9 9l3.2 5.1L15 10l6.5 9.5Z', 'm7.2 12 1.8 1.4 1.4-1.2']
};
