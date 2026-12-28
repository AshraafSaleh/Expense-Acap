# Duit bulan

A monthly budget app for one person. It installs on a phone, works offline and has no server.

Fixed bills come off the month's money first. What is left is split between Keperluan, Kehendak and Simpanan, and every added expense comes off one of them. Money in is split the same way, or goes to one of the three, as when someone pays you back. A repayment can also lower what a category such as Makanan cost.

## Where the data is

- Everything is saved in the browser's IndexedDB, on the phone. Nothing is sent anywhere.
- Clearing the browser's site data deletes it. Use **Setup > Save a backup** and keep the file somewhere else.
- **This repository must never hold a backup file.** `.gitignore` blocks them.

## The picture on Home

- The moon's lit area is the share of the month's money that is left, after fixed bills.
- Each bubble is one of the three groups. Its size is the budget and its fill is what is left. An overspent one sinks.
- Tapping a bubble shows its items. Everything a gesture does also has a button.
- With **Remove animations** on in the phone's settings, the picture stands still.

## The app lock

- The fingerprint comes first and a 6-digit PIN is the backup. Android checks the finger, and may also accept the phone's own screen lock.
- Only a salted hash of the PIN is saved. Five wrong PINs start a wait that doubles each time.
- It stops someone who picks up the unlocked phone. It does not encrypt the data, so it is no protection from someone with developer access to the phone.
- The lock belongs to one phone and is never part of a backup. Backup files are not protected by it.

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
| `js/lock.js`, `js/fingerprint.js` | PIN rules, and the phone's fingerprint reader |
| `js/app-lock.js`, `js/lock-screen.js` | When the app locks, and the screen that opens it |
| `js/payday.js` | When the next salary comes |
| `js/compare.js` | Spending month by month |
| `js/backup.js` | Writes backup files, and checks one before it replaces anything |
| `js/device.js` | Installing, files, updates and storage protection |
| `js/scene/` | The picture on Home. `world.js` and `water.js` are the physics, `moon.js` and `bubbles.js` the parts |
| `js/motion/` | Swiping, dragging, and moving between screens |
| `js/views/`, `js/forms/` | Screens and pop-up forms |
| `js/intro.js`, `css/intro.css` | The opening animation |
| `js/app.js` | Connects all of the above |
| `scripts/` | Builds `sw.js` from `sw.template.js`, and draws the icons |

Amounts are whole sen, never decimals. To change the database, add a step to `upgradeSchema` in `js/store.js` and raise `SCHEMA_VERSION`. Never edit a released step.

Typed text is added to the page as text, never as HTML, and the page's security policy allows only its own files.

The fonts in `fonts/` (Anybody and Onest) are under the SIL Open Font License.
