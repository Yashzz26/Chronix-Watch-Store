# Chronix Watch Store

[![CI](https://github.com/Yashzz26/Chronix-Watch-Store/actions/workflows/ci.yml/badge.svg)](https://github.com/Yashzz26/Chronix-Watch-Store/actions/workflows/ci.yml)

Chronix is a watch storefront and operations console. The Workshop Ledger design pairs an editorial catalog with an interactive 3D watch. A separate admin application manages inventory, orders, customers, reviews and coupons.

## What Chronix does

- **Storefront** — Browse and filter collections, search the catalog, explore product variants, save a wishlist and shop with a bag. Verified customers can check out, manage their profile and download invoices from saved orders.
- **3D watch** — The homepage loads the original `homewatch.glb` through React Three Fiber and Three.js. Desktop supports drag, keyboard and scroll interaction. Mobile and reduced-motion visitors start with a static poster and can opt in to 3D. The viewer renders on demand and pauses offscreen.
- **Admin** — Review dashboard metrics, maintain the catalog and stock, update order status, view customers, moderate reviews and manage coupons. Database utilities are restricted to administrators.
- **API** — Calculate quotes from saved prices and stock, verify Razorpay captures, record orders transactionally and serve reviews, wishlists and operations endpoints.

## Stack and architecture

| Layer | Tools |
| --- | --- |
| Storefront | React, Vite, Zustand, Framer Motion, Three.js, React Three Fiber |
| Admin | React, Vite, TanStack Query, Firebase client SDK |
| API | Node.js, Express, Firebase Admin SDK, Razorpay, optional SMTP |
| Delivery | GitHub Actions, Vercel, Render, Firebase Auth and Firestore |

```mermaid
flowchart LR
  Store[Storefront on Vercel] --> API[Express API on Render]
  Admin[Admin on Vercel] --> API
  Store --> Firebase[Firebase Auth, Firestore and Storage]
  Admin --> Firebase
  API --> Firebase
  API --> Payment[Razorpay]
  API --> Mail[SMTP]
```

| Path | Purpose |
| --- | --- |
| `frontend/` | Customer storefront, page routes and public assets |
| `admin/` | Operations interface and protected admin routes |
| `backend/` | API, pricing and payment services, regression tests |
| `.github/` | GitHub Actions and Dependabot |
| `firebase.json`, `firestore.indexes.json` | Firebase project configuration and index definitions |
| `firestore.rules`, `storage.rules` | Versioned Firebase access rules |
| `render.yaml` | Render backend service definition for review before adoption |

## Run locally

Use Node.js 22.23.4, the version used by CI. From the repository root:

```sh
npm ci --prefix frontend
npm ci --prefix admin
npm ci --prefix backend
```

Copy each package's `.env.example` to `.env` in that package. Use a development Firebase project. Start each process in a separate terminal from the repository root.

| Service | Command | URL |
| --- | --- | --- |
| Storefront | `npm --prefix frontend run dev -- --port 5173 --strictPort` | [localhost:5173](http://localhost:5173/) |
| Admin | `npm --prefix admin run dev -- --port 5174 --strictPort` | [localhost:5174/login](http://localhost:5174/login) |
| API | `npm --prefix backend start` | [localhost:5000/health](http://localhost:5000/health) |

### Environment variables

| Where | Variables |
| --- | --- |
| Both Vite apps | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_BACKEND_URL` |
| Storefront | `VITE_RAZORPAY_KEY_ID`. Keep `VITE_FIREBASE_DISABLE_PHONE_VERIFICATION=false`. |
| Admin media uploads | `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET` |
| Backend | `NODE_ENV`, `PORT`, `FRONTEND_URL`, `APP_URL`, `FIREBASE_SERVICE_ACCOUNT_BASE64`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` |
| Backend email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `EMAIL_FROM`, `EMAIL_REPLY_TO`, `SUPPORT_EMAIL` |

Vite variables are public. Keep administrative credentials, payment secrets, SMTP passwords and deploy credentials on the server or in the hosting provider's secret store. In production, `FRONTEND_URL` is the comma-separated list of exact browser origins, and `APP_URL` is the canonical storefront URL for transactional email.

| Environment | Firebase | Razorpay | Origins |
| --- | --- | --- | --- |
| Local | Development project and ignored `backend/serviceAccountKey.json` | Test-key pair | Loopback storefront and admin |
| Staging/Vercel Preview | Isolated staging project and server-side credential | Test-key pair | Approved staging and preview origins |
| Production | Authorized production project and server-side base64 service account | Live pair after successful staging checks | Verified HTTPS origins |

Set `NODE_ENV=production` on hosted Express instances that receive `FIREBASE_SERVICE_ACCOUNT_BASE64`. Render supplies the listening port via `PORT`.

### Firebase, authentication and payments

Enable the required Firebase Auth providers, register the appropriate domains and configure Firestore and Storage for each environment. The API checks verified email for checkout and accepts administrator access through Firestore `users/{uid}.role = "admin"`. An authorized administrator provisions that role. Prices, stock, coupon validation and captured payment verification stay server-side. Invoices use saved totals.

For Razorpay Test Mode, set the matching test key ID and secret in the backend and only the public key ID in the storefront. Run purchase and webhook-related checks against staged test data. Production payments require separate credentials.

Firestore index changes are a separate operational action. Review remote definitions and get approval before running an indexes-only deployment. Existing production project `chronix-256b0` already has the four approved composite indexes. Review reads use `productId ASC` and `createdAt DESC`.

## Verification

```sh
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix admin run lint
npm --prefix admin run build
npm --prefix backend test
python scripts/check-tracked-secrets.py
```

The three CI jobs run on pull requests to `main`, pushes to `main` and manual dispatch. Frontend jobs build against no live credentials. Backend checks cover tests, JavaScript syntax, JSON configuration and an isolated local health and authentication smoke test. Security runs dependency audits, PR dependency review, CodeQL and tracked credential checks. Dependabot opens weekly update PRs. In GitHub, enable native secret scanning and push protection and make CI checks required on `main`.

## Production release

1. Identify the two existing Vercel projects before linking anything. Use roots `frontend` and `admin`, the Vite framework, `npm run build` and output `dist`. Keep SPA rewrites and asset caching. Use Node.js 22.x. Vercel previews use staging Firebase and the staging API. Direct Git deployments from `main` are disabled in project configuration.
2. Match `render.yaml` to the existing backend service before applying it. Use root `backend`, build `npm ci`, start `npm start`, health path `/health` and disable Render Git auto-deploy. Base64 Firebase Admin, Razorpay and SMTP settings belong in Render's environment. Avoid creating a duplicate service from the Blueprint.
3. Configure the GitHub `production` environment for `main`. Add secrets `VERCEL_TOKEN` and `RENDER_DEPLOY_HOOK_URL`. Add variables `VERCEL_ORG_ID`, `VERCEL_STOREFRONT_PROJECT_ID`, `VERCEL_ADMIN_PROJECT_ID` and `BACKEND_HEALTH_URL` (the full verified HTTPS health URL). These are separate from the apps' runtime variables. Configure any available environment protection in GitHub.
4. Dispatch **Release** from `main`. It reruns validation and security checks for that commit, triggers Render for the same SHA and checks health plus the deployed commit before deploying the two Vercel projects. If a rollout partially succeeds, verify each provider's live revision before retrying or rolling back through its deployment history.
5. Verify HTTPS, SPA routes, the 3D asset, CORS and authenticated workflows in staging before promoting payment traffic.

No current public deployment address is confirmed. The historical storefront address serves another product. The former admin address and backend health URL returned 404.

## Performance, limits and future work

The homepage JavaScript is about 12 kB minified, with the 3D code in its own lazy chunk and a 16 kB still preview. Invoice PDF libraries load on demand. The original 14.16 MB GLB preserves watch detail. Review responses are coalesced and cached briefly in each API process. Failed review reads remain visible and can be retried. Prices, stock, orders and customer records stay outside that cache.

Firestore quota exhaustion can temporarily make reviews unavailable even with a ready index. Confirm usage and quota windows in Firebase or Google Cloud metrics. Full catalog and dashboard reads still merit monitoring as data grows. Future improvements include server-side catalog pagination, dashboard aggregation, authenticated staging smoke tests and a measured lossless model optimization study.
