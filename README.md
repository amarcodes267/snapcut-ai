# SnapCut AI

Production-ready AI-powered background removal SaaS platform engineered with a zero-permanent-storage architecture and zero custom backend server.

## Tech Stack

- **Frontend:** React 18, Vite 6, TypeScript, Tailwind CSS, Radix/ShadCN-style UI, TanStack Query, Axios, Zustand, React Hook Form, Zod, Recharts
- **Database & Auth:** Supabase Cloud (PostgreSQL + RLS + Email/Password + Google OAuth)
- **Temporary Storage:** Cloudinary (24-hour TTL auto-deleted via scheduled n8n cleanup)
- **Automation / Serverless Backend:** n8n Cloud webhooks
- **AI Processing:** Cloudinary AI `e_background_removal` (swappable with Photoroom or ClipDrop inside n8n; remove.bg retired Dec 2026)
- **Payments:** Razorpay Orders API, Checkout modal & HMAC-SHA256 webhook verification
- **Hosting:** Vercel (`vercel.json`) or Netlify (`netlify.toml`)

## Quick Start

```bash
npm install
npm run setup
# Fill real credentials inside .env
npm run verify:env
npm run dev
```

## Key Limits & Privacy

- Max file size: **10 MB**
- Max resolution: **5000×5000 px**
- Formats: **JPG, PNG, WEBP**
- Retention: **24-hour auto-delete** from Cloudinary (7-day metadata history in Supabase)

## Project Structure

```
snapcut-ai/
├── n8n/                  # Importable n8n Cloud workflow JSON files (01–05)
├── public/               # Official logo (/logo.png & /logo-icon.png), robots.txt, sitemap.xml
├── scripts/              # setup.mjs & verify-env.mjs
├── src/
│   ├── components/       # UI primitives (ShadCN-style), Auth guards, Shared widgets
│   ├── layouts/          # Public, Auth, Dashboard, Admin layouts
│   ├── lib/              # Zod env, Supabase client, Axios retries, constants, utils
│   ├── pages/            # Public (9), Auth (4), User (8), Admin (5)
│   ├── services/         # Typed Supabase, Cloudinary, n8n, Razorpay, API key services
│   ├── stores/           # Zustand auth & UI stores
│   └── types/            # Full Database TypeScript types
├── supabase/
│   ├── schema.sql        # Tables, indexes, RLS, triggers & atomic credit RPCs
│   └── seed.sql          # Verification logs & admin promotion snippet
├── API_EXAMPLES.md       # cURL, Node.js, Python & Go B2B API snippets
├── DEPLOYMENT.md         # Step-by-step cloud deployment guide
├── vercel.json           # CSP, HSTS & SPA rewrite config
└── netlify.toml          # Netlify build & headers config
```

## Customizing the Brand Logo

Replace `public/logo.png` (full wordmark) and `public/logo-icon.png` (cropped icon mark for navbars, sidebars, and favicon)—every layout updates automatically.

## Available Scripts

- `npm run dev` — Start Vite dev server on `http://localhost:5173`
- `npm run typecheck` — Strict TypeScript check
- `npm run lint` — Run ESLint
- `npm run build` — Production build (`dist/`)
- `npm run setup` — Create `.env` from `.env.example` and print checklist
- `npm run verify:env` — Validate all required `VITE_*` variables
