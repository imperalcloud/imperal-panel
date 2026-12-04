import '@testing-library/jest-dom/vitest';

// Peers over internal network are required (src/lib/endpoints.ts, no public
// fallback); tests never reach them, so they get inert addresses.
process.env.GATEWAY_INTERNAL_URL ??= "http://gw.test";
process.env.REGISTRY_URL ??= "http://registry.test";
process.env.SHARELOCK_API_URL ??= "http://cases.test";
process.env.REDIS_HOST ??= "127.0.0.1";

if (typeof globalThis.EventSource === "undefined") {
  class MockEventSource {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 2;
    readyState = 1;
    url: string;
    onopen: ((ev: Event) => void) | null = null;
    onmessage: ((ev: MessageEvent) => void) | null = null;
    onerror: ((ev: Event) => void) | null = null;
    constructor(url: string) {
      this.url = url;
    }
    addEventListener() {}
    removeEventListener() {}
    close() {
      this.readyState = 2;
    }
  }
  (globalThis as any).EventSource = MockEventSource;
}
