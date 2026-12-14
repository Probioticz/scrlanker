import { escapeHtml } from '../util/text.js';

const safeUrl = value => {
    const url = String(value || '').trim();
    if (/^https?:\/\//i.test(url) || /^mailto:/i.test(url)) return url;
    return '#';
};

const inline = source => {
    const parts = [];
    const code = /`([^`\n]+)`/g;
    let last = 0;
    let match;
    while ((match = code.exec(source))) {
        parts.push({ type: 'text', value: source.slice(last, match.index) });
        parts.push({ type: 'code', value: match[1] });
        last = code.lastIndex;
    }
    parts.push({ type: 'text', value: source.slice(last) });

    return parts.map(part => {
        if (part.type === 'code') return `<code>${escapeHtml(part.value)}</code>`;
        let text = part.value;
        text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label, url) => {
            return `<a href="${escapeHtml(safeUrl(url))}" target="_blank" rel="noopener noreferrer">${label}</a>`;
        });
        text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
        text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
        text = text.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
        return text;
    }).join('');
};

const renderText = source => {
    const lines = String(source || '').split('\n');
    const out = [];
    let list = null;
    let paragraph = [];

    const flushParagraph = () => {
        if (!paragraph.length) return;
        out.push(`<p>${paragraph.map(line => inline(escapeHtml(line))).join('<br>')}</p>`);
        paragraph = [];
    };
    const flushList = () => {
        if (!list) return;
        out.push(`<${list.type}>${list.items.map(item => `<li>${inline(escapeHtml(item))}</li>`).join('')}</${list.type}>`);
        list = null;
    };

    for (const rawLine of lines) {
        const line = rawLine.replace(/\s+$/, '');
        const heading = /^(#{1,6})\s+(.*)$/.exec(line);
        const unordered = /^\s*[-*+]\s+(.*)$/.exec(line);
        const ordered = /^\s*\d+\.\s+(.*)$/.exec(line);
        const quote = /^\s*>\s?(.*)$/.exec(line);
        const rule = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line);

        if (!line.trim()) {
            flushParagraph();
            flushList();
            continue;
        }
        if (heading) {
            flushParagraph();
            flushList();
            const level = heading[1].length;
            out.push(`<h${level}>${inline(escapeHtml(heading[2]))}</h${level}>`);
            continue;
        }
        if (rule) {
            flushParagraph();
            flushList();
            out.push('<hr>');
            continue;
        }
        if (unordered || ordered) {
            flushParagraph();
            const type = unordered ? 'ul' : 'ol';
            if (!list || list.type !== type) {
                flushList();
                list = { type, items: [] };
            }
            list.items.push((unordered || ordered)[1]);
            continue;
        }
        if (quote) {
            flushParagraph();
            flushList();
            out.push(`<blockquote>${inline(escapeHtml(quote[1]))}</blockquote>`);
            continue;
        }
        flushList();
        paragraph.push(line);
    }
    flushParagraph();
    flushList();
    return out.join('');
};

export const renderMarkdown = source => {
    const text = String(source || '');
    const pieces = [];
    const fence = /```([a-zA-Z0-9_+-]*)\n?([\s\S]*?)```/g;
    let last = 0;
    let match;
    while ((match = fence.exec(text))) {
        if (match.index > last) pieces.push({ type: 'text', value: text.slice(last, match.index) });
        pieces.push({ type: 'code', value: match[2] });
        last = fence.lastIndex;
    }
    if (last < text.length) pieces.push({ type: 'text', value: text.slice(last) });
    return pieces.map(piece => piece.type === 'code'
        ? `<pre class="code"><code>${escapeHtml(piece.value.replace(/\n$/, ''))}</code></pre>`
        : renderText(piece.value)).join('');
};

export const renderDiff = diff => {
    const lines = String(diff || '').split('\n');
    return lines.map(line => {
        let cls = 'd-ctx';
        if (line.startsWith('+')) cls = 'd-add';
        else if (line.startsWith('-')) cls = 'd-del';
        else if (line.startsWith('@@')) cls = 'd-hunk';
        else if (line.startsWith('…')) cls = 'd-note';
        return `<span class="${cls}">${escapeHtml(line) || ' '}</span>`;
    }).join('\n');
};
