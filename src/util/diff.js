const fallbackOps = (a, b) => {
    const ops = [];
    for (let i = 0; i < a.length; i++) ops.push({ type: 'delete', line: a[i], aIndex: i, bIndex: -1 });
    for (let i = 0; i < b.length; i++) ops.push({ type: 'insert', line: b[i], aIndex: -1, bIndex: i });
    return ops;
};

const backtrack = (trace, a, b, offset) => {
    const ops = [];
    let x = a.length;
    let y = b.length;

    for (let d = trace.length - 1; d > 0; d--) {
        const v = trace[d];
        const k = x - y;
        const index = offset + k;
        const prevK = (k === -d || (k !== d && v[index - 1] < v[index + 1])) ? k + 1 : k - 1;
        const prevX = v[offset + prevK];
        const prevY = prevX - prevK;

        while (x > prevX && y > prevY) {
            ops.push({ type: 'equal', line: a[x - 1], aIndex: x - 1, bIndex: y - 1 });
            x--;
            y--;
        }
        if (x === prevX) {
            ops.push({ type: 'insert', line: b[y - 1], aIndex: -1, bIndex: y - 1 });
            y--;
        } else {
            ops.push({ type: 'delete', line: a[x - 1], aIndex: x - 1, bIndex: -1 });
            x--;
        }
    }

    while (x > 0 && y > 0) {
        ops.push({ type: 'equal', line: a[x - 1], aIndex: x - 1, bIndex: y - 1 });
        x--;
        y--;
    }
    while (x > 0) {
        ops.push({ type: 'delete', line: a[x - 1], aIndex: x - 1, bIndex: -1 });
        x--;
    }
    while (y > 0) {
        ops.push({ type: 'insert', line: b[y - 1], aIndex: -1, bIndex: y - 1 });
        y--;
    }
    return ops.reverse();
};

const myers = (a, b, maxEditDistance) => {
    const n = a.length;
    const m = b.length;
    const limit = Math.min(n + m, Math.max(1, maxEditDistance));
    const offset = limit + 1;
    const v = new Int32Array(2 * limit + 3).fill(-1);
    const trace = [];
    v[offset + 1] = 0;

    for (let d = 0; d <= limit; d++) {
        trace.push(v.slice());
        for (let k = -d; k <= d; k += 2) {
            const index = offset + k;
            let x;
            if (k === -d || (k !== d && v[index - 1] < v[index + 1])) x = v[index + 1];
            else x = v[index - 1] + 1;
            let y = x - k;
            while (x < n && y < m && a[x] === b[y]) {
                x++;
                y++;
            }
            v[index] = x;
            if (x >= n && y >= m) return backtrack(trace, a, b, offset);
        }
    }
    return null;
};

const countHunkLines = (ops, from, to) => {
    let oldCount = 0;
    let newCount = 0;
    for (let i = from; i < to; i++) {
        if (ops[i].type !== 'insert') oldCount++;
        if (ops[i].type !== 'delete') newCount++;
    }
    return { oldCount, newCount };
};

const formatHunks = (ops, context, maxLines) => {
    const changes = [];
    for (let i = 0; i < ops.length; i++) if (ops[i].type !== 'equal') changes.push(i);
    if (!changes.length) return '';

    const groups = [];
    let start = Math.max(0, changes[0] - context);
    let end = Math.min(ops.length, changes[0] + context + 1);
    for (let i = 1; i < changes.length; i++) {
        const change = changes[i];
        if (change - context <= end) {
            end = Math.min(ops.length, change + context + 1);
        } else {
            groups.push([start, end]);
            start = Math.max(0, change - context);
            end = Math.min(ops.length, change + context + 1);
        }
    }
    groups.push([start, end]);

    const output = [];
    let oldLine = 1;
    let newLine = 1;
    let cursor = 0;

    for (const [from, to] of groups) {
        while (cursor < from) {
            if (ops[cursor].type !== 'insert') oldLine++;
            if (ops[cursor].type !== 'delete') newLine++;
            cursor++;
        }
        const { oldCount, newCount } = countHunkLines(ops, from, to);
        output.push(`@@ -${oldLine},${oldCount} +${newLine},${newCount} @@`);
        for (let i = from; i < to; i++) {
            if (output.length >= maxLines) {
                output.push(`…[diff truncated after ${maxLines} lines]`);
                return output.join('\n');
            }
            const op = ops[i];
            const prefix = op.type === 'equal' ? ' ' : op.type === 'delete' ? '-' : '+';
            output.push(`${prefix}${op.line}`);
        }
    }
    return output.join('\n');
};

const splitLines = value => {
    const lines = String(value ?? '').split('\n');
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    return lines;
};

export const diffLines = (before, after, options = {}) => {
    const context = options.context ?? 3;
    const maxLines = options.maxLines ?? 400;
    const maxEditDistance = options.maxEditDistance ?? 3000;
    const a = splitLines(before);
    const b = splitLines(after);
    let ops;
    try {
        ops = myers(a, b, maxEditDistance) || fallbackOps(a, b);
    } catch (error) {
        ops = fallbackOps(a, b);
    }
    return formatHunks(ops, context, maxLines);
};

export const diffStats = (before, after) => {
    const a = splitLines(before);
    const b = splitLines(after);
    let added = 0;
    let removed = 0;
    const ops = myers(a, b, 3000) || fallbackOps(a, b);
    for (const op of ops) {
        if (op.type === 'insert') added++;
        else if (op.type === 'delete') removed++;
    }
    return { added, removed };
};
