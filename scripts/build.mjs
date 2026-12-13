// Builds dist/ with the artifact's published layout:
//   index.html, app.js, dof.js, rules/validators.js, rules/rulebook.json
// plus dist/dev.html, the same page with an in-memory stand-in for the platform (never published).
import { mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync, readdirSync } from 'node:fs';

const out = 'dist';
// Empty dist/ without removing the folder itself (on Windows a local server may hold it open).
mkdirSync(out, { recursive: true });
for (const f of readdirSync(out)) rmSync(`${out}/${f}`, { recursive: true, force: true });
mkdirSync(`${out}/rules`, { recursive: true });

copyFileSync('app/index.html', `${out}/index.html`);
copyFileSync('app/app.js', `${out}/app.js`);
copyFileSync('app/dof.js', `${out}/dof.js`);
copyFileSync('src/rules/validators.js', `${out}/rules/validators.js`);
copyFileSync('src/rules/rulebook.json', `${out}/rules/rulebook.json`);

const tag = '<script type="module" src="app.js"></script>';
const html = readFileSync('app/index.html', 'utf8');
if (!html.includes(tag)) throw new Error('app/index.html: module script tag not found');
writeFileSync(`${out}/dev.html`, html.replace(tag, `<script src="mock-claude.js"></script>\n${tag}`));
copyFileSync('app/dev/mock-claude.js', `${out}/mock-claude.js`);

console.log('dist/ ready. Publish: index.html, app.js, dof.js, rules/validators.js, rules/rulebook.json. Local test: dist/dev.html');
