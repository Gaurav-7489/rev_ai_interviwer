import { describe, it, expect, vi } from "vitest";
import { POST as interview } from "../app/api/interview/route";
import { POST as report } from "../app/api/report/route";

vi.mock("@/lib/groq", () => ({ getGroq: () => { throw new Error("provider unavailable"); }, parseJsonObject: JSON.parse }));
const request = (body: unknown) => new Request("http://localhost", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

describe("provider outage fallbacks", () => {
  it("continues an interview and ends at its planned limit", async () => {
    const base = { resume: "", jobTitle: "Developer", currentInterest: 100 };
    const first = await (await interview(request({ ...base, messages: [] }))).json();
    expect(first.fallback).toBe(true);
    expect(first.spokenResponse).toContain("?");
    expect(first.shouldEnd).toBe(false);
    const end = await (await interview(request({ ...base, messages: [{ role: "assistant", content: first.spokenResponse }, { role: "user", content: "My answer" }], elapsedSeconds: 550 }))).json();
    expect(end.shouldEnd).toBe(true);
  });
  it("returns an honest unscored report", async () => {
    const result = await (await report(request({ jobTitle: "Developer", resume: "", transcript: [{ role: "assistant", content: "Tell me more?" }, { role: "user", content: "I built a website." }] }))).json();
    expect(result.fallback).toBe(true);
    expect(result.competencies.every((item: { score: number | null }) => item.score === null)).toBe(true);
    expect(result.advisoryNotice).toContain("fallback");
  });
});
