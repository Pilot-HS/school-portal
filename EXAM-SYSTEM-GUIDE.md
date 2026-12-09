# Exam System: setup and how to use

## Setup (do these in order)

1. **Supabase:** open SQL Editor, paste all of `database/exam-system-setup.sql`, press Run. (Safe to run twice.)
   This also gives every existing student a QR code automatically.
2. **GitHub:** upload the files from this package (same folders), and delete the stray folder `exactly app`.
   `package.json` has two new packages (`qrcode`, `jsqr`); Vercel installs them by itself on the next deploy.
3. Optional: in Vercel add an environment variable `REPORT_SIGNING_SECRET` (any long random text) for the report-card
   verification QR. If you skip it, the service key is used.

## What was added

| Area | Where |
|---|---|
| Paper date, start/end time, room (day is worked out) | Admin > Exam Schedule & Slips > Papers |
| Clash check (same class twice, room in use, date outside exam period) | same page |
| Date sheet (print + WhatsApp) | Exam Schedule > Date sheet |
| Exam slips with QR, seat, schedule | Exam Schedule > Slips (also in the student portal: Exams tab) |
| Student QR codes (auto for new students, button for old ones, replace, print cards) | Admin > Student QR Codes |
| QR on the ID card | Students > ID card |
| Exam fee, part payments, receipts, discounts/waivers, defaulters list, "no slip until paid" | Admin > Exam Fees |
| Marks status Absent / Medical / Withdrawn | Teacher marks page |
| Lock marks, publish results, pass mark | Admin > Publish Results |
| Class position, pass/fail, tamper-proof QR on report card | Report cards (admin, teacher, student, parent) |
| Re-check requests | Student: Results tab. Admin: Re-check Requests |
| Seating plan + room sheets | Exam Schedule > Seating |
| Invigilation duty roster (teachers see their own in Exam Hall) | Exam Schedule > Duty roster |
| Exam hall attendance by QR scan, and "look up a student" scan | Teacher > Exam Hall, Admin > Exam Hall (QR) |
| Result analysis (pass %, averages, top 3, weak students) | Admin > Result Analysis |
| Public QR checks | `/s/<code>` student scan page, `/v/<code>` report-card check |

## How the QR stays private

The QR holds only a random code in a web address, never marks or personal data.

- Not logged in: "Valid student ID" only.
- Admin: full record. Teacher: full record for their own classes, name/class/photo for others.
- Student/parent: their own record only (published results only).
- The report-card QR shows only name, class, exam total and position, and says whether the printed marks match the school record.

## Results are hidden until published

Exams created in **Exam Schedule** start as "Marks open". Teachers enter marks, you press **Lock**, check, then **Publish**.
Students and parents see results only after publishing (also enforced in the database).
Teacher class tests and exams that existed before this update stay visible as before.

## Added later
- Student photo on the exam slip.
- Teachers print slips for their own classes: Teacher > Exam Slips.
- WhatsApp fee reminders: Exam Fees > WhatsApp button on each row (save the parent's number under Manage).
- QR scan while logged out: the Log in button returns to the same student after login.
- GR-number logins: students type just their GR number; parents type p + GR number (for example p1234).
- Re-run `database/exam-system-setup.sql` once more (it only adds the parent phone column).

## Logins, import and marks sheets
- **Reset & Print Logins** (Admin > People): pick a class, give its students (or parents) NEW passwords and print slips. Old passwords stop working. Passwords can never be read back, so this is the only way to print a sheet for students who already have a login.
- **Import students:** the template now has an optional Parent Phone column. After importing, the page offers to create student and/or parent logins for exactly the students just imported, with printable slips.
- **Bulk Logins and slips** now show the Login ID (the GR number for students, p + GR number for parents).
- **Marks Sheets** (Admin > Exam System, Teacher > Marks Sheets): blank class list per paper, or all papers of a class, with boxes for marks, absent and remarks.

## Attendance by QR scan
- **Teacher > Scan Attendance** and **Admin > Academics > Scan Attendance (QR)**.
- Teacher: choose your class, scan each student's QR as they arrive. Admin can also scan all classes at the school gate.
- A scan marks the student Present, or Late if a "late after" time is set (admin sets it on the same page). Scans count for today only, skip Sundays and holidays.
- A student already marked Present, Late or Leave is not changed by a second scan. A student marked Absent by mistake becomes Present when scanned.
- "Mark the not scanned as absent" closes the day in one tap.
- It writes to the same attendance records as the normal Attendance page, so reports, alerts and the student's attendance tab all work as before.

## Continuous scanning (attendance and exam hall)
Press Start camera once and keep the phone pointed at the students. Each QR code is read automatically as it comes into view,
saved, and the result (name and status) is shown over the camera picture with a beep and a vibration. Move to the next code;
no photos, no stopping and starting. Codes are queued, so none is lost while the previous one is being saved.
The same code is ignored for 6 seconds so it is not counted twice. The screen is kept awake, and a torch button appears on phones that have one.

## One-time password change and login passwords
- **Student/parent:** Overview tab > My Password > "Ask to change my password" (once). After a teacher or the admin approves it, they type a new password (8+ characters).
- **Teacher:** Password Requests tab (students of their own classes). **Admin:** People > Password Requests (all). Approve, reject, or "Give a new password now" (shown once, printable).
- **Admin > Login Passwords:** pick a class to see login IDs and the passwords the system generated (bulk logins, add-student logins, resets). They are stored encrypted. Optional Vercel variable `PASSWORD_VAULT_KEY` (long random text) sets the encryption key; without it the service key is used.
- A password the student chooses is NOT stored anywhere readable. It shows as "Set by the student", and staff can give a new one.
- Run `exam-system-setup.sql` again for the two new tables (password_requests, login_vault).

## Teacher panel additions
- **Class Teachers** (Admin > Academics): make a teacher the class teacher of a class. They get that class (attendance, marks, students, slips) without a timetable. Run the latest `exam-system-setup.sql` once more first.
- **My Students:** each student has a Record button (full record via the QR page) and a Parent WhatsApp button.
- **Scan Attendance:** absent students get a WhatsApp parent button.
- **Result Analysis** (Teacher): pass %, averages, top three, weak students for the teacher's own classes.
- **My Attendance:** the teacher's own attendance (as marked by the admin) for the last 90 days, plus upcoming school holidays.
- Home quick actions now include Scan Attendance and Result Analysis; the Home class list also counts class-teacher and cover classes.

## Books
- **Student/parent:** a Books tab with the class's textbooks. **Teacher:** Books tab (any class). **Admin:** Academics > Books.
- The Sindh Textbook Board (STBB) list for classes VI to X is built into the portal (108 titles, English/Urdu/Sindhi). Each book opens on the board's own eBooks site, so the files are always the board's current ones. For other classes the page shows links to STBB's class pages.
- The admin can add extra books or notes as web links (Google Drive PDF, publisher page) per class, with an optional medium and note.
- Run the latest `exam-system-setup.sql` once more (it adds the `books` table).

## School logo
The logo is saved as `public/logo.png` (print size), `public/logo-192.png` (small) and `app/icon.png` + `app/apple-icon.png` (browser tab and home-screen icon). To change it later, replace these files with a new round, see-through PNG.
It is on: the top bar of every portal, the login page, the school website header and footer, exam slips, report cards, marks sheets, date sheets, fee receipts, student ID cards, QR cards, login slips (bulk logins, reset and print, import), attendance registers and reports, MCQ papers, the admission confirmation, and the letterhead of printed lists (seating plan, duty roster, fee list, result analysis, login list). The public QR pages (student check and report-card check) show it too.

## School name and logo (change it once, everywhere)
- **Admin > Academics > School Name & Logo:** upload a new logo, and edit the full school name, the short name (top bar) and the tagline (login page).
- They update at once on the top bar of every portal, the login/forgot/reset pages, the school website header and footer, the browser-tab icon, exam slips, report cards, receipts, ID cards, attendance sheets and reports, MCQ papers, printed list letterheads, login slips, QR check pages, and the WhatsApp message texts.
- Logo tips: a round or square PNG with a REAL see-through background (a picture of a grey-and-white checkerboard is not see-through), at least 400 x 400 pixels, under 2 MB. "Use the original logo" brings back the one that came with the portal.
- The uploaded logo is kept in a public Supabase storage folder named `school-assets` (made automatically the first time).
- If the name field is left empty, the default name is used. On the school website, a name typed here replaces the website's own name; leave it empty to keep the website's.
