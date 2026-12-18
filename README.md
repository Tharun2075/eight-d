# Eight-D: 8D problem solving for Jira

## Try it in 5 steps

1. Install the judge copy (App ID `5748cc80-19d9-4290-8f02-0ca6e14d585d`) with the install link on the
   Devpost page: pick your site, press Install. Jira and Confluence both say "Installation successful".
   If Jira says "Installation failed", press Install again.
2. Create any Jira project, for example key `SQ` (a new site has none).
3. Apps > 8D Overview, type the key, press **Load demo data** once: "Demo ready: 10 work items" (SQ-1 ... SQ-10),
   plus 7 root-cause pages if you pick a Confluence space (0 if not). Then reload the page; SQ-7, SQ-8 and SQ-9 show as open.
4. Open SQ-9 > app icon under the title > **8D**: "Open: D7 Prevent recurrence", "6 of 8 steps approved", "Met · 20 h".
5. Your own text: create a work item whose description has lines such as "Where found: customer line 3"
   and "How many: 40 brackets". Open the 8D panel, press **Open full 8D**, approve D1 (type any team names,
   press **Approve D1**), go to D2, press **Draft with 8D Coach**, edit, press **Approve D2**.
   You see "2 of 8 steps approved (25%)". Approve D2 stays grey until D1 is approved.

Real data: on real public NHTSA complaints (n=50, fixed-seed random sample), the D2 draft fills 0.66 of 7 fields from the text alone (2.66 of 7 with the Jira summary and creation date); the rest stay "unknown" and are named. Method, data and misses: [data/nhtsa/FILLRATE.md](data/nhtsa/FILLRATE.md).

Tests: `npm test` runs 87 unit tests, 87 pass. Latest output: [docs/test-output.txt](docs/test-output.txt).

Eight-D helps a quality team work through an 8D (eight disciplines) report on a
Jira work item: D1 team, D2 problem (5W2H), D3 containment, D4 root cause,
D5 corrective actions, D6 implement and validate, D7 prevent recurrence, D8 close.

Parts:
- **8D panel** on each work item: D1-D8 stepper, progress bar, text fields, Approve per step.
- **8D Overview** global page: all open 8Ds you can see.
- **8D Coach** Rovo agent, with the `draftProblemStatement` action (5W2H draft of D2)
  and `listOpen8Ds`. The same six tools are exposed through a Rovo MCP server
  (`https://mcp.atlassian.com/forge/<appId>`), so outside AI clients can call them too.
- **Rovo actions**: find similar nonconformances, 5-Why scaffold, corrective-action preview,
  customer report preview. Read-only; writes need a human click in the panel.
- **Teamwork Graph connector** (`TG_ENABLED`, on unless set to `false`): pushes part, machine and
  supplier-lot objects; 8D status objects only with `TG_STATUS_PUBLIC=true`, because connector
  objects are visible site-wide. The app only writes to Teamwork Graph; it never reads or searches
  it (Atlassian answers that graph search "is not allowed to be called by third party oauth
  clients"), so similar cases come only from Jira and Confluence search (JQL and CQL) and say so.

## Manifest modules

| Module | Key | What it is |
|---|---|---|
| `jira:issuePanel` | `eightd-issue-panel` | 8D panel on each work item (Custom UI) |
| `jira:globalPage` | `eightd-overview` | 8D Overview: open 8Ds, late flags, root-cause Pareto |
| `rovo:agent` | `eightd-coach` | 8D Coach agent |
| `action` (x6) | `draftProblemStatement`, `listOpen8Ds`, `findSimilarNonconformances`, `scaffoldFiveWhy`, `createCorrectiveActions`, `generateReport` | Read-only Rovo actions (the last two are previews) |
| `rovo:mcp` | `eightd-mcp` | The same 6 tools for outside AI clients |
| `graph:connector` | `eightd-quality-objects` | Teamwork Graph: part, machine, supplier-lot objects |

## D1 to D8 walkthrough (demo data)

The D2 draft is rule-based, not a language model: labelled lines ("Where found: ...") first, then simple
text patterns; anything not found stays "unknown - please fill in". Each step is approved in order by a
signed-in person.

- **D1 Team:** name the team and the champion; Approve.
- **D2 Problem:** press **Draft with 8D Coach** for a 5W2H draft (What, Where, When, Who, Why, How,
  How many); fill the unknowns; Approve.
- **D3 Containment:** record parts held and sorted; the panel shows the 24-hour clock (SQ-9: "Met 20 h").
- **D4 Root cause:** Rovo 8D Coach scaffolds a 5-Why from the problem and from approved root causes of
  similar past cases (each match cites its Jira key and Confluence root-cause pages); the team edits it.
- **D5 Corrective actions:** list actions; after Approve, **Create corrective actions** makes linked Jira
  work items (safe to press twice). Before Approve the button stays disabled.
- **D6 Implement and validate:** record the before/after evidence; Approve.
- **D7 Prevent recurrence:** other dies or lines, FMEA and control-plan updates; Approve.
- **D8 Close and customer report:** on the D8 tab pick a Confluence space and press
  **Generate customer report**. The page holds only the approved steps, each stamped with its approval
  date, and later runs update the same page.

## Install

Needs Node 22+, the Forge CLI (`npm i -g @forge/cli`) and an Atlassian developer account.

1. `npm install` and `npm --prefix static/eightd-ui install`
2. `npm run build` (builds the Custom UI into `static/eightd-ui/build`)
3. `npm test` (87 unit tests; latest output in `docs/test-output.txt`)
4. `forge register` (replaces the placeholder `app.id` in `manifest.yml`)
5. `forge lint`, then `forge deploy` and `forge install --product jira`

## Assistive use: a human approves every step

Eight-D is an assistant. It never decides anything on its own:
- Every D-step is approved by a signed-in person; the approver and date are stored.
  Steps are approved in order, and reopening a step reopens every later one.
- The 8D Coach and the "Draft with 8D Coach" button only fill text fields with a
  draft. A person reviews and edits it, then presses Approve.
- Facts that are not on the work item are left as "unknown"; nothing is invented.
- It talks about processes, parts, machines and lots. It never scores or ranks people.
- **Safety:** if the work item has the label `safety`, the panel shows
  "Safety-related: notify your quality manager" and the automation buttons are
  disabled. The agent replies with the same message and drafts nothing.

## Data flow

- **Storage:** 8D state is kept in Forge hosted storage (KVS) in the customer's
  Atlassian site, one record per work item (`8d:<issueId>`). A copy of each record is kept in
  Jira Forge app properties (`eightd.<issueId>`), which only the app itself can read. MCP tool
  calls run in the app's Confluence installation, whose KVS is separate, and read the copy.
- **Reads:** work items are read through the Jira REST API as the signed-in user,
  so nobody sees an 8D for a work item Jira hides from them.
- **No egress:** the manifest declares no external fetch permissions. No data
  leaves Atlassian's Forge platform.
- **Roles:** the customer is the Data Fiduciary (data controller) for the
  content of their work items and 8D reports. Eight-D (THATCHED Ltd) acts only
  as a processor, on the customer's instructions, inside Forge.
- **Scopes:** `read:jira-work`, `write:jira-work` (corrective-action work items),
  `read:jira-user`, `search:confluence`, `read:space:confluence`, `read/write:page:confluence`
  (customer report), `read/write:label:confluence` (root-cause pages), `storage:app`, and
  `write:object:jira`, `read:object:jira` and `delete:object:jira` for the Teamwork Graph connector
  (writing objects needs all three).

## For judges

- **Install:** use the judge install link on the Devpost page: Get app, pick your site, Install
  (Jira and Confluence both say "Installation successful"). If Jira says "Installation failed", press Install again.
- **Project:** a new site has no Jira project; create any one (for example key `SQ`).
- **Demo data:** Apps > 8D Overview, type the project key, press **Load demo data** once.
  You see "Demo ready: 10 work items" (SQ-1 ... SQ-10), plus 7 root-cause pages if you pick a Confluence space (0 if not).
  Then reload the page; SQ-7, SQ-8 and SQ-9 show as open.
- **Panel:** open SQ-9, press the app icon under the title, then **8D**: "Open: D7 Prevent
  recurrence", "6 of 8 steps approved", "Met · 20 h".
- **Your own text:** open the 8D panel of a new work item, press **Open full 8D**, approve D1 (any team
  names, **Approve D1**), go to D2, press **Draft with 8D Coach**, edit, press **Approve D2**.
- **Rovo (if your site has Rovo):** Ask Rovo > 8D Coach > "Draft the D2 problem statement for
  this work item".
- **MCP (any client with remote MCP + OAuth):** in admin.atlassian.com > your site > Site settings >
  Connected apps > Eight-D, open "View app details" on BOTH rows (Confluence and Jira) and click
  "Enable tools" under "Expose tools to MCP-compatible apps". Add the server
  `https://mcp.atlassian.com/forge/<appId>` (the App ID is on the Devpost page), for example
  `claude mcp add --transport http eightd <url>` in Claude Code, sign in, pick your site, Accept.
  Before you ask, run Eight-D once in Rovo Chat first (Ask Rovo > 8D Coach, any request): this records
  your consent (Atlassian bug ECO-2005, https://jira.atlassian.com/browse/ECO-2005).
  Ask "draft the problem statement for SQ-9" or "list open 8Ds". If the list is empty, open
  Apps > 8D Overview in Jira once and ask again.
- **Video (3:35):** https://youtu.be/Rm6OFwfckMs

All demo data is synthetic.

## Licence

MIT, Copyright (c) 2026 THATCHED Ltd. See LICENSE and THIRD-PARTY-LICENSES.md.
