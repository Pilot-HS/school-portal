# GBHS Pilot Dadu portal: rules for working together

Two people work on this project. To avoid overwriting each other:

| Who | Owns |
|---|---|
| **Admin developer (you)** | everything admin: `app/admin/**`, `app/api/admin/**`, `components/AdminLayout.tsx`, inventory, ID cards and card printing, admin database scripts |
| **Claude (for the owner)** | the student, parent and teacher panels: `app/student`, `app/parent`, `app/teacher/**`, `components/StudentView.tsx`, `components/Teacher*`, exam slips, report cards, QR scan pages, books, password requests |

**Shared files (tell the other side before changing):** `app/globals.css`, `lib/**`, `next.config.mjs`, `app/layout.tsx`, `app/api/[...path]/route.tsx`, `components/SchoolProvider.tsx`, `components/SchoolLogo.tsx`.

Before changing anything, always start from the **newest zip of the repository** (GitHub: Code > Download ZIP), never from an old copy.

---

## 1. Rule 1: every new server route must be registered (MOST IMPORTANT)

The site runs on Vercel's **free plan, which allows only 12 server functions**. To stay under the limit, **all** files named `route.ts` under `app/api/` are served by ONE function: `app/api/[...path]/route.tsx`. (`next.config.mjs` has `pageExtensions: ["tsx","jsx"]`, so `route.ts` files are not routes by themselves.)

So when you create a new server route, for example `app/api/admin/inventory-data/route.ts`, you **must also add one line** to the list in `app/api/[...path]/route.tsx`:

```ts
  "admin/inventory-data": () => import("../admin/inventory-data/route"),
```

- The text in quotes is the folder path after `app/api/`.
- Keep the list in alphabetical order.
- **If you forget, the route does not exist**: the page calling it gets "Not found".
- Do **not** create a `route.tsx` (with the x) for normal routes. Only the one file in `[...path]` uses `.tsx`.

**Check before you upload:** in the project folder run `node tools/check-routes.js`. It lists any route that is not registered and prints the exact lines to add.

## 2. Rule 2: no new `[id]` / `[token]` folders for pages

A page folder such as `app/admin/foo/[id]/page.tsx` becomes a server function, and we are out of room. Instead:
1. Create a normal static page, for example `app/admin/foo/foo-view/page.tsx`.
2. Add a rewrite in `next.config.mjs`:
   `{ source: "/admin/foo/:id", destination: "/admin/foo/foo-view" },`
3. Add the address pattern in `lib/routeParams.ts` and import `useParams` from `@/lib/routeParams` (not from `next/navigation`) in that page. The web address people see stays `/admin/foo/123`.

Also: do **not** add `export const revalidate`, `export const dynamic = "force-dynamic"` (on pages), `cookies()`, `headers()` or server-rendered pages. Every page should stay a plain client page.

## 3. Rule 3: uploading to GitHub

- One upload = **at most 100 files**, committed straight to `main`. (GitHub's web uploader refuses more than 100.)
- Drag in the **top-level folders** (`app`, `components`, `lib`, ...) from the unzipped folder so the paths stay right. Never drag files into the wrong folder: an extra top-level `api` folder once added dozens of functions and broke the deployment.
- To delete a folder on GitHub: open the folder, click the three dots (...), **Delete directory**.
- After each commit, open Vercel > Deployments. The newest line must say **Ready** (about 2 minutes). If it says **Error**, open it, scroll to the red box and read the message.
- Leftover copies at the top level of the repo (`admin`, `login`, `student`, `teacher`, `parent`, `s`, `v`, `receipt`, `forgot-password`, `reset-password`, `exactly app`, plus `globals.css`, `icon.png`, `apple-icon.png`, `README-FIRST.txt`) are old and unused. They are safe to delete. The real code is only inside `app/`, `components/`, `lib/`, `public/`, `database/`.

## 4. Rule 4: the school name and logo are editable by the admin

Never write the school's name or logo into a page by hand.
- In a client component: `const school = useSchool();` (from `@/components/SchoolProvider`) gives `school.name`, `school.shortName`, `school.tagline`, `school.logoUrl`.
- The logo picture: `<SchoolLogo size={64} hd />` (from `@/components/SchoolLogo`).
- Printed lists: `<PrintHeader title="..." />` puts the logo and name at the top of paper.
- In a server route: `await getSchool()` from `@/lib/school`.
- QR codes must use the fixed address from `lib/qr.ts` (`portalOrigin()`), not `window.location.origin`.

## 5. Rule 5: logins and passwords

- Student login ID = GR number (parents: `p` + GR number). Built in `lib/loginId.ts`.
- Students and parents **cannot change their own password freely**. They ask once (My Password card) and a teacher or admin approves. Do not add a free "change password" box for them.
- Passwords made by the system are kept encrypted in `login_vault` (admin page: Login Passwords). A password chosen by a student is never stored.
- Create logins with `createPortalLogin` in `lib/portalLogins.ts` so the vault stays correct.

## 6. Database scripts (run once each in Supabase > SQL Editor)

`database/` holds numbered scripts. Run a new one only once, and give new scripts the next number (`04-...`, `05-...`). Write them so running twice is harmless (`create table if not exists`, `add column if not exists`). Tell the owner which script to run before the code that needs it goes live.

## 7. Quick checklist before every upload

1. Started from the newest repo zip.
2. Only changed files in my own area (or told the other side about shared files).
3. New route file? Registered it (run `node tools/check-routes.js`).
4. New page with an id in the address? Used the static page + rewrite method.
5. 100 files or fewer; folders dragged from the top level.
6. After the commit, Vercel shows **Ready**.
