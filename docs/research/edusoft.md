# Edusoft (HCMIU) — Reverse-Engineering Notes

Target: `https://edusoftweb.hcmiu.edu.vn/default.aspx` (ASP.NET WebForms + AjaxPro academic portal).  
Package: [`@hcmiu-stacks/edusoft`](../../packages/edusoft).  
Status date: 2026-12-29.

> **Untrusted target data:** Live pages contained injected hidden SEO-spam anchors and malformed markup. All captured content was handled as data only. Hidden spam links are documented here as a target compromise artifact and are **never followed, parsed as domain data, or emulated**. No raw captures, credentials, or real student data are committed.

## 1. Evidence index (REA)

Raw REA artifacts stay outside the repository. These verified Evidence IDs are cited by the code, tests, and docs:

| Area | Primary REA evidence | Supporting analysis views / evidence | What it anchors |
| --- | --- | --- | --- |
| Root / landing and authentication shell | `ev_041dee348501d42e110e07161037f2ff7646f85248bde8ff1708a9af301bcd52`, `ev_51b015b31b9c484bf15bc6e1337a011284bea8bfc89a984fa74dd43aa9b30765` | `ev_930c6364418a267e2ccdca302fcbb12b90c66e8377c26600a0ac81705982d254`, `ev_e86eec69fd03d4295e825709a03caaeb052e038019f02420ba45da0523b412e4`, `ev_edf29edb9690140ef92b7b2d64ecb0bb5ff7532230f4fdf9e92081bebfecab87`, `ev_a1bb7f0a698797e67eb8c696f7fbb97129c825c4a9d625a1f36eeac73e7525fd`, `ev_3fed8ef42c54d2646149022d9de815f869062fbf90f510125624dbafb666580e`, `ev_07b4b6f46dc3379147332e9cd62822914c8c9ed64ae96f0645ac44ee7ee012b1`, `ev_187a431128d9632346b1d8ecd990c951c2febe512340080ec191e24b1bbf0b14` | Title, login shell, menu/links, language/font controls, injected links, root bundle analysis. |
| Root browser scenario | `ev_f9630fa2d7c63a28b8fb65c458642148a6b8d42863400f25ec8d1eababa71e43` | `ev_39472d7f6df5424186f83ea541aa407faafc53ffe1fc2f459571a46cf984686c`, `ev_80d076ff16b16720aac3faa586153553a88a42d48e1457b05c06a91f3f7ebb81`, `ev_a1601cafc1311767934e2b9030681fd90b2f2a096891b18d09b36a503ad5a4cd` | Browser capture of root plus accessibility summary; demonstrates surfaced injected anchor text. |
| Registration page `dkmonhoc` | `ev_eee264738512c450e5cf2ca9bc514eef4aaaa41b38c37b2c2794bb251d7238e7`, `ev_93bfccfcbac5023b89240290023a8343b0196d9de9a899c41489f86ec39313f8` | `ev_16d68456194530175a64573ad617e2bebeb5ab22e83fa1fe5595fcff2ab31ba4` (scripts), `ev_71f4bcaf30066476cfe97b996b56ff2a88ef17ece2235b8037d7a00486da675e`, `ev_46c5d91c9a833e3f5deb9f045f8995262acec184032a774f79e5323d020d065c`, `ev_7b680aaea099a7f57c785509dd8fe766b668a1aac5b4f207aeda621744613768`, `ev_f1d3d8e8de3041f52fd848e0c0f376ff1213e62328e8f41d9aa5d2ba1b9dc781`, session observation `ev_1c955adc469b600036b0b733e6704d0b7f70e69818c565a4798c5b017d0e81f2` | Page controls, registration config, catalog table, callback script inventory, session/Ajax behavior. |
| Schedule `thoikhoabieu` | `ev_62049c0da16c83ad59c46da11c360628b93745bba96842bcb6e95ef225740925` | `ev_a7f2ebb157625a202503b298473b736a2db11f7d57761e5fd125044ab6f74c60` | Selects, week labels, malformed nested schedule tables, tooltips, print control. |
| Grades `xemdiemthi` | `ev_e12953ba1a0d9d68b48570adb974bcec73c1067e4f7f7c0b0390a7185ad98600` | `ev_4af28e8a6ee8a1818594829b2faa16a79083019d63d7480402e73c7d9e245d62` | Semester tables, summary rows, toggle/export controls. |
| Tuition `xemhocphiedunet` | `ev_a695d259c64c54dd72ca1284c7ee6a6d4328746b967efb46833715a627fcd19a` | `ev_a1390c94436bebe09b7b7328062d91239d889844b8a88834de4916022452ac5e` | Payment-mode radios, semester input, table/message states. |
| Curriculum `ctdtkhoisv` | `ev_c8be760466de6ca0f2348f1bdce1b3048616f3a52978e89a64490ad62dc9a98f` | `ev_4e8ed5421bf0bad8878ceceb565b65268c43314edccf89969d301ce7a7ce95ef` | Program selectors and curriculum table. |
| Final exams `xemlichthi` | `ev_0608f665ddd3110f0802b6a95fa0c8b2506aa1a6cd04f8ecafe9408e59020204` | `ev_6bf60bde637876fbe7ef5a60f28dad4d6929a3e84b42a8d8783d41383c53f2b6` | Final exam table, semester selector, separate student-info table. |
| Prerequisites `xemmontienquyet` | `ev_b739371bf555c13e4911241e61ee1d17fd5efb6f22a91388aaae54a5923431e0` | `ev_5d03a37425e0a091c610c949185537ffdd58604c2d0e42383841cae53071b692` | Radio modes with postback metadata and prerequisite table. |
| Profile `thaydoittcn` | `ev_c906213e2076aeacc16b82d0aa04f52fe88e752057e7bcc2c9c09528f04b8ef3` | `ev_f1bd18313b57d60b16b105a3cc048e6c149a7155dc46d7dacc2515437235aa32` | Account fields, message, action buttons. |

Additional pages without a dedicated REA record in the exported bundle — `xemlichthigk` (midterm exams), `ykiensinhvien` (student feedback), `hddt` (e-invoice), `thongtinsp`, and `danhsachthongtin` — were inspected from sanitized auxiliary live-page captures during the session. Their implemented contracts are covered by synthetic fixtures and clearly separated from REA-cited observations below.

## 2. Target overview and wire model

- **Framework signatures:** ASP.NET WebForms form posts, `__VIEWSTATE`, `__VIEWSTATEGENERATOR`, `__EVENTVALIDATION`, `__EVENTTARGET`/`__EVENTARGUMENT`, plus AjaxPro async callbacks.
- **Language/UI:** Vietnamese portal titled `Cổng Thông Tin Đào Tạo-Trường ĐH Quốc Tế - ĐHQG TP.HCM-Trường Đại học Quốc tế-DHQTDH` (observed in REA root/registration captures).
- **Session cookie:** `ASP.NET_SessionId`; the client keeps a scoped cookie jar and clears it in `finally` on logout.
- **Page routing:** `GET /Default.aspx?page=<slug>`. Observed slugs include `dangnhap`, `gioithieu`, `dkmonhoc`, `thoikhoabieu`, `xemdiemthi`, `xemlichthi`, `xemlichthigk`, `xemhocphiedunet` (alias `xemhocphi` redirects to it), `ctdtkhoisv`, `xemmontienquyet`, `thaydoittcn`, `ykiensinhvien`, `hddt`, `thongtinsp`, `danhsachthongtin`.
- **Menu links:** live markup uses relative hrefs such as `Default.aspx?page=...`; the parser normalizes them to slugs case-insensitively, and the emulator emits the same relative style.

### 2.1 WebForms login/logout

- Login controls are located by suffix: `ctl00$ContentPlaceHolder1$ctl00$ucDangNhap$txtTaiKhoa`, `...$txtMatKhau`, submit `...$btnDangNhap`. Hidden form state from the current login render is round-tripped with credentials.
- Failed login re-renders the login form with an error message; client maps it to `EdusoftLoginError('INVALID_CREDENTIALS', ...)`.
- Login URL error query codes are mapped to exact observed Vietnamese messages:
  - `err=serveroverload` → `Server quá tải, vui lòng đăng nhập lại!` → code `SERVER_OVERLOAD`.
  - `err=sessionreuse` → `Vui lòng tắt và mở lại trình duyệt!` → code `SESSION_REUSE`.
- Logout posts `__EVENTTARGET=ctl00$Header1$Logout1$lbtnLogOut` from the home form; the emulator invalidates the server session and expires the cookie. The client clears its cookie jar regardless of logout response errors.
- Unauthenticated authenticated-page requests redirect to `dangnhap`; the client detects login pages by password-field presence and raises `EdusoftSessionError`.
- Unauthenticated AjaxPro calls return an observed `System.NullReferenceException` error envelope from the Edusoft assembly (`Object reference not set to an instance of an object.`, source `EduSoft.Web`), surfaced as `AjaxProRemoteError`.

### 2.2 AjaxPro transport

- **Request:** `POST /ajaxpro/<ServerType>,EduSoft.Web.ashx`
  - `Content-Type: text/plain; charset=utf-8`
  - `X-AjaxPro-Method: <method>`
  - optional `X-AjaxPro-Token`
  - body: JSON object of arguments (AjaxPro serialization conventions, including date objects).
- **Response:** `text/plain; charset=utf-8`
  - success: `{"value": ...}`
  - remote error: `{"error": {"Message", "Type", "Stack", "TargetSite", "Source", ...}}` → `AjaxProRemoteError`.
- **Proxy allowlist** (`PROXY_URLS` / `PROXY_METHODS`):
  - `EduSoft.Web.DefaultMaster`: `CheckGoogle`
  - `EduSoft.Web.UC.DangNhap`: `CheckGoogle`, `CheckLogin365`
  - `EduSoft.Web.UC.DangKyMonHoc`: `ThayDoiLoaiDK`, `DangKySelectedChange`, `LuuVaoKetQuaDangKy`, `XoaKQDKTheoMaDK`, `KiemTraTrungNhom`, `LuuDanhSachDangKy`, `LuuDanhSachDangKy_HopLe`, `LuuNguyenVong`, `LocTheoMonHoc`, `LoadChuongTrinhDaoTaoHeNganh`, `LoadChuongTrinhDaoTaoKhoiLop`, `LoadDanhSachKhoaLop`, `LocTheoMaKhoa`, `LocTheoCTDTHeNganh`, `LocTheoCTDTKhoiLop`, `LocTheoMHTuChon`, `ShowDSDaDangKy`, `LoadNhomTo`
  - `EduSoft.Web.UC.Footer`: (none observed)
  - `EduSoft.Web.UC.GioiThieu`: `GetHitCounter`
  - `EduSoft.Web.UC.Logout`: `ChangeLanguage`, `ChangeFont`
  - `EduSoft.Web.UC.ThoiKhoaBieu`: `LoadDatatablePrint`

## 3. Page parsers (observed structures)

All parsers live under `packages/edusoft/src/pages/` and return typed objects with raw controls preserved where useful.

| Page / parser | Key observed contract and parser behavior |
| --- | --- |
| `login.ts` | Locates form `form1`, username/password/submit controls by suffix or conventional names, extracts error text, and maps `?err=serveroverload`/`sessionreuse`. |
| `schedule.ts` | Extracts semester, schedule-type (`ddlLoai`), and week (`ddlTuan`) selects, notes (`lblNote`/`lblNote2`), print button, and schedule slots. Week option values are full labels such as `Tuần 22 [Từ ... -- Đến ...]`, not bare numbers; parser exposes a numeric resolver. Malformed nested TKB tables use out-of-place `</td></tr>`; the tolerant parser recovers them, computes rowspan-aware columns, reads direct cells and `ddrivetip(...)` tooltips (including outer-cell metadata), and supports week navigation postback buttons. |
| `grades.ts` | Groups grade rows by semester (observed four semesters on the captured page), parses score/GPA summary rows, extracts latest summary, warnings, semester input, submit/export buttons, toggle links, and report link. Numeric values normalize to `number \| null` while raw cells are retained. |
| `exams.ts` | Supports final (`parseFinalExamsPage`) and midterm (`parseMidtermExamsPage`) variants. Final-exam page has a semester selector and a separate student-info table; midterm page has distinct columns and no semester selector. Student info is parsed into a separate object so it cannot leak into exam rows. |
| `curriculum.ts` | Program select plus course rows/headers, submit button, optional student summary values. |
| `prerequisites.ts` | Radio options for prerequisite views (values `1`, `2`, `3`) with postback metadata, plus requested/required course rows. |
| `tuition.ts` | Payment-mode radios (`rdXem...`), semester input (`txtNHHK`), submit button, generic tables, and validation/message text. Observed navigation sends `xemhocphi` to `xemhocphiedunet`. |
| `profile.ts` | Account fields (phone/email controls), labels, message text, and action buttons (`lbtnChangePass`, `lbtnThongBao`). Update flow posts overrides and parses the result. |
| `feedback.ts` | Subject input, category select, content textarea, save/cancel buttons, optional response table and message. Submit flow posts subject/category/content. |
| `invoice.ts` | Generic title/tables/links parsed from e-invoice markup. **Security note:** an auxiliary live capture of `hddt` showed a compromised page containing hidden spam anchors and no usable invoice table; the synthetic emulator renders a clean synthetic invoice table and the parser handles legitimate generic tables only. |
| `info.ts` + `common.ts` | Generic pages (`gioithieu`, `thongtinsp`, `danhsachthongtin`) expose title, message, generic tables, links; common helpers parse selects, inputs, radios, buttons, menu links, student info, and table matrices. |

### 3.1 Malformed markup and hidden spam

- **Malformed tables:** observed schedule markup nests tables inside cells and emits stray closing tags that browser HTML recovery repairs. The parser's table-scoped close handling (`table-scoped td/th/tr/thead/tbody/tfoot`) avoids corrupting the outer table; `tableMatrix` then resolves rowspans for slot cells.
- **Injected hidden links:** REA captures show unrelated anchor text in the accessibility tree and hidden containers on live pages (for example `ev_eee264...` for `dkmonhoc`, `ev_62049c...` for `thoikhoabieu`, `ev_e12953...`/auxiliary captures for other pages, `ev_a1601c...` view). These links are injected target compromise content, not part of the academic domain. Parsers ignore unrelated anchors, tests never follow them, fixtures omit them, and the emulator never renders them.

## 4. Registration domain (`dkmonhoc`)

### 4.1 Configuration (32 fields)

The page embeds `LoadDSKhoaLop_load('<pipe-delimited literal>')`. `parseRegistrationConfig` decodes JS single-quoted escapes and requires at least 32 fields:

- indices `0–4`: button labels — filter-by-course, filter-by-faculty/class, save registration, delete selected, save wish;
- indices `5–30`: server messages. **Index `20` is ignored**: the client hard-codes `Môn học cải thiện không thỏa quy chế` for that slot while using field `21` for the semester-improvement message;
- index `31`: `mondphoc` numeric mode.

`OBSERVED_REGISTRATION_CONFIG_VALUES` / `DEFAULT_REGISTRATION_CONFIG` preserve the exact observed Vietnamese labels/messages so tests compare like-for-like. The emulator accepts `registrationConfigValues` and `mondphoc` overrides.

### 4.2 Filter panel and catalog

- `getRegistration` fetches `dkmonhoc`, parses config and registered rows, calls `LoadDanhSachKhoaLop`, and interprets the response using `mondphoc`:
  - `0/3/5/6` → `|||||`-separated fragments for faculty, class filter, buttons/conditions, major filter;
  - `1` → program-by-major pair; `2` → program-by-cohort raw HTML;
  - prefix `BCVTVTHN` → catalog HTML (prefix stripped);
  - other → raw passthrough.
- `LocTheoMonHoc` returns catalog HTML for keyword filtering; other filter methods (`LocTheoMaKhoa`, `LocTheoCTDTHeNganh`, `LocTheoCTDTKhoiLop`, `LocTheoMHTuChon`) return catalog HTML too.
- **Catalog checkbox payload (13 fields):** `[0] maDK, [1] maMH, [2] tenMH, [3] maNh, [4] sotc, [5] strSoTCHP, [6] ngayThi, [7] tietBD, [8] soTiet, [9] soTCTichLuyToiThieuMonYeuCau, [10] choTrung, [11] soTCMinMonYeuCau, [12] maKhoiSinhVien`.
- **Schedule columns:** table direct cells carry the 7 schedule lines (marker, weekday, start period, periods, room, lecturer, date range) rendered as multi-line cell content; the parser supports both direct-cell and fallback table-matrix extraction.
- Malformed catalog checkbox values are rejected by the parser; serializer emits the first 13 fields.

### 4.3 Selection response and decision tree (39 fields)

`DangKySelectedChange` returns a pipe-delimited string. `parseSelectionResponse` centralizes field indices (field 20 deliberately ignored). Important parsed values include `statusCode`, `maDK`, `isChecked`, `oldMaDK`, credit/window/program flags, prerequisite/program messages (`monTQ`, `monDPH`, `monSH`), schedule conflict (`trungTKB`, `trungTKBLevel`, overlap periods/percent), campus warning (`warningCoSo`, `khacCoSo`), improvement fields, exam conflict (`trungLichThi`, date/periods), admission condition, cohort warning, and elective group.

`interpretSelectionResponse(value, config)` mirrors the observed callback ordering:

1. Empty string → redirect `Default.aspx?page=gioithieu`.
2. Exactly two fields → short error alert; unchecks `maDK`.
3. `statusCode === 'IsCheckDangKyTuDong'` → alert and uncheck.
4. `statusCode === 'dhmxhetx'` → confirm online course (`Môn học học trực tuyến, tiếp tục đăng ký?`); confirm persists with `isValidTKB: true`, dismiss is a `noop`.
5. Unchecking when `hopLeSTCDuocPhepThayDoi == 0` → `errorGioiHanSoTCThayDoi` alert and force checked.
6. Outside registration window (`isTGDK == 0`) → `errorOutOffTime` alert.
7. Credit limit (`isVuotTC == 1`), major-2 credit flag, invalid major 1/2, credit-bound course, credit-change limit, elective-group mismatch, improvement-invalid conditions, admission condition, program-not-allowed, prerequisite → alerts with configured/returned messages and appropriate checkbox state.
8. Cohort curriculum warning (`canhBaoCTDTKhoi`) → confirm; confirm persists, dismiss reverts uncheck.
9. Schedule conflict:
   - level `1` or `3` → confirm; level 3 builds the custom overlap message from `errorMucDoTrungTKB0` + periods/percent + `errorMucDoTrungTKB1`; confirm persists with `isValidTKB: true` and unchecks `oldMaDK` if present; dismiss reverts.
   - level `2` → block alert `trungTKBKChoPhep`.
10. Campus warning: confirm only when `warningCoSo` is truthy **and** `khacCoSo` is truthy; if `warningCoSo` is set without `khacCoSo`, returns `noop` — faithfully reproducing the observed unreachable `else-if` quirk.
11. Exam conflict: `khongchotrung` → block alert; `choluachon` → confirm (persists, replaces old `maDK`); any other value → exceeded alert appending the returned value.
12. `statusCode == 0` → success persist (with optional `monSH` alert); otherwise → replace-group persist.

Persistence arguments carry 15 fields consumed by `LuuVaoKetQuaDangKy`; checkbox changes are returned as `{ maDK, checked }` actions.

### 4.4 Save, delete, and auxiliary callbacks

- `KiemTraTrungNhom`: empty = proceed; non-empty = alert/block duplicate group.
- `LuuDanhSachDangKy`: empty = proceed; non-empty = confirmation message; declining cancels.
- `LuuDanhSachDangKy_HopLe({ isCheckSongHanh, ChiaHP: false })`: response split on `||`:
  - one part → malformed error;
  - first part `false` → server-busy message stop;
  - non-empty first part + location → completed with alert and redirect location;
  - empty first part + location → completed redirect.
- `XoaKQDKTheoMaDK({ danhSachMaDangKy: ',id1,id2' })`:
  - `'1'` → reload `default.aspx?page=dkmonhoc`;
  - `'0'` → cannot-delete alert (`textKhongTheXoa`);
  - otherwise response contains selected HTML, optional `MonXoaKem` tail (`1` = credit-change alert, or pipe list of extra IDs to uncheck), and the observed JavaScript substring quirk `substring(19, value.length - 6)` is preserved (including trailing markup leaking when tail present);
  - deleting empty list returns `xoaKhongHopLe` alert without a server call.
- `ShowDSDaDangKy` parses registered rows from `chk_xoa` or `chk_*` checkboxes in rows (columns: index, maDK, maMH, tenMH, maNh, maNh2, credits, hp credits, display amounts, status, disabled/locked flag).
- `LuuVaoKetQuaDangKy` response split by `|`: first part is HTML, optional second part is alert.
- `ThayDoiLoaiDK` returns reload boolean; `LuuNguyenVong` returns message; `LoadNhomTo` returns HTML.

## 5. Client API surface

`EdusoftClient` composes `HttpSession` + `AjaxProClient` and exposes:

- Session: `login`, `logout`, `fetchRaw`, `fetchAuthenticated`, `getPage`, `postBack`.
- Academic pages: `getHome`, `getSchedule`, `getGrades`, `getFinalExams`, `getMidtermExams`, `getCurriculum`, `getPrerequisites`, `getTuition`, `getProfile`, `updateProfile`, `getFeedback`, `submitFeedback`, `getEInvoice`, `getInformationPage`.
- Registration: `getRegistration`, `loadCatalog`, filter methods, `refreshRegistered`, `loadFilterPanel`, `loadProgramByMajor`, `loadProgramByCohort`, `loadGroups`, `changeRegistrationType`, `saveWish`, `persistSelection`, `selectCourse`, `saveRegistration`, `deleteCourses`.
- Errors: `EdusoftError`, `EdusoftHttpError`, `EdusoftSessionError`, `EdusoftLoginError`, `AjaxProRemoteError`.

Example options: `baseUrl` defaults to `https://edusoftweb.hcmiu.edu.vn`; inject `fetch`, `cookieJar`, `timeoutMs`, `userAgent` for tests. Tests always point at loopback emulators.

## 6. Synthetic emulator

`EdusoftEmulator` (`packages/edusoft/src/emulator/`) reproduces the observed contract with in-memory synthetic data:

- **Routes:** `/` → login redirect; `/Default.aspx?page=...` GET/POST WebForms pages; `/ajaxpro/<Type>,EduSoft.Web.ashx` AjaxPro dispatcher with structured error envelope.
- **Synthetic state:** one default student `student.demo / demo-pass-1234` (fake `SE000001` `Nguyễn Văn Demo`, `student.demo@example.invalid`), synthetic courses/rules, max credits (default 24), `mondphoc` (default 0), registration config overrides, invoices, initial feedback, injectable clock/session ID.
- **Behaviors:** cookie session creation, invalid login error message, `err=` URL errors, logout invalidation, relative menu hrefs, authenticated-page guard, home student table, schedule with full week labels and tooltip metadata, grades/final/midterm exams/curriculum/prerequisites/tuition/profile/feedback/invoice/info pages, registration table/config/filter variants, all selection rule branches, persistence/replacement/locked deletion, duplicate/save/server-busy states, keyword and variant filters, wishes, groups, print/filter postbacks.
- **Options:** `students`, `courses`, `maxCredits`, `mondphoc`, `registrationConfigValues`, `invoices`, `initialFeedback`, `now`, `sessionId`.
- **Limitations:** no live proxy, no HTTPS, no real credentials/PII, no injected SEO spam, no persistence across restarts, and non-auth POST details not needed by the client are simplified. Error branches for nonce/anti-forgery beyond observed WebForms fields are synthetic.

## 7. Observed vs inferred vs synthetic vs unknown

| Area | Status |
| --- | --- |
| Login/logout endpoints, control names, error messages | Observed (REA root/session captures, live protocol) |
| Menu href shape and authenticated session guard | Observed |
| `dkmonhoc` config, catalog payload, 39-field response, callback quirks | Observed via page/script capture and callback analysis; decision branches encoded in tests |
| Schedule/grades/exams/curriculum/prerequisites/tuition/profile structure | Observed (REA primary pages listed above) |
| Midterm, feedback, invoice, `thongtinsp`, `danhsachthongtin` structure | Observed via sanitized auxiliary live-page captures; synthetic fixtures |
| Hidden SEO-spam injection | Observed artifact; intentionally ignored/not emulated |
| Emulator state, IDs, courses, passwords, invoices, feedback, error variants | Synthetic |
| Unobserved server edge cases (for example exotic malformed responses not present in captures) | Unknown; client returns typed errors or raw values where documented |

## 8. Security and data hygiene notes

- All credentials/student rows shown in tests and emulator are synthetic; email domains use `.invalid`.
- No raw captured HTML, JS, cookies, or evidence bundle is in git. Only Evidence IDs and synthetic fixtures are committed.
- The parser is intentionally scoped to known page controls and tables; it does not execute script, load external links, resolve spam anchors, or fetch arbitrary URLs from page content.
- Logout clears client cookies in `finally`; sessions expire server-side. Emulators bind loopback only.
- Hidden spam anchors and compromised invoice page behavior are treated as target content to avoid, not features to replicate.

## 9. Verification

- `packages/edusoft/test/pages.test.ts` — page fixtures and parser expectations.
- `packages/edusoft/test/html-webforms-ajaxpro.test.ts` — tolerant HTML, WebForms, cookie jar, AjaxPro wire tests.
- `packages/edusoft/test/registration.test.ts` — config, catalog, decision branches, flows, emulator helpers.
- `packages/edusoft/test/emulator-e2e.test.ts` — end-to-end login/session/registration/academic page flows against loopback emulator.
- Fixtures under `packages/edusoft/test/fixtures/` are synthetic (17 HTML files).
