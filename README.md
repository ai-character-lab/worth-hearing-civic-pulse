# Worth Hearing — UK Parliament Civic Pulse

Live, zero-dependency, non-partisan UK Parliament civic data tracker built for **Worth Hearing** (Pillar 5: Pure Sandbox).

## What it tracks (100% live, Open Parliament Licence v3.0)
- **House of Commons Divisions** (`commonsvotes-api.parliament.uk`) — Aye/No split bars, vote margins, close-margin flags, and party teller badges.
- **House of Lords Divisions** (`lordsvotes-api.parliament.uk`) — Content/Not Content tallies, amendment summaries, and **Government Defeat** highlights.
- **Active Parliamentary Bills** (`bills-api.parliament.uk`) — 6-stage legislative pipeline (`1R → 2R → Committee → Report → 3R → Royal Assent`), upcoming sitting countdowns, and a live **NotebookLM PDFs** drawer pulling official Bill Text & Explanatory Notes PDF links.
- **UK Parliament Petitions** (`petition.parliament.uk`) — live signature counters with `10,000` (Government response) and `100,000` (Westminster debate) progress bars.
- **Editorial Radar & 1-Click Research Briefs** — scores items by public-interest signal (margin closeness, Lords defeats, upcoming sittings, signature momentum) and copies a ready-to-paste **Worth Hearing Deep Research / NotebookLM** starter brief.

## Local run & tests
```bash
npm test
npm start
# Open http://localhost:8080
```

## Deploy targets
- **Cloudflare Workers (live now, $0 free tier):** `npm run deploy:cf`
- **Google Cloud Run (ready for Google AI Ultra Cloud credits):**
  ```bash
  chmod +x deploy-cloud-run.sh
  GCP_PROJECT_ID="<your-gcp-project>" ./deploy-cloud-run.sh
  ```
