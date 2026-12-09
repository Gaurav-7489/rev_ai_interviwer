export type GroqRateLimit = {
  limitRequests: number | null;
  remainingRequests: number | null;
  resetRequests: string | null;
  limitTokens: number | null;
  remainingTokens: number | null;
  resetTokens: string | null;
  retryAfter: string | null;
  observedAt: number;
};

const numberHeader = (headers: Headers, name: string) => {
  const value = headers.get(name);
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function readGroqRateLimit(headers: Headers): GroqRateLimit | null {
  const limitRequests = numberHeader(headers, "x-ratelimit-limit-requests");
  const remainingRequests = numberHeader(headers, "x-ratelimit-remaining-requests");
  const limitTokens = numberHeader(headers, "x-ratelimit-limit-tokens");
  const remainingTokens = numberHeader(headers, "x-ratelimit-remaining-tokens");
  if (limitRequests === null && remainingRequests === null && limitTokens === null && remainingTokens === null) return null;
  return {
    limitRequests,
    remainingRequests,
    resetRequests: headers.get("x-ratelimit-reset-requests"),
    limitTokens,
    remainingTokens,
    resetTokens: headers.get("x-ratelimit-reset-tokens"),
    retryAfter: headers.get("retry-after"),
    observedAt: Date.now(),
  };
}

const forwardedHeaders = [
  "x-ratelimit-limit-requests",
  "x-ratelimit-remaining-requests",
  "x-ratelimit-reset-requests",
  "x-ratelimit-limit-tokens",
  "x-ratelimit-remaining-tokens",
  "x-ratelimit-reset-tokens",
  "retry-after",
] as const;

export function forwardGroqRateHeaders(headers: Headers) {
  const forwarded = new Headers();
  for (const name of forwardedHeaders) {
    const value = headers.get(name);
    if (value !== null) forwarded.set(name, value);
  }
  return forwarded;
}
