import { build } from 'esbuild';
import { readFile, stat } from 'node:fs/promises';

const dev = process.argv.includes('--dev');
const check = process.argv.includes('--check');

const banner = `/*! MistWarp NIM Agent - an NVIDIA NIM coding agent for MistWarp.
 * Writes scripts as FRACTCH and uses the standard MistWarp VM for everything else.
 * Bundled with FRACTCH (MIT, github.com/Mistium/FRACTCH) at MistWarp's pinned commit.
 */`;

const options = {
    entryPoints: ['src/index.js'],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['chrome110', 'firefox110', 'safari16'],
    legalComments: 'none',
    banner: { js: banner },
    logLevel: 'warning',
    outfile: dev ? 'dist/mistwarp-nim-agent.dev.js' : 'dist/mistwarp-nim-agent.js',
    minify: !dev,
    sourcemap: dev ? 'inline' : false
};

if (check) {
    const result = await build({ ...options, write: false, metafile: true });
    const output = result.outputFiles[0];
    const bytes = output.contents.byteLength;
    const text = output.text || new TextDecoder().decode(output.contents);
    if (!text.includes('.extensions.register(')) {
        throw new Error('Bundle does not register an extension');
    }
    if (/\brequire\(|\bfrom\s+['"]node:/.test(text)) {
        throw new Error('Bundle contains Node-only imports');
    }
    console.log(`Bundle check passed: ${(bytes / 1024).toFixed(1)} KiB`);
} else {
    await build(options);
    const info = await stat(options.outfile);
    const source = await readFile(options.outfile, 'utf8');
    console.log(`Built ${options.outfile} (${(info.size / 1024).toFixed(1)} KiB, ${source.split('\n').length} lines)`);
}
