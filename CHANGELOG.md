# Changelog

## 0.3.0

Changes asked for in n8n's verification review:

- Job > Search: **Return All** and **Limit** instead of a single Limit (max 500). The node pages through
  the results itself.
- Job > Get Many Saved: unchanged in behaviour. The API returns the whole list of saved jobs (at most
  200) in one response, so there is no paging to follow; Limit cuts that list.
- Job > Apply With AI: **Language** moved into an **Options** collection (still German by default).
- myLebenslauf Trigger: the polling advice moved from a notice on the form to the node's description and
  the README.
- When the account's daily job limit (5,000 jobs from searches, myLebenslauf API from 2026-12-08 on) runs
  out during Return All, the jobs already fetched are returned.

## 0.2.1

- README: links to the step-by-step guides on the myLebenslauf blog. No change to the node itself.

## 0.2.0

- CV and Cover Letter: **Get Download Link**. Makes the PDF and returns a link to it, valid for 30 minutes,
  for places that can show a link but not a file (an AI agent's chat, a message). Needs the myLebenslauf
  API from 2026-12-03 on.

## 0.1.1

- Icon: white sheets in n8n's dark theme too (the dark variant's grey sheets nearly vanished on the
  dark panel). One icon file for both themes.

## 0.1.0

First release.

- myLebenslauf node: Account, CV, Cover Letter, Application, Attachment, Job, Saved Search and AI
  Application resources.
- myLebenslauf Trigger: new jobs matching a saved search or filters (polling).
- myLebenslauf API credential (personal API key).
