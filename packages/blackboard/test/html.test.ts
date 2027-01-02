import { describe, expect, test } from 'bun:test';
import {
  cleanText,
  decodeHtmlEntities,
  elementText,
  findAllByClass,
  findAllByTag,
  findByTag,
  findById,
  getAttr,
  hasAncestorTag,
  hasAttr,
  parseHtml,
  textContent,
} from '../src/html';

describe('html parser', () => {
  test('decodes named, decimal and hex character entities', () => {
    expect(decodeHtmlEntities('A &amp; B&#x20;&#x27;quoted&#x27;&nbsp;&#8212;')).toBe(
      "A & B 'quoted'\u00a0\u2014",
    );
    expect(decodeHtmlEntities('no entities here')).toBe('no entities here');
    expect(decodeHtmlEntities('&unknown;')).toBe('&unknown;');
  });

  test('parses attributes with dots, single quotes, and unquoted values', () => {
    const doc = parseHtml(
      "<form action='/webapps/login/' method=POST name=\"login\"><input type='hidden' name='blackboard.platform.security.NonceUtil.nonce' value='abc-123'><input disabled></form>",
    );
    const form = findAllByTag(doc, 'form')[0]!;
    expect(getAttr(form, 'action')).toBe('/webapps/login/');
    expect(getAttr(form, 'method')).toBe('POST');
    expect(getAttr(form, 'name')).toBe('login');

    const inputs = findAllByTag(doc, 'input');
    const nonceInput = inputs[0]!;
    expect(getAttr(nonceInput, 'name')).toBe('blackboard.platform.security.NonceUtil.nonce');
    expect(getAttr(nonceInput, 'value')).toBe('abc-123');

    const disabledInput = inputs[1]!;
    expect(hasAttr(disabledInput, 'disabled')).toBe(true);
    expect(getAttr(disabledInput, 'disabled')).toBe('');
  });

  test('builds a tolerant tree and excludes script/style text by default', () => {
    const html =
      '<html><head><title>Blackboard &amp; Learn</title><style>.x{color:red}</style></head>' +
      '<body><!-- comment --><div id="loginBox" class="a b">Hello <span>world</span>' +
      '<script>var secret = 1;</script></div></body></html>';
    const doc = parseHtml(html);

    expect(elementText(findByTag(doc, 'title')!)).toBe('Blackboard & Learn');
    const box = findById(doc, 'loginBox');
    expect(box).not.toBeNull();
    expect(findAllByClass(doc, 'b')).toContain(box!);
    expect(elementText(box!)).toBe('Hello world');
    expect(textContent(box!, { includeScripts: true })).toContain('var secret = 1;');
    expect(cleanText('  a \u00a0 b\n c  ')).toBe('a b c');
  });

  test('auto-closes repeated tags and recovers from mismatched markup', () => {
    const doc = parseHtml('<div><p>one<p>two</div><span>after</span>');
    expect(findAllByTag(doc, 'p').map(elementText)).toEqual(['one', 'two']);
    expect(elementText(findAllByTag(doc, 'span')[0]!)).toBe('after');
    expect(findAllByTag(doc, 'li').length).toBe(0);
  });

  test('reports noscript ancestry for error-element filtering', () => {
    const doc = parseHtml('<noscript><div class="receipt">enable JavaScript</div></noscript>');
    const inner = findAllByClass(doc, 'receipt')[0]!;
    expect(hasAncestorTag(inner, 'noscript')).toBe(true);
  });

  test('keeps tag boundaries when malformed attribute values contain stray quotes', () => {
    const doc = parseHtml(
      '<div class="portlet" data-label=Student\'s id="module:_1_1"><span>first</span></div>' +
        '<div id="module:_2_1"><span>second</span></div>',
    );
    expect(findAllByTag(doc, 'span').map(elementText)).toEqual(['first', 'second']);
    expect(
      findAllByTag(doc, 'div')
        .map((element) => element.attrs.id)
        .filter(Boolean),
    ).toEqual(['module:_1_1', 'module:_2_1']);
  });
});
