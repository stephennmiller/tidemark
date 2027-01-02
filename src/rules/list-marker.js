// Every unordered list item in a file, nested or not, uses the marker of the
// first one: -, * or +. Ordered items, thematic breaks and lines in a code
// fence are not list items. Fixable.
import { EMPTY_ITEM, THEMATIC_BREAK } from '../parse.js';

// The list items whose marker differs from the first one's, and that marker.
// parse.js tags an empty item right under paragraph text as text, so a heading
// underline such as the '-' in 'Title\n-' never sets the marker.
function offenders(doc) {
  const items = doc.filter((line) => line.kind === 'list-item');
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
      // right under any other non-blank line is left alone, even when it would
      // be safe to fix, and still reported: a lone '-' under paragraph text
      // underlines it, and parse.js, which tags such an item as text, does not
      // read every line above one right, such as one in an HTML block. Right
      // under an item with text, an empty item is a real one, or text when
      // indented into that item, so it is fixed.
      const prev = doc[index - 1];
      const underItem = prev?.kind === 'list-item' && !EMPTY_ITEM.test(prev.content);
      const underline = EMPTY_ITEM.test(content) && prev !== undefined && prev.kind !== 'blank' && !underItem;
      return THEMATIC_BREAK.test(content) || underline ? line : { ...line, content };
    });
  },
};
