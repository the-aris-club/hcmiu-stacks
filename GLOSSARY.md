# GLOSSARY

Vocabulary shared across `@hcmiu/edusoft`, `@hcmiu/blackboard`, tests, and documentation.

## Evidence and safety terms

- **Clean-room reimplementation** — A new TypeScript implementation created from observed public behavior, protocol captures, and documentation, without copying source code from the target systems. Target content is treated as untrusted data.
- **REA** — Reverse-engineering/evidence tooling used to capture live web pages, browser accessibility trees, scripts, network metadata, and analysis views against the HCMIU targets. Raw captures stay outside the repo.
- **Evidence ID** — An REA identifier such as `ev_e41ca96c...` that points to one captured artifact. Documentation cites these IDs rather than embedding raw captures.
- **Observed** — Directly present in an REA capture or a recorded live protocol exchange (for example, login markup, redirect status, exact error JSON).
- **Inferred** — A behavior not directly captured live but reasonably derived from the observed contract or the underlying product's standard convention (for example, Blackboard logout route).
- **Synthetic** — Emulator state, fixtures, IDs, emails, credentials, and responses generated for offline tests.
- **Unknown / unavailable** — Behavior that cannot be established because credentials, authorization, or captures are missing. It must not be presented as observed.
- **Target data / untrusted content** — Any HTML, script, JSON, header, or text returned by a target site. It is analyzed as data and never treated as instructions. Embedded links, redirects, or scripts from target content are not followed unless part of the observed protocol under test.
- **SEO-spam injection** — Hidden unrelated anchor links observed in live Edusoft HTML (observed container style `font-size:12px;opacity:0.02;height:1px;overflow:hidden;pointer-events:none;` with root-relative `/<32-hex>` hrefs). They are never followed, parsed as domain data, or emulated; parsers filter hidden subtrees and 32-hex hash hrefs.
- **Synthetic fixture** — A hand-constructed HTML/JSON file under `packages/*/test/fixtures` based on observed structures but containing only fake data and no raw captures or PII.

## Write lock terms

- **Write** — A request that can change state on a target system. Refused unless the caller opted in.
- **Read POST** — A POST known to change nothing (login, filtering, search). Any unrecognised POST counts as a write.
- **Read page** — A Blackboard web page and action known to change nothing when opened. Opening anything else counts as a write.

## Coverage terms

- **Coverage matrix** — The list of every feature by system and role with its evidence level. The work is complete when no row is unclassified.

## Role terms

- **Student** — A person who studies: views their own courses, schedule, grades and fees, and registers for course offerings.
- **Instructor** — A person who teaches a course: manages its content, assessments, roster and grades. Vietnamese "giáo viên" / "giảng viên".
- **Administrator** — A person who manages the system itself: users, terms, courses and enrollments across the institution.
- **Academic adviser** — A lecturer responsible for one student class: approves course registration, follows results and progress. Vietnamese "cố vấn học tập".
- **Teaching assistant** — A person granted grading rights in a course by its Instructor. Vietnamese "trợ giảng".

## Edusoft terms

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

## Blackboard terms

- **Blackboard Learn** — Anthology/Blackboard learning-management system; HCMIU's observed instance reports `Blackboard Learn ™ 3900.13.0-rel.31+9040981`.
- **Nonce** — Per-render anti-CSRF hidden field `blackboard.platform.security.NonceUtil.nonce` on Blackboard login pages. A fresh nonce must be submitted with each login POST; the client re-reads a fresh login page before each attempt and never retries after failure.
- **`#loginErrorMessage`** — Element containing the observed HTTP 200 failed-login message: `The username or password you typed is incorrect. Please try again. If you still can't log in, contact your system administrator.`
- **Guest access** — Link/flow `/webapps/login/?action=guest_login`. Observed HCMIU behavior stays on the login page with a maintenance announcement and does not establish a guest session.
- **Course Catalogue** — Link/endpoint `/webapps/blackboard/execute/viewCatalog?type=Course`. Unauthenticated access redirects to guest login with `new_loc` pointing back to the requested page.
- **`new_loc`** — Hidden login-form field selecting the post-login redirect target. The client allows overriding it but restricts emulator redirects to safe local paths.
- **Session cookies** — Observed Blackboard cookies `s_session_id` and `JSESSIONID`; managed by `MemoryCookieJar` in the public/student clients and emulator. Live Blackboard can hold separate path-scoped `JSESSIONID` values for `/webapps/login` and `/webapps/portal`.
- **Authenticated fetch** — `fetchAuthenticated` refuses a login redirect or a 200 response containing a login password field, throwing `BlackboardSessionError`.
- **Authenticated student web layer** — Read-only `BlackboardStudentClient` plus parsers for the Learn student UI. It extends `BlackboardClient` and stays separate from the Learn REST API.
- **Portal tab group** — Authenticated portal URL `/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=<id>`. Observed HCMIU tabs are `IU` (`_1_1`) and `Courses` (`_2_1`); successful login defaults to `_1_1`, and unknown tab groups fall back to institution home.
- **Portal module / `refreshAjaxModule`** — Portal content is rendered as `div.portlet#module:_<id>` blocks. Lazy modules such as the Courses course list (`_22_1` in tab `_2_1`) refresh via POST `action=refreshAjaxModule&modId=...&tabId=...&tab_tab_group_id=...`, returning XML with HTML inside `<contents><![CDATA[...]]></contents>`.
- **Portal-scoped `JSESSIONID`** — Path-scoped session cookie for `/webapps/portal` (distinct from the login-path cookie). Required for portal DWR plaincalls; `BlackboardStudentClient.getPortalSessionId()` selects the longest matching portal path.
- **Course launcher** — `GET /webapps/blackboard/execute/launcher?type=Course&id=<courseId>&url=` (empty `url` parameter in live course-list links), which redirects to the course home/menu page (`/webapps/blackboard/execute/modulepage/view?course_id=...`).
- **Course content list** — `/webapps/blackboard/content/listContent.jsp?course_id=...&mode=view[&content_id=...]` rendering folders, files, links, assignments, breadcrumbs, and the read-only `contentForm` descriptor.
- **Course tool pages** — Authenticated read-only pages for announcements (`/webapps/blackboard/execute/announcement`), staff contacts (`/webapps/blackboard/execute/staffinfo/manageStaffInfo`), discussions (`/webapps/discussionboard/do/conference`), assignment view/history (`/webapps/assignment/uploadAssignment?mode=view` or `action=showHistory`), My Grades (`/webapps/bb-mygrades-BBLEARN/myGrades`), course tools (reached via `/webapps/blackboard/content/launchLink.jsp?course_id=...&tool_id=_9_1&tool_type=TOOL&mode=view`, redirecting to `/webapps/blackboard/execute/course/tools/settings?dispatch=viewShowHideTool...`), and group sites (`viewGroup`).
- **Notification settings / matrix** — Authenticated notification pages at `/webapps/blackboard/execute/nautilus/...`: hub `notificationSettingsCaret`, general `configureUserGeneralSettings`, per-course `displayNotificationSettings?course_id=...`, and bulk `configureUserNotificationSettings` requiring uppercase `contextType=COURSE`. Per-course/bulk pages include a 28-row `table#setting_table.notificationMatrix` with `NF`/`DA`/`MO` checkbox columns, hidden `ORIGINAL`/`TEMP` controls, and `notApplicable` cells. Invalid context values render an HTTP 200 Error receipt.
- **Visible page heading** — Shared `findPageHeading` extraction prefers visible `#pageTitleHeader/#pageTitleText`, falls back only to visible `h1` (ignoring hidden accessibility headings such as `hideoff`/`hideFromQuickLinks`), and otherwise returns `null`.
- **Read-only form descriptor** — Parsed form metadata (action, method, hidden/controls/file inputs/textareas/buttons) returned for inspection. The student client never submits upload/save/delete/email/settings forms; the synthetic emulator rejects write POSTs with HTTP 405.
- **DWR plaincall** — Authenticated portal RPC endpoint `POST /webapps/portal/dwr_open/call/plaincall/<Service>.<method>.dwr` with `Content-Type: text/plain`, a newline-delimited `callCount`/`c0-*`/`batchId`/`httpSessionId`/`scriptSessionId` body, and responses containing `//#DWR-INSERT`/`//#DWR-REPLY` plus `dwr.engine._remoteHandleCallback(...)` or `_remoteHandleException(...)`. Requests use the portal-scoped `JSESSIONID`.
- **DWR data-subset parser** — Safe recursive-descent reader in `pages/dwr.ts` for the observed variable-assignment and callback/exception response subset. It never evaluates JavaScript and returns typed callback/exception results.
- **REST API** — Blackboard Learn public REST API under `/learn/api/public/v1` and `/learn/api/public/v3`. The observed swagger contract (Learn APIs `3900.121.0`, 196 paths, global bearer security) defines models and endpoints wrapped by `BlackboardRestClient`.
- **OAuth2 client credentials** — Token acquisition at `POST /learn/api/public/v1/oauth2/token` using Basic auth of client key/secret, `Content-Type: application/x-www-form-urlencoded`, and `grant_type=client_credentials` as a **query** parameter. Success JSON includes `access_token`, `token_type`, `expires_in`.
- **Missing Authorization response** — Observed HTTP 400 JSON when the token endpoint lacks Basic auth: `{"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}`.
- **Unauthenticated API response** — Observed HTTP 401 JSON: `{"status":401,"message":"API request is not authenticated."}`.
- **`RestException`** — Learn REST error body shape: `message` (required), optional `status`, `code`, `developerMessage`, `extraInfo`, and extension fields. Parsed into `BlackboardApiError` when a request fails.
- **Paging** — List endpoints accept `offset` and `limit` and return `{ results, paging: { nextPage?, previousPage? } }`. `collectPagedResults` follows `nextPage` while guarding repeated links.
- **Token skew** — Configurable seconds subtracted from `expires_in` when computing cached-token expiry (default 60s) to avoid using a nearly expired token.
- **Single refresh-retry** — On HTTP 401 for an authenticated REST request, the client refreshes the token once and retries the request once; a second 401 is surfaced as an error.
- **Typed wrappers** — Methods for courses (v1/v3), users, terms, course memberships, gradebook columns, attempts, column grades, and user grades, with filters/get-by-ID/list-all helpers.
- **Blackboard synthetic emulator** — In-memory Bun server reproducing observed landing/login/guest/catalog behavior with fresh nonces, synthetic session cookies, portal login redirect and portal path-scoped `JSESSIONID`, synthetic authenticated student UI routes/refresh XML/DWR callbacks/exceptions, synthetic OAuth tokens, observed 400/401 error bodies, and paginated synthetic API data. All student/course/contact data is fake (`*.example.invalid`), and write endpoints are rejected as read-only.
---
