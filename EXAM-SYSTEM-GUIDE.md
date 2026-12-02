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
