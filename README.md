# Won — personal money tracker

An iPhone-first expense tracker that installs to your Home Screen. Korean won only, budget months that run from payday (the 10th) to the 9th, and everything stored **on your phone only**: no server, no account, no tracking.

## Your data and the public repo

GitHub Pages only hosts the app's *code* (HTML, JS, icons). Your transactions live in your iPhone's storage (IndexedDB) inside the installed app and are never uploaded anywhere. The repo can be public safely — it contains no personal data.

Things to know:
- The Home Screen app has its **own storage**, separate from Safari. Deleting the app from your Home Screen deletes its data.
- iOS may clear web app data in rare cases (e.g. very low storage). Use **Settings → Backup & restore → Export backup…** and save it to iCloud Drive about once a month. The app reminds you after 30 days.

## Publish it (one time)

1. On github.com, create a new **public** repository named `ios-money-tracker` (no README, no .gitignore).
2. Push this project:
   ```sh
   git remote add origin https://github.com/<your-username>/ios-money-tracker.git
   git push -u origin main
   ```
3. In the repo on GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to turn green (~1 min). If it ran before step 3 and failed, click it → **Re-run all jobs**.
5. Your app is at `https://<your-username>.github.io/ios-money-tracker/` (HTTPS is automatic).

Every later `git push` to `main` runs the tests and redeploys.

## Install on your iPhone

1. Open **Safari** (it must be Safari) and go to `https://<your-username>.github.io/ios-money-tracker/`.
2. Wait a few seconds for the page to load fully once.
3. Tap the **Share** button (square with an arrow; on iOS 26 tap **•••** first, then **Share**).
4. Scroll down and tap **Add to Home Screen**. Keep "Open as Web App" on, then tap **Add**.
5. Open **Won** from your Home Screen. It runs full-screen and works offline from now on.

Updates: when you push a new version, the app picks it up the next time you open it while online (open it, close it, open again).

## Moving to a new phone

Export a backup on the old phone → install the app on the new phone → **Settings → Backup & restore → Import backup…**.

## Development

Requires Node 22.

```sh
npm install
npm run dev        # http://localhost:5173 (also on your LAN for testing on the phone)
npm test           # unit tests: money math, periods, budgets, suggestions, debts, backup
npm run build      # production build into dist/
npm run assets     # regenerate icons and launch screens
```

Structure:
- `src/domain/` — pure logic (money, payday periods, ledger, budgets, debts, suggestions, backup validation) with tests in `__tests__/`
- `src/db/` — Dexie schema and all writes
- `src/state/` — live store and UI context (entry sheet, action sheets, toasts)
- `src/screens/`, `src/features/`, `src/ui/` — screens, sheets, components
