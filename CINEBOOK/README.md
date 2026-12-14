# CineBook

CineBook is a movie-ticket booking and theatre-management web app built with HTML, CSS, vanilla JavaScript, browser LocalStorage (for demo catalogue/booking workflows), Supabase (for Contact Us messages), and Razorpay test-mode checkout. Test payments do not charge real money.

## Pages (15 total)

- **Root:** `index.html` — Featured carousel, Now Showing & Coming Soon rows
- **Customer & Info (`pages/`):**
  - `pages/movies.html` — Browse, search, filter, and sort movies
  - `pages/movie-details.html` — Synopsis, cast & crew, trailer, stills, and reviews
  - `pages/showtimes.html` — City-filtered theatre showtimes by date and format
  - `pages/seat-selection.html` — Interactive seat map and tier pricing
  - `pages/payment.html` — Razorpay test-mode checkout with coupons
  - `pages/confirmation.html` — E-ticket pass with QR-style SVG download and print view
  - `pages/my-bookings.html` — Upcoming and past tickets with cancellation support
  - `pages/theatres.html` — Approved theatre directory by city
  - `pages/about.html` — Platform overview, features, and how CineBook works
  - `pages/contact.html` — Contact Us form (stored in Supabase `contact_messages`), support details, and FAQ accordion
  - `pages/login.html` — Customer, Theatre Owner, and Admin login / customer registration
- **Portals (`pages/`):**
  - `pages/owner-dashboard.html` — Theatre Owner show management, bookings, and analytics
  - `pages/theatre-profile.html` — Theatre details, screens, amenities, and cover photo management
  - `pages/admin-dashboard.html` — Platform administration, revenue trend, movies/theatres/users/bookings management, and **Messages** (`contact_messages`)

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Customer | `customer@cinebook.demo` | `CineBook123!` |
| Theatre Owner | `owner@cinebook.demo` | `Owner123!` |
| Admin | `admin@cinebook.demo` | `Admin123!` |

These are demo credentials only. Do not use real or sensitive information. Local demo bookings, account changes, and uploaded images are saved only in the current browser's LocalStorage.

## Supabase setup (`contact_messages`)

The Contact Us page (`pages/contact.html`) and the Admin Dashboard **Messages** section (`pages/admin-dashboard.html#messages`) use `js/supabase.js`.

1. **Create the `contact_messages` table** in your Supabase SQL Editor:

```sql
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null,
  phone text,
  subject text not null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.contact_messages enable row level security;
```

2. **Configure Row Level Security (RLS) policies:**
   - Allow anyone (including anonymous visitors on `pages/contact.html`) to `INSERT` a row into `public.contact_messages`.
   - Restrict `SELECT` and `DELETE` on `public.contact_messages` to authenticated admin users only. If a request is denied by RLS, the Admin Dashboard Messages section displays a clear access-denied notice.

3. **Configure `js/supabase.js`:**
   - Set `REST_URL` to your Supabase REST v1 URL (`https://<project-ref>.supabase.co/rest/v1/`).
   - Set `PUBLISHABLE_KEY` to your public **publishable** key (`sb_publishable_...`).
   - **Never** put a `secret` or `service_role` key anywhere in frontend JavaScript or HTML files. Keep `.env` out of version control (`.gitignore` already ignores `.env`).

## Run locally with test payments

1. In the repository root (the directory containing `server.js` and `package.json`), copy `.env.example` to `.env`.
2. Replace the sample values with your Razorpay **Test Mode** Key ID and Key Secret from the Razorpay Dashboard. Test Key IDs start with `rzp_test_`; the server rejects live keys.
3. Install dependencies if needed with `npm install`.
4. Start the app with `npm.cmd start` in PowerShell and open [http://localhost:3000](http://localhost:3000).

Keep `.env` private and do not commit it. The payment flow uses Razorpay's test checkout and does not make real charges.

## Deploy to GitHub Pages

1. Put the **contents of this CineBook directory** at the root of a GitHub repository (so `index.html`, `pages/`, `css/`, and `js/` are at the repository root).
2. Push the files to the repository's `main` branch.
3. In the repository, open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**, select `main` and `/(root)`, then save.
5. Wait for the Pages deployment and open the published URL.

There is no build command. Local CSS, JavaScript, and page links use relative paths and support a repository URL with a path prefix.

## Deploy to Netlify

1. Import the Git repository into Netlify, or drag and drop this directory in the Netlify dashboard.
2. Leave the build command empty.
3. Set the publish directory to `.` (the directory containing `index.html`).
4. Deploy the site.

For continuous deployment, make sure Netlify's base directory points to this CineBook directory if it is nested inside a larger repository.

## Reset demo data

The sample collections are copied into LocalStorage on a browser's first visit. To restore the original demo data, clear the site's LocalStorage in browser developer tools and reload the page. This also removes the local demo session.

## Important

Payments run in Razorpay Test Mode and do not charge real money. LocalStorage is device- and browser-specific; it is not shared between visitors or devices and should not be used for production authentication, payments, or personal data.
