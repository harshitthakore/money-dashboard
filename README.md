# My Money Dashboard

React front end with a small Node backend. Holdings are saved in your browser, not on any server.

## Run on this computer
    npm install
    npm run build
    npm start          # http://localhost:4173

To ask for a password here too, create a file named `.env` containing `APP_PASSWORD=` followed by your password.

## Put it on Vercel
1. Sign in at vercel.com with GitHub and import this repository.
2. Before deploying, add an environment variable `APP_PASSWORD` (12 characters or more).
3. Deploy. Every later push to `main` deploys again.

Without `APP_PASSWORD`, the online version refuses all data requests.

## Move your holdings to a phone
Add / import → Download backup on the computer, then Restore on the phone.

## Where the numbers come from
See the "Data & accuracy" tab. The feeds are free and mostly unofficial.
