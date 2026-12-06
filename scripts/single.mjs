// Builds MatFuel as ONE self-contained file: single/index.html (code, styles, fonts and icons all inside).
// Upload that one file to GitHub Pages (or anywhere). The team server's address is one line near the top.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

execSync('npx vite build --outDir single-build --emptyOutDir', { stdio: 'inherit', env: { ...process.env, SINGLE: '1', BASE_PATH: './' } });
let html = readFileSync('single-build/index.html', 'utf8');
const data = (file, mime) => `data:${mime};base64,${readFileSync(`public/${file}`).toString('base64')}`;

// fonts and icons from public/ become data: URLs
html = html.replace(/url\((["']?)(?:\.\/|\/)?fonts\/([\w-]+\.woff2)\1\)/g, (_, q, f) => `url("${data(`fonts/${f}`, 'font/woff2')}")`);
html = html.replace(/href="(?:\.\/|\/)?icons\/favicon\.svg"/, `href="${data('icons/favicon.svg', 'image/svg+xml')}"`);
html = html.replace(/href="(?:\.\/|\/)?icons\/apple-touch-icon\.png"/, `href="${data('icons/apple-touch-icon.png', 'image/png')}"`);
// the editable server address goes inline, right at the top where it's easy to find
const cfg = readFileSync('public/config.js', 'utf8');
html = html.replace(/<script src="[^"]*config\.js"><\/script>/, `<script>\n${cfg}</script>`);

const tags = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
const left = tags.match(/(?:src|href)="(?!data:|https?:|#)[^"]+"/g) || [];
if (left.length) throw new Error(`Still points at other files: ${left.join(', ')}`);
mkdirSync('single', { recursive: true });
writeFileSync('single/index.html', html);
console.log(`single/index.html: ${(html.length / 1024).toFixed(0)} KB, one file, nothing else needed.`);
