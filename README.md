# My Money Dashboard

One place to follow Indian, US and Korean shares, ETFs, mutual fund SIPs, bonds and IPOs.
Built with React and Node. Your holdings stay in your own browser.

> The screenshots use made-up example holdings. Prices are real, as read on 30 December 2026.

## Screenshots

### Summary
Current value, amount invested, profit or loss, where your money is, and upcoming dates.

![Overview](docs/screenshots/overview.png)

### US market
The past year for S&P 500, Nasdaq and Dow Jones, in dollars and in rupees, against the Nifty 50.

![US market](docs/screenshots/us.png)

### Korea market
KOSPI and KOSDAQ over the past year, with large companies and IPOs further down the page.

![Korea market](docs/screenshots/korea.png)

### IPO ranking
Open IPOs scored out of 100, with how past IPOs with a similar score did.

![IPO ranking](docs/screenshots/ipo-ranking.png)

### India market view
Nifty trend, sectors, currency, oil and metals.

![Market view](docs/screenshots/market-view.png)

### On a phone
<img src="docs/screenshots/mobile.png" alt="Phone layout" width="320">

## Features
| Area | What you get |
| --- | --- |
| Holdings | Value, profit or loss, XIRR for funds, coupon and yield for bonds |
| IPOs | Grey-market premium with history, subscription, ranking, SME or Mainboard tag |
| Markets | India, US and Korea views, bond ETFs, US interest rates, headlines |
| Planning | SIP growth scenarios and simple trend checks |
| Data | Import a broker statement (.xlsx or .csv), download and restore a backup |
| Security | Password sign-in for the online version |

## Run on your computer
Needs Node 20.12 or newer.

    npm install
    npm run build
    npm start

Open http://localhost:4173. To ask for a password here too, create a file named `.env`
with `APP_PASSWORD=` followed by your password.

## Put it on Vercel
1. Sign in at vercel.com with GitHub and import this repository.
2. Add an environment variable `APP_PASSWORD` (12 characters or more).
3. Deploy. Every later push to `main` deploys again.

Without `APP_PASSWORD`, the online version refuses all data requests.

## Privacy
- Quantities, buy prices and amounts are stored only in your browser.
- Share and fund codes are sent to the server and public data sources to fetch prices.
- Holdings backups and broker statements are listed in `.gitignore`.

## Project layout
    api/        Vercel function
    server/     data feeds, sign-in and API
    server.js   local server
    src/        React app (one file per tab in src/tabs)
    docs/       screenshots

## Data sources
Yahoo Finance, AMFI and mfapi.in, alphave.in, Google News, stockanalysis.com and 38.co.kr.
Most are free and unofficial, so they can be late, wrong or change without notice.

## Disclaimer
This is a personal tracking and research tool, not investment advice.
