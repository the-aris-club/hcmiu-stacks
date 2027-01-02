# Blackboard Learn (HCMIU) — Reverse-Engineering Notes

Target: `https://blackboard.hcmiu.edu.vn/` (HCMIU-branded Blackboard Learn front end plus Learn REST API).  
Package: [`@hcmiu/blackboard`](../../packages/blackboard).

Status date: 2027-01-01.

> **Untrusted target data:** Captured HTML/headers/JSON are analyzed as data only. No scripts or links from target content are executed or followed outside the documented protocol. All tests use synthetic fixtures and loopback emulators. Raw captures, authenticated probe outputs, and the REA bundle remain outside the repository.

> **Authentication boundary (updated):** Public behavior was captured earlier with REA. An authenticated read-only session was later recorded against the HCMIU Blackboard student UI using credentials loaded from an untracked local `.env` outside source control. No submit, save, delete, upload, or email action was performed; only GET navigation, fetch-only module refresh POSTs, DWR plaincalls, and catalog search were used. Credentials, cookies, raw captures, and real student PII are never committed. The earlier single failed login attempt (before valid Blackboard credentials were available) was not retried, varied, or brute-forced.

## 1. Evidence index (REA and live protocol observations)

| Area | Primary evidence / provenance | Supporting analysis | What it anchors |
| --- | --- | --- | --- |
| HCMIU landing page `/` | `ev_e41ca96c83d4869b60a8c88769de0b43af98827d11c18c7bb7f441a671b42f6e` | `ev_ef04cc0e67be609a9b1c2af3e36bf927116cb38db7351f4d308446416136f296` | Custom landing shell, headings, links, login form/nonce, maintenance announcement, cookies, product headers. |
| Learn login page `/webapps/login/` | `ev_f37c3fb443b6091572b5493d6c0ac6ca8789265581587fcce6f41132d95291e6` | `ev_ba5c40605d84433f94756fe82bdc1e0ed4d98e6c0cc23acb99f59ca43ea4f0a5` | Login form structure, fresh per-render nonce, maintenance announcement, links. |
| Guest-login flow | `ev_645414195eb1352d4b03699849b3531db68ffbed1eabb0759b6729b8a528b531` | `ev_ec4d6a852fed1892f2b870232b35f3a87f2f3afea4175f32570ceee778eb81ee` | Unauthenticated catalog redirect target; guest login returns login page with maintenance notice and no guest session. |
| Root browser scenario | `ev_47f979335febef71ad38896d10f07142f9a5de4de99609a53fd768169d39f2fe` | `ev_027387fbf9b4413b740df5660bfe1aa86e277542ada281a38460cd13d51b5c28` | Supplementary browser capture of root landing. |
| Landing recapture (2026-12-29) | `ev_83b5bc91460c8f86fa1af30f71b6bb69397474bb04a2e91bace8e9fd541be41b` | `ev_68294287e3bf04467221442ee2bdb9d2b0a42afb795344442da69d563c5a51b5` | Fresh public capture of `/` with custom shell, login form/nonce, links, announcements, cookies, headers. |
| Learn login recapture | `ev_520b24e6e50a0420bb67ecb1d35612700b29dae5c365d57b723a72a766cc5a75` | `ev_53a491fe217753f9443e7859a7678b8076d8736df7c219dcea699e374f3c773f` | Fresh `/webapps/login/` render and per-render nonce. |
| Guest-login direct | `ev_74aa4ef6c3647a344e8e7c7b857fd2c5896829b38509313b5946f8c9dfb98a1b` | `ev_c551857b25f4e61ca0a8590ab3ad9e0b177e42a32c150f72742af01a247e84c5` | Direct `?action=guest_login` still returns login page + maintenance notice, no guest session. |
| Catalog redirect → guest login with `new_loc` | `ev_34860ec3cef24f0e8054eafc999b1c0d39d946b822310ca54317e6245cf598dd` | `ev_ef9ff584a38bab615ade194db450d6378bd10597504076e335726973c9bc0e14` | Unauthenticated `viewCatalog?type=Course` redirect target preserves requested catalog in `new_loc`. |
| Authenticated student portal, course pages, global tools, DWR | Read-only authenticated live session recorded 2026-12-31 with follow-up re-probes on 2027-01-01 (no raw captures committed; sanitized observations only) | Implementation/tests use synthetic emulator equivalents | Portal tabs/modules, course list/launcher, course menu/content, announcements, staff contacts, discussions, assignment form/history, My Grades, course tools, group site, global tools, notification settings, catalog forms, DWR plaincalls, and path-scoped cookies. |

REST-specific observations came from a local Learn API swagger capture (version `3900.121.0`, 196 paths, global bearer security) and live unauthenticated token/API requests recorded during investigation. Those REST facts do not have dedicated records in the exported REA bundle and are therefore identified by source rather than assigned REA Evidence IDs.

## 2. Target overview and public behavior

### 2.1 Instance fingerprint

From live response headers observed during the root/login capture:

- `X-Blackboard-product: Blackboard Learn ™ 3900.13.0-rel.31+9040981`
- `X-Blackboard-appserver: BBSvr2.blackboard.hcmiu.edu.vn`
- Cookies set: `s_session_id`, `JSESSIONID`.

The public shell is an HCMIU-customized Blackboard Learn page (branding “BLACKBOARD / International University”) with headings such as `USER GUIDES`, `QUICK LINKS`, `BLACKBOARD`, and `Have an account?`. It includes a maintenance announcement, navigation links, and a custom login form posting to `/webapps/login/`.

### 2.2 Landing page and login form

Observed on `/` and `/webapps/login/`:

- Login form `method="POST"`, `action="/webapps/login/"`, accessible via form name `login` (with onsubmit validation in the observed markup).
- Inputs/controls include username `user_id`, password `password`, submit/button `login` with value `Login`, hidden `action=login`, hidden `new_loc`, and hidden anti-CSRF nonce `blackboard.platform.security.NonceUtil.nonce`.
- A fresh nonce is rendered on each page GET.
- Public links observed include Course Catalogue (`/webapps/blackboard/execute/viewCatalog?type=Course`), Guest Access (`/webapps/login/?action=guest_login`), and Forgot Your Password (`/webapps/blackboard/password`).
- Both the landing page and `/webapps/login/` render a maintenance announcement; the parser captures announcements and exposes the first maintenance-containing one as `maintenanceNotice`.

### 2.3 Login attempt and failure

- `buildLoginFormBody` submits hidden form fields (preserving nonce/action/new_loc semantics), credentials, and the submit control. `newLocation` can override the hidden `new_loc` value.
- The observed failed-login response is **HTTP 200** containing `#loginErrorMessage` with the exact text:
  > `The username or password you typed is incorrect. Please try again. If you still can't log in, contact your system administrator.`
- The failed page contains a fresh nonce. The client throws `BlackboardLoginError('INVALID_CREDENTIALS', ...)` and performs **no retry**. Raw authenticated or failed attempts are not committed.
- **Observed authenticated success:** login returns HTTP 302 and lands on the portal tab `/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1` when no `new_loc` is supplied. Successful login also establishes a portal path-scoped `JSESSIONID` under `/webapps/portal` alongside the root/login cookies.

### 2.4 Catalog and guest access

- Observed unauthenticated `GET /webapps/blackboard/execute/viewCatalog?type=Course` returns **302** with `Location: /webapps/login/?action=guest_login&new_loc=...` where `new_loc` encodes the requested catalog URL.
- Following guest login returns the login page with the maintenance announcement and **no guest session**. The client reports `granted: false`, `maintenanceNotice`, and the login page parse.
- Authenticated Courses tab exposes a catalog search module with form `POST /webapps/blackboard/execute/viewCatalog` carrying hidden `type=Course`, `command=NewSearch`, and text input `searchText` (id `orgSearchText`).
- The authenticated catalog page itself renders `form#searchForm[name=myForm]` as a **GET** form to `/webapps/blackboard/execute/viewCatalog` with hidden `type=Course`, `command=SavedSearch`, `moduleId`, date fields, selects `searchField` (default `CourseName`), `searchOperator` (default `Contains`), `dateSearchOperator`, and text `searchText`.
- Authenticated catalog results use `table#listContainer_datatable.inventory.sortable` with headers `Course ID / Course Name / Instructor / Description`; data rows begin with a `th` course id and label remaining cells through `.mobile-table-label` / `.table-data-cell-value`. Sort links carry `sortCol`/`sortDir`; paging links carry `startIndex`/`showAll`/`editPaging`. The visible page heading is `Browse Course Catalog` from `#pageTitleHeader/#pageTitleText`; hidden accessibility headings and the early `h3` brand heading are ignored.
- Both authenticated catalog flows were verified read-only live: `searchCatalog` (legacy POST `NewSearch`) and `browseCatalog` (live GET `SavedSearch`). The emulator supports both and renders the live-like form/table markup.

### 2.5 Logout

- The authenticated navigation exposes a `Logout` link to `/webapps/login/?action=logout`. Server logout response details remain inferred from standard Learn behavior and the emulator implementation. `BlackboardClient.logout()` calls it, follows a redirect if present, clears the in-memory cookie jar, and returns the result.
- The emulator clears root and portal session cookies and deletes the server session.

## 3. Public client API (`BlackboardClient`)

Options: `baseUrl` (default `https://blackboard.hcmiu.edu.vn`), injectable `fetch`, `cookieJar` (default `MemoryCookieJar`), `timeoutMs` (default 15s), `userAgent`.

| Method | Behavior |
| --- | --- |
| `fetchLanding()` | GET `/`, parse HTML and login form. |
| `fetchLoginPage()` | GET `/webapps/login/`, parse login form/nonce/links/announcements. |
| `login(username, password, { newLocation? })` | Fresh GET of login page, one POST to parsed form action, no retries. On failed page throws `BlackboardLoginError('INVALID_CREDENTIALS', message)`; on 401/403 maps invalid credentials; other errors map to HTTP/unexpected-page errors. On 302 follows redirect and returns page/URL/location (default emulator/success landing is portal `_1_1`). |
| `fetchCatalog(type = 'Course')` | Single GET with current cookies. If redirected to login, follows guest outcome and returns `authenticated: false`, `redirectLocation`, and `guestLogin`; otherwise parses a catalog and returns it. |
| `guestLogin()` | GET `/webapps/login/?action=guest_login`; reports `granted` only when no login form, maintenance notice, or error is present. |
| `fetchAuthenticated(pathOrUrl, init?)` | Follows redirects with login detection; throws `BlackboardSessionError` on login redirect or a 200 page containing a login form. |
| `logout()` | GET logout route; follows redirect; clears cookie jar. |
| `resolveUrl(pathOrUrl, base?)` | Resolves relative/absolute URLs and throws on invalid URLs. |

Errors: `BlackboardError`, `BlackboardHttpError`, `BlackboardSessionError`, `BlackboardLoginError` (codes `INVALID_CREDENTIALS`, `UNEXPECTED_PAGE`, `SESSION_EXPIRED`, `UNKNOWN`), and `BlackboardApiError` for REST.

Session transport: `MemoryCookieJar` stores Set-Cookie values with path/domain scoping, expiry, and clearing; redirects are followed manually while capturing cookies at each hop. This is essential for live Blackboard, which can hold separate `JSESSIONID` values for `/webapps/login` and `/webapps/portal`.

## 4. REST API contract (`BlackboardRestClient`)

### 4.1 Observed API facts

From the local swagger capture (Learn APIs `3900.121.0`, 196 paths, global bearer security) and observed unauthenticated endpoint responses:

- **Base:** `/learn/api/public/v1` and `/learn/api/public/v3`.
- **OAuth token endpoint:** `POST /learn/api/public/v1/oauth2/token` with `Authorization: Basic <base64(clientKey:clientSecret)>`, `Content-Type: application/x-www-form-urlencoded`, and `grant_type=client_credentials` as a **query parameter**. Success JSON fields: `access_token`, `token_type`, `expires_in` (optional `refresh_token`, `scope`, `user_id` preserved through index signature).
- **Observed token error when Basic Authorization is missing:** HTTP 400 with JSON shaped like `{"status":400,"message":"Missing request header 'Authorization' for method parameter of type String","extraInfo":"..."}`.
- **Observed unauthenticated resource error:** HTTP 401 `{"status":401,"message":"API request is not authenticated."}`.
- **`RestException` schema:** `message` required; optional `status` (swagger declares string, observed live numeric bodies are accepted by the parser), `code`, `developerMessage`, `extraInfo`, plus extension fields.
- **Paging:** list endpoints accept `offset`/`limit` and return `{ "results": [...], "paging": { "nextPage": "...", "previousPage": "..." } }`; query filters/expands use dotted field names and `expand=user`.
- **Wrapped resource families:** courses (v1/v3, list/get), users (list/get), terms (list/get), course users/memberships (list/get, `expand=user`, role filters), gradebook columns (list/get), attempts (list/get), column grades (list/get), gradebook user grades (list/get). The swagger contract defines other paths; only the wrapped/emulated subset is implemented.

### 4.2 Client behavior (observed contract + inferred client logic)

`BlackboardRestClient` options: `baseUrl`, required `key`/`secret`, `fetch`, `timeoutMs`, `userAgent`, `tokenSkewSeconds` (default 60), injectable `now`, `tokenPath`.

- Token retrieval with Basic UTF-8 auth, `grant_type=client_credentials` query parameter, form URL-encoded content type; non-2xx becomes `BlackboardApiError`.
- Token cached with expiry `now + max(0, expires_in - skew) * 1000`; concurrent callers share one in-flight token request (single-flight); exposes `getAccessToken({ forceRefresh })`, `refreshAccessToken()`, `invalidateToken()`.
- Authenticated REST requests receiving 401 trigger at most one forced token refresh and one retry; a second 401 surfaces as `BlackboardApiError`.
- Errors parse JSON or fall back to raw text; `BlackboardApiError` exposes `body`, `rawText`/`bodySnippet`, `apiMessage`, `apiStatus`, `code`, `developerMessage`, `extraInfo`, and `rest`.
- Paging helper `collectPagedResults` follows `paging.nextPage` with loop protection; convenience `listAll*` wrappers page through results.
- `request<T>` supports query normalization, JSON/string/URLSearchParams bodies, optional bearer auth, and per-request retry control.
- Typed wrappers cover courses (v1/v3), users, terms, course memberships, gradebook columns, attempts, column grades, and user grades.

### 4.3 Evidence boundary for REST

- **Observed:** token endpoint mechanics, missing-Authorization 400 body, unauthenticated API 401 body, `RestException` shape, paging query/response shape, and wrapped resource model shapes (from swagger).
- **Inferred:** token expiry/skew caching, single-flight refresh, 401 refresh-and-retry, synthetic error messages for invalid emulator credentials/grants, default paging behavior, and typed wrapper ergonomics.
- **Synthetic:** accepted emulator credentials (`demo-key`/`demo-secret`), bearer token values, user/course/term/gradebook data, pagination fixtures, and explanatory token error `extraInfo` text.

## 5. Authenticated student web layer

The authenticated student UI is a separate web layer (`student-client.ts` + `pages/portal.ts`, `pages/course.ts`, `pages/tools.ts`, `pages/dwr.ts`, `pages/controls.ts`), not conflated with Learn REST. All reading is GET except fetch-only module refresh POSTs, DWR plaincall POSTs, and catalog search.

### 5.1 Portal shell, tabs, modules and lazy refresh

Observed read-only authenticated behavior:

- Successful login defaults to `GET /webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1`.
- Top tabs live in `#appTabList`: institution `IU` (`_1_1`) and `Courses` (`_2_1`). The live Courses tab cell id is `Courses.label` (label `Courses`); unknown tab groups fall back to institution home.
- The portal shell has hidden accessibility `h1` headings and visible module `h2` titles; visible page-heading extraction prefers `#pageTitleHeader/#pageTitleText`, falls back only to visible `h1`, and otherwise returns `null`.
- Modules are `div.portlet#module:_<id>` with `.moduleTitle` and optional `<!-- extid:... -->` comments. Observed IU modules: `_45_1` Tools (`portal/tools/my_institution`), `_59_1` Alerts (`platform/nautilus-alerts`), `_56_1` What's New (`platform/nautilus-whats-new`), `_1_1` My Announcements (`platform/my-announcements`), `_6_1` My Tasks (`platform/my-tasks`), `_3_1` My Courses (`learning/advancedcourses`), and `_71_1` Reports (`bbgs/settingsRptFrmwrk.module.reportlist.title`). Observed Courses tab modules: `_54_1` Course Search (`portal/coursesearch`), `_3_1` My Courses, `_22_1` Course List (`learning/coursetab-courses`), and `_23_1` Course Catalog (`learning/course-catalog`).
- The IU Tools module exposes 11 observed links: Announcements, Calendar, Tasks, My Grades, Send Email, User Directory, Address Book, Personal Information, Goal Performance, Goals, and Application Authorization (observed HTTP 404). Module shells also contain empty-text detach/edit anchors such as `a.moduleDetachLink`; these are not returned as visible module links.
- The Courses tab Course Search module form posts to `/webapps/blackboard/execute/viewCatalog` with hidden `type=Course`, `command=NewSearch`, and `searchText` (id `orgSearchText`). The `_3_1`, `_22_1`, and `_23_1` modules render lazy placeholders/detach anchors; no visible `Browse Course Catalog` link is present in the live shell.
- Lazy modules are populated with `POST /webapps/portal/execute/tabs/tabAction` form body `action=refreshAjaxModule&modId=_22_1&tabId=_2_1&tab_tab_group_id=_2_1`, returning `application/xml;charset=UTF-8` with HTML inside `<contents><![CDATA[...]]></contents>`.
- Live course-list fragments wrap sections in `div#_22_1termCourses_noterm` with `<h3>Courses where you are: Student</h3>` and `ul.portletList-img.courseListing`. Course anchors use `/webapps/blackboard/execute/launcher?type=Course&id=<courseId>&url=` (empty `url` parameter); `.courseInformation .courseRole` carries the instructor label (for example `Instructor:`) and `.name` the instructor value with a trailing `;` stripped during parsing. A hidden `.noItems` notice (`All of your courses are hidden.`) appears even when courses are rendered and must not mark the fragment empty.
- The live portal response title uses `Welcome, <user> – Blackboard Learn`; the synthetic fixture uses a fake demo user.

`parsePortalPage(html, url?)` returns tabs/active tab/heading/modules/extIds/links/courses/announcements. `unwrapPortalModuleResponse` and `parsePortalModuleFragment` unwrap and parse refresh XML. `BlackboardStudentClient.fetchPortal`, `refreshPortalModule`, and `fetchCourseList` wrap these.

### 5.2 Course launcher, home, menu, content

- Launcher `GET /webapps/blackboard/execute/launcher?type=Course&id=<courseId>&url=` (empty `url` parameter, matching live course-list links) redirects to `/webapps/blackboard/execute/modulepage/view?course_id=<id>&cmp_tab_id=<...>&mode=view`, title `Home Page – <course name>`.
- Observed course menu routes: Home Page (`/webapps/blackboard/content/launchLink.jsp?course_id=...&toc_id=...&mode=view`), Announcements (`tool_id=_136_1`), Staff Contacts (`tool_id=_153_1`), Discussions (`tool_id=_144_1`), Assignments/Content (`/webapps/blackboard/content/listContent.jsp?course_id=...&content_id=...&mode=...`), Tools (`tool_id=_9_1`), Help (`tool_id=_160_1`), My Grades (`tool_id=_158_1`). A course exposing groups had a My Groups link to `/webapps/blackboard/execute/modulepage/viewGroup?course_id=...&group_id=...`.
- Content list markup: `ul#content_listContainer.contentList`, `li#contentListItem:_<id>`, `div.item` with `ID`, `img.item_icon` with alt kind, `h3` title anchor, `div.details`. Assignment links use `/webapps/assignment/uploadAssignment?content_id=...&course_id=...&group_id=...&mode=view`; files use `/bbcswebdav/pid-...-dt-content-rid-.../xid-...` or `/webapps/blackboard/execute/content/file?cmd=view...`; folders link back to `listContent.jsp?content_id=...`.
- Content pages include `form#contentForm` posting to `listContent.jsp?content_id=...&course_id=...` with hidden `rstatus`, `reviewed_content_id`, `action`, `isPaged`, and permission fields.

`parseCourseHomePage`, `parseCourseMenu`, and `parseContentListPage` expose menu item kinds/ids, groups, content items, attachments, breadcrumbs, and form descriptors.

### 5.3 Announcements, staff contacts, discussions

- Announcements page has `form#announcementForm` posting to `/webapps/blackboard/execute/announcement` with hidden `method`, `viewChoice`, `editMode`, `tabAction`, `announcementId`, `course_id`, `context`, `internalHandle`, `searchSelect`; filter anchors invoke `Announcement.searchAnnouncements('1'|'2'|'3')` and are context-dependent: live course pages expose `2` `Course (active tab)` and `1` `Institution`, while institution/global pages expose `3` `View All (active tab)`, `2` `Courses & Organizations`, and `1` `Institution`; list `ul#announcementList.announcementList` with `li#_<id>`, `h3.item`, `div.details` (may contain nested `<html><body>` fragments), attachment links `/bbcswebdav/pid-...-dt-announcement-rid-...`, and `div.announcementInfo`.
- Staff Contacts page has `#removeContactForm` (`/webapps/blackboard/execute/staffinfo/manageContacts`), `#removeFolderForm` / `name=manageStaffInfoForm` (`/webapps/blackboard/execute/staffinfo/manageStaffInfo`), and `ul#content_listContainer.contentList.staffInfoList` with `li#contentListItem:_<id>` and `strong`-labelled `div.details` fields plus anchors. Some courses had no contacts.
- Discussions page has `form#searchForm` and `form#conferenceFormId[name=conferenceForm]`; search fields `searchKey`, `filterSearch`, date-range checkboxes/inputs, hidden `forum_id`, `conf_id`, `nav`, `tab_id`, `course_id`; `.noItems` empty state. Captured courses had no forums.

`parseAnnouncementsPage`, `parseStaffContactsPage`, and `parseDiscussionsPage` produce typed items, filters, labelled fields, forms, and empty flags.

### 5.4 Assignments and submission history

- Active assignment view has `form#uploadAssignmentFormId[name=uploadAssignmentForm]` posting multipart to `/webapps/assignment/uploadAssignment?action=...`; hidden fields include `blackboard.platform.security.NonceUtil.nonce.ajax` (id `ajaxNonceId`), `isAjaxSubmit`, `course_id`, `content_id`, `attempt_id`, `mode`, `remove_file_id`, `dispatch`, `recallUrl`, `lu_link_id`, `studentSubmission.text_f/w`, `studentSubmission.type`, `student_commentstext_f/w`, `student_commentstype`; textarea `studentSubmission.text`, file input `newFile_chooseLocalFile`, textarea `student_commentstext`; buttons `bottom_Cancel`/`bottom_Save Draft` (type button) and `bottom_Submit` (submit).
- Submission history page uses ids `inlineGrader`, `previewer`, `contentDetails`, `assignmentInfo`, `aggregateGradeForm`, `aggregateGrade`, `currentAttempt`, `currentAttempt_grade`, `currentAttempt_pointsPossible`, `currentAttempt_content`, `currentAttempt_submission`, `currentAttempt_submissionList`, `currentAttempt_attemptFile_*`; downloads use `/webapps/assignment/download?course_id=...&attempt_id=...&file_id=...&fileName=...`; My Grades history links use `/webapps/assignment/uploadAssignment?action=showHistory&course_id=...&outcome_definition_id=...&outcome_id=...`.

`parseAssignmentPage` parses both view/history modes, form descriptors, attempts, downloads, grade/points, and feedback. The client never submits uploads; `fetchAssignment` and `fetchAssignmentHistory` are read-only.

### 5.5 My Grades, course tools, groups

- My Grades (`/webapps/bb-mygrades-BBLEARN/myGrades?course_id=...&stream_name=mygrades&is_stream=false`) has no main form; `select#sortby`, filter anchors calling `mygrades.filter(...)`, `.gradeTableNew`, `.grades_header`, `#grades_wrapper`; rows `.sortable_item_row.upcoming_item_row` or `.submitted_item_row` with cells `.gradable` (title anchor, `.itemCat`, `.eval-links`), `.activity` (`.lastActivityDate`, `.activityType`), `.grade` (`.grade`, `.pointsPossible`), `.gradeStatus` (image alt/tooltip). Receipt links go to `/webapps/gradebook/do/instructor/viewAttemptReceipts?course_id=...&user_id=...&is_stream=...`.
- Course Tools is reached via the observed course menu launch redirect `GET /webapps/blackboard/content/launchLink.jsp?course_id=...&tool_id=_9_1&tool_type=TOOL&mode=view`, which redirects to `/webapps/blackboard/execute/course/tools/settings?dispatch=viewShowHideTool&course_id=...&family=course_tools_area`. Direct `/course/tools/settings?dispatch=view` was observed to return an HTTP 200 Error page. The page has `form#toggleForm` posting to `/webapps/blackboard/execute/course/tools/settings` with hidden keys `blackboard.platform.security.NonceUtil.nonce`, `dispatch=showHideTool`, `course_id`, `application=""`, and `visible=""`; it exposes 19 observed tools: Achievements, Announcements, Blackboard Collaborate, Blogs, Calendar, Contacts, Course Messages, Discussion Board, Glossary, Goal Performance, Groups, Journals, McGraw-Hill Higher Education, My Activity and Grade Projection, My Grades, Roster, Send Email, Tasks, and Wikis.
- Group site (`/webapps/blackboard/execute/modulepage/viewGroup?course_id=...&group_id=...`) renders group modules Group Properties, Group Tools (File Exchange, Group Blog, Group Discussion Board, Group Journal, Group Tasks, Group Wiki, Send Email), and Group Assignments.

`parseMyGradesPage`, `parseCourseToolsPage`, and `parseGroupPage` expose rows, filters, receipt links, tool links, module titles/text, and group assignment links.

### 5.6 Global student tools

Observed IU/global read-only routes include:

- `Announcements`: `/webapps/blackboard/execute/announcement?method=...&context=...`
- `Calendar`: `/webapps/blackboard/execute/viewCalendar?...`
- `Tasks`: `/webapps/blackboard/execute/taskEditList?...`
- `My Grades`: `/webapps/gradebook/do/student/viewCourses?...` → course `viewGrades?course_id=...`
- `Send Email`: `/webapps/blackboard/execute/myEmailTool?...` (read-only form parse; no sending)
- `User Directory`: `/webapps/blackboard/execute/userManager?...`
- `Address Book`: `/webapps/blackboard/execute/addressBook/manage?...`
- `Personal Information`: `/webapps/blackboard/execute/personalInfo?...` (profile/password/settings/privacy surface)
- `Notification Settings`: `/webapps/blackboard/execute/nautilus/notificationSettingsCaret?action=display` renders hub heading `Edit Notification Settings` with `Edit General Settings`, per-course links, and an uppercase bulk link `Courses I am taking` carrying `contextType=COURSE&enrollmentType=students`.
- `Goal Performance`: `/webapps/bbgs-goal-performance-BBLEARN/app/progress/program/?...` (live heading `Goal Performance: <display name>`, `View Scale` empty-href link and `OK` portal link) and course progress route `/app/progress/course/students/me?course_id=...`
- `Goals`: `/webapps/goal/execute/documentSubDocManagement?...` (live page has 6 forms and `No Goals found`)
- `Application Authorization`: `/webapps/api-gateway/launch-auth-management?...` returned **HTTP 404**

Observed live contract details for the global tools:

- **Calendar:** `form#calendarsForm` with `Select Allcalendar sources` / `Unselect Allcalendar sources` links and `Day`/`Week`/`Month` links; no tables in the captured account.
- **Tasks:** `form#searchForm` and `form[name=tasksForm]`; filter options `all`/`personal`; live empty state `No items found.`.
- **My Grades (global):** title `My Blackboard Content – Blackboard Learn`, visible heading `null`, no tables/forms/links in the captured account.
- **Send Email:** title/heading `Send Email`, no tables/forms; live account had 7 course email links of the form `/webapps/blackboard/execute/courseMain?...&sc=...caret.jsp` (the emulator provides 3 links for its 3 synthetic demo courses).
- **User Directory:** heading `Users`, `form#searchForm[name=userManagerForm]` posting to `/webapps/blackboard/execute/userManager`, select `userInfoSearchKeyString` options `UserName`/`GivenName`/`FamilyName`/`Email`, and `Edit My Privacy Options` link.
- **Address Book:** heading/title `Address Book`, two forms with name `ManageAddressBookForm` (`searchForm` and `manageForm`), no tables, live empty state `No entries found.`.
- **Personal Information:** heading `Personal Information`, no forms/tables; 5 links `Edit Personal Information`, `Change Password`, `Personalize My Settings`, `Change Personal Settings`, and `Set Privacy Options`.
- **Notification general settings:** heading `General Settings`, `form#settingsForm[name=configureUserGeneralSettingsForm]` posting to `configureUserGeneralSettings?action=save` with 9 controls: nonce, `courseSendDueDateReminders` (two radio controls), `courseReminderPeriod` (value 7), `orgSendDueDateReminders` (two radio controls), `orgReminderPeriod` (value 7), `bottom_Cancel`, `bottom_Submit`.
- **Notification per-course settings:** heading includes the course name, `form#settingsForm[name=settingsForm]`, and `table#setting_table.notificationMatrix`; the observed matrix has 28 rows (including `Announcement Available` and `event.SC_GRA_UPDATED`), columns with `NF`/`DA`/`MO` checkbox names and hidden `..._ORIGINAL` / `TEMP::...` controls, and `notApplicable` cells (for example `Assignment Available` mobile). Select-all controls are `NFSelectAll`, `DABox`, and `MOBox`.
- **Notification bulk settings:** uppercase `contextType=COURSE` is required; for example `configureUserNotificationSettings?action=display&contextType=COURSE&enrollmentType=students` renders heading `Change Settings` and a 28-row matrix. Lowercase `contextType=course` or `contextType=institution` returns an HTTP 200 Error receipt whose extracted text starts `No enum constant blackboard.platform.nautilus.internal.NotificationMethodSetting.ContextType.<value>` and appends `For reference, the Error ID is <uuid>.` (no separating space in extracted text).

`parseStudentToolPage(html, url, kind)` returns heading(s), forms, links, content links, data tables, text, empty state/noItems message, notification matrix, error message, and detected course links. All tool forms are parsed as descriptors only; write POSTs are never implemented.

### 5.7 DWR plaincall protocol

Observed authenticated endpoint:

- `POST /webapps/portal/dwr_open/call/plaincall/<Service>.<method>.dwr`
- `Content-Type: text/plain`, `Accept: text/javascript, */*`
- Body is newline-separated:

```text
callCount=1
c0-scriptName=NautilusViewService
c0-methodName=getUnreadCountViewInfo
c0-id=0
c0-param0=string:<courseId?>
batchId=1
page=/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1
httpSessionId=<portal-scoped JSESSIONID>
scriptSessionId=<prefix+random>
```

- Requires the `/webapps/portal` path-scoped `JSESSIONID`, not merely a login-path cookie.
- Responses begin with `throw 'allowScriptTagRemoting is false.';` plus `//#DWR-INSERT` / `//#DWR-REPLY`, variable assignments such as `var s0={}; s1...`, and final `dwr.engine._remoteHandleCallback('batch','call',{...})` or `dwr.engine._remoteHandleException('batch','call',{javaClassName:"...",message:"..."})`.
- Observed `NautilusViewService.getUnreadCountViewInfo` with one course id returned `blogUnreadInfo`, `discussionBoardUnreadInfo`, `journalUnreadInfo`, and `resources`; a zero-argument call returned a DWR exception `java.lang.Throwable` / message `Error`.
- Observed `NautilusViewService.getEwsViewInfo` with one course id returned null `actionsList`, `courseIdToCourseNameMap`, `courseIdToEwsDisplayMap`, `courseIdsList`, `courseLinks`, and `ewsIdToEwsDisplayMap`; zero or more than one argument returned `java.lang.Throwable` / `Error`.
- Observed `NautilusViewService.getViewInfo` with one string course id returned a DWR exception `java.lang.Throwable` / `Error`; the emulator mirrors this exception behavior. The earlier success-shaped synthetic emulator behavior was superseded by live re-probes. The parser/client handle both callback and exception shapes generically.

`pages/dwr.ts` implements request-body building and a safe recursive-descent parser for the DWR data subset; it never evaluates JavaScript. `BlackboardStudentClient.dwrCall` selects the portal-scoped cookie automatically, and provides one-course-id wrappers `fetchUnreadCounts(courseId)`, `fetchViewInfo(courseId)`, and `fetchEwsViewInfo(courseId)`.

### 5.8 Authenticated client API (`BlackboardStudentClient`)

Extends `BlackboardClient`. Every method returns raw `BlackboardRawPage` fields plus the parsed structure.

| Method | Behavior |
| --- | --- |
| `getPortalSessionId()` | Selects longest-path `JSESSIONID` matching `/webapps/portal` (with conservative fallback). |
| `fetchPortal(tabGroupId = '_1_1')` | GET portal tab; returns `portal` (`PortalPageInfo`). |
| `refreshPortalModule({ modId, tabId?, tabGroupId? })` | POST `refreshAjaxModule`; unwraps CDATA/XML; returns `fragmentHtml`, `fragment`, `courses`. |
| `fetchCourseList()` | Refreshes Courses tab module `_22_1` and returns course listings. |
| `fetchCourseHome(courseId)` | Follows launcher redirect; returns parsed `course` home/menu/groups. |
| `fetchContentList(courseId, contentId?)` | Root or folder content list; returns `content`. |
| `fetchAnnouncements(courseId, viewChoice?)` / `fetchGlobalAnnouncements(viewChoice?)` | Course or institution announcements; returns `announcements`. |
| `fetchStaffContacts(courseId)` | Staff contacts; returns `contacts`. |
| `fetchDiscussions(courseId)` | Discussion board listing; returns `discussions`. |
| `fetchAssignment(courseId, contentId, groupId?)` | Read-only assignment view/form descriptor/history link. |
| `fetchAssignmentHistory(courseId, outcomeDefinitionId, outcomeId?)` | Attempts, grades, feedback and download links. |
| `fetchMyGrades(courseId)` | Grade rows, filters, sort options and receipt links. |
| `fetchCourseTools(courseId)` | Course tool list and toggle form descriptor. |
| `fetchGroup(courseId, groupId?)` | Group modules/tools/assignments. |
| `fetchTool(pathOrUrl, kind = 'generic')` | Generic global student tool parser; `StudentToolKind` identifies notification/calendar/tasks/directory/etc. |
| `fetchNotificationSettings()`, `fetchNotificationGeneralSettings()`, `fetchNotificationCourseSettings(courseId)`, `fetchNotificationBulkSettings()` | Notification hub/general/per-course/bulk matrix pages. |
| `searchCatalog(searchText, type = 'Course')` | POST observed catalog NewSearch form read-only; parses catalog results. |
| `browseCatalog(searchText, type = 'Course', searchField = 'CourseName', searchOperator = 'Contains')` | GET observed `#searchForm[name=myForm]` SavedSearch contract read-only; parses catalog results. |
| `dwrCall(service, method, params?, options?)` | Portal-session DWR plaincall; returns raw response + parsed callback/exception. |
| `fetchUnreadCounts(courseId)`, `fetchViewInfo(courseId)`, `fetchEwsViewInfo(courseId)` | Convenience one-course-id DWR wrappers. |

## 6. Synthetic emulator

`BlackboardEmulator` (`packages/blackboard/src/emulator/`) reproduces the observed public, REST and authenticated student contracts with in-memory synthetic state. All names/emails/courses/IDs are fake (`*.example.invalid`, demo IDs).

- **Defaults:** web login `student.demo` / `demo-pass-1234`; REST credentials `demo-key` / `demo-secret`; token TTL 3600s; default page limit 20; configurable `apiKey`, `apiSecret`, `tokenTtlSeconds`, `pageLimit`, `maintenanceNotice`.
- **Public routes:** landing/login/guest with fresh nonces and maintenance notice; failed login returns HTTP 200 with `#loginErrorMessage`; successful login redirects to local `new_loc` or portal `/webapps/portal/execute/tabs/tabAction?tab_tab_group_id=_1_1`, setting a path-scoped portal `JSESSIONID` cookie (`Path=/webapps/portal`); unauthenticated catalog redirects to guest login; inferred logout clears root and portal cookies and deletes the session.
- **Authenticated student routes:** portal tabs and `refreshAjaxModule` XML; course launcher redirect; course home/menu; content lists; announcements; staff contacts; discussions; assignment view/history (read-only); My Grades; course tools via `launchLink.jsp?tool_id=_9_1` redirect; group page; global tool pages; catalog POST NewSearch and GET SavedSearch; DWR plaincall endpoint. `launchLink.jsp` resolves observed course tool links. Forms are rendered with observed ids/names/hidden fields (including the 19 live course tools, live toggle fields, 9-control general notification form, 28-row notification matrices, live catalog form/table, announcement filter variants, and notification error receipt), but POSTs to upload/save/delete/email/settings endpoints return HTTP 405 read-only errors. Application Authorization returns observed 404.
- **REST routes:** observed missing-Authorization 400 body and 401 body; bearer enforcement; wrapped course/user/term/membership/gradebook/attempt/grade endpoints with filters, `expand`, pagination `offset`/`limit` and `nextPage`; synthetic token issuance/expiry/revocation.
- **Synthetic student data:** 3 enrolled demo courses for `student.demo`, nested content folder/file/link/assignment items, announcements (course + institution), one staff contact, one optional discussion forum in a second course, assignment form/history with a graded synthetic attempt and download, grade rows with upcoming/submitted states, course tools, one synthetic group with group tools/assignment, notification matrices and global tool tables.
- **Lifecycle:** `start({ port: 0 })` returns `url`, `port`, `hostname`, `store`, `server`, `close`; `close()` stops the loopback server; `handle(request)` is exposed for direct testing.
- **Limitations:** no live HTTP client calls, no persistent storage, no real credentials, no raw captures, and no write/mutation flows. Some global tool page layouts and group/menu presence are synthetic reconstructions of observed structure.

## 7. Observed vs inferred vs synthetic vs unknown

| Area | Status |
| --- | --- |
| Landing page, login form action/fields/nonce, fresh nonce, links/headings, maintenance notice | Observed (REA `/`, `/webapps/login/`) |
| Cookies `s_session_id`/`JSESSIONID`, product/appserver headers | Observed (REA root) |
| Failed login HTTP 200 + `#loginErrorMessage` text + fresh nonce | Observed; client does not retry |
| Unauthenticated catalog redirect + guest-login maintenance/no session | Observed (REA + live redirect) |
| Login success redirect to portal `_1_1`, authenticated portal tabs/modules (including `Courses.label`, IU/Courses module lists/extIds, hidden headings), course list launcher/`url=` fragments | Observed (read-only authenticated session); emulator/synthetic tests |
| Course home/menu, content list/folders/files/assignments, announcements, staff contacts, discussions, assignment view/history, My Grades, course tools, group page | Observed structures from read-only authenticated session; synthetic emulator markup/data |
| Global tools, notification hub/general/per-course/bulk matrices, catalog GET/POST forms and `listContainer_datatable` results table | Observed routes/markup/structure from read-only authenticated session; sparse live body text/details synthesized where needed |
| DWR endpoint/body/response shape, unread/EWS callbacks, `getViewInfo` exception, argument-count exceptions, portal-scoped cookie requirement | Observed (read-only authenticated re-probes); emulator mirrors exceptions |
| Logout server response details, sparse body text/details of some tool pages and course content | Inferred/synthetic |
| Token endpoint mechanics, missing-Authorization 400, REST 401, RestException, paging/swagger schema | Observed from local swagger capture + unauthenticated live protocol observations |
| Token caching/skew/single-flight/401 retry, synthetic error variants, wrapper convenience behavior | Inferred + synthetic tests |
| Authenticated live REST data with real API credentials | Unavailable / synthetic emulator only |

## 8. Security and data hygiene notes

- No real cookies, nonces, usernames, passwords, API keys, course enrollments, contact emails, or PII are committed. The emulator's users/emails/courses/IDs are fake (`*.example.invalid`).
- The read-only authenticated session used credentials loaded at runtime from an untracked local `.env`; secrets are never printed, logged, or committed. Raw authenticated captures and temporary probe scripts were removed. One contact email surfaced transiently during probing is not reproduced in repo data/docs.
- No submit, save, delete, upload, email, or live data mutation was performed. Authenticated probing used GET navigation, fetch-only module refreshes/search, and DWR plaincalls only.
- Tests perform zero live network calls: clients accept injected `fetch` or target loopback emulators; fixtures are synthetic HTML/JSON.
- The public client deliberately does not retry failed logins, and only one early live failed login attempt was ever made. No credential stuffing or brute-force logic exists.
- HTML parsing excludes script/style text by default, ignores `<noscript>` error text heuristically where needed, and never executes scripts from target pages. DWR responses are parsed by a small data-subset reader, not `eval`.
- The emulator restricts `new_loc` redirects to local paths to avoid open-redirect behavior and binds loopback only. Student write endpoints return read-only errors.
- The REST client sanitizes query parameters and encodes path segments; tokens are held in memory only and never logged.

## 9. Verification

- `packages/blackboard/test/html.test.ts` — HTML entity parsing, tolerant tree, `noscript` ancestry, malformed-attribute quote regression.
- `packages/blackboard/test/pages.test.ts` — landing/login/error/new_loc parsing, login body building, catalog/guest parsing, live-like catalog form/table/heading, visible-heading extraction.
- `packages/blackboard/test/public-client.test.ts` — landing, fresh nonce, failed login, successful synthetic login to portal, `new_loc`, guest maintenance, authenticated fetch guard, logout.
- `packages/blackboard/test/rest-client.test.ts` — Basic token flow, caching/skew/401 retry, observed 400/401 bodies, RestException parsing, paging, typed wrappers.
- `packages/blackboard/test/student-parsers.test.ts` — IU/Courses portal tabs/modules/extIds/links, refresh XML, DWR request body and callback/exception parsing.
- `packages/blackboard/test/student-client.test.ts` — authenticated portal/module refresh, POST NewSearch and GET SavedSearch catalog search, course home/menu/content/announcements/contacts/discussions/assignments/grades/tools/group pages, global tools/notification hub/general/course/bulk matrices and invalid bulk error, DWR calls/argument errors, portal cookie scoping, and read-only rejection of upload/email POSTs.
- `packages/blackboard/test/emulator.test.ts` — public emulator routes (including portal login redirect and portal cookie), nonce/credentials/session lifecycle, live-like catalog form/table, OAuth/REST emulator, lifecycle.
- Fixtures under `packages/blackboard/test/fixtures/` are synthetic (HTML, XML, DWR text, JSON).
