# n8n-nodes-mylebenslauf

n8n community nodes for [myLebenslauf.online](https://mylebenslauf.online), an online CV and cover-letter
editor with a job board. Keep your CV up to date from other tools, create PDFs of your CV, cover letter or
whole application, manage the attachments of your application, search the job board, and be notified
about new jobs.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow
automation platform.

- [Installation](#installation)
- [Operations](#operations)
- [Credentials](#credentials)
- [Compatibility](#compatibility)
- [Usage](#usage)
- [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n
community nodes documentation. The package name is `n8n-nodes-mylebenslauf`.

## Operations

**myLebenslauf** (action node, also usable as an AI agent tool)

| Resource | Operations |
|---|---|
| Account | Get (account type, Premium end, free PDF downloads left) |
| CV | Get, Update, Save Version, Download PDF, Get Download Link |
| Cover Letter | Get, Update, Save Version, Download PDF, Get Download Link |
| Application | Download PDF (cover letter, CV and attachments in one file; Premium) |
| Attachment | Get Many, Upload (a PDF from a binary property), Delete |
| Job | Search, Save, Get Many Saved, Remove From Saved, Apply With AI (Premium) |
| Saved Search | Create, Get Many, Get Jobs, Delete |
| AI Application | Get, Download PDF |

**myLebenslauf Trigger** (polling): starts a workflow when the job board finds a new job matching a
saved search, or matching the filters set on the node (search words, country, place, ...). On activation
it starts from "now":
jobs already on the board do not fire.

**How often to poll:** the job board is refreshed once a day, so polling every few hours (or once a day) is
enough. Polling more often finds nothing new and only uses up requests.

Notes:

- **Update** writes only the fields you send. The state before the first write of a session is kept in the
  document's version history ("Verlauf" in the editor), so an automated change can be undone there. Field
  names are listed in the [API documentation](https://mylebenslauf.online/docs/api/); unknown or protected
  fields are returned as `ignored` instead of failing the item.
- **Download PDF** puts the file in a binary property (`data` by default). Free accounts have a monthly
  number of free downloads; the output includes `freeDownloadsLeft`.
- **Get Download Link** makes the same PDF and returns a link to it instead of the file, valid for 30
  minutes, for places that can show a link but not a file (an AI agent's chat, a Slack message). The free
  download is counted once, when the link is made; the link can be opened as often as needed.
- **Lists page for you.** *Job > Search* and *Saved Search > Get Jobs* have *Return All* and *Limit*: the
  node follows the pages itself. An account gets at most **5,000 jobs a day** from searches (all its API
  keys together, reset at 00:00 UTC); when Return All reaches that, the node returns the jobs it already
  has, and the next request that day fails with `Error code: JOB_QUOTA`.
- **Job > Get Many Saved**, **Saved Search > Get Many** and **Attachment > Get Many** have *Return All*
  and *Limit* too, but make one request: the API returns the whole list in one response (at most 200 saved
  jobs, 20 saved searches, 20 attachments), so there are no pages to follow. *Limit* cuts that list.
- **Optional fields are in collections.** *Search Words* is one of the **Filters** (Job > Search,
  Saved Search > Create, and the trigger); a saved search's *Name* is under **Options**. A saved search
  needs at least one filter.
- **Apply With AI** tailors your CV and cover letter to one job and makes the application PDF. It runs in
  the background; by default the node waits for it (up to five minutes) and returns the PDF. Turn off
  *Wait for Completion* to get the task right away and fetch it later with *AI Application > Get*. The
  application's language (German by default) is under *Options*.
- Errors from the API carry a code in their description (`Error code: DOWNLOAD_LIMIT`,
  `PREMIUM_REQUIRED`, ...), so a workflow can branch on it with *Continue On Fail*.

## Credentials

The nodes use a personal API key:

1. Sign in on [mylebenslauf.online](https://mylebenslauf.online).
2. Open the profile menu, **Settings**, tab **API**.
3. Name the key (e.g. "n8n") and create it. It is shown **once**: copy it.
4. In n8n, create a **myLebenslauf API** credential and paste the key. Leave *Base URL* as it is.

A key acts as your account for the API only: it cannot sign in to the website or manage other keys. You can
revoke it in the same dialog at any time; it stops working immediately.

## Compatibility

Built with `@n8n/node-cli` 1.4 (n8n nodes API version 1). Needs an n8n version that supports community
nodes; no runtime dependencies.

## Usage

Some ideas:

- **Job alert to Slack or e-mail:** myLebenslauf Trigger (saved search) → Slack / Gmail.
- **Keep the CV in one place:** a Google Sheet or Notion page with your positions → *CV > Update* →
  *CV > Download PDF* → Google Drive.
- **Apply in one go:** myLebenslauf Trigger → filter → *Job > Apply With AI* → review the PDF yourself before
  sending it anywhere. The AI only rewrites what is already in your CV; it never adds jobs or titles.

**Ready-made workflows** to import: a daily job digest by email, job alerts on Telegram, a job tracker in
Google Sheets, AI applications for new jobs, and an AI chat assistant for your job search, CV and cover letter. See
[`workflows/`](https://github.com/philippo-source/n8n-nodes-mylebenslauf/tree/main/workflows).
Step-by-step guides for each: [English](https://mylebenslauf.online/en/blog/2026/n8n-job-search-automation.html),
[Deutsch](https://mylebenslauf.online/de/blog/2026/n8n-jobsuche-automatisieren.html).

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [myLebenslauf API documentation](https://mylebenslauf.online/docs/api/)
- [Privacy policy](https://mylebenslauf.online/en/privacy.html)

## Development

```bash
npm ci
npm run build
npm run lint
npm test          # static checks; live read-only checks with MYL_TEST_BASE and MYL_TEST_KEY set
```

The full end-to-end test (writes, PDFs, uploads, the trigger's cursor, Apply With AI) runs from the
myLebenslauf app's repository against a throwaway database: `node test/n8n-node.js` there.

Releases are published from GitHub Actions with npm provenance (`.github/workflows/publish.yml`), on a
version tag: `npm run release`.
