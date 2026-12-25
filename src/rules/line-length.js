// No prose or list line is longer than lineLength characters (default 80).
// Headings, code and fence lines are exempt, and so is a line whose only long
// word is a URL. A character is a code point after NFC normalization: an emoji,
// an accented letter (precomposed or decomposed) or a tab counts as one, and a
// byte order mark as none.
const CHECKED = new Set(['text', 'list-item']);
// A word with a web address in it, bare or wrapped as in <...> or [text](...).
const HAS_URL = /https?:\/\/\S/i;

const length = (text) => [...text.normalize('NFC')].length;

// A word longer than the limit can't be wrapped. If it is the line's only such
// word and is a URL, the line passes, as long as what is left of it fits once
// the URL is taken out with the space that separates it from the rest.
function onlyLongWordIsUrl(text, limit) {
  // Words at even indexes, the runs of spaces and tabs between them at odd ones.
  const parts = text.split(/([ \t]+)/);
  const long = parts.filter((part, i) => i % 2 === 0 && length(part) > limit);
  if (long.length !== 1 || !HAS_URL.test(long[0])) return false;
  const at = parts.indexOf(long[0]);
  // Take the space before the URL, or after it when no word comes before it.
  const wordBefore = parts.slice(0, at).some((part, i) => i % 2 === 0 && part !== '');
  const rest = wordBefore ? [...parts.slice(0, at - 1), ...parts.slice(at + 1)] : [...parts.slice(0, at), ...parts.slice(at + 2)];
  return length(rest.join('')) <= limit;
}

export default {
  id: 'line-length',
  description: 'no line is longer than lineLength characters, except headings, code and long URLs',
  check(doc, options) {
    const limit = options.lineLength ?? 80;
    const problems = [];
    doc.forEach((line, index) => {
      if (!CHECKED.has(line.kind)) return;
      const text = index === 0 && line.content.startsWith('﻿') ? line.content.slice(1) : line.content;
      const chars = length(text);
      if (chars <= limit || onlyLongWordIsUrl(text, limit)) return;
      problems.push({ line: index + 1, column: limit + 1, message: `Line is ${chars} characters long, over the limit of ${limit}` });
    });
    return problems;
  },
};
