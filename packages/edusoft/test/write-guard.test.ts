import { describe, expect, test } from 'bun:test';
import { EdusoftClient, EdusoftWriteBlockedError, isReadPost } from '../src';

const AJAX = 'http://edusoft.test/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx';
const PAGE = 'http://edusoft.test/Default.aspx?page=thaydoittcn';

describe('edusoft write lock', () => {
  test('blocks write methods before anything is sent', async () => {
    let sent = 0;
    const client = new EdusoftClient({
      baseUrl: 'http://edusoft.test',
      fetch: (async () => { sent += 1; return new Response(''); }) as unknown as typeof fetch,
    });
    await expect(client.saveWish('a', 'b', 'c', 'd')).rejects.toThrow(EdusoftWriteBlockedError);
    await expect(client.deleteCourses(['x'])).rejects.toThrow(EdusoftWriteBlockedError);
    await expect(client.http.request(PAGE, { method: 'DELETE' })).rejects.toThrow(EdusoftWriteBlockedError);
    expect(sent).toBe(0);
  });

  test('classifies AjaxPro calls by method and treats unknown ones as writes', () => {
    const read = (method: string) => isReadPost(AJAX, { 'x-ajaxpro-method': method }, '{}');
    expect(read('LocTheoMonHoc')).toBe(true);
    expect(read('LuuDanhSachDangKy')).toBe(false);
    expect(read('SomethingNew')).toBe(false);
  });

  test('classifies WebForms posts by event target and submit button', () => {
    const read = (body: Record<string, string>) => isReadPost(PAGE, {}, new URLSearchParams(body).toString());
    expect(read({ ctl00$x$btnDangNhap: 'Login' })).toBe(true);
    expect(read({ __EVENTTARGET: 'ctl00$x$ddlTuan' })).toBe(true);
    expect(read({ ctl00$x$btnLuuLai: 'Save' })).toBe(false);
    expect(read({ __EVENTTARGET: 'ctl00$x$ddlTuan', ctl00$x$btnSave: 'Save' })).toBe(false);
    expect(read({ __EVENTTARGET: 'ctl00$x$lbtnDelete' })).toBe(false);
    expect(read({ ctl00$x$txtEmail1: 'a@example.invalid' })).toBe(false);
  });
});
