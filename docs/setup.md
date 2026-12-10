# Set up, deploy and check

## What you need

- Node 24 (`nvm use` reads `.nvmrc`). Node 22.12 or later runs the tests, but the Forge CLI needs 22.23.4+, 24.22.1+ or 26.12.1+.
- An Atlassian account and an API token for the Forge CLI.

The Forge CLI is installed inside this project. Always run it as `npx forge`, so it cannot be confused with any other program called `forge` on your machine (Foundry has one).

## First time

```bash
nvm use
npm install
npx forge login                 # asks for your Atlassian email and an API token
npx forge site provision        # only if you have no development site yet
npx forge register cold-tab     # writes a real app id into manifest.yml
npx forge deploy
npx forge install --product jira --site <your-site>.atlassian.net
```

`forge register` replaces the placeholder `app.id` in `manifest.yml`. Commit that change once, so the whole team deploys the same app.

After a change:

```bash
npm run check     # tests and manifest validation
npx forge deploy
```

`npx forge tunnel` runs your local code against the site while you work. `npx forge logs` shows what the functions logged.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs all automated tests. Needs no login and no network |
| `npm run validate` | Checks `manifest.yml` with Forge's own validator. Needs no login |
| `npm run check` | Both of the above |
| `npm run lint` | `forge lint`. Needs a login |

## Check it on a live site

None of these steps has been run yet. Tick them off on the first deploy and fix what fails.

### Phase 0: the app is there

- [ ] A work item shows a **Cold Tab** button, and the panel opens.
- [ ] **Apps → Cold Tab** opens the overview page.
- [ ] **Settings → Apps → Cold Tab settings** opens for a Jira admin.

### Phase 2: the main loop

- [ ] In Cold Tab settings, choose a project and select **Load sample data**. Three tickets are created.
- [ ] The three tickets show **Release**, **Hold** and **Reject**. The hold shows 58 min left of 12 h.
- [ ] Each sample ticket has its CSV file attached. (If not, see "Things most likely to need a fix".)
- [ ] Create a batch on the overview page. On a new ticket choose that batch, attach `sample-bad-handover.csv` downloaded from a sample ticket, and wait up to three minutes. A comment with the verdict appears.
- [ ] Attach the same file to another ticket for the same batch. The comment says it was already counted.
- [ ] Attach a file with a `Temp (°F)` column. The ticket gets a comment that explains the problem.
- [ ] Sign off the hold with a reason. The panel shows "Released" with the reason.
- [ ] Search with JQL: `coldTabVerdict = hold`. The hold ticket is found.

### Phase 3: custody and the feed

- [ ] The hold sample shows 0, 140 and 42 minutes for its three legs.
- [ ] On your own ticket, select **Edit handover times**, enter two legs and save. The table changes and the tab does not.
- [ ] Create a feed secret and choose a feed project. Send the example from [`feed.md`](feed.md) with `curl`. A ticket is opened.
- [ ] Send it with a wrong secret. The answer is 401 and nothing is created.

### Optional: block the Jira transition

In a company-managed project, edit the workflow, select the transition into your "Released" status, and add the validator **Cold Tab release sign-off**. Jira then refuses that transition until the decision has been signed in the panel.

If the workflow has statuses whose names contain "Released" or "Rejected", Cold Tab moves the ticket there on sign-off.

## Things most likely to need a fix on the first deploy

These parts follow the documentation but could not be run without a site:

1. **Attaching the sample CSV** (`attach` in `src/forge-io.js`). It sends a standard `FormData` body. If Jira refuses it, the sample tickets still show their verdicts; only the downloadable file is missing.
2. **Downloading an attachment** (`download` in `src/forge-io.js`). It asks for `redirect=false` so Jira returns the bytes directly.
3. **The chart.** It is a UI Kit `LineChart` with two extra lines for the limits.
4. **The storage query page size** (`PAGE` in `src/forge-io.js`). It is set to 20; raise it if Forge allows more.

## Where things are

| Path | Holds |
| --- | --- |
| `src/engine/` | The calculation. No Forge imports, no I/O, no AI |
| `src/core/` | App logic written against an `io` object: intake, tab, sign-off, custody, feed, sample data |
| `src/forge-io.js` | The only file that talks to Forge storage and the Jira REST API |
| `src/index.js` | Forge entry points: three resolvers, the trigger, the web trigger |
| `src/frontend/` | The three screens, in UI Kit |
| `test/` | Automated tests. `support.mjs` is an in-memory stand-in for storage and Jira |
