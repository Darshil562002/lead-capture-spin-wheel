# Lead-capture Spin the Wheel

A fast, mobile-first landing page that turns event footfall into **qualified, consented leads**. Visitors register, get exactly one spin, and win a reward they redeem in person, so every lead has a reason to show up.

![Landing page](docs/screenshot.png)

Built for and used at a study-abroad fair. This is the same code with the client's branding removed. The example copy, form fields and rewards are for an education fair; change them for any event.

**Built with:** Vite · vanilla JS · Supabase (Postgres + row-level security) · Vercel

---

## Why Supabase

- One-spin rule enforced server-side (atomic RPC with `FOR UPDATE` lock)
- Reward selected server-side — the browser never decides the outcome
- Duplicate email/phone blocked at the database level
- Data is structured and exportable as CSV
- Easy to connect to Google Sheets, n8n, CRM tools, or WhatsApp follow-up flows later

---

## Architecture

```
Browser (Vite dev / static host)
  └─ src/main.js   ← all logic, credentials via import.meta.env
  └─ index.html    ← HTML + CSS, <script type="module"> entry point

Supabase (PostgreSQL + PostgREST)
  └─ fair_spin_leads table  ← RLS on, no direct browser access
  └─ register_spin()        ← creates lead + spin token
  └─ consume_spin()         ← atomically assigns reward
  └─ get_spin_status()      ← checks token status on page refresh
```

---

## Quick Start

### 1. Supabase setup (one-time)

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and paste the entire contents of `supabase-schema.sql`. Run it.
3. Copy your **Project URL** and **anon/public** key from **Project Settings → API**.

### 2. Local environment

```bash
cp .env.example .env
```

Open `.env` and fill in:

```env
VITE_SUPABASE_URL=https://xxxxxxxxxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

> **NEVER** put the Supabase `service_role` key here. Only the `anon/public` key is safe in browser code.

### 3. Install and run

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

### 4. Build for production

```bash
npm run build   # outputs to dist/
npm run preview # preview the production build locally
```

Deploy the `dist/` folder to Vercel, Netlify, GitHub Pages, or any static host.
Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables in your hosting dashboard.

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start Vite dev server (hot-reload) |
| `npm run build` | Build production bundle to `dist/` |
| `npm run preview` | Preview production build locally |

---

## Security model

- The `fair_spin_leads` table has **all direct browser access revoked** (`REVOKE ALL … FROM anon`).
- The browser communicates exclusively through three tightly-scoped RPC functions granted to `anon`.
- Reward selection happens inside `consume_spin()` on the Supabase server — the browser only receives the result.
- The spin token is an opaque UUID stored in `localStorage`; it cannot be forged.

---

## Reward flow

1. User completes the form.
2. `register_spin()` creates exactly one lead row and returns a spin token (UUID).
3. The browser stores the token in `localStorage`.
4. `consume_spin()` atomically checks that the token has not been used, selects a random reward, writes it to the row, and returns the result.
5. The wheel animates to the server-selected segment.
6. The popup confirms the reward.
7. On any page refresh, `get_spin_status()` restores the correct UI state.

---

## Recommended production additions

- **Bot protection**: Cloudflare Turnstile or hCaptcha
- **Privacy policy**: required for GDPR / DPDP compliance
- **UTM parameters**: store `utm_source`, `utm_medium`, `utm_campaign` with each lead
- **Attendance verification**: QR code scan or staff check-in at venue
- **Admin view**: Supabase Table Editor or a simple internal dashboard
- **Automation**: n8n or Make.com to push new leads to Google Sheets / CRM / WhatsApp

---

## Make it yours

| What | Where |
|---|---|
| Brand name, event, date, venue, terms | `index.html` (search for "Your Brand" and "Your Venue") |
| Wheel rewards | `REWARDS` in `src/main.js` **and** `consume_spin()` in `supabase-schema.sql`, in the same order |
| Qualifying questions (study level, intake) | form fields in `index.html` and the checks in `register_spin()` |
| Logo | add an image to `public/` and replace the text wordmark in the header |

---

Darshil Shethia · [LinkedIn](https://www.linkedin.com/in/darshildipenshethia/) · Need this for your event? Get in touch.
