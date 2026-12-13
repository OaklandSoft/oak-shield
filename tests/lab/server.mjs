// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 OaklandSoft. See NOTICE.md for additional terms.
// OakShield attack lab: serves tests/lab/pages on one port, reachable as two different "sites":
//   http://localhost:PORT  (the page under test)   and   http://127.0.0.1:PORT  (the "ad" site)
// Placeholders in pages: {{SAME}} -> http://localhost:PORT, {{CROSS}} -> http://127.0.0.1:PORT
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize } from 'node:path';

const pagesDir = join(dirname(fileURLToPath(import.meta.url)), 'pages');

export function startLab(port = 0) {
  return new Promise((resolve) => {
    const server = createServer(async (req, res) => {
      const { port: p } = server.address();
      const url = new URL(req.url, 'http://localhost');
      // /download/<file name>: a small "program" served as an attachment (download tests).
      const dl = /^\/download\/([\w.\- ]{1,80})$/.exec(decodeURIComponent(url.pathname));
      if (dl) {
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-disposition': `attachment; filename="${dl[1]}"`, 'cache-control': 'no-store' });
        res.end(Buffer.from('MZ OakShield lab test file, not a real program\n'));
        return;
      }
      let name = url.pathname.replace(/^\/+/, '') || 'index.html';
      if (!name.endsWith('.html')) name += '.html';
      const file = normalize(join(pagesDir, name));
      if (!file.startsWith(pagesDir)) { res.writeHead(403).end(); return; }
      try {
        const html = (await readFile(file, 'utf8'))
          .replaceAll('{{SAME}}', `http://localhost:${p}`)
          .replaceAll('{{CROSS}}', `http://127.0.0.1:${p}`);
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        res.end(html);
      } catch (_) {
        res.writeHead(404, { 'content-type': 'text/plain' }).end('not found');
      }
    });
    server.listen(port, '0.0.0.0', () => {
      const { port: p } = server.address();
      resolve({ server, port: p, same: `http://localhost:${p}`, cross: `http://127.0.0.1:${p}` });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lab = await startLab(Number(process.env.PORT) || 8787);
  console.log(`OakShield lab: ${lab.same}/  (ads served from ${lab.cross})`);
}
