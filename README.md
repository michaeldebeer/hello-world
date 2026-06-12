# World Cup Pool

A dependency-free static web app for scoring a World Cup prediction pool.

The prediction data is generated from the shared Google Sheet:

https://docs.google.com/spreadsheets/d/1ghV-XhNGUIzF_hylqhvRn4n9wyWycN0UxUijcKYyeu4/edit?usp=sharing

## Features

- 25 entrants, 72 group-stage matches, and 1,800 predictions loaded from `data/pool-data.json`
- Local result entry with browser storage
- Live leaderboard using the pool scoring rules
- Match-by-match prediction cards with consensus summaries
- Entrant pages showing each person's picks and points

## Scoring

- Exact score: 3 points
- Correct winner or draw, wrong score: 1 point
- Incorrect result: 0 points

## Run locally

Serve the folder with any static file server, then open the local URL:

```bash
python3 -m http.server 8000
```

Then visit http://localhost:8000.

## Validate

```bash
npm test
```

The test script checks JavaScript syntax and validates the generated JSON data.

## Refresh the spreadsheet snapshot

```bash
npm run refresh-data
```
