// Where the panel reaches the other Imperal services -- one place.
// Values come only from .env.local: the gateway, the Registry, sharelock and
// Redis are reached over the private service network. Read at
// call time (never at import, so `next build` needs none of them). No public
// fallback: a missing variable fails loudly (internal peer URL requirement).
const required = (name: string): string => {
  const v = (process.env[name] || "").trim().replace(/\/+$/, "");
  if (!v) throw new Error(`${name} is not set`);
  return v;
};

export const gatewayUrl = (): string => required("GATEWAY_INTERNAL_URL");
export const registryUrl = (): string => required("REGISTRY_URL");
export const casesApiUrl = (): string => required("SHARELOCK_API_URL");
export const redisHost = (): string => required("REDIS_HOST");
