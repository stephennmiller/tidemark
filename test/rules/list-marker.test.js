import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument } from '../../src/parse.js';
import rule from '../../src/rules/list-marker.js';

const OPTIONS = { rules: {}, lineLength: 80 };
const check = (text) => rule.check(parseDocument(text), OPTIONS);
const fix = (text) => rule.fix(parseDocument(text), OPTIONS).map((line) => line.content + line.ending).join('');

test('a file whose list items all use one marker, nested or not, reports nothing', () => {
  assert.deepEqual(check('- a\n- b\n  - nested\n\nText.\n\n- c\n'), []);
  assert.deepEqual(check('* a\n* b\n'), []);
  assert.deepEqual(check('+ a\n+ b\n'), []);
});

test('a file with no unordered list reports nothing', () => {
  assert.deepEqual(check('# Title\n\n1. one\n2. two\n'), []);
  assert.deepEqual(check(''), []);
});

test('- then * reports list-marker on the * line, at the marker', () => {
  assert.deepEqual(check('- one\n* two\n'), [
    { line: 2, column: 1, message: 'List marker is *, not -' },
  ]);
});

test('every later item is held to the first marker in the file, + and - included', () => {
  assert.deepEqual(check('+ a\n- b\n+ c\n* d\n\nText.\n\n- e\n').map((p) => [p.line, p.message]), [
    [2, 'List marker is -, not +'],
    [4, 'List marker is *, not +'],
    [8, 'List marker is -, not +'],
  ]);
});

test('the column is the marker\'s, after its indent, and a byte order mark takes no column', () => {
  assert.deepEqual(check('﻿- a\n  * b\n\t+ c\n').map((p) => [p.line, p.column]), [[2, 3], [3, 2]]);
});

test('ordered items, thematic breaks and markers inside a code fence are not list items', () => {
  assert.deepEqual(check('- a\n\n1. one\n\n* * *\n\n```md\n* in a fence\n+ also\n```\n'), []);
});

test('fix changes each odd marker to the first one and keeps indent and text', () => {
  assert.equal(fix('- a\n* b\n  + nested *text*\n\t* tab\n'), '- a\n- b\n  - nested *text*\n\t- tab\n');
});

test('fix keeps each line\'s own ending and a byte order mark', () => {
  assert.equal(fix('﻿* a\r\n- b\n+ c\r\n'), '﻿* a\r\n* b\n* c\r\n');
});

test('fix leaves a line alone when the new marker would turn it into a thematic break', () => {
  // '* - -' is a list item, but '- - -' is a thematic break.
  const text = '- a\n* - -\n';
  assert.deepEqual(check(text).map((p) => p.line), [2]);
  assert.equal(fix(text), text);
});

test('an empty item right under paragraph text is text, so it is neither reported nor fixed', () => {
  // An empty item cannot interrupt a paragraph, so CommonMark reads each '*' or
  // '+' here as paragraph text. 'Some text\n-' would be a setext heading.
  for (const text of ['- a\n\nSome text\n*\n', '- a\n\nSome text\n+   \n', '- a\n\nSome text\n  *\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('the first marker comes from a real list item, not a heading underline or paragraph text', () => {
  // 'Title\n-' is a setext heading, and in 'Text\n*\n*' both '*' are paragraph
  // text, so the file's first list item comes after them.
  for (const text of ['Title\n-\n\n* a\n* b\n', 'Text\n*\n\n- a\n', 'Text\n*\n*\n\n- a\n- b\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('an empty item after a thematic break, or under text inside a list item, is still a list item', () => {
  // '---' after a blank line is a thematic break, not paragraph text. In
  // '+ a\n    code\n*' the text belongs to the + item, so '*' starts a new list.
  assert.deepEqual(check('- a\n\n---\n*\n').map((p) => p.line), [4]);
  assert.deepEqual(check('+ a\n    code\n*\n').map((p) => p.line), [3]);
});

test('an empty item indented into a list item\'s own text is text, so it is neither reported nor fixed', () => {
  // '- a\n  -' is an item holding a setext heading, and a tab reaches into a
  // nested item's text as well as spaces do.
  for (const text of ['- a\n  *\n', '- a\n  - b\n    +\n', '- a\n  - b\n\t+\n', '- a\nlazy\n  *\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('the first marker is the first real item\'s, however the paragraph above it goes on or ends', () => {
  // The '*' is paragraph text in the first three, and a real empty item, after
  // a heading or a block quote, in the last three, so '- a' is reported there.
  for (const text of ['Text\n  more\n*\n\n- a\n', 'Text\n2. foo\n*\n\n- a\n', ' Intro\n*\n\n- a\n- b\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
  for (const [text, line] of [['Title\n===\n*\n\n- a\n* b\n', 5], ['Title\n-\n*\n\n- a\n', 5], ['> q\n*\n\n- a\n* b\n', 4]]) {
    assert.deepEqual(check(text).map((p) => p.line), [line], JSON.stringify(text));
  }
  assert.equal(fix('Title\n===\n*\n\n- a\n* b\n'), 'Title\n===\n*\n\n* a\n* b\n');
});

test('an empty item that underlines a heading, or follows one that is paragraph text, is neither reported nor fixed', () => {
  // 'Title\n-' is a heading that '*' would undo. In 'Text\n*\n*' the first '*'
  // is paragraph text, so a '-' below it would underline 'Text\n*'.
  for (const text of ['* a\n\nTitle\n-\n', '- a\n\nText\n*\n*\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('fix changes an empty item under a blank line or an item with text, and only reports one under other lines', () => {
  // A - under a list item starts an item, not a heading underline.
  assert.equal(fix('- a\n*\n\n* \n'), '- a\n-\n\n- \n');
  assert.equal(fix('- a\n\n* b\n*\n'), '- a\n\n- b\n-\n');
  // 'lazy' continues the - item's text, so the '*' starts a new list.
  const text = '- a\nlazy\n*\n';
  assert.deepEqual(check(text).map((p) => p.line), [3]);
  assert.equal(fix(text), text);
});

test('fix never turns paragraph text under an item that holds a heading into a heading', () => {
  // 'Some text\n*\n*' is one paragraph outside the list, so nothing is reported;
  // a - on the last line would make it a heading.
  for (const text of ['- # Title\nSome text\n*\n*\n', '- # h\nText\n    ```\nfoo\n    ```\n*\n']) {
    assert.deepEqual(check(text), [], JSON.stringify(text));
    assert.equal(fix(text), text, JSON.stringify(text));
  }
});

test('fix on a file with one marker gives back the same text', () => {
  const text = '# Title\r\n\r\n* a\r\n  * b\r\n';
  assert.equal(fix(text), text);
});

test('the rule can fix what it finds', () => {
  assert.equal(rule.id, 'list-marker');
  assert.equal(typeof rule.fix, 'function');
});
