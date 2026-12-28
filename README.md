# Duit bulan

A monthly budget app for one person. It installs on a phone, works offline and has no server.

Fixed bills come off the month's money first. What is left is split between Keperluan, Kehendak and Simpanan, and every added expense comes off one of them. Money in is split the same way, or goes to one of the three, as when someone pays you back. A repayment can also lower what a category such as Makanan cost.

## Where the data is

- Everything is saved in the browser's IndexedDB, on the phone. Nothing is sent anywhere.
- Clearing the browser's site data deletes it. Use **Setup > Save a backup** and keep the file somewhere else.
- **This repository must never hold a backup file.** `.gitignore` blocks them.

## Put it online with GitHub Pages

1. Make the repository public (free accounts need this for Pages).
2. Open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.

## Change it

Needs Node 22 or later. There is nothing to install.

```sh
npm start       # serves the app at http://localhost:8080
npm run build   # rewrites sw.js: run it after every change
npm test
```

Phones get a new version only when `sw.js` changes, so always build before you commit. A test fails if you forget.

## Code

| Path | What it does |
| --- | --- |
| `js/budget.js`, `js/money.js`, `js/dates.js` | Rules and sums. No page or storage access |
| `js/store.js` | The only file that touches the database |
| `js/actions.js` | Changes that touch several records, each in one transaction |
| `js/backup.js` | Writes backup files, and checks one before it replaces anything |
| `js/device.js` | Installing, files, updates and storage protection |
| `js/views/`, `js/forms/` | Screens and pop-up forms |
| `js/intro.js`, `css/intro.css` | The opening animation |
| `js/app.js` | Connects all of the above |
| `scripts/` | Builds `sw.js` from `sw.template.js`, and draws the icons |

Amounts are whole sen, never decimals. Typed text is added to the page as text, never as HTML, and the page's security policy allows only its own files.

The fonts in `fonts/` are under the SIL Open Font License.
