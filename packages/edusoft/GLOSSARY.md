# Edusoft

Vocabulary of `@hocxa/edusoft`: the Edusoft portal, its WebForms and AjaxPro protocols, and course registration as the portal exposes it. Shared terms are in the [root glossary](../../GLOSSARY.md).

## Language

- **Edusoft** — HCMIU's ASP.NET WebForms academic portal at `https://edusoftweb.hcmiu.edu.vn/Default.aspx`.
- **Page slug** — Value of the `page` query parameter, e.g. `dangnhap`, `gioithieu`, `dkmonhoc`, `thoikhoabieu`, `xemdiemthi`, `xemhocphiedunet`, `danhsachthongtin`, `chitietthongtin`, `xemthongbao`.
- **Home/news/about pages** — `gioithieu` renders six `tbViTri0..5` content sections with `chitietthongtin&id=...` article links, `danhsachthongtin&type=0|1` list links, and `thongtinsp` (`About`). `chitietthongtin` exposes `tbThongTin` row 1 title and row 2 body; `thongtinsp` is system/vendor info (`Label1`, `Label2`, `lblNgayNangCap`, `Lab_truong`, `Lab_Phong`), not student profile data.
- **Notifications page** — `xemthongbao` with `lblTieuDe` = `XEM THÔNG BÁO`, `chkAll`, sender/subject/date labels, `imgTitleAttach`, and `imgTitleXoaChon` (`deleteThongBao(...)`). Captured student had no notification rows.
- **Password-change mode** — `thaydoittcn` postback via `btnTDMKhau` that replaces the profile table with `txtMKHienTai`, `txtMKMoi`, and `txtXacNhanMK` inputs plus `btnLuuLai`/`btnHuyBo`.
- **ASP.NET WebForms postback** — A form POST carrying hidden fields such as `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, and `__EVENTVALIDATION`, plus optional `__EVENTTARGET` and `__EVENTARGUMENT` to identify the initiating control.
- **Control name** — Fully qualified WebForms name such as `ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtTaiKhoa`; parsers locate controls by suffix (for example `txtTaiKhoa`, `txtMatKhau`, `btnDangNhap`).
- **ViewState / EventValidation** — Hidden WebForms state fields round-tripped from the latest rendered form when posting back. The client rebuilds post data from the current page rather than hard-coding stale values.
- **AjaxPro** — ASP.NET AJAX-style RPC protocol used by Edusoft. Request: POST to `/ajaxpro/<Type>,EduSoft.Web.ashx` with `Content-Type: text/plain; charset=utf-8`, `X-AjaxPro-Method: <method>`, JSON-encoded argument object. Response: `text/plain; charset=utf-8` with either `{"value": ...}` or `{"error": {"Message", "Type", "Stack", ...}}`.
- **Proxy URL** — AjaxPro handler path for a server type (for example `/ajaxpro/EduSoft.Web.UC.DangKyMonHoc,EduSoft.Web.ashx`). `PROXY_URLS` maps friendly names to these paths.
- **`ASP.NET_SessionId`** — Session cookie used by the Edusoft emulator/live portal to identify an authenticated server-side session.
- **Registration configuration (32 fields)** — Pipe-delimited literal passed to `LoadDSKhoaLop_load(...)` on `dkmonhoc`, mapping five button labels, 26 server-driven messages, `mondphoc`, and raw values. Field 20 is ignored and replaced with a client-hardcoded improvement message.
- **`mondphoc`** — Registration/filter mode flag parsed from field 31 of the configuration (numeric). Observed modes: `0`, `3`, `5`, `6` produce filter-panel fragments; `1` returns program-by-major; `2` returns program-by-cohort.
- **Catalog row / catalog checkbox payload** — A course-offering row whose checkbox value holds 13 pipe-delimited fields: `maDK, maMH, tenMH, maNh, sotc, strSoTCHP, ngayThi, tietBD, soTiet, soTCTichLuyToiThieuMonYeuCau, choTrung, soTCMinMonYeuCau, maKhoiSinhVien`. The table also carries seven schedule columns (marker, weekday, start period, periods, room, lecturer, date range) rendered as direct cells and multi-line tooltips.
- **Selection response (39 fields)** — Pipe-delimited response from `DangKySelectedChange` describing a course-selection decision: status, IDs, flags, warnings, credit/program/elective/prerequisite/cohort/schedule/campus/exam data. Index 20 is ignored. Field positions are centralized in `parseSelectionResponse`.
- **Selection outcome** — Typed interpretation of the selection response: `redirect` (empty response → `gioithieu`), `alert`, `confirm` (with `onConfirm`/onDismiss`), `persist`, `revert`, or `noop`.
- **`DangKySelectedChange`** — AjaxPro method that evaluates a checkbox change and returns either an outcome/alert/confirmation or the 15-field persistence arguments for `LuuVaoKetQuaDangKy`.
- **`LuuVaoKetQuaDangKy`** — AjaxPro method that persists a selection. Response is HTML plus an optional alert separated by `|`.
- **Registration flows** — The callbacks around saving/deleting: `KiemTraTrungNhom`, `LuuDanhSachDangKy`, `LuuDanhSachDangKy_HopLe`, `XoaKQDKTheoMaDK`, `ShowDSDaDangKy`, and filter/wish helpers.
- **Saved registration** — A synthetic or captured student registration listing with `maDK`, `maMH`, group/class info, credits, status, and a checkbox that may be disabled/locked.
- **`MaDK`** — Registration key/identifier for a course offering, also used by persistence and delete calls.
- **Schedule matrix / tooltip** — Schedule table uses rowspans and nested malformed table markup; the parser computes a rowspan-aware matrix and extracts `ddrivetip(...)` tooltip metadata without requiring valid HTML nesting.
- **Week label** — `ddlTuan` option value/label in observed pages, e.g. `Tuần 22 [Từ 28/12/2026 -- Đến 03/01/2027]`; the parser resolves numeric week numbers and supports week navigation postbacks.
- **Mondphoc filter panel** — `LoadDanhSachKhoaLop` response variants containing HTML fragments for faculty/class filtering, controls, or program selectors depending on mode.
- **Edusoft synthetic emulator** — In-memory Bun server reproducing the observed WebForms/AjaxPro routes, login/session lifecycle, postbacks, synthetic academic pages, registration decision branches, save/delete flows, and synthetic state (`EdusoftEmulatorStore`).
- **Edusoft client** — `EdusoftClient`, which combines `HttpSession` and `AjaxProClient` to perform login/logout, authenticated page fetch/parse, postbacks, and high-level registration operations.
