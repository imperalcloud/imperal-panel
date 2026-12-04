# Security Policy - Imperal Panel

Security and user sovereignty are foundational to **Imperal - The Ecosystem for AI, Agents, and People**. We welcome responsible vulnerability reports from security researchers, users, and contributors.

## Supported Versions

Only the latest release on the `main` branch of `imperal-panel` is actively supported with security updates.

| Version | Supported |
| :--- | :--- |
| Latest (`main`) | Yes |
| Older snapshots / forks | No - please upgrade to the latest `main` release |

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Instead, report vulnerabilities privately to:

- **Email:** `support@imperal.io`
- **RFC 9116 metadata:** `https://panel.imperal.io/.well-known/security.txt`

Please include:

1. A clear description of the vulnerability and its potential impact.
2. Step-by-step reproduction steps or a minimal proof of concept.
3. Affected URL, route, or commit hash, plus browser/OS details where relevant.

### Response Commitments

- **Acknowledgment:** Within **48 hours** of receipt.
- **Triage & Remediation Plan:** We aim to validate reports and share a remediation timeline within **5 business days**.
- **Coordinated Disclosure:** Please allow us reasonable time to release a fix before publishing technical details. We gladly credit researchers who follow coordinated disclosure (unless anonymity is preferred).

## Platform Security Features

Imperal Panel exposes and enforces user-facing security controls across the Imperal Cloud workspace:

- **Post-quantum hardened network:** Sovereign Wire, our own protocol.
- **Post-quantum protection of access credentials and tokens:** our own Vault-based certificate authority.
- **Two-Step Consent & Approval Gates:** High-impact, destructive, external, and billing-related actions require explicit user confirmation through interactive approval cards before execution.
- **Vault-Held Secrets:** User API keys (including Bring Your Own LLM credentials) and extension secrets are write-only from the browser, encrypted at rest in a dedicated secret vault, and never sent back in plaintext to client-side JavaScript.
- **Comprehensive Audit Trail:** Account actions, approvals, settings updates, and tool invocations are recorded in an auditable activity log.
- **PII & Secret Redaction:** Sensitive tokens, credentials, and personal identifiers are redacted across UI boundaries and logs.
- **Scoped Access Control & Tenant Isolation:** Authenticated sessions, role-based permissions, and tenant boundaries protect every workspace route and API proxy.
- **OAuth 2.0 & Standards-Based Auth:** Sign-in and supported third-party provider connections use standard OAuth 2.0 / PKCE flows without exposing user passwords to extensions.
- **Safe Rich Rendering:** Extension UIs render through [`@imperal/ui-kit`](https://github.com/imperalcloud/imperal-ui-kit) declarative primitives with HTML/Markdown sanitization rather than arbitrary untrusted script injection.

## Out of Scope

- Vulnerabilities in self-hosted environments caused by misconfigured reverse proxies, exposed Redis ports, or weak user-supplied credentials.
- Automated scanner noise or denial-of-service / volumetric load testing against `panel.imperal.io` without prior written authorization.
- Social engineering or phishing targeting Imperal personnel or users.

## Related Ecosystem Security Policies

- **Webbee Code:** [github.com/imperalcloud/webbee-code/blob/main/SECURITY.md](https://github.com/imperalcloud/webbee-code/blob/main/SECURITY.md)
- **Imperal UI Kit:** [github.com/imperalcloud/imperal-ui-kit](https://github.com/imperalcloud/imperal-ui-kit)
- **Imperal Design Tokens:** [github.com/imperalcloud/imperal-design-tokens](https://github.com/imperalcloud/imperal-design-tokens)
- **Imperal SDK:** [github.com/imperalcloud/imperal-sdk](https://github.com/imperalcloud/imperal-sdk)
- **Platform Security Documentation:** [docs.imperal.io/en/guides/audit-and-security](https://docs.imperal.io/en/guides/audit-and-security/)
