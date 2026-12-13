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

  // The longest run of tokens the two lists share, in order. Returns one step for each token:
  // ['same', t], ['del', t] for one only in the first, ['add', t] for one only in the second.
  function steps(a, b) {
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
      if (a[i] === b[j]) out.push(['same', a[i++]]), j++;
      else if (lcs[(i + 1) * width + j] >= lcs[i * width + j + 1]) out.push(['del', a[i++]]);
      else out.push(['add', b[j++]]);
    }
    while (i < n) out.push(['del', a[i++]]);
    while (j < m) out.push(['add', b[j++]]);
    return out;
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

  return { tokens, diffWords, kept, changed };
});
