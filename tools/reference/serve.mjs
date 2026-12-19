// The page for marking reference games by hand. Usage: pnpm reference:mark
// Runs on this computer only, and is never part of the extension.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';

const here = import.meta.dirname;
const marksFile = join(here, 'marks.json');
const boardDir = join(here, '../../extension/node_modules/cm-chessboard');

/** GET and PUT /marks: everything marked so far. */
function marks(request, response, next) {
  if (request.url !== '/marks') return next();
  if (request.method === 'GET') return response.end(existsSync(marksFile) ? readFileSync(marksFile) : '{}');
  // Other web pages cannot send this type without permission, so only this page can write.
  if (request.method !== 'PUT' || request.headers['content-type'] !== 'application/json') return response.writeHead(405).end();
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    try {
      writeFileSync(marksFile, `${JSON.stringify(JSON.parse(body), null, 1)}\n`);
      response.writeHead(204).end();
    } catch {
      response.writeHead(400).end();
    }
  });
}

const server = await createServer({
  root: here,
  configFile: false,
  cacheDir: join(here, '../../node_modules/.vite-reference'),
  publicDir: join(boardDir, 'assets'),
  resolve: { alias: { 'cm-chessboard': boardDir } },
  server: { host: '127.0.0.1', port: Number(process.env.PORT ?? 5199), cors: false, fs: { allow: [join(here, '../..')] } },
  plugins: [{ name: 'marks', configureServer: ({ middlewares }) => void middlewares.use(marks) }],
});
await server.listen();
console.log(`Open ${server.resolvedUrls.local[0]} to mark the games. Press Ctrl+C here when you are done.`);
