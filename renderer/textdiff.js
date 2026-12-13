// Compares two versions of a piece of writing, word by word, so the window can mark what changed in the
// way a word processor does: the words that went are struck through, and the new words are highlighted.
// It has no access to the page, so the tests in test/textdiff.test.js can run it with plain text.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PanelsText = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Above this much work the comparison is not attempted, and the text shows without marks.
  const MAX_CELLS = 6000000;

  // A text as words, runs of spaces, and runs of punctuation. Joined together they give the text back.
  function tokens(text) {
    return String(text ?? '').match(/[\p{L}\p{N}'’]+|\s+|[^\s\p{L}\p{N}'’]+/gu) || [];
  }

  const isWord = (t) => /[\p{L}\p{N}]/u.test(t);
  const isSpace = (t) => /^\s+$/.test(t);

  // The longest run the two lists share, in order. Returns one step for each entry, by position:
  // ['same', i, j], ['del', i] for one only in the first, ['add', undefined, j] for one only in the second.
  function align(a, b) {
    const n = a.length;
    const m = b.length;
    if (n * m > MAX_CELLS) return null;
    // lcs[i][j] is the length of the longest shared run of a from i and b from j.
    const width = m + 1;
    const lcs = new Uint32Array((n + 1) * width);
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        lcs[i * width + j] = a[i] === b[j] ? lcs[(i + 1) * width + j + 1] + 1 : Math.max(lcs[(i + 1) * width + j], lcs[i * width + j + 1]);
      }
    }
    const out = [];
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) out.push(['same', i++, j++]);
      else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) out.push(['del', i++]);
      else out.push(['add', undefined, j++]);
    }
    while (i < n) out.push(['del', i++]);
    while (j < m) out.push(['add', undefined, j++]);
    return out;
  }

  // The same for two lists of tokens, with the tokens themselves: ['same', t], ['del', t], ['add', t].
  function steps(a, b) {
    const ops = align(a, b);
    return ops && ops.map(([type, i, j]) => [type, type === 'add' ? b[j] : a[i]]);
  }

  // The parts of the new text in order, each marked 'same', 'del' or 'add'. Within one change the words
  // that went come before the words that came. Returns null when the texts are too long to compare.
  function diffWords(before, after) {
    const a = tokens(before);
    const b = tokens(after);
    // What the two share at the start and at the end needs no comparing, which keeps long texts quick.
    let head = 0;
    while (head < a.length && head < b.length && a[head] === b[head]) head++;
    let tail = 0;
    while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
    const middle = steps(a.slice(head, a.length - tail), b.slice(head, b.length - tail));
    if (!middle) return null;
    const all = [...a.slice(0, head).map((t) => ['same', t]), ...middle, ...b.slice(b.length - tail).map((t) => ['same', t])];

    // Group the steps into parts. A space that sits between two changed words belongs to the change, so
    // "saw an uplift of" is struck through as one phrase and not word by word.
    const parts = [];
    let del = '';
    let add = '';
    const flush = () => {
      if (del) parts.push({ type: 'del', text: del });
      if (add) parts.push({ type: 'add', text: add });
      del = add = '';
    };
    for (let k = 0; k < all.length; k++) {
      const [type, t] = all[k];
      if (type === 'del') del += t;
      else if (type === 'add') add += t;
      else if (isSpace(t) && !t.includes('\n') && (del || add) && all[k + 1] && all[k + 1][0] !== 'same') {
        // The same space is in both versions, between two changes.
        if (del) del += t;
        if (add) add += t;
        if (!del || !add) {
          // Only one side is changing here, so the space stays where it is.
          flush();
          parts.push({ type: 'same', text: t });
        }
      } else {
        flush();
        const last = parts[parts.length - 1];
        if (last && last.type === 'same') last.text += t;
        else parts.push({ type: 'same', text: t });
      }
    }
    flush();
    return settle(parts);
  }

  // A sentence that went can be cut in two places that give the same result: before the full stop that
  // ended the sentence in front of it, or after it. "line[. The next one]." and "line.[ The next one.]"
  // are the same change. The second reads better, so a change that starts with punctuation which also
  // follows it is moved along by that one mark.
  function settle(parts) {
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const prev = parts[i - 1];
      const next = parts[i + 1];
      if (part.type === 'same' || !next || next.type !== 'same') continue;
      if (prev && prev.type !== 'same') continue; // one half of a replacement stays where it is
      const first = tokens(part.text)[0];
      const follows = tokens(next.text)[0];
      if (!first || first !== follows || isWord(first) || isSpace(first)) continue;
      part.text = part.text.slice(first.length) + first;
      next.text = next.text.slice(first.length);
      if (prev) prev.text += first;
      else parts.splice(i++, 0, { type: 'same', text: first });
    }
    return parts.filter((p) => p.text);
  }

  // How much of the new text was already in the old one, from 0 to 1, counted in words. A second draft
  // that keeps little of the first is a new piece of writing, and marking it would not help.
  function kept(parts) {
    let same = 0;
    let total = 0;
    for (const p of parts) {
      if (p.type === 'del') continue;
      const words = tokens(p.text).filter(isWord).length;
      total += words;
      if (p.type === 'same') same += words;
    }
    return total ? same / total : 1;
  }

  const changed = (parts) => parts.some((p) => p.type !== 'same');

  // ---------- Documents ----------

  // A document as blocks: headings, paragraphs, list items, quotes, tables and code. Each block knows the
  // lines it came from, so one block can be changed without touching the rest, and its text is its words
  // without the mark that makes it a heading or an item.
  function blocks(text) {
    const lines = String(text ?? '').replace(/\r\n/g, '\n').split('\n');
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const start = i;
      if (!line.trim()) {
        i++;
        continue;
      }
      const heading = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
      if (heading) {
        out.push({ kind: 'heading', level: heading[1].length, from: i, to: i, text: heading[2] });
        i++;
        continue;
      }
      if (/^\s*(```|~~~)/.test(line)) {
        const fence = line.trim().slice(0, 3);
        i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence)) i++;
        out.push({ kind: 'code', from: start, to: Math.min(i, lines.length - 1), text: lines.slice(start + 1, i).join('\n') });
        i++;
        continue;
      }
      if (/^\s*\|/.test(line)) {
        while (i < lines.length && /^\s*\|/.test(lines[i])) i++;
        out.push({ kind: 'table', from: start, to: i - 1, text: lines.slice(start, i).join('\n') });
        continue;
      }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
        out.push({ kind: 'rule', from: i, to: i, text: '' });
        i++;
        continue;
      }
      const li = line.match(item);
      if (li) {
        // An item carries on over the indented lines that follow it.
        const words = [li[3]];
        i++;
        while (i < lines.length && lines[i].trim() && !item.test(lines[i]) && /^\s+/.test(lines[i])) words.push(lines[i++].trim());
        out.push({ kind: 'item', ordered: /\d/.test(li[2]), from: start, to: i - 1, text: words.join(' ') });
        continue;
      }
      if (/^\s*>/.test(line)) {
        while (i < lines.length && /^\s*>/.test(lines[i])) i++;
        out.push({ kind: 'quote', from: start, to: i - 1, text: lines.slice(start, i).map((l) => l.replace(/^\s*>\s?/, '')).join('\n') });
        continue;
      }
      // A paragraph runs to a blank line or to the start of another kind of block.
      i++;
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*(```|~~~)|\s*\||\s*>)/.test(lines[i]) && !item.test(lines[i])) i++;
      out.push({ kind: 'para', from: start, to: i - 1, text: lines.slice(start, i).join('\n') });
    }
    return out;
  }

  // The words of a block as pieces to show: plain, bold, italic, code, or the words of a link. The marks
  // Markdown uses for these are left out. Each piece says where its words sit in the text, so the marks
  // for what changed can be laid over them.
  function inline(text) {
    const out = [];
    const re = /\*\*([^*\n]+)\*\*|__([^_\n]+)__|`([^`\n]+)`|\[([^\]\n]+)\]\(([^)\s]+)\)|\*([^*\n]+)\*|(?<![\p{L}\p{N}])_([^_\n]+)_(?![\p{L}\p{N}])/gu;
    const push = (from, to, style) => to > from && out.push({ from, to, style });
    let last = 0;
    let m;
    while ((m = re.exec(text))) {
      push(last, m.index, '');
      const [whole, bold, bold2, code, link, , em, em2] = m;
      const inner = bold ?? bold2 ?? code ?? link ?? em ?? em2;
      const style = bold !== undefined || bold2 !== undefined ? 'strong' : code !== undefined ? 'code' : link !== undefined ? 'link' : 'em';
      const from = m.index + whole.indexOf(inner);
      push(from, from + inner.length, style);
      last = m.index + whole.length;
    }
    push(last, text.length, '');
    return out;
  }

  const words = (text) => tokens(text).filter(isWord).length;
  // Two blocks are the same block when they are the same kind and say the same thing.
  const blockKey = (b) => `${b.kind}|${b.level || ''}|${b.text.replace(/\s+/g, ' ').trim()}`;
  // Tables and code are compared as a whole, not word by word.
  const whole = (b) => b.kind === 'table' || b.kind === 'code' || b.kind === 'rule';

  // How many separate changes a block has: each run of words that went, came, or both.
  function separate(parts) {
    let runs = 0;
    let inChange = false;
    for (const p of parts) {
      if (p.type !== 'same' && !inChange) runs++;
      inChange = p.type !== 'same';
    }
    return runs;
  }

  // How alike two versions of a block are, from 0 to 1: the words they share, as a share of the shorter
  // one. A paragraph with a sentence added or taken out scores 1. One written afresh scores low.
  function alike(parts, old, block) {
    const shared = parts.filter((p) => p.type === 'same').reduce((n, p) => n + words(p.text), 0);
    const least = Math.min(words(old.text), words(block.text));
    return least ? shared / least : 0;
  }

  // Sets two versions of a document side by side, block by block. Returns the blocks of the new version
  // in order, with the ones that went in their old places:
  //   { type: 'same', block }
  //   { type: 'changed', block, old, parts }   some words changed, with the parts as from diffWords
  //   { type: 'rewritten', block, old }        too little is left of the old one to mark word by word,
  //                                            or it has more separate changes than can be read as marks
  //   { type: 'add', block }                   new
  //   { type: 'del', old }                     gone
  // minAlike is how alike two blocks must be to count as changed and not rewritten. maxChanges is the
  // most separate changes a block may have and still be marked word by word.
  // Returns null when the documents are too long to compare.
  function diffBlocks(before, after, { minAlike = 0.4, maxChanges = Infinity } = {}) {
    const a = blocks(before);
    const b = blocks(after);
    const ops = align(a.map(blockKey), b.map(blockKey));
    if (!ops) return null;
    const out = [];
    let dels = [];
    let adds = [];

    // Between two blocks that stayed the same lie blocks that went and blocks that came. Each new one
    // is matched to the old one it is most like, keeping their order.
    const flush = () => {
      const n = dels.length;
      const m = adds.length;
      if (!n || !m || n * m > 2500) {
        const pairs = n * m > 2500 ? Math.min(n, m) : 0;
        for (let k = 0; k < pairs; k++) out.push({ type: 'rewritten', block: adds[k], old: dels[k] });
        for (const old of dels.slice(pairs)) out.push({ type: 'del', old });
        for (const block of adds.slice(pairs)) out.push({ type: 'add', block });
        dels = [];
        adds = [];
        return;
      }
      const parts = dels.map((old) => adds.map((block) => (whole(old) || whole(block) || (old.kind === 'heading') !== (block.kind === 'heading') ? null : diffWords(old.text, block.text))));
      const score = dels.map((old, i) => adds.map((block, j) => (parts[i][j] ? alike(parts[i][j], old, block) : 0)));
      // best[i][j] is the most likeness that matching dels from i with adds from j can reach.
      const best = Array.from({ length: n + 1 }, () => new Float64Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          const match = score[i][j] >= minAlike ? score[i][j] + best[i + 1][j + 1] : -1;
          best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], match);
        }
      }
      // Blocks left unmatched between two matches are a block replaced by a different one, or just gone
      // or just new.
      let loneDels = [];
      let loneAdds = [];
      const lone = () => {
        // A new block replaces the first old one of its own kind that is still unclaimed.
        const left = [...loneDels];
        const pairs = loneAdds.map((block) => {
          const k = left.findIndex((old) => old.kind === block.kind);
          return k < 0 ? null : left.splice(k, 1)[0];
        });
        for (const old of left) out.push({ type: 'del', old });
        loneAdds.forEach((block, k) => out.push(pairs[k] ? { type: 'rewritten', block, old: pairs[k] } : { type: 'add', block }));
        loneDels = [];
        loneAdds = [];
      };
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        const match = score[i][j] >= minAlike ? score[i][j] + best[i + 1][j + 1] : -1;
        if (match >= best[i + 1][j] && match >= best[i][j + 1]) {
          lone();
          // A block with many small changes reads as a tangle of marks, so it is shown whole instead.
          // It keeps its parts, so the words it kept still count as kept.
          out.push({ type: separate(parts[i][j]) > maxChanges ? 'rewritten' : 'changed', block: adds[j], old: dels[i], parts: parts[i][j] });
          i++;
          j++;
        } else if (best[i + 1][j] >= best[i][j + 1]) loneDels.push(dels[i++]);
        else loneAdds.push(adds[j++]);
      }
      while (i < n) loneDels.push(dels[i++]);
      while (j < m) loneAdds.push(adds[j++]);
      lone();
      dels = [];
      adds = [];
    };

    for (const [type, i, j] of ops) {
      if (type === 'same') {
        flush();
        out.push({ type: 'same', block: b[j] });
      } else if (type === 'del') dels.push(a[i]);
      else adds.push(b[j]);
    }
    flush();
    return out;
  }

  // How much of the new document was already in the old one, from 0 to 1, counted in words.
  function keptOfDocument(entries) {
    let same = 0;
    let total = 0;
    for (const e of entries) {
      if (!e.block) continue;
      const all = words(e.block.text);
      total += all;
      if (e.type === 'same') same += all;
      else if (e.parts) same += e.parts.filter((p) => p.type === 'same').reduce((n, p) => n + words(p.text), 0);
    }
    return total ? same / total : 1;
  }

  return { tokens, diffWords, kept, changed, blocks, inline, diffBlocks, keptOfDocument, separate };
});
