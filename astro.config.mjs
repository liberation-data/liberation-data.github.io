// @ts-check
import { defineConfig } from 'astro/config';
import remarkCharts from './src/plugins/remark-charts.mjs';
import remarkVideos from './src/plugins/remark-videos.mjs';

// liberation-data.com: the organization's own Pages site, so every other liberation-data repository's Pages site
// (Desk, at /desk/) is served beneath it. public/ carries the CNAME, .nojekyll (Pages would otherwise drop _astro/)
// and the redirects from the 2018 site's addresses. Blog posts may hold charts and
// videos: see src/plugins.
export default defineConfig({
    site: 'https://liberation-data.com',
    trailingSlash: 'ignore',
    markdown: { remarkPlugins: [remarkCharts, remarkVideos] }
});
