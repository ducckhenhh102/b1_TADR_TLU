import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');
const outDir = path.join(frontendRoot, 'dist');
const userDist = path.join(frontendRoot, 'apps', 'user', 'dist');
const adminDist = path.join(frontendRoot, 'apps', 'admin', 'dist');

console.log('Building @tlu-b1/user and @tlu-b1/admin for Cloudflare Pages...');
execSync('npm run build --workspace=@tlu-b1/user', { cwd: frontendRoot, stdio: 'inherit' });
execSync('npm run build --workspace=@tlu-b1/admin', { cwd: frontendRoot, stdio: 'inherit' });

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

fs.cpSync(userDist, outDir, { recursive: true });
fs.cpSync(adminDist, path.join(outDir, 'admin'), { recursive: true });

// Security headers for Admin routes on Cloudflare Pages
const headersContent = `/admin/*
  X-Robots-Tag: noindex, nofollow, noarchive
  Cache-Control: no-store, no-cache, must-revalidate
  Referrer-Policy: no-referrer
`;
fs.writeFileSync(path.join(outDir, '_headers'), headersContent, 'utf8');

// SPA fallback routing for both /admin/* and /*
const redirectsContent = `/admin /admin/ 301
/admin/* /admin/index.html 200
/* /index.html 200
`;
fs.writeFileSync(path.join(outDir, '_redirects'), redirectsContent, 'utf8');

console.log('Cloudflare Pages bundle ready at Frontend/dist/');
