<div align="center">

# 🐝 Imperal Panel (`imperal-panel`)

### Part of Imperal - The Ecosystem for AI, Agents, and People

**The open-source web workspace for Imperal Cloud: chat with Webbee, run modular Python extensions, coordinate agents, and approve sensitive actions in one themeable interface powered by ICNLI.**

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white)](https://react.dev)
[![Protocol: ICNLI](https://img.shields.io/badge/protocol-ICNLI-ff6b00)](https://icnli.org)
[![Docs](https://img.shields.io/badge/docs-imperal.io-00afd7)](https://docs.imperal.io)
[![Imperal Ecosystem](https://img.shields.io/badge/Imperal-Ecosystem-FFB800)](https://imperal.io)

[Live Panel](https://panel.imperal.io) · [Documentation](https://docs.imperal.io) · [ICNLI Protocol](https://icnli.org) · [Imperal Cloud](https://imperal.io) · [Security Policy](SECURITY.md)

</div>

---

## 🌐 One ecosystem, one workspace

Imperal is one ecosystem that unites AI, agents, and people, and [ICNLI](https://icnli.org) is the open protocol that ties every surface together. **Imperal Panel** is its browser workspace: the place where people chat with Webbee, track live agent work, browse and configure extensions built with [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk), and inspect every action before it runs.

What the panel brings together today:

- **One workspace for humans and agents.** Switch between Assistant chat, Conversations, Agents, Operations, Activity, Marketplace, and installed Extensions from a single shell.
- **Declarative extension UI without frontend boilerplate.** Extensions built with [`imperal-sdk`](https://github.com/imperalcloud/imperal-sdk) render cards, tables, forms, charts, timelines, and dialogs through [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) and [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens).
- **Human-in-the-loop approval gates.** Sensitive, destructive, external, and billing-related tool actions present interactive confirmation cards before execution.
- **Bring Your Own LLM (BYOLLM) in Settings.** Configure your own API key for Anthropic, OpenAI, Google, or a custom OpenAI-compatible endpoint, test connectivity and tool calling, set per-purpose overrides (`Routing`, `Execution`, `Navigate`), and choose fallback behavior.
- **Multi-surface continuity.** Start a task in the web panel, continue in your terminal with [Webbee Code](https://github.com/imperalcloud/webbee-code) or [imperal-mcp](https://github.com/imperalcloud/imperal-mcp), and follow progress on Telegram under one shared account.
- **White-label themes and dark mode.** Light, dark, and auto modes plus runtime agency theming driven by [`@imperal/design-tokens`](https://github.com/imperalcloud/imperal-design-tokens).

---

## 🏗️ Architecture

```text
+-----------------------------------------------------------------------+
|                    Imperal Panel (imperal-panel)                      |
|        Next.js 15 · React 19 · TypeScript · Multi-Theme Shell         |
+----------------------------------+------------------------------------+
|        @imperal/ui-kit           |       @imperal/design-tokens       |
| Declarative UINode -> React      | Canonical CSS tokens and themes    |
| renderer (Apache-2.0)            | (Apache-2.0)                       |
+----------------+-----------------+------------------+-----------------+
                 |           HTTPS / SSE API          |
                 v                                    v
+-----------------------------------------------------------------------+
|                         Imperal Cloud Gateway                         |
|      Auth · Sessions · Vault Secrets · Extension Registry · Billing   |
+----------------------------------+------------------------------------+
                                   |
       +---------------------------+---------------------------+
       v                           v                           v
+---------------+          +---------------+          +---------------+
|  imperal-sdk  |          |  webbee-code  |          |  imperal-mcp  |
| Python Apps   |          | Terminal Agent|          | IDE/CLI Bridge|
|  (AGPL-3.0)   |          |   (GPL-3.0)   |          | (GPL-3.0-only)|
+---------------+          +---------------+          +---------------+
```

---

## ✨ Shipped capabilities

- **Workspace rooms:** Conversations, Agents, Operations, Activity, Marketplace, Settings, Connections, and per-extension views.
- **Live SSE streaming and timelines:** Real-time streaming for assistant replies, step activity timelines, and interactive approval cards.
- **Extension marketplace and vault secrets:** Public marketplace browsing, app installation, and write-only per-extension secret configuration backed by the platform vault.
- **BYOLLM settings control:** Provider selection, encrypted key storage, connection and tool-calling checks, thinking mode controls, and per-purpose model overrides.
- **Responsive layout:** Accessible light and dark token scales tested across desktop, tablet, and mobile viewports.

---

## 🚀 Quick start (local development & self-hosting)

### Prerequisites

- **Node.js** `20+` and **npm** `10+`
- A running Imperal Gateway instance (or your Imperal Cloud API endpoint)
- Redis for session state

### 1. Clone and install

```bash
git clone https://github.com/imperalcloud/imperal-panel.git
cd imperal-panel
npm ci
```

### 2. Configure environment

Copy the example environment file and point it at your gateway and Redis instance:

```bash
cp .env.example .env.local
```

Review `.env.example` for gateway URLs, public app URL, Redis settings, optional first-party analytics variables (`ANALYTICS_PROXY_URL`, `NEXT_PUBLIC_ANALYTICS_SCRIPT_SRC`, `NEXT_PUBLIC_ANALYTICS_SITE_ID`), and session prefixes. Never commit `.env.local`.

### 3. Run and verify

```bash
# Development server (http://localhost:3000)
npm run dev

# Type-check and unit tests
npx tsc --noEmit
npm test

# Production build
npm run build
npm start
```

---

## 🔒 Security and privacy

- **Two-step consent:** High-impact, destructive, external, and billing actions require explicit confirmation through interactive approval cards.
- **Vault-held secrets:** User LLM keys and extension secrets are write-only from the browser and never returned in plaintext to client JavaScript.
- **Audit trail and redaction:** Account actions, approvals, settings updates, and tool invocations are logged with PII and secret redaction.
- **Post-quantum cryptography:** for the network and for access credentials and tokens - our own Sovereign Wire protocol and Vault-based certificate authority.
- **Vulnerability disclosure:** Report security issues privately to `support@imperal.io`; see [SECURITY.md](SECURITY.md) and [`/.well-known/security.txt`](public/.well-known/security.txt).

---

## 🌐 The Imperal ecosystem

Imperal is one ecosystem that unites AI, agents, and people. Imperal Panel is its web workspace.

| Part | What it is | License |
| :--- | :--- | :--- |
| [Imperal Cloud](https://imperal.io) | The platform: accounts, memory, apps, and the marketplace | Service |
| **[imperal-panel](https://github.com/imperalcloud/imperal-panel)** 📍 you are here | The open web workspace for people and agents | AGPL-3.0 |
| [Webbee Code](https://github.com/imperalcloud/webbee-code) | The open-source terminal coding agent | GPL-3.0-or-later |
| [imperal-mcp](https://github.com/imperalcloud/imperal-mcp) | Memory, a code map, undo, and a fact check for Claude Code, Cursor, Codex, Gemini CLI, and other MCP clients | GPL-3.0-only |
| [imperal-sdk](https://github.com/imperalcloud/imperal-sdk) | The Python SDK for apps and extensions | AGPL-3.0-only |
| [@imperal/ui-kit](https://github.com/imperalcloud/imperal-ui-kit) | The React renderer for declarative UI | Apache-2.0 |
| [@imperal/design-tokens](https://github.com/imperalcloud/imperal-design-tokens) | Shared design tokens and theme presets | Apache-2.0 |
| [ICNLI](https://icnli.org) | The open protocol of the ecosystem | CC BY-SA 4.0 |

---

## 📜 License

Imperal Panel is licensed under the **GNU Affero General Public License v3.0** (`AGPL-3.0`). See [LICENSE](LICENSE) and [NOTICE](NOTICE) for full license and attribution details.

<div align="center">

**Imperal - The Ecosystem for AI, Agents, and People.**  
Created by Valentin Scerbacov and built with 🐝 at [Imperal](https://imperal.io).

</div>
