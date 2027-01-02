# Legal obligations for a Vietnamese campus platform

Read on 2027-01-02. This is research for system design, **not legal advice**. Resolves [issue #28](https://github.com/the-aris-club/hcmiu-stacks/issues/28).

**Labels.** *Confirmed*: read in the cited text. *Inferred*: our reading of how that text applies to a campus platform. *Unknown*: the sources read do not settle it. A confirmed rule can still have an unknown application to a public university; those cases are listed under [What counsel must confirm](#what-counsel-must-confirm).

## Answer

All five instruments named in the ticket exist, are in force, and were read in the Official Gazette. Two lead to decisions that must be made before the architecture is fixed: the **system security level** and **where data is hosted**.

1. **Design for security level 3; level 2 is the floor.** A system that handles personal data is at least level 2. Online services in a conditional business line, or with 10,000 or more sensitive-data subjects, are level 3, and higher education is on the conditional list. The level must be approved and the full security plan implemented **before go-live**. (Inferred from confirmed criteria.)
2. **Assume the privacy regime applies in full.** That means a recorded legal basis per purpose, working rights requests, an impact assessment filed within 60 days of first processing, a 72-hour breach notice, and a qualified data protection officer. Do not rely on the "competent state agency" exemption until counsel confirms it. (Inferred.)
3. **Host in Vietnam by default.** Storing data abroad, or using a foreign platform to process data collected in Vietnam, is a cross-border transfer with its own dossier. (Rule confirmed; the hosting choice is our recommendation.)
4. **Treat tuition as invoiceable when money is collected.** Public service units that sell services are "sellers", and prepaid services are invoiced at collection. The decree does not mention tuition, so the tax office must confirm. Integrate a licensed e-invoice provider; do not build an invoice issuer. (Inferred.)
5. **Deletion cannot be one global switch.** Some academic records are permanent by regulation, while personal data must be deleted once its purpose ends. Retention must be set per record type. (Confirmed rules, inferred design.)

## Instruments and dates

| Instrument | Status on 2027-01-02 | Text read |
| --- | --- | --- |
| Law 91/2025/QH15, personal data protection | In force since 2026-01-01 | [Gazette][l91] |
| Decree 356/2025/ND-CP, details Law 91 | In force since 2026-01-01; repeals Decree 13/2023 | [Gazette][d356] |
| Law 116/2025/QH15, cybersecurity | In force since 2026-07-01; repeals Laws 86/2015 and 24/2018 | [Gazette][l116] |
| Decree 331/2026/ND-CP, security levels | In force since 2026-08-19 | [Gazette][d331] |
| Decree 333/2026/ND-CP, other details of Law 116 | In force since 2026-08-19 | [Gazette][d333] |
| Decree 330/2026/ND-CP, administrative fines | Issued 2026-08-19 | [Gazette][d330] |
| Decree 254/2026/ND-CP, e-invoices and e-documents | In force since 2026-07-01; repeals Decrees 123/2020 and 70/2025 | [Gazette][d254] |
| Circular 91/2026/TT-BTC, e-invoice details | In force since 2026-07-01; replaces Circular 32/2025 | [Gazette][tt91] |
| Circular 08/2025/TT-BGDDT, education record retention | In force since 2025-07-01; replaces Circular 27/2016 | [Legal portal][tt08] |
| TCVN 14423:2026, baseline requirements per level | Replaces TCVN 14423:2025 and TCVN 11930:2017 | [Copy on a local-government site][tcvn] |

Dates that matter to the plan (confirmed):

- **2027-01-01**: leftover paper tax and fee receipts can no longer be used ([Decree 254][d254], Art. 44).
- **2027-07-01**: systems already classified before Law 116 must meet the new requirements ([Law 116][l116], Art. 45).
- Systems under construction before 2026-07-01 have their own transition: level approval within 6 months, full compliance within 12 ([Decree 331][d331], Art. 39). A platform started later gets no such grace (inferred).

## Design obligations

"Basis" gives the rule (confirmed unless marked). "Build" is our inferred design response.

### Personal data

| # | Basis | Build |
| --- | --- | --- |
| P1 | Processing is limited to a stated purpose ([Law 91][l91], Art. 3) and needs consent or a no-consent case such as performing the person's agreement with the organisation, or state management prescribed by law (Art. 9, 19) | A register of processing purposes. Each purpose names its data, legal basis, recipients and retention |
| P2 | Consent is voluntary, informed and per purpose; silence is not consent (Art. 9). Records must show who, when and what; no default-on settings ([Decree 356][d356], Art. 6) | A versioned consent ledger with withdrawal. Do not ask for consent where the basis is the study relationship |
| P3 | No-consent processing needs written procedures, risk assessment, periodic checks and a complaint channel ([Law 91][l91], Art. 19(2)) | Audit exports and a complaint inbox |
| P4 | Reply to a rights request within 2 working days. Then view, correct or provide within 10 days; withdraw, restrict or object within 15; delete within 20. Longer limits apply where a processor is involved, with one extension; the withdrawal rule excepts Art. 19 processing ([Decree 356][d356], Art. 5) | A request workflow with deadlines, identity check, export, restriction flag and refusal reason |
| P5 | Delete when the purpose or retention period ends; deletion must be irrecoverable; refusal is possible in Art. 19 cases ([Law 91][l91], Art. 14) | Per-record retention policy, legal hold, and a deletion path that covers backups, search indexes and files |
| P6 | Sensitive data includes health, ethnicity, religion, biometrics, location, ID-card images, bank data, e-ID credentials, and behaviour tracking on online services ([Decree 356][d356], Art. 4). It needs restricted access and defined procedures | Field-level sensitivity tags, separate permissions, access logging. Treat learning analytics and activity logs as sensitive until counsel says otherwise |
| P7 | Personal data in the cloud must be encrypted at rest and in transit with strict access control ([Decree 356][d356], Art. 12) | Encrypt databases, object storage, backups and all links; managed keys |
| P8 | Publishing needs consent, law, or another listed basis, and must match the purpose ([Law 91][l91], Art. 15-16) | No public student lists. Marks, exam rooms and class lists are visible only after sign-in and by role |
| P9 | Sharing between units inside one organisation is allowed within the set purpose ([Law 91][l91], Art. 17) but needs a control process ([Decree 356][d356], Art. 7) | Role and relationship checks. An Academic adviser sees only assigned Students |
| P10 | A processor may receive data only after a contract ([Law 91][l91], Art. 37); contents of transfer agreements are prescribed ([Decree 356][d356], Art. 7) | A register of recipients; an integration cannot be enabled without a recorded agreement |
| P11 | Impact dossier within 60 days of first processing ([Law 91][l91], Art. 21), including a data-flow diagram, system design and retention policy ([Decree 356][d356], Art. 19); updates every 6 months when there are listed changes (Art. 20) | Keep the data-flow diagram and data inventory in the repository, versioned with releases |
| P12 | Cross-border transfer includes storage abroad and foreign platforms; separate dossier within 60 days ([Law 91][l91], Art. 20; [Decree 356][d356], Art. 17-18) | Vietnam hosting by default. Foreign email, AI, video, plagiarism and error-tracking services are off until assessed |
| P13 | Notify the specialised agency within 72 hours of a violation that may cause harm; a processor tells the controller promptly ([Law 91][l91], Art. 23). Location or biometric breaches also require notice to the people affected ([Decree 356][d356], Art. 29) | Incident record with a detection time, affected-person query and notice template |
| P14 | Appoint a qualified data protection person or unit, or hire a service ([Law 91][l91], Art. 33); degree, 2 years of experience and training are required ([Decree 356][d356], Art. 13) | A data-protection role with read access to registers, requests and incidents. The appointment is the university's task |
| P15 | AI and automated processing: tell people, explain the principle and effect, offer an opt-out ([Decree 356][d356], Art. 10) | No fully automated decision on marks, standing or discipline; log model use |
| P16 | Children need extra consent rules ([Law 91][l91], Art. 24); recording in public activities needs notice (Art. 32) | Date-of-birth check for applicants and guests; visible recording notice |
| P17 | Online communication services may not demand ID-card images to verify an account, and must allow cookie refusal ([Law 91][l91], Art. 29). Whether a campus forum counts is unknown | Never ask for an ID image to open an account; no non-essential cookies |

### Cybersecurity and system level

Level criteria, from [Decree 331][d331], Art. 12-13 (confirmed):

| Level | Relevant triggers |
| --- | --- |
| 2 | Internal system that processes personal data; **or** an online service to people that is outside the conditional business lines; **or** another online service with fewer than 100,000 basic-data subjects or fewer than 10,000 sensitive-data subjects |
| 3 | Online service to people in a **conditional business line**; **or** a system that handles **administrative procedures**; **or** another online service with at least 100,000 basic-data subjects or at least 10,000 sensitive-data subjects |

Why plan for level 3 (inferred): higher-education activity is item 80 of the [conditional business list][inv]; "serving people" includes online education services (Art. 9); activity logs may be sensitive data; alumni and applicants raise the count; and one shared deployment for several universities could cross a threshold. Against this, one can argue that a portal limited to enrolled Students is "internal". The owner decides. The highest applicable level wins, and a system must not be split or merged artificially to change its level (Art. 7-8).

| # | Basis | Build |
| --- | --- | --- |
| S1 | Level dossier: overview, logical and physical design, network zones, level justification, security plan ([Decree 331][d331], Art. 21-22). Level 3 is appraised by the owner's cybersecurity unit and approved by the owner (Art. 18) | Deployment documentation that an institution can turn into its dossier. Keep real addresses out of this public repository |
| S2 | Pre-operation assessment and full plan in place before go-live (Art. 28, 30) | A release gate. Plan time for appraisal (up to 15 working days) and approval (up to 7) (Art. 23-24) |
| S3 | Source-code assessment of internal software, vulnerability scanning and penetration testing (Art. 27) | CI scanning, dependency inventory, external test before launch |
| S4 | Level 3-4 in a data centre or cloud needs logically separate systems, network zones and storage partitions (Art. 30(8)) | Single-tenant deployment per university first; avoid a shared database |
| S5 | Least privilege, separate admin, staff, technical and service accounts, unique users; MFA for access from the Internet and for administrators; remove or disable accounts unused for 45 days ([TCVN 14423][tcvn], 4.6 and 5.6) | SSO with MFA for everyone, separate admin identities, no default passwords, automatic suspension that can be reversed for long breaks |
| S6 | Level 3: central log collection, SIEM or equivalent, at least 3 months of log storage, 6-monthly review ([TCVN 14423][tcvn], 5.8). Level 2 minimum is 1 month (4.8) | Structured, time-synchronised, exportable audit logs. **Keep 12 months**; see below |
| S7 | Level 3: automatic backup, 3-2-1 or equivalent, encryption of important data, storage separate from production, restore tests ([TCVN 14423][tcvn], 5.11) | Backup and restore as a supported product feature |
| S8 | Level 3: secure development process, a channel for outside vulnerability reports, input and output validation, no secrets in source code ([TCVN 14423][tcvn], 5.17) | Security policy file, disclosure process, secret scanning |
| S9 | Serious incident: first notice within 24 hours and report within 72; immediately in the gravest cases ([Decree 331][d331], Art. 31). Yearly report: operator to owner by 20 December, owner to the Ministry of Public Security by 25 December (Art. 35) | One incident workflow with two clocks: this one and P13 |
| S10 | Owners connect to the national or provincial cybersecurity centre; budget-funded owners need an appraised plan for new systems ([Law 116][l116], Art. 40) and public units funded by the state budget must reserve at least 15% of digital-transformation funds for cybersecurity (Art. 38). Whether a financially autonomous university is in that group is unknown | Standard log and alert export. Budget is the university's task |

**Log retention.** Three figures exist, for different subjects (confirmed): 12 months for **enterprises** providing online services ([Decree 333][d333], Art. 16 and 20(3)); a fine for failing to keep device, IP and login time for at least 90 days ([Decree 330][d330], Art. 34); and 3 months of storage at level 3 ([TCVN 14423][tcvn], 5.8). Twelve months satisfies all three (inferred). Logs are personal data too, so delete them on schedule.

**Data localisation.** [Law 116][l116], Art. 25(3) and [Decree 333][d333], Art. 19 require **enterprises** to keep users' personal data and account data in Vietnam. The same group must verify accounts, answer police data requests within 24 hours (3 if urgent) and remove content within 24 hours (6 if urgent) ([Law 116][l116], Art. 25(2)). A public university is not obviously an enterprise; a company hosting the platform probably is (inferred). Build an authorised, logged data-disclosure and content-takedown function in either case.

### E-invoices

| # | Basis | Build |
| --- | --- | --- |
| E1 | Public service units selling goods or services are sellers ([Decree 254][d254], Art. 2) and issue an e-invoice for each sale (Art. 4). Tuition is not mentioned in the text | A payment record separate from the invoice record, linked one to many |
| E2 | For services, the invoice is due on completion, or **at collection** when money is taken before or during the service (Art. 9) | Trigger from confirmed payment, not from the fee notice; deposits handled separately |
| E3 | The university registers with the tax system before use, normally through a provider ([Circular 91][tt91], Art. 6); invoices carrying a tax-authority code are the default ([Decree 254][d254], Art. 6) | A provider adapter: submit, receive code, retry, reconcile. Do not generate invoice numbers |
| E4 | Buyer name, address and personal ID number appear if the consumer supplies them; otherwise the invoice is marked as sold to a consumer ([Decree 254][d254], Appendix) | Optional buyer fields and a payer who may not be the Student (parent or sponsor) |
| E5 | Wrong invoices are never edited. Depending on the error: notify, adjust, or replace ([Circular 91][tt91], Art. 10(1)). If a prepaid service is cancelled in whole or part, the invoice is adjusted (Art. 10(5)) | Immutable invoices with linked corrections; refunds for dropped courses create an adjustment request |
| E6 | The seller sends the invoice and explains how to look up the original file ([Decree 254][d254], Art. 12, 15-17). Outages have their own procedure (Art. 14) | Download link in the student portal; a queue that survives provider outages |
| E7 | Invoices must stay intact, searchable and printable for the accounting-law period (Art. 5) | Store the signed original and its hash; exempt it from Student deletion requests |
| E8 | If a charge is legally a state fee rather than a service price, an e-receipt applies instead (Art. 4, 22-26) | Document type is configured per charge |

One provincial tax department (Cao Bang, letter 529/CTCBA-TTHT, 2025-03-11) told schools to issue an e-invoice for each tuition collection ([legal database copy][cb]). It relied on the repealed Decree 123/2020 and does not bind Ho Chi Minh City, but the timing rule it used is the same as in E2 (source confirmed through a page summary, application inferred).

### Record retention

Minimum periods in the annex of [Circular 08/2025][tt08], undergraduate section and student-affairs section (confirmed):

| Record | Minimum |
| --- | --- |
| Cumulative transcript; graduation decision and file; admission decision and list | Permanent |
| Course mark sheet with component marks; approval file for final exam results | 10 years after graduation |
| Lecturer teaching file; class attendance book | 5 years after graduation |
| Accepted thesis | 20 years |
| Enrolment or class-assignment list | 20 years |
| Final exam scripts; academic-advising file; student-management file including conduct | End of the programme |
| Scholarship and tuition-reduction files | 5 years |

Design result (inferred): course activity, submissions, messages and analytics are not covered by name in these rows, so the university must set their periods. Whether an online final exam submission counts as an exam script is unknown.

## Consequences if missed

Fines for organisations in [Decree 330][d330] (confirmed). Cybersecurity amounts are stated for individuals and doubled for organisations.

| Failure | Fine, VND million |
| --- | --- |
| No level dossier or approval (Art. 24) | 40-60 after doubling |
| Consent faults (Art. 43) | 30-70 |
| Faults in handling rights requests (Art. 44) | 10-40 |
| Late or missing breach notice (Art. 54) | 10-80 |
| No or late impact dossier (Art. 55); processing can also be stopped | 20-30 |
| No qualified data protection person (Art. 57) | 20-30 |
| Cloud data without encryption or access control (Art. 69) | 50-70 |

[Law 91][l91], Art. 8 sets much higher ceilings: a general maximum of VND 3 billion, and up to 5% of prior-year revenue for cross-border violations.

## If the project hosts for other universities

- The list of **personal data processing services** is broad: running automated software on behalf of a controller, collecting data online through applications, and education software with monitoring functions such as attendance, recording or behaviour scoring ([Decree 356][d356], Art. 21). Businesses then need staff, dossiers and a certificate (Art. 22). It is also item 136 of the [conditional business list][inv]. (Confirmed rule; its application is unknown.)
- Publishing open-source code that a university runs itself does not make the project a controller or processor, because it receives no data (inferred). Remote support with access to production data would change that.
- **Recommendation:** ship self-hosted software first. Take legal advice before offering a hosted service.

## Adjacent law: AI in education

Outside the ticket, but it affects scope. [Decision 33/2026/QD-TTg][q33] lists high-risk AI systems from 2026-08-15. Its education section covers AI that automatically assesses learners where the result is the official basis for evaluation; AI that monitors learner behaviour, for example with biometrics; and large-scale self-study content built from uncontrolled sources. The annex was read on an [unofficial mirror][q33m] with damaged table layout, so verify it. Design response (inferred): no AI proctoring or emotion recognition, and a person decides every official mark.

## What counsel must confirm

1. **Status.** Is a public university a "competent state agency" and so exempt from impact and cross-border dossiers ([Law 91][l91], Art. 20(6), 21(6))? Which processing counts as "state management prescribed by law"?
2. **Roles.** Who is controller, controller-processor and processor among IU, VNU-HCM, vendors and any student club that helps to operate the system?
3. **Legal basis per purpose.** Does the study relationship cover teaching, marks, adviser access, analytics, alumni contact and parent access? What needs consent?
4. **Sensitive data.** Are marks, conduct points, discipline, debt status or learning logs sensitive? They are not named in the Decree 356 list.
5. **Security level.** Level 2 or 3? Does "conditional business line" cover a public university? Is the portal internal, or an administrative-procedure system? What is the boundary when LMS and portal are one product?
6. **Enterprise duties.** Do localisation, 12-month logs, phone verification and 24-hour disclosure reach a university, its hosting company, or an open-source operator?
7. **Cross-border.** Which current foreign services need a dossier, and does any exemption in [Decree 356][d356], Art. 17 apply?
8. **Tuition documents.** Invoice or receipt? VAT status? Is the trigger each instalment? How are refunds, scholarships, sponsors and dormitory or exam fees treated? Ask the managing tax office in writing.
9. **Retention against deletion.** Does Circular 08/2025 justify refusing deletion? What applies to unlisted LMS data and to digital exam scripts?
10. **Minors.** What is needed for applicants and first-year Students who are under 18?
11. **Hosting for others.** Is a data-processing certificate needed, including for a non-profit host?
12. **Standard.** Obtain the official TCVN 14423:2026 and confirm whether MFA applies to every Student account.

## Questions for the university

1. Who decides investment in the platform, and so is the system owner: IU or VNU-HCM?
2. Do Edusoftweb, Blackboard and IUPay have approved security levels? At what level, and what is the plan for 2027-07-01?
3. Is there a dedicated cybersecurity unit? If it also operates the systems, who can appraise independently?
4. Is there an appointed data protection person? Have impact and cross-border dossiers been filed?
5. How many people are in the records, including alumni, applicants, staff and parents? How many have sensitive data?
6. Where may data be hosted? Is there an approved data centre or cloud, and a connection to a cybersecurity centre?
7. Who issues tuition invoices or receipts today (IU or IUPay), through which provider, under which VAT method, and when?
8. Is there an internal retention schedule beyond Circular 08/2025, especially for submissions, recordings, forum posts and logs?
9. What agreements cover Blackboard, Microsoft Teams, Turnitin and other outside recipients?
10. Which student-data publications (class, exam, scholarship or debt lists) are required by a rule, and by which one?
11. Which requests in the student portal are formal administrative procedures?

## Limits of this research

- The Firecrawl CLI endpoint was unavailable. PDFs were read with a local Firecrawl tool, and text extraction may contain small errors. Check the gazette PDF before quoting.
- TCVN 14423:2026 was read from a copy on a commune-level government site; the national standards page could not be opened.
- Not reviewed: VAT, accounting, pricing, archives and higher-education laws, MOET rules on online teaching, the e-transactions law, and internal VNU-HCM rules.
- No HCMIU system was accessed, and no current compliance status is claimed.

[l91]: https://congbaocdn.chinhphu.vn/CongBaoCP/VanBan/2025/6/45578/57730-1-2025971-97291-2025-qh15.pdf
[d356]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/17/356signed-1768638052103952849513.pdf
[l116]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/23/116signed-1769163678477753319408.pdf
[d331]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/9/4/470334-1787890920_v1_1788486318_signed.pdf
[d333]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/9/4/470335-1787890927_v1_1788486330_signed.pdf
[d330]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/9/4/470339-1787824085_v1_1788483945_signed.pdf
[d254]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/7/16/469957-1784171406_v1_1784174327_signed.pdf
[tt91]: https://congbaocdn.chinhphu.vn/180507251028987904/2026/8/6/470171-1785986965_v1_1786011300_signed.pdf
[tt08]: https://phapluat.gov.vn/legal-documents/177565
[tcvn]: https://sontaythuong.quangngai.gov.vn/upload/2007044/20260908/TCVN%2014423%202026%20ANM%20HTTT.pdf
[inv]: https://xaydungchinhsach.chinhphu.vn/danh-muc-nganh-nghe-dau-tu-kinh-doanh-co-dieu-kien-119260910153514547.htm
[cb]: https://luatvietnam.vn/thue/cong-van-529-ctcba-ttht-ve-chinh-sach-thue-doi-voi-co-so-giao-duc-cong-lap-393882-d6.html
[q33]: https://congbao.chinhphu.vn/van-ban/quyet-dinh-so-33-2026-qd-ttg-469951.htm
[q33m]: https://lawplayer.com/vn/act/vn-congbao-469951
