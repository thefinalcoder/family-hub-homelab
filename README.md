# Mishriki Cloud

**A privacy-first, self-hosted family cloud and AI-enabled home portal.**

I built Mishriki Cloud to give my family a single, secure place to manage everyday life: photos, files, documents, shared calendars, groceries, reminders, household information, media, and smart-home access. Instead of sending family information to a collection of unrelated cloud services, I designed and operated a private homelab with a mobile-friendly application, centralized identity, and local AI inference.

This repository is a **sanitized engineering showcase**, not a production deployment or a copy of the family's data. It contains the application source, selected integration source, synthetic demonstration fixtures, and architectural documentation. All production domains, account identities, credentials, device identifiers, backups, data volumes, and live routing configuration are excluded.

## At a glance

| Scope | Implementation |
| --- | --- |
| Application | Next.js, React, TypeScript, Express, Node.js, Tailwind CSS |
| Infrastructure | Docker Compose, container networks, pinned service images, persistent volumes |
| Data and identity | PostgreSQL, Keycloak, OIDC, PKCE, encrypted server-side sessions |
| Private AI | Ollama, local Qwen model, structured intent extraction and confirmation |
| Integrations | CalDAV, Immich, Mealie, Home Assistant, WebRTC, Web Push |
| Network and operations | Tailscale, Cloudflare Access, HTTPS reverse proxy, Uptime Kuma, restic recovery |

The working homelab grew to **29 Compose service definitions, six database services, and 29 named volumes**. I kept the custom portal separate from the self-hosted applications it integrates, rather than reimplementing existing photo, file, media, and identity systems.

## What I built

- **Unified family PWA:** responsive home dashboard, calendar, shopping and meal-planning hub, family tree, activity feed, chores, household inventory, and service launcher.
- **Local AI assistant:** a hybrid deterministic parser and local LLM converts ordinary requests into bounded actions. A structured schema, explicit confirmation, validation, and authorization separate suggestions from writes.
- **Identity and access:** centralized family sign-in with Keycloak, OAuth authorization code flow with PKCE, JWT verification, application roles, account allowlisting, and origin-checked mutations.
- **State and concurrency:** relational tables and JSONB records in PostgreSQL, optimistic concurrency checks, transactions, and graph-cycle validation for family relationships.
- **Event-driven home features:** device status and receive-only video via Home Assistant and WebRTC, notification preferences, deduplication, quiet hours, and scheduled briefings.
- **Integrations and operations:** CalDAV event synchronization with ETag preconditions, a bounded album reader, grocery synchronization, service health summaries, encrypted backups, and recovery planning.

## Architecture

```mermaid
flowchart TB
    Member[Family member / mobile PWA] --> Access[Private network admission + HTTPS access]
    Access --> Gateway[Reverse proxy]
    Gateway --> Portal[Next.js + Express portal]
    Gateway --> Apps[Self-hosted app suite]
    Portal --> Identity[Keycloak / OIDC]
    Portal --> DB[(PostgreSQL)]
    Portal --> AI[Local Ollama inference]
    Portal --> Integrations[CalDAV / Photos / Recipes / Home Assistant]
    Integrations --> Apps
    Portal --> Push[Web Push notifications]
    DB --> Recovery[Encrypted backup and restore]
    Apps --> Recovery
    Apps --> Monitor[Service health monitoring]
```

The diagram uses logical components only; it does not reveal the live network topology or addresses.

## Engineering highlights

| Concern | Design |
| --- | --- |
| AI safety | Deterministic parsing for common intents; JSON-schema-constrained model output; three-minute, single-use confirmation before mutations; no camera feeds in the model prompt |
| Session persistence | AES-256-GCM encrypted records, hashed session lookup, refresh-token checks, secure cookies |
| Concurrent edits | PostgreSQL transactions, revision checks, CalDAV ETags, and conflict responses |
| Family privacy | Scoped photo access, role checks, generic notification payloads, no public family datasets |
| Home automation | Read-only camera discovery and receive-only WebRTC with bounded session lifetime |
| Reliability | Independent container services, health checks, failure handling, and documented backup/restore practices |

See [Architecture and implementation](docs/architecture.md) for the component breakdown and design tradeoffs.

## Explore locally

The public demo uses **invented, in-memory fixtures**. It does not need a real account, password, photo library, smart-home device, local model, or live family service.

Prerequisites: Node.js 22 and npm.

```bash
cd portal
npm ci
npm run build
cd ..
node demo/server.mjs
```

Open `http://127.0.0.1:4173`. The preview listens on loopback only and illustrates the UI with synthetic data. It is not a production server. Production-only operations and external service links are intentionally unavailable.

Run the dependency-free logic checks:

```bash
node --test tests/unit.mjs
```

## Repository layout

```text
portal/                 Next.js UI, Express APIs, AI and service integrations
integrations/shared_ring/ Illustrative Home Assistant adapter (no live devices)
demo/                   Loopback-only synthetic fixture preview
tests/                  Logic tests, mobile layout and integration reference
docs/                   Architecture, security boundaries and roadmap
```

## Current work and roadmap

The homelab is running on a single production host. I am extending it toward a cross-platform Windows/macOS architecture: GPU-accelerated inference on the desktop, a reachable local inference fallback, and a second application host. Automatic data failover is **planned, not yet implemented**; it requires application-consistent replication, independent coordination to avoid split-brain, and recovery testing.

**Built and maintained by [thefinalcoder](https://github.com/thefinalcoder).** Third-party applications and their respective models and integrations retain their own licenses and attribution. This showcase documents the custom orchestration and application work, not authorship of those third-party projects.

No credentials or real household information are required to explore this repository. Please do not point the demo at a real household or expose it as an authenticated service.
