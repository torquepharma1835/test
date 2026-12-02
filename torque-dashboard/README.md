# Torque Sales Dashboard (React)

Sales for every ERP department and for Life Science and Life Care. Sign in with Microsoft 365 or a WhatsApp code.
Works on phone, tablet and computer, and installs as an app.

## Run it
```
npm install
npm run dev        # http://localhost:5173
npm run build      # the finished site is made in dist/ (it already contains sw.js, the icons and manifest.webmanifest)
```
Needs Node 18 or newer.

## Install on a phone or computer

Deploy the production build over HTTPS, then choose **Install app** on the sign-in page or dashboard:

* Android: use Chrome's install prompt, or its menu → **Install app / Add to Home screen**.
* iPhone/iPad: open in Safari → **Share → Add to Home Screen**.
* Windows: open in Edge or Chrome and use the browser's install option.

On smaller screens, **Menu** opens the grouped report list. **Overview** and **Refresh** stay in the bottom bar.
After an online visit, the app shell and assets are saved for offline reopening. Previously saved reports may be available;
new data and sign-in require a connection. Choose **Update app** when a new version is ready. Updating keeps the saved
sign-in and display preferences and does not extend backend token expiry.

## Backend address
The app talks to `https://salesdashboardapi.torquepharma.com` by default. To change it, copy `.env.example` to `.env` and edit `VITE_API_URL`
(an empty value means "the same website", which `npm run dev` forwards to http://localhost:8000).

The backend must allow this site: `CORS_ORIGINS`, `OIDC_FRONTEND_URL` and `OIDC_ALLOWED_RETURN_URLS` in its `.env`.

## Put it on the server (Apache)
`deploy/apache/salesdashboard.conf` is the website's Apache file (it keeps the office IP list). `deploy/apache/salesdashboardapi.conf.example` is an example for the API address.
The build is made in place: `cd` into this folder, `npm install && npm run build`, and Apache serves `dist/`.

## Files
```
index.html                 page shell, phone and install tags
public/                    copied as is into dist/: sw.js (offline worker), manifest.webmanifest, icon.svg, icons/
deploy/apache/             Apache virtual hosts
src/main.jsx               start, theme, offline worker
src/App.jsx                sign-in state, side panel, top bar, pages
src/Login.jsx              Microsoft 365 and mobile code sign-in
src/api.js                 every server call, token refresh, friendly errors
src/cache.js               saved copies of each screen's data (opens at once, even after a refresh)
src/loaders.js             how each screen's data is fetched, and the background warm-up
src/data.js                turns API answers into cards and tables (ERP departments, divisions, zone / depot / state tables, Unassigned)
src/Overview.jsx           overview: schemes, headline cards, division and department cards, right column
src/Rail.jsx               headline cards and the right-hand lists
src/Segment.jsx            one ERP department: rings, trend, heat map, gross/returns/net, countries and parties
src/Breakdown.jsx          a division and its zone / depot (Life Science) or zone / state (Life Care) views
src/Sections.jsx           gauges, tiles, 12-month trend, gross/returns/net table
src/Charts.jsx             progress rings, kept-vs-returned bars, share chart (ring, half, rose, blocks)
src/Heat.jsx               heat map
src/Schemes.jsx            scheme strip that runs right to left, scheme details, files
src/Team.jsx, dummy.js     sales by person (sample data until an API exists)
src/Install.jsx, pwa.js    install button, theme colour, offline worker registration
src/ui.jsx                 shared pieces, icons, the data hook
src/Pages.jsx              older pages, no longer used by the menu
src/styles.css             all styles, dark and light theme
```

## Sign-in
Only the methods the server switches on (`/auth/options`) are shown. People must already exist as users: their e-mail
(Microsoft 365) or their saved mobile number (code) must match.

## Zones, depots and states (backend v52)
* Life Science is zone -> depot. Life Care is zone + state. The zone list is one master list, set in the admin panel only; nothing is guessed from sales.
* **Zone wise** merges `/sales/{division}/structure` with `/overview?group_by=zone`: every zone is listed (zeros when it has no sales), and `Unassigned` is its own line marked "Not placed in a zone yet". A warning shows if the zone lines and the total differ.
* **Depot wise** (Life Science) joins by `depot_code`, never by name, and has a zone filter. **State wise** (Life Care) reads `/sales/LIFE_CARE/overview?group_by=state`, which carries each state's zone.
* `region` is no longer used anywhere. Overview cards read all figures and both targets from `/overview` and the 24 months from `/{division}/monthly`.
* `null` from the API is shown as "–", never 0. Growth is capped on screen at >999%.
* Screens refetch every 60 seconds, when the tab comes back, and when the Refresh button in the top bar is pressed. The structure and the overview are always fetched together and redrawn from the new answer only. A 403 is shown once and not retried.
* Saved copies use the `sd2:` prefix; copies from the older data shapes are removed on first load.

## Look and theme
* The sign-in page and the dashboard share one pharma palette: soft mint, sky and peach, white cards, teal-to-blue accents. Light is the default; the sun / moon button in the top bar switches to a dark version with the same teal and blue accents. The choice is remembered.
* The sign-in page (`Login.jsx`) is always light: still capsules and tablets, hexagon molecule drawings, and four slow upward trend lines with arrows. One animation clock draws each line and moves its arrow, so they never drift apart. With "reduce motion" on, the lines show still and the arrows are hidden.
* Team sales is not in the menu for now. `Team.jsx` is still in the project, so it can be added back by restoring its import, its menu item and its page line in `App.jsx`.

## Gross, returns and net (backend v54)
* One rule everywhere: **net = gross − returns**. Returns are always a positive number. Life Science and Life Care follow the same rule, and Life Care states and zones now carry returns too.
* Six periods, each with gross, returns and net: today, this month, last month, this year, last year, year before last (`today_`, `month_`, `last_month_`, `fy_`, `last_fy_`, `prev_fy_`).
* `src/Periods.jsx` has the shared table "Gross, returns and net" (Gross sales, Returns, Net sales, Returns %) with the invoice count for today, this month and last month. It shows on every division page, on the selected zone / depot / state, and on every ERP department page. A ⚠ appears if net is not gross minus returns.
* Zone, depot and state tables: press **Gross − Returns = Net**, then choose the period (today ... year before last).
* Overview cards list Gross, Returns, Net for all six periods. Financial year labels (FY 26-27 ...) come from the API, or are worked out from the date (April to March).
* ERP: returns are read from `month_return` / `today_return` (and the older `..._returns` spelling). ERP monthly cells carry `target` and `achievement_pct`, so the 24-month chart shows a yellow month-target line and the month table shows Target and Achieved.
* A figure the API does not send is hidden; a figure that is `null` (hidden by access rules) shows "–", never 0.

## Full details design (v54)
* Every full-details page opens with a coloured banner (this year's net sales, growth, share of the year target, and a Gross − Returns = Net bar), then six cards: Today, This month, Last month, This year, Last year, Year before last. Each card shows net sales big, a bar of how much of the gross stayed as net and how much came back as returns, and a comparison.
* Zone, depot and state lists open as ranked cards (net sales this year, share of the total, growth, month target, returns %). Press a card for its own 24-month trend. The **Table** button gives the old table, with the period choice for Gross − Returns = Net.
* Life Science depot = a Region. Its name is shown as the API sends it (for example MOHALI/HO). `depot_code` is only used to match rows, never shown. Several depots can share a distributor code and each shows with only its own sales.
* Life Care states now have their own 24-month trend (`monthly?group_by=state`) and every figure comes from `/states`.

## Top and slowest products (backend v54)
* **Life Science and Life Care** (division overview page): "Best and slowest selling products" from `GET /sales/{division}/top-products`. Tabs: This month, This year, Last year. Two ranked lists: the 5 best sellers and the 5 slowest that still sold, by quantity, with bars, and the other two periods shown under each product. Needs access to the whole division; with less access the section shows "No access".
* **ERP departments** (Exports, Institutional, Online): "Top gainers and losers" from `GET /sales/erp/top-products`. Tabs: This month, This year. Each product shows "Before" and "Now" bars, the change in rupees and the percent (`new` when the earlier value was 0). Departments the backend does not rank show nothing.
* Both are worked out once a night, so the page shows the date they were last worked out. They are not refreshed during the day.
* Removed in v54 and no longer called: `/sales/{division}/states`, `current-month`, `till-last-month`, `interact/summary|report|monthly`. Life Care states come from `overview?group_by=state`.

## ERP total and gross / returns / net everywhere
* **ERP this year (overview, right column):** the centre figure and the ring now use the grand-total row (`PAN INDIA TOTAL`), so every ERP sale is included. If the listed departments add up to less than the total, the rest shows as "Everything else". The Gross − Returns = Net of the total is shown under the ring, and "% of ERP" is worked out against that total.
* **Zone / depot / state cards (full details):** every card shows Net, Gross and Returns (with a bar and "% returned") for the period chosen above the cards: Today, This month, Last month, This year, Last year, Year before last. The same period choice drives the Gross − Returns = Net table.
* **ERP full details:** the banner and the six cards show Gross, Returns and Net for every period for which the ERP API sends them (`today_`, `month_`, `fy_`, `last_month_`, `last_fy_`, `prev_fy_` with `_gross` and `_return`). Where the API sends net only, only net is shown.

## Top-right total of all segments
* The first card in the right column of the overview is "All segments, total": this month and this year as two big tiles (with the share of each target), then Today, This month, Last month, This year and Last year with Net sales and, where the API sends them, Gross and Returns. It uses the grand-total row (`PAN INDIA TOTAL`); without it, the departments are added up.

## One card: the round circle is the total of everything
* The old "ERP this year" ring and the separate total card are now ONE card, "All segments, total", at the top right of the overview. The centre of the circle shows the total of everything this year, with this month under it. The slices are the departments (and "Everything else" when the departments add up to less than the grand total). Below the circle: this month and this year tiles with target %, then Today, This month, Last month, This year and Last year with net, and gross and returns where the API sends them.

## Lakh / Crore switch
* The top bar has a **Lakh | Crore** switch. Every amount on every screen (cards, tables, charts, heat map, tooltips, banners) follows it, so nothing mixes "Cr", "L" and plain numbers any more. The choice is remembered on that device. The default is Crore.
* All amounts come from one function, `fmt` (and `short` for chart axes) in `src/ui.jsx`. In Crore, small amounts get more decimals (0.050 Cr, 0.0036 Cr) so they never show as 0.00. A figure the API hides still shows "–".


Done
