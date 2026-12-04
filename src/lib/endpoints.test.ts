// internal peer URL requirement: the panel reaches the gateway, the Registry,
// sharelock and Redis over internal service network through one owner
// (src/lib/endpoints.ts). No source file carries a public address of our own
// hosts as a fallback; a missing variable fails loudly.
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { casesApiUrl, gatewayUrl, redisHost, registryUrl } from "./endpoints";

const OURS = /\b(104\.224\.88\.(155|156|158)|66\.78\.41\.(10|130))\b/;
const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
});

describe("endpoints", () => {
  it("no source file carries a public address of our hosts", () => {
    const hits = walk("src")
      .filter((p) => /\.(ts|tsx)$/.test(p) && !/\.test\./.test(p))
      .filter((p) => OURS.test(readFileSync(p, "utf8")));
    expect(hits).toEqual([]);
  });

  it.each([
    [gatewayUrl, "GATEWAY_INTERNAL_URL"],
    [registryUrl, "REGISTRY_URL"],
    [casesApiUrl, "SHARELOCK_API_URL"],
    [redisHost, "REDIS_HOST"],
  ] as const)("a missing %s fails loudly", (fn, name) => {
    delete process.env[name];
    expect(() => fn()).toThrow(`${name} is not set`);
  });

  it("reads at call time and drops a trailing slash", () => {
    process.env.GATEWAY_INTERNAL_URL = "http://gw.internal:8085/";
    expect(gatewayUrl()).toBe("http://gw.internal:8085");
    process.env.GATEWAY_INTERNAL_URL = "http://gw.other";
    expect(gatewayUrl()).toBe("http://gw.other");
  });
});
