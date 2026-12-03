# ConstructEst backend

Node/Express API + a Python rule-based DXF engine, backing the `frontend/` React app.

## Stack

- **API**: Node.js (ES modules) + Express, JWT auth (bcryptjs), MySQL via `mysql2/promise`.
- **Engine**: Python (`ezdxf`) implementing the capstone paper's Table 12–19 formulas against the TCC DXF layer convention (WALL/DOOR/WINDOW/COLUMN/STAIR/ROOF/FLOOR). Invoked as a subprocess per DXF upload (`src/services/engine.service.js` → `engine/engine.py`), one JSON object in over stdin, one JSON object back over stdout.

## First-time setup

1. **Database.** Start MySQL (e.g. via XAMPP), then run the two SQL files in order against it, either through phpMyAdmin's Import tab or the CLI:
   ```
   mysql -u root -p < db/schema.sql
   mysql -u root -p < db/seed.sql
   ```
   `schema.sql` creates the `constructest` database and all tables. `seed.sql` populates it with an admin account, the 16-material brand catalog (3 brands each for the 14 brand-selectable materials, flat pricing for the 2 commodities (sand and gravel), 4 Tarlac City stores with per-store pricing, and the global default calibration constants.

   Seeded admin login: **User ID `20260001` (or email `admin@constructest.local`), password `ChangeMe123!`**; change the password via `PUT /api/users/me/password` once logged in.

   `schema.sql`/`seed.sql` alone are enough for a fresh install. If you're upgrading a database that was already seeded before a schema change, run the relevant files in `db/migrations/` in order instead (`npm run migrate -- db/migrations/00N_*.sql`); each one documents what it does and why at the top of the file.

2. **Node dependencies.**
   ```
   npm install
   ```

3. **Python dependencies.** Needs a Python 3 interpreter with `ezdxf` installed:
   ```
   pip install -r engine/requirements.txt
   ```

4. **Environment.** Copy `.env.example` to `.env` and fill in your DB password (XAMPP default is empty) and a real `JWT_SECRET` (a placeholder is not safe to ship). `PYTHON_BIN` should point at whichever `python`/`python3` command has `ezdxf` installed. `BREVO_API_KEY`/`BREVO_FROM_EMAIL`/`BREVO_FROM_NAME` are needed for self-registration's email-verification codes to actually send (see "Registration & verification" below); get a free API key from [Brevo](https://app.brevo.com/settings/keys/api), and verify the exact "from" address under Senders, Domains & Dedicated IPs > Senders > Single Sender — Brevo rejects any other address. Without real values here, registration correctly fails fast with an explanatory error rather than silently creating an unverifiable account.

## Running

```
npm run dev     # node --watch src/server.js
npm start        # node src/server.js
```

Listens on `http://localhost:4000` by default (`PORT` in `.env`). Health check: `GET /api/health`.

The frontend expects this at `VITE_API_URL` (see `frontend/.env.example`), default `http://localhost:4000/api`.

## Project layout

```
db/            schema.sql, seed.sql
engine/        Python DXF parsing + rule-based computation (dxf_reader.py, formulas.py, engine.py),
               preview.py (lines and shapes only, for Explore's shared floor plans)
src/
  config/      MySQL pool + query() helper
  controllers/ one per resource (auth, projects, admin, stores, ...)
  middleware/  auth (JWT), upload (multer, .dxf only), error handler
  routes/      Express routers, mounted in app.js
  services/    engine bridge, cost-optimization logic, constants, activity log
  scripts/     hashPassword.js (`npm run hash-password -- "somePassword"`)
uploads/       uploaded DXF files (gitignored)
```

## API surface

All routes except `/api/health` and the pre-session auth endpoints (`register`, `check-availability`, `verify-email`, `resend-verification-code`, `login`, `forgot-password`, `reset-password`) require `Authorization: Bearer <token>`. `/api/admin/*` additionally requires the `admin` access role.

- **Auth**: `POST /auth/register`, `GET /auth/check-availability?field=email&value=` (live duplicate email check as the signup form is filled in; the User ID, year + 4 digits like `20260001`, is assigned by `register` through `src/services/userId.service.js` and returned as `userId`), `POST /auth/verify-email`, `POST /auth/resend-verification-code`, `POST /auth/login`, `POST /auth/forgot-password` and `POST /auth/reset-password` (emailed 6-digit code), `GET /auth/me` and `POST /auth/set-new-password` (both require auth; the second replaces an admin's temporary password, see "Password help" below)
- **Users**: `PUT /users/me` (name only), `PUT /users/me/password`, `POST /users/me/email-change` (sends a 6-digit code to the new email), `POST /users/me/email-change/confirm` (the code switches the email; the old address gets a notice), `DELETE /users/me/email-change` (cancel). Admin-created accounts and admin email edits are approved but email-unverified until the user enters the emailed code at sign-in (migration 037)
- **Projects**: `GET/POST /projects`, `GET/DELETE /projects/:id`, `POST /projects/:id/recompute` (re-runs the engine against the already-uploaded DXF with current constants/overrides), `PATCH /projects/:id/sharing` (body `{ shareInExplore, shareFloorPlan }`; owner only, and only a Complete project, meaning parsed with a brand selection saved, can be shared; the floor plan can only be on while the project is shared; migration 046)
- **Estimation**: `GET/PUT/DELETE /projects/:id/constants` (project-level calibration override), `GET/PUT /projects/:id/design-overrides` (project-level design parameters: column/beam/footing size and footing thickness/count, ground floor and 2nd floor height, slab bar size and spacing, column/beam rebar ratio with main bar and tie/stirrup sizes, and formwork/scaffolding uses; bar sizes are limited to 10/12/16mm)
- **Store/brand optimization**: `GET /projects/:id/stores` (Table 20 cost optimization; excludes deactivated stores), `GET /projects/:id/brand-catalog?storeId=` (brand options by price; the Premium/Standard/Budget tiers are picked by price in the frontend, and brands have no quality rating since migration 039), `GET /projects/:id/brand-catalog/all-stores` (every active store's options, for buying a material elsewhere), `POST /projects/:id/brand-selection` (`suppliers`: material key -> another store id, or `'none'` to leave it out of the BOM; migration 038), `GET /projects/:id/bom?storeId=`
- **Explore** (`src/services/similarProjects.service.js`): `GET /explore?view=all|mine|saved&area=&storeys=&budget=&order=area,storeys,budget&page=` (shared Complete projects, 10 per page; `mine` keeps the viewer's own shared ones, `saved` the ones they saved; `similarTo=<own project id>` instead of the three values searches with that project's own floor area, storeys and budget and leaves it out (Find similar projects on the Results page); newest shared first, or with a search, sorted by a rule-based match score: each parameter's closeness `1 - |a - b| / max(a, b)`, storeys 1 if equal else 0, weighted 3/2/1 by the user's priority order, blank parameters skipped), `GET /explore/:id` (every store's total and the full material list), `GET /explore/:id/floor-plan` (only if the owner shared the floor plan; lines and shapes from `engine/preview.py`, no text, cached in `projects.floor_plan_preview`), `POST/DELETE /explore/:id/save` (save another user's shared project, or remove the save; table `explore_saves`, migration 047; a saved project only shows while it stays shared and Complete). Each item shows the project name, size, cost at the cheapest store that sells every material at today's prices, and key quantities, never the owner or location. Unshared or Incomplete projects return 404 to anyone but their owner
- **Stores**: `GET /stores`, `POST /stores/road-distances` (body `{ origin: { lat, lng } }`; road km and drive minutes to every active store through OpenRouteService; returns `{ available: false }` when `ORS_API_KEY` isn't set or routing fails, and the frontend then keeps straight-line distances)
- **Notifications**: `GET /notifications`, `PATCH /notifications/:id/read`
- **Dashboard**: `GET /dashboard/summary`
- **Admin**: `/admin/users` (+ `/admin/users/:id/status` deactivate/reactivate, `POST /admin/users/:id/send-reset-code` and `POST /admin/users/:id/temporary-password` for password help), `/admin/materials`, `/admin/stores` (+ `/admin/stores/:id/status` deactivate/reactivate without deleting, `/admin/stores/:id/catalog` for a store's full priced/unpriced brand list, `/admin/stores/:storeId/materials/:materialBrandId` for per-store pricing (a real price change requires a `quotationFile`, PDF/Word/Excel, as documentary proof, uploaded multipart alongside `price`/`inStock`; saving the same price again, e.g. to update only `stockQty`, the stock on hand from migration 032, needs no file; `/admin/quotations/:storedName` downloads one back)), `/admin/estimation-constants` and `/admin/design-overrides` (global defaults every new project falls back to), `GET /admin/shared-projects` (every project shared in Explore with its owner and save count, plus `summary`: shared count, total saves, most saved) and `POST /admin/shared-projects/:id/remove` (body `{ reason }`, 3 to 255 characters; unshares it, keeps the reason in `projects.explore_removed_reason` for the owner until they share again, logs it under the `shared_projects` admin log category and in the owner's activity log as `explore_removed`; migration 048)

`POST /projects` is `multipart/form-data`: `projectName`, `location`, `budgetCeiling`, `storeys`, `includeRoofing`, `dxfFile`, `secondFloorDxfFile` (required when `storeys` is 2; see Known limitations below). It runs the whole DXF-upload → engine-parse → store pipeline synchronously and returns `{ project, estimation, parseError }` in one response.

## Registration & verification

A self-registered account can log in once its email is verified. There is no admin approval (removed 2026-10-09, migration 042, to match FR-1 and the Form 12 roles).

1. **Email ownership.** `register` emails a 6-digit code (via `src/services/mailer.service.js`, Brevo's HTTP API) and creates the account with `email_verified_at = NULL`; `POST /auth/verify-email` (`{ email, code }`) sets it once the correct code is typed back (10-minute expiry, 5 wrong attempts before it's invalidated and a fresh one has to be requested via `POST /auth/resend-verification-code`, 45s cooldown between resends). If the email genuinely can't be sent, the just-created row is rolled back rather than left as an unverifiable, permanently-squatting `email` (its User ID number is not reused).
`login` checks email verification first, then active status (an admin can deactivate an account), each with its own error code (`EMAIL_NOT_VERIFIED`, `ACCOUNT_DEACTIVATED`) so the frontend can route to the right explanation. A temporary password past its 24 hours gets `TEMP_PASSWORD_EXPIRED`. An account created by an admin (`POST /admin/users`) also gets a code and must enter it at its first sign-in (migration 037).

## Password help

A user who forgot their password uses **Forgot password** on the login page (`POST /auth/forgot-password`, then `POST /auth/reset-password` with the emailed code: 10-minute expiry, 5 attempts, 45s between sends). The forgot-password reply is the same whether or not the email has an account.

An admin can help from **User Management › Password help** (key icon) without ever seeing or choosing the user's own password:

- **Send reset code** (`POST /admin/users/:id/send-reset-code`) emails the same code, with a line saying an administrator sent it. For users who can open their email.
- **Set temporary password** (`POST /admin/users/:id/temporary-password`) is for users who can't open their email. The server generates a random 12-character password (no look-alike characters), stores only its hash, and returns it once for the admin to hand over in person or by private message. It expires after 24 hours (`users.temp_password_expires_at`). Signing in with it sets `mustChangePassword` in the token, and `middleware/auth.js` then blocks every request except `GET /auth/me`, `POST /auth/set-new-password` and the heartbeat until the user chooses their own password (which can't be the temporary one). The frontend sends them to `/set-new-password`.

Both refuse deactivated accounts and accounts whose email isn't verified, are written to the admin activity log (never with the password or code), and an admin can't set a temporary password on their own account. Shared code is in `src/services/passwordReset.service.js`; the columns come from migration 030.

## Known limitations / simplifications

Documented in detail in code comments at the relevant spot; the significant ones:

- **Rates follow the paper, corrected by the engineers and by Fajardo.** The base formulas are the paper's Tables 12–19, corrected by Engr. Espiritu's replies (Sep 2026). Since 2026-10-03 the rates also follow Max Fajardo's *Simplified Construction Estimate*, the reference the engineers use: CHB mortar by CHB size (4" or 6", from the wall thickness in the drawing), wall rebar with laps, tie wire counted from the bars, 10mm column ties at the code spacing, column bar extras (footing bend, footing depth, dowels), roof sheet effective width and end lap, and form lap with Table 5-1 frame lumber. Where the engineer's own sheet (2026-10-04) differs, it wins: footing, column and beam rebar by weight (100, 180 and 160 kg per m3 of concrete; columns and beams half main bars and half ties or stirrups, 16mm and 10mm by default; the sizes only split each half into lengths, since 2026-10-05 bars are not counted from the plan), form areas without Fajardo's laps, truss angle bar by weight (roof area x 17.5 kg/m2 / 3.4 kg/m / 6 m, plus the general 5% wastage), and ridge roll, flashing and gutter counted in 2.4 m pieces, the normal size (2026-10-10). Each value is a named constant in `engine/formulas.py` with its Fajardo table or page in the comment.
- **Engine assumptions with no source yet.** Footing plan size (0.60 x 0.60 m) and thickness (0.30 m), the 2-storey column size, stair rebar size, and beam run approximated from wall run when there is no BEAM layer. These are editable defaults, flagged in `engine/formulas.py`, pending the engineers' answers.
- **Not computed.** Plaster, nails, roof fasteners and finishing are out of scope. The ground (footing tie) beam is computed only from an entered length or an FTBEAM layer (migration 040), sized like the other beams.
- **Accuracy test and fixes (2026-10-16/17).** A civil engineer's manual takeoff of the test house (`docs/IT-Test/Drawings`) matched footings and columns exactly; the average error over 16 materials was 21.3% as tested. It exposed four errors, now fixed: the roof area uses the closed ROOF outline (eaves included) instead of the top floor area, slab bars are cut to the slab's real area instead of its bounding box, steel props and slab forms count only suspended slabs (none under the ground slab), and purlins are counted in 6 m lengths (roof area / 0.70 m / 6) instead of rows. After the fixes the average is 16.0%. On 2026-10-20 the ridge roll was fixed too: all ridge lines are added up and the hips are read (lines from a ridge end to an outside roof corner, on a roof layer or a HIP layer; valleys to an inside corner are left out), so the test house gives 11 pieces like the engineer (was 1) and the average is 10.4%.
- **Wastage is the one general allowance (2026-10-12).** The paper's cement, steel and roofing factors had no cited source and stacked on top of the wastage (cement got +13.4%), so they now default to 1.00 and stay editable as optional extras for one material (FR-9). The 5% wastage covers every consumable, rebar and tie wire included (the old 1.05 steel factor moved into it, so rebar did not change). Steel props and scaffolding get no wastage, since they are reused or rented. The defaults live in the `estimation_constants` row with `project_id` NULL, set from Admin › Settings.
- **A 2-storey project needs both floor files.** Each floor is its own DXF, so walls, the suspended slab, columns, roofing and formwork use each floor's real footprint. `createProject` returns 400 for 2 storeys with one file, and the roof is read only from the second floor file. Projects saved before this rule (one file, ground floor reused) still recalculate. See `engine/formulas.py`'s `geometry2` parameter.
- **Walls are measured once.** A wall drawn as two parallel faces 80 to 300 mm apart (LINE or polyline) is counted once by pairing the faces, and an MLINE along its reference line (`wall_run_length` in `engine/dxf_reader.py`). Walls thicker or thinner than that range, and curved walls, are not paired.
- **Rebar is priced per 6 m bar by size (migration 036).** The estimate keeps rebar in tons, but `optimization.service.js` (`splitRebarBySize`) turns it into one line per size (rebar10mm, rebar12mm, rebar16mm) from the saved bar counts, so Store Locator, Brand Selection and the BOM price it per piece. The per-piece prices are provisional (₱175 / ₱218 / ₱355 for the cheapest brand, from a published 2026 Philippine reference, not a canvass); the old per-ton rows only price estimates saved without bar counts.
- **Formwork materials are quantified as a one-time purchase, not reuse-adjusted (reviewed and endorsed).** Plywood/lumber/steel props/scaffolding (Table 19) are computed from total formwork area with no reuse/cycling factor, and `computeBom` (`services/optimization.service.js`) prices that raw quantity like any other material. This matches Table 19's own formula, which has no reuse variable. The expert validation form raised formwork reuse as a concern, and a local civil engineer reviewed that specific question on 2026-09-07 and endorsed keeping quantity as one-time use: reuse is real but thickness-dependent (thin 1/4"-1/8" plywood on a house is effectively single-use; thicker 3/4" plywood on jobs already expecting 3+ pours can reach about 3 uses, with thinner ply needing more stud lumber either way), and you cannot know in advance whether a stripped/cut piece is still a usable shape for the next structure. His recommendation was to treat reuse as an optional *price* adjustment rather than dividing the quantity by an assumed reuse count. See `engine/formulas.py`'s module docstring, which cites the same review. That price adjustment is now in **Design parameters › Formwork & Scaffolding**: formwork uses (1 to 3, default 1) divides the plywood and lumber price, and scaffolding uses (1 to 10, default 4 from the engineers' 2026-10-03 meeting) divides the scaffolding price. Both can be set per project or as admin defaults (migration 029).
- **Shared floor plans need the DXF on the server.** `GET /explore/:id/floor-plan` reads the uploaded DXF the first time and caches the result in `projects.floor_plan_preview`. On a host whose uploads folder is wiped on redeploy (Railway's default), a project whose file is gone and has no cached preview shows "Floor plan not available"; its cost and materials still show, since they come from the saved estimate.
- **Store distance is by road when routing is available.** Store Locator shows straight-line (haversine) distance first, then swaps in road distance and drive time from OpenRouteService (`POST /stores/road-distances`, needs `ORS_API_KEY`). Without the key, or if the request fails, it keeps straight-line. Distance is measured from the user's browser location, a spot they set on the map, or Tarlac City center, and the page says which (see `hooks/useUserLocation.js` and `pages/StoreLocatorPage.jsx`).
