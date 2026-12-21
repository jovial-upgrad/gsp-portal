# Browser tests (Playwright)

Each suite opens the built prototype (`dist-artifact/index.html`), clicks through one area as a person would, and prints one `PASS` or `FAIL` line per check, then `N passed, M failed`.

```bash
cd designs/agency
npm run build:artifact               # the suites test the built file
node tests/e2e/consistency.cjs       # or any suite below
GSP_URL=file:///path/to/index.html node tests/e2e/work.cjs   # test another copy
```

They need Playwright with Chromium: `npm i -D playwright && npx playwright install chromium`, or a global install. They're `.cjs` because the package is an ES module.

| Suite | What it checks | Status, 5 Nov 2026 |
| --- | --- | --- |
| `consistency.cjs` | In all five roles, pop-ups have the close icon at the top right and their buttons at the bottom right, and no browser-native dropdown is visible | 55/55 |
| `work.cjs` | GSP · Admin › Work since 9 Nov: Queues and Working Days (Queues, Working Days), Task Rules, Admin's My Work | 49/49 (3 Dec: rewritten) |
| `mail-thread.cjs` | Inbox, every GSP role: the sample thread in the list, folded and expanded, search inside it, a reply joining it | 20/20 |
| `primary.cjs` | A student's primary application (6 Nov): Primary or Additional (Secondary until 3 Dec) on every row in RP Admin, GSP · Admissions, GSP · Admin and GSP · Institution (one Primary per student); Mark as Primary only for Admissions and Admin, asked first, and the list follows | 30/30 |
| `apps-port.cjs` | Nesil's applications work, ported 3 Dec: Key details' three tabs in GSP · Admissions and GSP · Finance, two (no Contract details) in RP Admin, RP Branch Manager and RP Counsellor; Acceptance ID edited in place; the chat dot (and it going once the chat opens); bulk reassign under R201 (queue members only, why, confirm, Allocated to and Logs); RP Admin's CSV column picker; Additional, never Secondary; 1440 and 390 | 68/68 |
| `seats.cjs` | RP Branch Manager and RP Counsellor: menu, who's signed in, Find courses without commission, their students only (3 for the Mumbai branch, 1 for the counsellor), Students and Applications editable, an application's Chat, Documents and Logs without commission | 24/24 (3 Dec: 7 students each since the 12 Nov enrolled samples) |
| `rpadmin-access.cjs` | RP Admin against the 6 Nov access sheet, and its backup role looking the same: menu, Find courses with commission, Students and Applications editable, an application's Chat, Documents and Logs with commission shown | 18/18 |
| `instops.cjs` | GSP · Institution Ops from the access sheet: menu (no Students, Applications, Recruitment partners, Master Partners), Course search without commission, student picker, shortlist or Apply, Institution partners view only, Universities, Courses and Announcements editable | 24/24 |
| `institution-access.cjs` | GSP · Institution against the 6 Nov access sheet: menu with Master Partners; Inbox, Students, Applications (no Documents or commission), Recruitment partners, Master Partners, Courses and Announcements view only; Course search without commission; Institution partners and Universities editable | 40/40 |
| `rpops-access.cjs` | GSP · RP Ops against the 6 Nov access sheet: menu with Institution partners, Inbox, Students and Applications view only, no commission in Course search or on applications, Recruitment partners (Commission too), Master Partners and Institution partners editable | 27/27 |
| `recruitment.cjs` | GSP · Recruitment from the access sheet: menu (no Inbox, Universities, Courses, Announcements), My work and Course search usable, Students and Applications view only with Chat usable, Recruitment partners editable with branches and team, documents and commission view only, Master Partners and Institution partners view only | 30/30 (3 Dec: no Institution partners since 18 Nov) |
| `admissions-access.cjs` | GSP · Admissions against the 6 Nov access sheet: menu (no Earnings, Profile, Master Partners, Institution partners, Announcements), E pages usable, commission gone, Recruitment partners, Universities and Courses view only | 33/33 |
| `globalops.cjs` | GSP · Global Ops, row by row from the access sheet: menu, brand, user; each E page usable, each V page and section view only, each – section gone (commission, RP documents, branches, team, MP documents and commission, IP commission, Update QS ranking) | 43/43 |
| `finance.cjs` | GSP · Finance: menu, brand and user; Inbox, My work, Students (documents view only) and Course search (no commission) usable; Applications with only Commission and Logs, commission edited and saved; Recruitment partners and Master Partners view only but Commission; Institution partners, Universities (no QS, Scholarships, Territory, Submission) and Courses view only | 57/57 |
| `view-only.cjs` | GSP · View Only: GSP · Institution's menu, the brand and who's signed in, every page and every record tab with nothing to change and the view-only line, Course search working, GSP · Institution unchanged | 73/73 |
| `inbox-cats.cjs` | Inbox categories in GSP · Admissions: the Category dropdown and counts, Not linked only, the nudge's errors, Link and Forward, Forwarded and Others | 12/12 |
| `inst-work.cjs` | GSP · Institution › My work: views, empty states, breached first, Queues filter, tick and assign | 11/11 |
| `rpops-work.cjs` | GSP · RP Ops › My work: views, empty states, the queue filter, the assignee dropdown, tick and assign | 3 Dec: the assignee dropdown and queue filter (R225, R226) |
| `r3-answers.cjs` | Jovial's answers, 3 Dec (R225–R230): every role's My work (assignee dropdown, keyboard, queue filter, cards at 390), Finance's task panel, Anna Ocampo, the chat-words setting; Admin's request categories in the chat's Request document; Admin › Emails › Mail Categories (add, reorder, rename, remove in use) | new, 3 Dec |
| `gsp-work.cjs` | GSP · Admissions › My work: tasks from the rules, to the queue's leader (18 Nov), Assign, Mark as completed, Waiting on others | 19/19 (3 Dec: rewritten) |
| `news.cjs` | Announcements and Summarise on every university's tab, in every role | 17/17 |
| `courses.cjs` | RP Admin's Find courses: search, filters, sort, shortlist, the course pop-up (3 Dec: Eligibility first, no Overview; course tags as filters and on cards; fees by region) | 68/68 (3 Dec, branch port-inst) |
| `inst-port.cjs` | Nesil's Institution work in ours (3 Dec, branch port-inst): Home overview cards, an institution partner's Logs, a perpetual agreement (list, page, documents, Logs), territory blocks by city, level and dates, scholarships in the university's currency, fees by region (read and edited), View in Institution, Course search and the dialog at 1440 and 390 px; `SHOTS=dir` saves screenshots | 41/41 |
| `apps.cjs` | RP Admin's Applications: list, tiles, filters, the application page, Add an application | 134/134 (3 Dec: runs on 20 Nov, the sample intakes' dates) |
| `nat.cjs` | GSP · Admin's Nationality Map and its link to routing | 20/21: the map changed on 4 Nov (nationalities added and deleted) |
| `demo1.cjs` | Deepesh's Demo 1 (30 Nov), built 3 Dec: the sign-up email's help text, one email per account (RP and GSP users; same domain fine), phone flags, the commission picker, Home's next step and one send-back notification, Rejected next to the name with its own upload, document history, the larger preview with zoom and rotate, change and transfer admins (RP side and RP Ops), Send back's words and required answer, undo verify only until the agreement is signed, logs by type, toasts top-centre, passport given names, nothing greyed, More on every GSP role's phone bar. `demo1-shots.cjs` takes the screenshots | new, 3 Dec |
| `signin-code.cjs` | Sign in with the email and a code in every role (R340): no password or Forgot password, Send code, the masked address, a wrong code, 000000 signs in and the portal opens; an unknown email told the same; five wrong codes pause; the Prototype panel's states. Become a partner's four fields, Demo 1's help text and unique email (R341) | new, 3 Dec |
| `port-every.cjs` | Nesil's work brought across (R342–R346): column lines (and none on dashboards or phones), Verify and Accept ask first, one pop-up at a time, Admin's Template column and its pop-up, Threads on RP, MP, IP, university and course records (categories per page, @mentions, pop-out, Logs, View Only), the RP's request and chat card with the template. `port-every-shots.cjs` takes the screenshots | new, 3 Dec |
| `onb4.cjs` | RP Admin's onboarding: Become a partner, the GSP contact, documents, the agreement, Home as a summary | 47/52: the city picker and Home changed on 4 Nov |
| `rpops.cjs` | GSP · RP Ops: role, menu, Recruitment partners (overview, branches, documents, the agreement), Master Partners | 69/69 (3 Dec) |
| `dash-access.cjs` | Who sees which dashboard (3 Dec): Admin's matrix (seeded defaults, Off/View/Edit, saved and logged), a person's own access with where each part comes from, each role's Dashboards menu item and sections, a change in Admin showing in the role at once, read-only Targets and Dashboard settings, View Only, roles with none, phones at 390 | 46/46 (3 Dec) |
| `targets-v3.cjs` | Targets v3 (3 Dec night): a published version has no Change (Start a revision makes a draft); changing a draft's target and plan rate, logged old → new; Allocation's gaps; Publish says what doesn't add up and what it replaces, then Leadership compares with it; drafts never reach Leadership's picker; an older file's middle-stage columns named and ignored; Leadership's forecast and one AUD revenue; a BDM's own and region's targets, view only; 390 px. |
| `dash-portal.cjs` | R431 (4 Dec): the dashboards read the portal's records: Overview's Applications count; the applications behind a number are GSP applications on the Applications page; **Open the application** opens one on its own page. |
| `targets-shots.cjs` | Not a test: screenshots of Overview, Sales, Admissions, Leadership and Targets as GSP · Admin and a BDM at 1440 and 390 (`SHOTS=<dir>`), listing page errors and anything wider than the screen | – |
| `admin.cjs` | GSP · Admin's configuration pages (Title Case, Edit then Save Changes, pages, Logs) | 86/86 (3 Dec; 29 permission objects since dash-access) |
| `roles.cjs` | The Role switch and each role's portal | 23/23 (3 Dec) |
| `gsp-app.cjs`, `inbox.cjs`, `inst-parity.cjs` | GSP · Admissions' application page; the Inbox; GSP · Institution's application page against GSP · Admissions (view only since 6 Nov) | 136/136, 107/107, 28/28 (3 Dec) |
| `record-docs.cjs` | A record's Documents tab (Jovial, 3 Dec): RP and Master Partner (RP Ops changes; migrated documents; category / sub-category; upload, preview, download, replace, delete, filter, pager, logs), universities (Institution and Institution Ops change), every other role views, none in the RP or MP portal; 390 px (`SHOTS=<dir>` saves screenshots) | 58/58 (3 Dec) |
| `rec-answers.cjs` | 4 Dec (15:44): Edit details on an RP's, a Master Partner's and a university's documents (moved, logged without the file; View Only has none); an RP's threads shared between RP Ops and GSP · Institution both ways, with their Logs lines; the Threads title in Figtree. |

When a suite fails, check whether the change was agreed (REVIEW.md, REGRESSION.md) before changing the app. Update a stale suite one at a time:
1. Run the suite.
2. Check each failure against the change in `REVIEW.md`.
3. Fix the selector or the expected text.
4. Rerun.

Two more things to know:
- **Dropdowns:** every select is the product's dropdown, with a hidden native `<select>` underneath, so `page.selectOption('#id', value)` still works. Focus lands on the visible button, `#id-field`.
- **Load:** run suites one or two at a time. Pages can take 30–60 s to open on a busy machine, so wait for content (a selector, the menu item becoming the current page) rather than a fixed pause.
- **Dates:** `courses.cjs` and `apps.cjs` move the page's `Date` to 20 Nov 2026, because the sample catalogue's intake deadlines are fixed dates.
| `app-answers.cjs` | Jovial, 4 Dec (R470–R472): the chat column and dot in every GSP role's Applications list and the chat tab's count (none for GSP · Finance); Contract details in every GSP role; RP roles' chat column and a read-only Institution ID; GSP fills the Institution ID; bulk reassign to someone in another queue, its Allocated to and Logs. |
| `course-answers.cjs` | R460–R462 (4 Dec): one View in Institution button in four roles (the university's course page, new tab); the first-year fee required in Fees; Harshita Bose (Ahmedabad) in Find courses: Flinders' bachelor's hidden with the reason, shown again without a student. |
| `students-1221.cjs` | Jovial, 21 Dec (R740–R745): GSP's Students by recruitment partner (column, filter, 20 a page, no counsellor pencil, no Counsellor or Consent filter, every student with a counsellor), the record's RP and counsellor; GSP · Admin and Global Ops view only; no other-agency passport note; no Counsellor filter for a Counsellor; the Master Partner's subtitle and Counsellor filter; Branch Manager | 22/22 |
