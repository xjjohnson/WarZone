// Builds the Pages site: V2 at the root and V1 (Classic) at /classic/. Also used as the Android web root until V2 ships.
import { cpSync, rmSync, mkdirSync, existsSync } from 'node:fs';
const root = new URL('..', import.meta.url).pathname;
const site = root + 'site';
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });
cpSync(root + 'apps/web/dist', site, { recursive: true });
if (!existsSync(root + 'classic/dist/index.html')) throw new Error('build classic first (npm run build:classic)');
cpSync(root + 'classic/dist', site + '/classic', { recursive: true });
console.log('site assembled at', site);
