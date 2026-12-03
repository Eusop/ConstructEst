# ConstructEst frontend

React + Vite + MUI single-page app, backing onto the `backend/` API.

## First-time setup

1. **Backend running first.** See `../backend/README.md`; this app expects it at `VITE_API_URL` (default `http://localhost:4000/api`).
2. **Dependencies.**
   ```
   npm install
   ```
3. **Environment.** Copy `.env.example` to `.env`. No map API key needed; the Store Locator/Admin Stores map runs on Leaflet + free OpenStreetMap tiles.

## Running

```
npm run dev       # http://localhost:5173
npm run build      # production build
npm run lint       # eslint
```

## Two modules, two logins

The same seeded admin account (User ID `20260001` or `admin@constructest.local` / `ChangeMe123!`) works for both; the app routes by the logged-in user's `accessRole`.

Self-registering a new account (`/signup`) doesn't log straight in; it goes to `/verify-email` for the 6-digit code emailed to the address given (see `backend/README.md`'s "Registration & verification"), and can sign in right after entering it (no admin approval).

**User module** (`/dashboard`, `/projects/...`): upload a DXF (one per floor for 2 storeys), review the parsed quantity take-off (Total, or By member: each footing, column, beam and the rest worked out step by step like an engineer's manual estimate, with its quantities shown and the working behind Show computation), tune calibration factors and design parameters (Footings, Columns, Beams, Floor & Stairs, Roofing, Formwork & Scaffolding), compare stores against the budget ceiling (each store says within or over budget, with a notice naming the closest store when none fits, and a pop-up listing what a partly stocked store lacks), pick brands (in Manual, any material can come from another store or be left out of the BOM; the BOM then shows one table per store with subtotals), download the BOM (a pop-up names the cheapest option when the total is over the ceiling). **Explore** (`/explore`, in the sidebar) lists projects users chose to share: name, size, cost per m² at today's prices and key materials, with one search row (floor area, storeys, budget; Enter also searches) and, after a search, a Ranked by dropdown listing all 6 orders of the three (most important first, weighted 3, 2 and 1) that re-ranks right away. Each card shows when it was shared ("Shared 2 hours ago", full date on hover); the owner also sees how many users saved their project, other users do not. There is a detail pop-up with every store's total, the materials and, if shared, the floor plan. Tabs switch between All shared, My shared (the user's own, with the date shared and whether the floor plan is included) and Saved (other users' projects saved with the Save button on a card). The user's own cards and detail pop-up have a Stop sharing button. Find similar projects on the Results page opens Explore already searched with that project's floor area, storeys and budget. The Share in Explore and Include floor plan switches (`ShareProjectControl`) only appear on the Results and Material Estimation pages of a Complete project, and are off by default; the owner and location are never shown.

**Idle sign-out**: users and admins are signed out after 30 minutes with no mouse, key, touch or scroll activity (last activity is shared by all open tabs through localStorage; see `context/UserContext.jsx`).

**Password pages**: `/reset-password` (Forgot password: emailed code) and `/set-new-password`, where a user who signed in with an admin's temporary password must choose their own before anything else (`RequireRole` sends them there).

**Admin module** (`/admin/...`): user management (including Password help: send a reset code or set a temporary password), hardware stores (with a map view), materials & brands catalog (global brand definitions + per-store pricing, availability and stock on hand, which the Bill of Materials shows under each quantity), and the global calibration/design-parameter defaults every new project falls back to. **Shared Projects** lists every project shared in Explore with its owner (shown to admins only), budget, date shared, floor plan and saves; View opens the same details users see, and Remove from Explore takes it out with a required reason (quick picks or typed). The owner sees the reason in their Dashboard's recent activity and under the project's share switch, and can share again after fixing it. The admin Dashboard has an Explore card (shared projects, total saves, most saved), and the Activity Log has a Shared Projects tab.

## Project layout

```
src/
  admin/           Admin module: its own layout, pages, contexts, and services (adminService.js)
  components/      Shared UI (BrandMark, MapView, form fields, error boundary)
  context/         User module state: UserContext (auth), ProjectsContext (active project + drafts),
                    NotificationsContext, DashboardActivityContext
  features/        One folder per domain area (projects, estimation, brandSelection, storeLocator,
                    billOfMaterials, explore, settings, notifications, dashboard, auth), each holding its
                    own components and a data/ module. Several data/ modules are a "live cache"
                    pattern: a mutable array/object populated from a real API response so existing
                    leaf components can read it synchronously without every one of them becoming
                    API-aware individually.
  layouts/         DashboardLayout + Sidebar (user module chrome)
  pages/           One file per route, composing feature components
  routes/          AppRoutes.jsx (react-router routes), paths.js (ROUTES/ADMIN_ROUTES), RequireRole
  services/        apiClient.js (fetch wrapper: base URL, auth header, error shape), authService.js,
                    usersService.js (the signed-in user's own profile/password)
  theme/           MUI theme + palette
```

## Known limitations

- **Store distances are by road when routing is available.** Measured from the user's real browser geolocation when granted (`hooks/useUserLocation.js`), falling back to a fixed Tarlac City reference point when it's denied/unavailable. Straight-line distance shows first; `StoreLocatorPage` then asks `POST /api/stores/road-distances` (OpenRouteService on the backend) and swaps in road distance and drive time. Without a backend `ORS_API_KEY`, or when the request fails, it stays straight-line. The list can be sorted Cheapest or Nearest.
