# Synthetic Edusoft fixtures

All HTML files in this directory are synthetic fixtures modelled on the observed Edusoft page contracts. They contain only fake sample data (`Sample ...`, demo student values, `.example.invalid` emails) and no raw live captures, session cookies, or real student records.

Fixtures include synthetic hidden-anchor markers (using the observed hidden-container style and a safe fake hash target) so tests can verify that hidden injected SEO-spam links are filtered and never treated as page data. They are not copies of live injected links.

Evidence IDs for the observed structures live in `docs/research/edusoft.md`; raw REA captures are intentionally kept outside the repository.
