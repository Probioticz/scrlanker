import { ScrlankerExtension } from './extension.js';

const Scratch = globalThis.Scratch;

if (!Scratch) {
    throw new Error('Scrlanker: the Scratch API is missing.');
}
if (!Scratch.extensions || !Scratch.extensions.unsandboxed) {
    throw new Error(
        'Scrlanker must run unsandboxed because it edits the live project. ' +
        'Use Add Extension > Custom Extension > Text with the loader from the dev server, ' +
        'upload scrlanker.js with the Files tab, or run MistWarp locally ' +
        'with http://localhost:8000/.'
    );
}

Scratch.extensions.register(new ScrlankerExtension(Scratch));
