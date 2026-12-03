# Ready-made workflows

Five n8n workflows built on the myLebenslauf node, free to use. Download a file, then in n8n open
**Workflows → Import from File** (or paste its contents onto the canvas), connect your credentials and
activate it. Every workflow carries a note on the canvas that says what to set up.

Step-by-step guides with an FAQ for each workflow:
[English](https://mylebenslauf.online/en/blog/2026/n8n-job-search-automation.html) ·
[Deutsch](https://mylebenslauf.online/de/blog/2026/n8n-jobsuche-automatisieren.html).
In n8n you can also import a file straight from its address: workflow menu (⋯) → **Import from URL…** with
the file's *Raw* link.

All of them need the **myLebenslauf** community node (`n8n-nodes-mylebenslauf`) and a personal API key
from mylebenslauf.online → Settings → API.

| File | What it does | Also needs |
|---|---|---|
| [`01-daily-job-digest-email.json`](01-daily-job-digest-email.json) | Every morning, the last day's new jobs for your search in one email. Nothing on days without jobs. | Gmail |
| [`02-instant-job-alert-telegram.json`](02-instant-job-alert-telegram.json) | Each new job matching your search as a Telegram message with a link to the ad. | A Telegram bot |
| [`03-job-tracker-google-sheets.json`](03-job-tracker-google-sheets.json) | Each new matching job as a row in a Google Sheet, with Status and Notes columns for your applications. | Google Sheets |
| [`04-ai-application-for-new-jobs.json`](04-ai-application-for-new-jobs.json) | For each new matching job, the AI tailors your CV and cover letter and emails you the full application PDF to check before you send it. | Gmail, myLebenslauf Premium |
| [`05-ai-career-assistant-chat.json`](05-ai-career-assistant-chat.json) | A chat assistant with twelve tools: searches, saves and lists jobs, sets up job alerts, reads and edits your CV and cover letter on request, and hands you PDF download links. | An LLM API key (Anthropic by default) |

## Notes

- **The job board is refreshed once a day.** The trigger-based workflows (2–4) check every hour, which is
  plenty; the trigger starts from the moment you activate it, so you only get jobs that are new from then on.
- **Workflow 4 changes your CV and cover letter** with every run (that is how the application is tailored).
  The state before each run is in the editor's history ("Verlauf"), and each application is saved as a
  version named after the job. It runs at most 3 applications per check; the account allows 5 a day.
- **Workflow 5 asks before it writes**, and every change through the API is backed up first. The language
  model is billed by its provider, on your key. On self-hosted n8n, community nodes as AI tools may need
  `N8N_COMMUNITY_PACKAGES_ALLOW_TOOL_USAGE=true`.
- The files contain no credentials; n8n asks for yours when you open a workflow.
