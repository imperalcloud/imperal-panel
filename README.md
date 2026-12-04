<div align="center">

# 🐝 Imperal Panel (`imperal-panel`)

### Imperal — The Ecosystem for AI, Agents, and People.

**The open-source web workspace for [Imperal Cloud](https://imperal.io) — where people, autonomous AI agents, and modular cloud extensions work together in one unified, themeable interface. Powered by [ICNLI](https://icnli.org), rendered with [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) and [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens), and extended with [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk).**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg?style=flat-square)](LICENSE)
[![UI Kit: Apache-2.0](https://img.shields.io/badge/%40imperal%2Fui--kit-Apache--2.0-22c55e?style=flat-square)](https://github.com/imperalcloud/imperal-ui-kit)
[![Design Tokens: Apache-2.0](https://img.shields.io/badge/%40imperal%2Fdesign--tokens-Apache--2.0-22c55e?style=flat-square)](https://github.com/imperalcloud/imperal-design-tokens)
[![SDK: imperal-sdk](https://img.shields.io/badge/SDK-imperal--sdk-FFB800?style=flat-square)](https://github.com/imperalcloud/imperal-sdk)
[![Protocol: ICNLI](https://img.shields.io/badge/Protocol-ICNLI%20CC%20BY--SA%204.0-ff6b00?style=flat-square)](https://icnli.org)
[![Docs](https://img.shields.io/badge/Docs-docs.imperal.io-00afd7?style=flat-square)](https://docs.imperal.io)

[Live Panel](https://panel.imperal.io) · [Documentation](https://docs.imperal.io) · [Imperal Cloud](https://imperal.io) · [ICNLI Protocol](https://icnli.org) · [Security Policy](SECURITY.md)

</div>

---

## 🌐 Why Imperal Panel?

Modern AI tools scatter your work across disconnected chat windows, CLI scripts, admin dashboards, and brittle SaaS integrations. **Imperal — The Ecosystem for AI, Agents, and People** brings them into one open, composable workspace:

- **One Workspace for Humans & Agents:** Chat with **Webbee**, coordinate active agents and conversations, inspect live activity timelines, and manage extensions from a single web console.
- **Declarative Extension UI Without Frontend Boilerplate:** Every app built with [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk) renders rich cards, tables, forms, charts, and interactive dialogs automatically through [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) and [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens).
- **Bring Your Own LLM (BYOLLM):** Configure your own API key in Settings for supported providers — Anthropic, OpenAI, Google, or custom OpenAI-compatible endpoints — with per-purpose overrides (`Routing`, `Execution`, `Navigate`), thinking mode controls, connection/tool-calling tests, and server-side encrypted key storage.
- **Built-In Human-in-the-Loop Security:** Explicit two-step approval gates for sensitive actions, vault-backed secret storage, comprehensive activity audit trails, and role-based access control.
- **Multi-Surface Continuity:** Start a task in the web panel, continue in your terminal with [Webbee Code](https://github.com/imperalcloud/webbee-code) or [imperal-mcp](https://github.com/imperalcloud/imperal-mcp), and receive live updates on Telegram — all on one shared account.
- **White-Label & Multi-Theme Ready:** Full light/dark mode and agency theming driven by [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens) CSS custom properties.

---

## 🏗️ Ecosystem Architecture

Imperal Panel is the browser face of the modular Imperal open-source ecosystem:

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                      Imperal Panel (imperal-panel)                      │
│          Next.js · React 19 · TypeScript · Multi-Theme Workspace        │
├───────────────────────────────────┬─────────────────────────────────────┤
│        @imperal/ui-kit            │       @imperal/design-tokens        │
│ Declarative UINode -> React       │ Canonical CSS tokens, themes &      │
│ renderer (Apache-2.0)             │ semantic presets (Apache-2.0)       │
└──────────────────┬────────────────┴──────────────────┬──────────────────┘
                   │         HTTPS / SSE API           │
                   ▼                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         Imperal Cloud Gateway                           │
│        Auth · Sessions · Vault Secrets · Extension Registry · Billing   │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │
         ┌──────────────────────────┼──────────────────────────┐
         ▼                          ▼                          ▼
┌──────────────────┐      ┌──────────────────┐      ┌──────────────────┐
│   imperal-sdk    │      │   webbee-code    │      │   imperal-mcp    │
│ Python Cloud Apps│      │ Terminal Agent   │      │ IDE / CLI Bridge │
│   (AGPL-3.0)     │      │    (GPL-3.0)     │      │   (Open Source)  │
└──────────────────┘      └──────────────────┘      └──────────────────┘
```

### The Imperal Open-Source Ecosystem

Imperal Panel is built directly on top of — and designed to work seamlessly with — our open-source platform packages:

| Component | Repository | License | Role in the Ecosystem |
| :--- | :--- | :--- | :--- |
| **Imperal Panel** | [`imperalcloud/imperal-panel`](https://github.com/imperalcloud/imperal-panel) | **AGPL-3.0** | Web workspace for conversations, agents, extensions, BYOLLM, and team operations |
| **Imperal UI Kit** | [`imperalcloud/imperal-ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) | **Apache-2.0** | Declarative React component renderer (`DCard`, `DDataTable`, `DForm`, `DChart`, `DDialog`, `DAvatar`, and 40+ UI primitives) |
| **Imperal Design Tokens** | [`imperalcloud/imperal-design-tokens`](https://github.com/imperalcloud/imperal-design-tokens) | **Apache-2.0** | Canonical design tokens, accessible light/dark palettes, semantic utilities, and theme presets |
| **Imperal Quantum SDK** | [`imperalcloud/imperal-sdk`](https://github.com/imperalcloud/imperal-sdk) · [PyPI](https://pypi.org/project/imperal-sdk/) | **AGPL-3.0** | Zero-manifest Python SDK for building AI tools and extensions that render natively in Imperal Panel |
| **Webbee Code** | [`imperalcloud/webbee-code`](https://github.com/imperalcloud/webbee-code) · [PyPI](https://pypi.org/project/webbee/) | **GPL-3.0** | Open-source terminal coding agent connected to the same workspace and memory |
| **Imperal MCP** | [`imperalcloud/imperal-mcp`](https://github.com/imperalcloud/imperal-mcp) · [PyPI](https://pypi.org/project/imperal-mcp/) | **Open Source** | MCP bridge connecting Claude Code, Cursor, Codex, and other clients to Imperal Cloud |

---

## ✨ Key Features

- **Unified Workspace Rooms:** Switch cleanly between Conversations, Agents, Operations, Activity, Marketplace, and installed Extensions.
- **Live Streaming & Interactive Cards:** Real-time Server-Sent Events (SSE) streaming for agent responses, step activity timelines, interactive confirmation cards, and declarative UI rendered via [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit).
- **Extension Marketplace & Secret Manager:** Install community or private [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk) extensions and configure per-extension secrets without exposing credentials in browser state.
- **BYOLLM Settings Control:** Manage your own provider key in Settings (Anthropic, OpenAI, Google, or custom OpenAI-compatible endpoint), test connectivity and tool calling, configure per-purpose overrides (`Routing`, `Execution`, `Navigate`), and choose fallback behavior (`platform` or `error`).
- **Enterprise Theme & Brand System:** Built-in light and dark themes plus runtime agency theming powered by [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens).
- **Responsive Multi-Viewport Workspace:** Token-backed light/dark contrast scales and responsive layouts across desktop, tablet, and mobile viewports.

---

## 🗺️ Roadmap

Planned enhancements currently in development *(coming)*:

- **One-Click BYOLLM Onboarding & More Providers *(coming)*:** OpenRouter OAuth connection and Groq provider support.
- **Live Capability-Filtered Model Catalogs *(coming)*:** Dynamic model discovery replacing static provider dropdowns.
- **Expanded Role & Reasoning Controls *(coming)*:** Dedicated `main`, `quick`, `reasoning`, and `verification` model slots plus granular reasoning-effort selectors.

---

## 🚀 Quick Start (Local Development & Self-Hosting)

### Prerequisites

- **Node.js** `20+` and **npm** `10+`
- A running Imperal Gateway instance (or your Imperal Cloud API endpoint)
- Redis for session state

### 1. Clone and Install

```bash
git clone https://github.com/imperalcloud/imperal-panel.git
cd imperal-panel
npm ci
```

### 2. Configure Environment

Copy the example environment file and point it at your gateway and Redis instance:

```bash
cp .env.example .env.local
```

Inspect `.env.example` for the supported environment variables (gateway URL, public origin, Redis connection, optional analytics proxy URL, and session configuration). Never commit `.env.local`.

### 3. Run Locally

```bash
# Development server (http://localhost:3000)
npm run dev

# Type-check & unit tests
npx tsc --noEmit
npm test

# Production build
npm run build
npm start
```

---

## 🔒 Security & Trust by Design

Imperal Panel is designed for real operational work where safety and user control are non-negotiable:

- **Two-Step Consent & Approval Gates:** Sensitive, destructive, external, and billing-impacting actions require explicit human confirmation before execution.
- **Vault-Held Secrets:** API keys, extension credentials, and BYOLLM keys are stored encrypted server-side and are never returned in plaintext to browser storage or client JavaScript.
- **Audit Trail:** User and agent actions, approvals, and configuration changes are logged in a structured audit history.
- **PII & Secret Redaction:** Credentials, tokens, and sensitive fields are masked at boundaries to prevent accidental leakage.
- **Scoped Access & Tenant Isolation:** Role-based permissions, session verification, and strict per-user / per-tenant boundaries across all API routes.

Read our full [Security Policy (`SECURITY.md`)](SECURITY.md) or check [`/.well-known/security.txt`](https://panel.imperal.io/.well-known/security.txt).

---

## 🤝 Contributing & Licensing

Contributions, bug reports, and pull requests are welcome!

- **Imperal Panel** is free and open-source software licensed under the **GNU Affero General Public License v3.0 (`AGPL-3.0`)**. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full terms and third-party attributions.
- Our reusable UI and styling packages — [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) and [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens) — are permissively licensed under **Apache-2.0**, so you can freely adopt Imperal's declarative components and design system in any project.
- Extensions built with [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk) follow the open [ICNLI Protocol](https://icnli.org) (`CC BY-SA 4.0`).

---

<div align="center">

**Imperal — The Ecosystem for AI, Agents, and People.**  
Built with 💛 and 🐝 by [Imperal Cloud](https://imperal.io) and the open-source community.

</div>
