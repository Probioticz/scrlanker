import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';

const root = process.cwd();
const port = Number(process.env.PORT || 8000);

const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.md': 'text/markdown; charset=utf-8',
    '.map': 'application/json; charset=utf-8'
};

const safePath = url => {
    const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname);
    const resolved = normalize(join(root, pathname === '/' ? 'index.html' : pathname));
    if (!resolved.startsWith(root + sep) && resolved !== root) return null;
    if (resolved.includes(`${sep}node_modules${sep}`) || resolved.includes(`${sep}.git${sep}`)) return null;
    return resolved;
};

const server = createServer(async (request, response) => {
    if (request.method === 'OPTIONS') {
        response.writeHead(204, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
            'Access-Control-Allow-Headers': '*'
        });
        response.end();
        return;
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.writeHead(405, { 'Content-Type': 'text/plain' });
        response.end('Method not allowed');
        return;
    }

    const file = safePath(request.url);
    if (!file) {
        response.writeHead(404, { 'Content-Type': 'text/plain' });
        response.end('Not found');
        return;
    }

    try {
        const info = await stat(file);
        if (!info.isFile()) throw new Error('not a file');
        const body = await readFile(file);
        response.writeHead(200, {
            'Content-Type': types[extname(file).toLowerCase()] || 'application/octet-stream',
            'Content-Length': body.length,
            'Cache-Control': 'no-store',
            'Access-Control-Allow-Origin': '*'
        });
        if (request.method === 'HEAD') response.end();
        else response.end(body);
    } catch (error) {
        response.writeHead(404, { 'Content-Type': 'text/plain' });
        response.end('Not found');
    }
});

server.listen(port, () => {
    console.log(`MistWarp NIM Agent dev server: http://localhost:${port}/`);
    console.log(`Extension URL: http://localhost:${port}/dist/mistwarp-nim-agent.js`);
});
