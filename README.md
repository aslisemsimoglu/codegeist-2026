# Decision Drift

> Know when your decisions stop being valid.

Decision Drift is an Atlassian Forge app built for **Codegeist 2026**. It watches the Jira due dates your decisions rely on, tells you when a decision is no longer valid, and shows which other decisions are now at risk.

**Judges:** follow the [Judge Guide](docs/JUDGE_GUIDE.md) to install and test the app.

## The problem

Teams make decisions based on assumptions: "We can launch because the backend will be delivered by Jan 5." When that date moves in Jira, nobody goes back to check the decision or the plans built on top of it.

## How it works

1. **Record** a decision and the Jira due date it relies on.
2. **Link** it to the decisions it depends on.
3. **Change** the due date in Jira as usual. Decision Drift reacts to the update, and an hourly scan acts as a backup.
4. **See** which decision has drifted and which linked decisions are at risk.
5. **Review** the drifted decision through a Jira task created by the app.

| Status | Meaning |
| --- | --- |
| `VALID` | The assumption holds |
| `DRIFTED` | The decision's own assumption is broken |
| `AT_RISK` | Its own assumption holds, but a decision it depends on has drifted or is at risk |
| `UNKNOWN` | The value cannot be evaluated, for example because the issue has no due date |

## Where you use it

| Place | What it does |
| --- | --- |
| Jira: **Decision Drift** page | Decision list, health, details, history and manual checks |
| Jira: **Related Decisions** issue panel | Shows the decisions that rely on the open issue |
| Rovo agent: **Decision Drift Auditor** | Lists risks and explains stored decisions in chat |
| Confluence macro: **Decision Drift Health** | Shows decision health on a page |
| Teamwork Graph | Adds related Jira issues to the decision details |

Rovo and Confluence are optional. The main workflow runs in Jira.

## Technology

Atlassian Forge, UI Kit (React), Forge SQL, Jira Cloud REST API, Rovo agent and actions, Teamwork Graph, Node.js 24. The drift and risk engine is rule-based and written in TypeScript. The app does not call any external AI service.

## Privacy and permissions

- Decisions are shared inside a Jira project only after the author agrees.
- A user sees a project's decisions only if they can read **every** Jira issue monitored in that project.
- Background checks and review tasks use the Jira permissions of the decision's author.
- The Rovo agent is read-only and follows the same access rules.
- Review tasks use a generic title, so they do not reveal the decision.

| Scope | Why it is needed |
| --- | --- |
| `read:jira-work` | Read due dates and check access to issues |
| `write:jira-work` | Create review tasks |
| `read:graph:issue:jira` | Show related issues from Teamwork Graph |

## Current limits

- Assumptions can monitor Jira due dates only.
- Linked decisions must belong to the same Jira project.
- Up to 30 decisions and 25 monitored issues per project.
- Decisions cannot be edited or deleted yet.
- Review tasks stay open after a decision recovers, so the team can close them after the review.

## Development

Requirements: Node.js 24, npm, Forge CLI and access to the shared Forge app. Do not register a separate app.

```
cd app
npm ci
npm run typecheck:core
npm run build:core
npm run test:all
forge login
forge lint
forge deploy -e <your-environment>
forge install -e <your-environment>
```

Run `npm run build:core` before every deploy or tunnel, because the generated files are not stored in Git.

| Folder | Content |
| --- | --- |
| `app/src/core` | Drift and risk engine |
| `app/src/backend` | Resolvers, storage, monitoring and Rovo actions |
| `app/src/frontend` | Jira pages and Confluence macro |
| `app/tests` | Automated tests |
| `docs` | Judge guide, data contract and technical notes |

## Team

- Aslı Şemşimoğlu
- Beyza Nur Keskin

Codegeist 2026, category: **Apps for Business Teams**
