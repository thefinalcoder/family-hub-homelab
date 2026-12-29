# Architecture and implementation

## Goal

Provide a single family experience over a collection of private, self-hosted services, without replacing mature software or making family information publicly accessible. The frontend is an installable, responsive web app; the Node.js backend acts as an integration and policy layer.

## Components

| Layer | Technologies | Purpose |
| --- | --- | --- |
| User experience | Next.js, React, TypeScript, CSS, PWA | Dashboard, navigation, calendar, chores, inventory, family records, and notifications |
| API layer | Express, Node.js, Helmet | Authentication, input validation, authorization, app integration, and error handling |
| Identity | Keycloak, OpenID Connect, PKCE, JOSE | Central sign-in, token checks, and explicit session lifecycle |
| Data | PostgreSQL, JSONB, SQL transactions | User preferences, encrypted sessions, relationship graph, records, activity, delivery tracking |
| Photos | Immich | Server-side, album-scoped integration |
| Files and calendar | Nextcloud, CalDAV, iCalendar | Shared storage, calendar reads, ETag-protected changes |
| Documents | Paperless-ngx | Document management and OCR |
| Kitchen | Mealie | Grocery and recipe integration |
| Streaming | Jellyfin | Existing family media service |
| Home automation | Home Assistant, Ring, WebRTC | Read-only smart-home adapter, health and connection state |
| Local AI | Ollama, Qwen, Open WebUI | Local inference and bounded assistant intents |
| Other services | BookStack, IT-Tools, AdGuard Home, Vaultwarden, Uptime Kuma | Knowledge base, utilities, DNS pilot, vault pilot, and health checks |
| Operations | Docker Compose, reverse proxy, Tailscale, Cloudflare Access, restic | Isolation, private access, orchestration, backup and recovery |

Some services are pilots rather than broadly enrolled family services. The repository does not include the live deployment manifest, reverse-proxy rules, secrets or service volumes. This deliberately protects the production environment.

## Local AI workflow

```mermaid
flowchart LR
  Request[User request] --> Parser[Deterministic parser]
  Parser --> Valid{Recognized intent?}
  Valid -->|Yes| Policy[Schema and authorization]
  Valid -->|No| Model[Local structured LLM]
  Model --> Policy
  Policy --> Preview[Preview proposed change]
  Preview --> Confirm{Explicit confirmation?}
  Confirm -->|Yes| API[Existing authorized write path]
  Confirm -->|No| Cancel[Discard]
```

The local LLM is not trusted to write arbitrary data or execute commands. The application extracts recognized intents, limits the allowed fields and routes mutations through the same validated paths used by the UI. Confirmation tokens are short-lived and one-use. The model never receives live camera streams.

## Data correctness

- Database-backed sessions use authenticated encryption and hashed lookup identifiers.
- Updates use revision checks and transaction boundaries so concurrent stale changes return conflicts.
- Creating family-tree links validates graph references and rejects cycles.
- Calendar edits use existing ETags; advanced calendar events are handled by the dedicated calendar application.
- Activity and notifications use separate records, per-user read state, and deduplicated deliveries.

## Deployment and resilience

The actual homelab is a containerized private environment with separate database and application volumes, service health monitoring, and an encrypted recovery process. The public repository contains a code reference and an isolated demo, not a recipe for accessing the production network.

For the next version I plan to test GPU inference separately, then provision an isolated second application stack and replay verified backups. Automatic promotion will require a single-writer coordination mechanism, data replication appropriate to each application, and tested identity/scheduler behavior. Copying a running database's files or starting two writable copies would not provide safe high availability.

## Tradeoffs

- Self-hosting offers data locality and integration flexibility, but increases operational and recovery responsibilities.
- A centralized identity layer reduces repeated sign-in and requires careful protection and recovery.
- Local inference keeps prompts inside the homelab, but its capacity depends on available CPU/GPU memory.
- The public demo intentionally uses fixtures rather than production services. It illustrates the interface without simulating security guarantees or real operational availability.

## Privacy boundaries

Nothing in this repository establishes access to a real household. The source references generic service names and illustrative ports, public dependency endpoints, and reserved example origins. Live member maps, camera and album IDs, access audience, credentials, TLS material, databases, logs, and routing configuration are not included. The cleaned source is a reference requiring a fresh, private configuration for any deployment.
