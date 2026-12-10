# CineBook

CineBook is a static movie-ticket booking and theatre-management demo built with HTML, CSS, vanilla JavaScript, and browser LocalStorage. It has no backend, build step, or real payment processing.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Customer | `customer@cinebook.demo` | `CineBook123!` |
| Theatre Owner | `owner@cinebook.demo` | `Owner123!` |
| Admin | `admin@cinebook.demo` | `Admin123!` |

These are demo credentials only. Do not use real or sensitive information. Bookings, account changes, and uploaded images are saved only in the current browser's LocalStorage.

## Run locally

From this directory, start Python's built-in static web server:

```powershell
python -m http.server 8000
```

If `python` is not on your PATH, try:

```powershell
py -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). Keep the server running while using the site. Open the site over HTTP rather than directly as a `file://` URL so browser storage and navigation work consistently.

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

Payments are simulated and no transaction is made. LocalStorage is device- and browser-specific; it is not shared between visitors or devices and should not be used for production authentication, payments, or personal data.
