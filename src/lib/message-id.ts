/**
 * Canonical message-id minter (Phase 4 anchor), panel side.
 *
 * Same opaque-string scheme as the backend (backend ID generator) and the
 * gateway (app/util/ids.py): `msg_<16 hex>`, the cross-repo contract. Every
 * panel-minted hub-chat message uses this so future features can anchor on a
 * stable, unique, immutable id (replaces the legacy Date.now() ms-int).
 */
export function newMessageId(): string {
  return "msg_" + globalThis.crypto.randomUUID().replace(/-/g, "").slice(0, 16);
}
