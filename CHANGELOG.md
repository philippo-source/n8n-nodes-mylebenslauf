# Changelog

## 0.4.1

The last item from n8n's verification review.

- Trigger: **Trigger On** is marked required. It always has a value; n8n's linter
  (`non-required-fields-in-collection`) asks for it. No change for existing workflows.

## 0.4.0

Changes asked for in n8n's second verification review.

**Breaking for workflows built with 0.3.0 or earlier:** two fields moved, and n8n does not carry a stored
value over to the new place. Open each myLebenslauf node that used them and enter the value again;
otherwise a search or trigger runs without search words and matches every job.

- **Search Words** moved into the **Filters** collection: Job > Search, Saved Search > Create, and the
  trigger's "New Job Matching These Filters".
- Saved Search > Create: **Name** moved into an **Options** collection.
- Saved Search > Get Many and Attachment > Get Many: **Return All** and **Limit**. The API returns each
  list whole in one response (at most 20 entries), so there is no paging to follow; Limit cuts the list.
- The ready-made workflows in `workflows/` use the new places (and workflow 04 the Language option that
  moved in 0.3.0).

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
