// Every unordered list item in a file, nested or not, uses the marker of the
// first one: -, * or +. Ordered items, thematic breaks and lines in a code
// fence are not list items. Fixable.
const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const EMPTY_ITEM = /^[ \t]*[-*+][ \t]*$/;
const ORDERED_ITEM = /^[ \t]*\d{1,9}[.)](?:[ \t]|$)/;

// Paragraph text that starts in column 0, which parse.js reads as outside any list.
const topLevelText = (line) => line.kind === 'text' && /^\S/.test(line.content.replace(/^﻿/, ''))
  && !ORDERED_ITEM.test(line.content) && !THEMATIC_BREAK.test(line.content);

// The list items whose marker differs from the first one's, and that marker.
// An empty item cannot interrupt a paragraph, so one right under top-level
// paragraph text is text, and so is a run of them: 'Title\n-' is a setext
// heading and 'Text\n*\n*' one paragraph. Such lines are not list items here.
// Under text inside a list item, an empty item can be a real one, so it counts.
function offenders(doc) {
  const items = [];
  let paragraph = false;
  for (const line of doc) {
    const text = paragraph && line.kind === 'list-item' && EMPTY_ITEM.test(line.content);
    if (line.kind === 'list-item' && !text) items.push(line);
    paragraph = text || topLevelText(line);
  }
  const first = items[0]?.marker;
  return { first, lines: new Set(items.filter((line) => line.marker !== first)) };
}

export default {
  id: 'list-marker',
  description: 'unordered list items all use the first item\'s marker',
  check(doc) {
    const { first, lines } = offenders(doc);
    const problems = [];
    doc.forEach((line, index) => {
      if (!lines.has(line)) return;
      // The first list item is never reported, so a byte order mark, which can
      // only start line 1, is never before a reported marker.
      problems.push({ line: index + 1, column: line.indent + 1, message: `List marker is ${line.marker}, not ${first}` });
    });
    return problems;
  },
  fix(doc) {
    const { first, lines } = offenders(doc);
    return doc.map((line, index) => {
      if (!lines.has(line)) return line;
      const content = line.content.slice(0, line.indent) + first + line.content.slice(line.indent + 1);
      // Leave a line as it is when the new marker could change what it is:
      // '* - -' is a list item but '- - -' is a thematic break. An empty item
      // right under another non-blank line, such as an item whose own text a
      // lone '-' would underline, is left alone, even when it would be safe to
      // fix, and still reported.
      const prev = doc[index - 1]?.kind;
      const underline = EMPTY_ITEM.test(content) && prev !== undefined && prev !== 'blank';
      return THEMATIC_BREAK.test(content) || underline ? line : { ...line, content };
    });
  },
};
