/**
 * POST classification for the write lock (ADR 0006). WebForms and AjaxPro use
 * POST for reads too, so only requests recognised here pass without allowWrites.
 */

const READ_AJAX_METHODS = new Set([
  'CheckGoogle',
  'CheckLogin365',
  'LocTheoMonHoc',
  'LocTheoMaKhoa',
  'LocTheoCTDTHeNganh',
  'LocTheoCTDTKhoiLop',
  'LocTheoMHTuChon',
  'LoadChuongTrinhDaoTaoHeNganh',
  'LoadChuongTrinhDaoTaoKhoiLop',
  'LoadDanhSachKhoaLop',
  'LoadNhomTo',
  'ShowDSDaDangKy',
  'LoadDatatablePrint',
  'GetHitCounter',
]);

/** Last segment of __EVENTTARGET values that only navigate, filter or end the session. */
const READ_EVENT_TARGET = /^(ddlChonNHHK|ddlLoai|ddlTuan|dropNHHK|dropNganhSV|lbtnLogOut|LinkButton1|btnTDMKhau|rd\w*)$/;
const READ_BUTTONS = new Set(['btnDangNhap', 'btnChonHK', 'btnTim']);
const BUTTON_NAME = /^(btn|lbtn|img)/i;

const lastSegment = (name: string): string => name.split('$').pop() ?? name;

export function isReadPost(url: string, headers: Record<string, string>, body: string): boolean {
  const path = new URL(url).pathname.toLowerCase();
  if (path.startsWith('/ajaxpro/')) {
    const method = Object.entries(headers).find(([key]) => key.toLowerCase() === 'x-ajaxpro-method')?.[1];
    return method !== undefined && READ_AJAX_METHODS.has(method);
  }
  if (!path.endsWith('/default.aspx')) return false;

  const params = new URLSearchParams(body);
  const target = params.get('__EVENTTARGET') ?? '';
  if (target && !READ_EVENT_TARGET.test(lastSegment(target))) return false;
  const buttons = [...params.keys()]
    .map((key) => lastSegment(key).replace(/\.[xy]$/, ''))
    .filter((name) => BUTTON_NAME.test(name));
  if (!buttons.every((name) => READ_BUTTONS.has(name))) return false;
  return target !== '' || buttons.length > 0;
}
