// Turns Markdown text into lines, each tagged with its kind: blank, heading (ATX
// only), list-item (-, * or +), fence-open, code and fence-close for backtick or
// tilde fences, or text for anything else. An empty list item right under
// paragraph text is text, as CommonMark reads it.

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]|$)/;
const LIST_ITEM = /^([ \t]*)([-*+])(?:[ \t]|$)/;
export const EMPTY_ITEM = /^[ \t]*[-*+][ \t]*$/;
const ORDERED_ITEM = /^[ \t]*\d{1,9}[.)](?:[ \t]|$)/;
const EMPTY_ORDERED_ITEM = /^[ \t]*\d{1,9}[.)][ \t]*$/;
const ITEM_PREFIX = /^([ \t]*(?:[-*+]|\d{1,9}[.)]))[ \t]*/;
export const THEMATIC_BREAK = /^[ \t]*([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
// Lines that end a paragraph or start a block. The patterns allow any indent,
// but they count only when indented less than 4 columns past the margin.
// The only numbered item that can interrupt a paragraph starts at 1 and has text.
const INTERRUPTING_ORDERED_ITEM = /^[ \t]*1[.)][ \t]+\S/;
const SETEXT_UNDERLINE = /^[ \t]*(?:=+|-+)[ \t]*$/;
const LONE_DASH = /^[ \t]*-[ \t]*$/;
const BLOCK_QUOTE = /^[ \t]*>/;
const HTML_START = /^[ \t]*<[A-Za-z/!?]/;
// HTML blocks of CommonMark's kinds 1 to 6, which can interrupt a paragraph.
const HTML_INTERRUPT = new RegExp('^[ \\t]*<(?:(?:pre|script|style|textarea)(?:[ \\t>]|$)|!--|\\?|![A-Za-z]|!\\[CDATA\\['
  + '|/?(?:address|article|aside|base|basefont|blockquote|body|caption|center|col|colgroup|dd|details|dialog|dir|div|dl'
  + '|dt|fieldset|figcaption|figure|footer|form|frame|frameset|h[1-6]|head|header|hr|html|iframe|legend|li|link|main'
  + '|menu|menuitem|nav|noframes|ol|optgroup|option|p|param|search|section|summary|table|tbody|td|tfoot|th|thead|title'
  + '|tr|track|ul)(?:[ \\t>]|/>|$))', 'i');
const FENCE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

// Columns that text takes up, with a tab stop every 4 columns as in CommonMark.
function width(text) {
  let columns = 0;
  for (const ch of text) columns = ch === '\t' ? columns + 4 - (columns % 4) : columns + 1;
  return columns;
}

const indentWidth = (text) => width(/^[ \t]*/.exec(text)[0]);

// The column where a list item's content starts. An empty item, or one whose
// text starts with indented code, has its content one column past the marker.
function contentColumn(body) {
  const [prefix, marker] = ITEM_PREFIX.exec(body);
  const end = width(marker);
  return prefix.length === body.length || width(prefix) - end > 4 ? end + 1 : width(prefix);
}

export function parseDocument(text) {
  const lines = [];
  let openFence = null;
  // Content columns of the open list items, innermost last.
  const items = [];
  // The paragraph the line before leaves open: see paragraphAfter.
  let paragraph = null;
  // Whether the line before is an empty list item.
  let startedEmpty = false;
  for (const piece of text.match(/[^\n]*\n|[^\n]+$/g) ?? []) {
    const ending = piece.endsWith('\r\n') ? '\r\n' : piece.endsWith('\n') ? '\n' : '';
    const content = piece.slice(0, piece.length - ending.length);
    // A byte order mark is not Markdown, but stays in content so --fix writes it back.
    const bom = lines.length === 0 && content.startsWith('﻿') ? 1 : 0;
    const body = content.slice(bom);
    const indent = indentWidth(body);
    // CommonMark counts indents from the margin of the line's container: the
    // content column of the innermost list item it is indented into, else 0.
    const margin = items.findLast((column) => column <= indent) ?? 0;
    let line = { content, ending, ...tag(body, openFence, indent - margin) };
    // An empty item cannot interrupt a paragraph, so one right under paragraph
    // text is text, and so is a run of them: 'Title\n-' is a setext heading and
    // 'Text\n*\n*' one paragraph. Under a list item's text that holds only for
    // an empty item indented into that item: in '- a\n  *' the * is text, but in
    // '- a\n*' it starts a new list.
    const before = paragraph;
    const inParagraph = isInParagraph(before, margin, items);
    if (inParagraph && line.kind === 'list-item' && EMPTY_ITEM.test(body)) {
      line = { content, ending, kind: 'text' };
      // A lone - underlines the paragraph, which ends it; a * or + continues it.
      paragraph = LONE_DASH.test(body) ? null : before;
    } else paragraph = paragraphAfter(before, line, body, indent - margin, margin > 0, inParagraph);
    const lazy = paragraph === before && continuesItemOrQuote(before, line, body);
    const ordered = startsOrderedItem(line, body, indent - margin, inParagraph);
    if (line.kind === 'list-item') line.indent += bom;
    if (line.kind === 'fence-open') openFence = { fence: line.fence, margin };
    if (line.kind === 'fence-close') openFence = null;
    const startsItem = line.kind === 'list-item' || ordered;
    updateItems(items, line, body, indent, startsItem, lazy, startedEmpty);
    startedEmpty = startsItem && (EMPTY_ITEM.test(body) || EMPTY_ORDERED_ITEM.test(body));
    lines.push(line);
  }
  return lines;
}

// Whether a line is in the open paragraph's own container, so that only a block
// that can interrupt a paragraph starts there.
function isInParagraph(before, margin, items) {
  return before === 'top' || (before === 'item' && margin > 0 && margin === items.at(-1));
}

// A line that continues the text of a list item, or of a block quote, even
// unindented, does not end the list. A '>' line starts a new block quote.
function continuesItemOrQuote(before, line, body) {
  return (before === 'item' || before === 'quote') && line.kind === 'text' && !BLOCK_QUOTE.test(body);
}

// Under paragraph text, '2. two' or an empty '1.' is more of the paragraph.
function startsOrderedItem(line, body, relativeIndent, inParagraph) {
  return line.kind === 'text' && relativeIndent < 4 && ORDERED_ITEM.test(body)
    && (!inParagraph || INTERRUPTING_ORDERED_ITEM.test(body));
}

// Ends the open list items that a line is not indented into, and opens the one
// it starts. items is changed in place.
function updateItems(items, line, body, indent, startsItem, lazy, startedEmpty) {
  // An item that starts empty ends at a blank line.
  if (line.kind === 'blank' && startedEmpty) items.pop();
  if (['blank', 'code', 'fence-close'].includes(line.kind) || (lazy && !startsItem)) return;
  while (items.at(-1) > indent) items.pop();
  if (startsItem) items.push(contentColumn(body));
}

// The paragraph a line leaves open for the next one: 'top' for one outside any
// list item or block quote, 'item' or 'quote' for one inside either, or null.
// A paragraph's next line continues it unless it starts a block that can
// interrupt one, so an unindented line can continue one in an item or quote.
// inItem: the line is indented into an open list item. inParagraph: see
// parseDocument.
// shortcut: a block quote or HTML line only starts or ends a paragraph here;
// what is inside them is not tracked.
function paragraphAfter(before, line, body, relativeIndent, inItem, inParagraph) {
  if (line.kind === 'list-item') return itemParagraph(body);
  if (line.kind !== 'text' || THEMATIC_BREAK.test(body)) return null;
  const shallow = relativeIndent < 4;
  if (shallow && BLOCK_QUOTE.test(body)) return /^[ \t]*>[ \t]*$/.test(body) ? null : 'quote';
  if (inParagraph) {
    if (shallow && (SETEXT_UNDERLINE.test(body) || HTML_INTERRUPT.test(body))) return null;
    return shallow && INTERRUPTING_ORDERED_ITEM.test(body) ? 'item' : before;
  }
  // A numbered line starts a new list here, as the paragraph before is not in
  // this line's container.
  if (shallow && ORDERED_ITEM.test(body)) return EMPTY_ORDERED_ITEM.test(body) ? null : 'item';
  if (before !== null) return before;
  if (!shallow || HTML_START.test(body)) return null;
  return inItem ? 'item' : 'top';
}

// The paragraph a list item's line leaves open. Its content starts one unless
// it is empty, indented code, a heading, a fence, a thematic break or HTML; a
// block quote or another list item on the same line opens its own.
function itemParagraph(body) {
  const [prefix, marker] = ITEM_PREFIX.exec(body);
  const rest = body.slice(prefix.length);
  if (rest === '' || width(prefix) - width(marker) > 4) return null;
  const kind = tag(rest, null, 0).kind;
  if (kind === 'list-item') return itemParagraph(rest);
  if (kind !== 'text' || THEMATIC_BREAK.test(rest) || HTML_START.test(rest)) return null;
  if (BLOCK_QUOTE.test(rest)) return /^>[ \t]*$/.test(rest) ? null : 'quote';
  if (ORDERED_ITEM.test(rest)) return EMPTY_ORDERED_ITEM.test(rest) ? null : itemParagraph(rest);
  return 'item';
}

// relativeIndent: columns of indent past the line's container margin.
function tag(content, openFence, relativeIndent) {
  const fence = FENCE.exec(content);
  if (openFence) {
    const closes = fence !== null
      && fence[1][0] === openFence.fence[0]
      && fence[1].length >= openFence.fence.length
      && fence[2].trim() === ''
      && indentWidth(content) - openFence.margin <= 3;
    return { kind: closes ? 'fence-close' : 'code' };
  }
  if (/^[ \t]*$/.test(content)) return { kind: 'blank' };
  // Four columns past the margin make an indented code block, which is text.
  // A list ends at the next unindented line that is not a list item, unless it
  // continues an item's text (see parseDocument).
  // shortcut: a fence in a list item does not end when the item does (task 14).
  if (relativeIndent >= 4) return { kind: 'text' };
  if (fence && !(fence[1][0] === '`' && fence[2].includes('`'))) {
    return { kind: 'fence-open', fence: fence[1], info: fence[2].trim() };
  }
  const heading = HEADING.exec(content);
  if (heading) return { kind: 'heading', level: heading[1].length };
  const item = LIST_ITEM.exec(content);
  if (item && !THEMATIC_BREAK.test(content)) {
    return { kind: 'list-item', marker: item[2], indent: item[1].length };
  }
  return { kind: 'text' };
}
