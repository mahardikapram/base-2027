// Membangun src/ui.js dari ui/app.html dan ui/login.html. Jalankan: node build-ui.mjs
import fs from 'fs';
const app = fs.readFileSync('ui/app.html', 'utf8').trimEnd();
const login = fs.readFileSync('ui/login.html', 'utf8').trimEnd();
fs.writeFileSync('src/ui.js', 'export const LOGIN = (msg) => ' + JSON.stringify(login) + '.replace("{{MSG}}", msg || "");\nexport const APP = ' + JSON.stringify(app) + ';\n');
