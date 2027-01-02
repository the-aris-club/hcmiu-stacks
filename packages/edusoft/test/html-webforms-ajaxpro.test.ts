import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AjaxProClient,
  AjaxProRemoteError,
  EdusoftError,
  EdusoftHttpError,
  HttpSession,
  MemoryCookieJar,
  PROXY_METHODS,
  PROXY_URLS,
  buildPostData,
  decodeHtmlEntities,
  encodePostData,
  escapeHtml,
  extractFormState,
  findAllByTag,
  getFormControlByNameSuffix,
  getTableRows,
  hasLoginPasswordField,
  parseAjaxProResponse,
  parseAutoPostBackTarget,
  parseHtml,
  parseLoginErrorFromUrl,
  parseLoginPage,
  parseMenuLinks,
  requireLoginFields,
  serializeAjaxPro,
  tableMatrix,
  toAjaxProDateTime,
} from '../src/index';

const fixture = (name: string): string => readFileSync(join(import.meta.dir, 'fixtures', name), 'utf8');

describe('HTML-lite parser', () => {
  test('decodes named and numeric entities and escapes HTML', () => {
    expect(decodeHtmlEntities('A &amp; B &#x1F600; &#272; &unknown;')).toBe('A & B 😀 Đ &unknown;');
    expect(escapeHtml("\"<&>'")).toBe('&quot;&lt;&amp;&gt;&#39;');
  });

  test('parses elements, void tags, raw script text and auto-closes table cells', () => {
    const root = parseHtml(
      '<div class="x"><input type="checkbox" checked><script>if (a < b) { x = "<b>"; }</script>' +
      '<p>first<p>second &amp; third</div>',
    );
    const inputs = findAllByTag(root, 'input');
    expect(inputs).toHaveLength(1);
    expect(inputs[0]?.attrs.checked).toBe('');
    const scripts = findAllByTag(root, 'script');
    expect(scripts[0]?.children[0]?.type).toBe('text');
    const paragraphs = findAllByTag(root, 'p');
    expect(paragraphs.map((p) => p.children.map((c) => (c.type === 'text' ? c.text : '')).join(''))).toEqual([
      'first',
      'second & third',
    ]);
  });

  test('accounts for rowspans when computing table columns and matrix slots', () => {
    const root = parseHtml(
      '<table><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></table>',
    );
    const table = findAllByTag(root, 'table')[0];
    expect(table).toBeDefined();
    if (!table) return;
    const rows = getTableRows(table);
    expect(rows[1]?.cells[0]?.startColumn).toBe(1);
    expect(rows[1]?.cells[0]?.text).toBe('C');
    const matrix = tableMatrix(table);
    expect(matrix[1]?.[0]?.cell.text).toBe('A');
    expect(matrix[1]?.[0]?.isOrigin).toBe(false);
    expect(matrix[1]?.[1]?.cell.text).toBe('C');
  });

  test('ignores unmatched table-cell closing tags from malformed nested tables', () => {
    const html =
      '<table><tr><td>outer<table><tr><td>inner</td></tr></td></tr></table></td><td>sibling</td></tr>' +
      '<tr><td>next-row</td></tr></table>';
    const table = findAllByTag(parseHtml(html), 'table').find((candidate) => candidate.parent === null) ??
      findAllByTag(parseHtml(html), 'table').find((candidate) => candidate.attrs.id === undefined);
    expect(table).toBeDefined();
    const root = parseHtml(html);
    const topTables = findAllByTag(root, 'table');
    expect(topTables.length).toBeGreaterThanOrEqual(1);
    const outer = topTables[0];
    expect(outer).toBeDefined();
    if (!outer) return;
    const rows = getTableRows(outer);
    expect(rows).toHaveLength(2);
    expect(rows[0]?.cells.map((cell) => cell.text)).toEqual(['outerinner', 'sibling']);
    expect(rows[1]?.cells[0]?.text).toBe('next-row');
  });
});

describe('WebForms helpers', () => {
  test('extracts the login form and builds postback data with overrides', () => {
    const html = fixture('login.html');
    const page = parseLoginPage(html);
    expect(page.hasLoginForm).toBe(true);
    expect(page.formAction).toBe('./Default.aspx');
    expect(page.usernameField).toEqual({
      name: 'ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtTaiKhoa',
      id: 'ContentPlaceHolder1_ctl00_ucDangNhap_txtTaiKhoa',
      value: '',
    });
    expect(page.passwordField?.name).toBe('ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtMatKhau');
    expect(page.submitField?.value).toBe('Đăng nhập');
    expect(page.errorMessage).toBe('Tên đăng nhập hoặc mật khẩu không đúng. Vui lòng thử lại.');
    expect(hasLoginPasswordField(html)).toBe(true);
    expect(hasLoginPasswordField('<div>no form</div>')).toBe(false);

    const fields = requireLoginFields(page);
    const data = buildPostData(page.form, {
      [fields.usernameName]: 'student.demo',
      [fields.passwordName]: 'demo-pass-1234',
      [fields.submitName]: fields.submitValue,
    });
    expect(data.__VIEWSTATE).toBe('fixture-viewstate-001');
    expect(data[fields.usernameName]).toBe('student.demo');
    expect(data[fields.passwordName]).toBe('demo-pass-1234');
    expect(data[fields.submitName]).toBe('Đăng nhập');
    const encoded = encodePostData(data);
    expect(encoded).toContain('__EVENTTARGET=');
    expect(encoded).toContain(encodeURIComponent('ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtTaiKhoa') + '=student.demo');
  });

  test('detects auto-postback targets on selects and radio buttons', () => {
    const html = fixture('schedule.html');
    const form = extractFormState(html, { formId: 'form1' });
    const semester = getFormControlByNameSuffix(form, 'ddlChonNHHK');
    expect(semester?.tag).toBe('select');
    expect(semester?.value).toBe('20262');
    expect(semester?.options?.map((option) => option.value)).toEqual(['20262', '20261']);
    const target = semester ? parseAutoPostBackTarget(semester.element) : null;
    expect(target).toEqual({
      target: 'ctl00$ContentPlaceHolder1$ctl00$ddlChonNHHK',
      argument: '',
    });

    const radioForm = extractFormState(fixture('prerequisites.html'), { formId: 'form1' });
    const radio = radioForm.controls.find((control) => control.type === 'radio' && control.value === '2');
    expect(radio).toBeDefined();
    expect(radio ? parseAutoPostBackTarget(radio.element) : null).toEqual({
      target: 'ctl00$ContentPlaceHolder1$ctl00$radLoaiTQ$1',
      argument: '',
    });
  });

  test('maps observed login URL error codes', () => {
    expect(parseLoginErrorFromUrl('https://edusoftweb.hcmiu.edu.vn/Default.aspx?err=serveroverload')).toEqual({
      code: 'serveroverload',
      message: 'Server quá tải, vui lòng đăng nhập lại!',
    });
    expect(parseLoginErrorFromUrl('https://edusoftweb.hcmiu.edu.vn/Default.aspx?err=sessionreuse')?.code).toBe('sessionreuse');
    expect(parseLoginErrorFromUrl('https://edusoftweb.hcmiu.edu.vn/Default.aspx?err=other')).toBeNull();
    expect(parseLoginErrorFromUrl('not a url')).toBeNull();
  });

  test('parses menu links case-insensitively and ignores non-page links', () => {
    const menu = parseMenuLinks(fixture('home.html'));
    expect(menu.map((link) => link.slug)).toEqual([
      'gioithieu',
      'dkmonhoc',
      'thoikhoabieu',
      'xemlichthi',
      'xemlichthigk',
      'xemhocphi',
      'xemdiemthi',
      'ctdtkhoisv',
      'xemmontienquyet',
      'thaydoittcn',
      'ykiensinhvien',
      'hddt',
      'thongtinsp',
      'chitietthongtin',
      'danhsachthongtin',
    ]);
    expect(menu.some((link) => link.href.includes('0123456789abcdef'))).toBe(false);
  });
});

describe('Cookie jar', () => {
  test('stores Set-Cookie headers with path scoping and expires cookies', () => {
    let now = 1_800_000_000_000;
    const jar = new MemoryCookieJar({ now: () => now });
    const headers = new Headers();
    headers.append('set-cookie', 'sid=abc123; Path=/; HttpOnly; SameSite=Lax');
    headers.append('set-cookie', 'theme=dark; Path=/learn; Max-Age=60');
    headers.append('set-cookie', 'expired=gone; Path=/; Max-Age=0');
    jar.storeFromResponse(headers, 'http://127.0.0.1:4010/webapps/login/');

    expect(jar.getCookieHeader('http://127.0.0.1:4010/webapps/login/')).toContain('sid=abc123');
    expect(jar.getCookieHeader('http://127.0.0.1:4010/learn/api')).toContain('theme=dark');
    expect(jar.getCookieHeader('http://127.0.0.1:4010/learn/api')).toContain('sid=abc123');
    expect(jar.getCookieHeader('http://127.0.0.1:4010/webapps/login/')).not.toContain('theme=dark');
    expect(jar.snapshot().some((cookie) => cookie.name === 'expired')).toBe(false);

    now += 61_000;
    expect(jar.getCookieHeader('http://127.0.0.1:4010/learn/api')).not.toContain('theme=dark');
    jar.clear();
    expect(jar.snapshot()).toHaveLength(0);
  });
});

describe('AjaxPro protocol', () => {
  test('serializes JSON matching AjaxPro.toJSON conventions', () => {
    const date = new Date(Date.UTC(2026, 0, 2, 3, 4, 5, 6));
    expect(toAjaxProDateTime(date)).toEqual({
      __type: 'System.DateTime',
      Year: 2026,
      Month: 1,
      Day: 2,
      Hour: 3,
      Minute: 4,
      Second: 5,
      Millisecond: 6,
    });
    const serialized = serializeAjaxPro({
      text: 'a\n"b"\\c',
      list: [1, true, null],
      skipUndefined: undefined,
      skipFunction: () => 1,
      date,
    });
    expect(serialized).toBe(
      '{"text":"a\\n\\\"b\\\"\\\\c","list":[1,true,null],"date":{"__type":"System.DateTime","Year":2026,"Month":1,"Day":2,"Hour":3,"Minute":4,"Second":5,"Millisecond":6}}',
    );
    expect(serializeAjaxPro(Number.NaN)).toBe('null');
  });

  test('parses value and error envelopes and rejects malformed JSON', () => {
    expect(parseAjaxProResponse<string>('{"value":"ok"}').value).toBe('ok');
    const errorEnvelope = parseAjaxProResponse('{"error":{"Message":"boom","Type":"System.Exception","Source":"EduSoft.Web"}}');
    expect(errorEnvelope.value).toBeNull();
    expect(errorEnvelope.error?.Message).toBe('boom');
    expect(parseAjaxProResponse('   ').value).toBeNull();
    expect(() => parseAjaxProResponse('<html>not json</html>')).toThrow(EdusoftError);
  });

  test('sends AjaxPro request headers/body and surfaces remote errors', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fakeFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      calls.push({ url, init: init ?? {} });
      const body = String(init?.body ?? '');
      if (body.includes('"boom":true')) {
        return new Response('{"error":{"Message":"boom","Type":"System.Exception","Source":"EduSoft.Web"}}', {
          status: 200,
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        });
      }
      return new Response('{"value":"filtered"}', { status: 200, headers: { 'content-type': 'text/plain' } });
    }) as unknown as typeof fetch;

    const http = new HttpSession({ allowWrites: true, baseUrl: 'http://edusoft.test', fetch: fakeFetch });
    const ajax = new AjaxProClient(http, { token: 'fixture-token' });
    const value = await ajax.call<string>('DangKyMonHoc', 'LocTheoMonHoc', { dkLoc: 'CS' });
    expect(value).toBe('filtered');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('http://edusoft.test/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx');
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.init.headers).toMatchObject({
      'content-type': 'text/plain; charset=utf-8',
      'x-ajaxpro-method': 'LocTheoMonHoc',
      'x-ajaxpro-token': 'fixture-token',
    });
    expect(calls[0]?.init.body).toBe('{"dkLoc":"CS"}');

    await expect(ajax.invoke('/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx', 'Probe', { boom: true })).rejects.toBeInstanceOf(
      AjaxProRemoteError,
    );
    await expect(ajax.invoke('/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx', 'Probe', { boom: true })).rejects.toMatchObject({
      remote: { Message: 'boom', Type: 'System.Exception' },
    });
    await expect(ajax.call('DangKyMonHoc', 'NotInAllowList')).rejects.toBeInstanceOf(EdusoftError);
    expect(Object.keys(PROXY_METHODS).sort()).toEqual(Object.keys(PROXY_URLS).sort());
  });

  test('maps non-2xx AjaxPro HTTP responses to EdusoftHttpError', async () => {
    const fakeFetch = (async () =>
      new Response('server error fixture', { status: 500, statusText: 'Internal Server Error' })) as unknown as typeof fetch;
    const http = new HttpSession({ allowWrites: true, baseUrl: 'http://edusoft.test', fetch: fakeFetch });
    const ajax = new AjaxProClient(http);
    await expect(ajax.invoke('/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx', 'LocTheoMonHoc', {})).rejects.toBeInstanceOf(
      EdusoftHttpError,
    );
  });
});
