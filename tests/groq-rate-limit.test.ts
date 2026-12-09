import { describe, expect, it } from "vitest";
import { readGroqRateLimit } from "@/lib/groq-rate-limit";

describe("Groq rate-limit headers", () => {
  it("parses organization request and token limits", () => {
    const headers = new Headers({
      "x-ratelimit-limit-requests": "1000",
      "x-ratelimit-remaining-requests": "989",
      "x-ratelimit-reset-requests": "15m50.4s",
      "x-ratelimit-limit-tokens": "8000",
      "x-ratelimit-remaining-tokens": "7127",
      "x-ratelimit-reset-tokens": "6.547s",
    });
    const result = readGroqRateLimit(headers);
    expect(result).toMatchObject({
      limitRequests: 1000,
      remainingRequests: 989,
      resetRequests: "15m50.4s",
      limitTokens: 8000,
      remainingTokens: 7127,
      resetTokens: "6.547s",
    });
  });

  it("returns null when the provider supplies no limit headers", () => {
    expect(readGroqRateLimit(new Headers())).toBeNull();
  });
});
