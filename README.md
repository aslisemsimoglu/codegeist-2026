# Decision Drift

> Keep decisions valid as the world around them changes.

Decision Drift is an intelligent decision monitoring and risk propagation
application built on Atlassian Forge for Codegeist 2026.

## Overview

Organizational decisions rely on assumptions that may become invalid
as projects, priorities, and business conditions evolve.

Decision Drift aims to continuously monitor these assumptions, detect
invalidated decisions, identify downstream risks, and initiate timely
reviews across the Atlassian ecosystem.

## Planned Capabilities

- Decision registration and assumption tracking
- Live Jira data integration
- Automated decision drift detection
- Dependency-aware risk propagation
- Decision health scoring and monitoring
- Proactive review task generation
- Confluence decision cards
- Rovo-powered Decision Auditor
- Teamwork Graph contextual enrichment

## Technology Stack

| Layer | Technology |
| --- | --- |
| Application platform | Atlassian Forge |
| Runtime | Node.js 24 |
| Target language | TypeScript |
| User interface | React and Forge UI Kit |
| Persistence | Forge SQL |
| Product integration | Jira and Confluence |
| Artificial intelligence | Rovo |
| Contextual intelligence | Teamwork Graph |
| Version control | Git and GitHub |

## Getting Started

### Prerequisites

- Git
- Node.js 24.22.1 or later within the 24.x release line
- npm
- Forge CLI 16.1.0
- An Atlassian developer account
- Access to the shared Forge application
- An Atlassian development site

### Local Development

Clone the repository:

    git clone https://github.com/aslisemsimoglu/codegeist-2026.git
    cd codegeist-2026

Install the application dependencies:

    cd app
    npm ci

Authenticate and validate the application:

    forge login
    forge lint

Deploy and install the application in your assigned development environment.

Do not create or register a separate Forge application.

## Repository Structure

| Directory | Purpose |
| --- | --- |
| `app/` | Forge application source code |
| `scripts/` | Local development utilities |
| `docs/` | Planned architecture and development documentation |
| `demo/` | Planned demonstration scenarios and assets |

## Development Workflow

- Create a dedicated branch for each feature or fix.
- Keep source code, documentation, and commit messages in English.
- Submit changes through pull requests.
- Review changes before merging into the main branch.
- Never commit credentials, API tokens, or local secrets.
- Use independent Forge development environments.

## Project Status

Active development.

The Forge application has been registered with initial Jira global page
and issue panel modules. Product capabilities are under development.

## Development Team

- Aslı Şemşimoğlu
- Beyza

## Hackathon

Atlassian Codegeist 2026

Target category: Business Teams
