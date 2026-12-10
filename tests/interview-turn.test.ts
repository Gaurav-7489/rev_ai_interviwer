import { describe, expect, it } from "vitest";
import { repeatsEarlierQuestion, turnNotes, turnPlan, unslop, wantsRepeat, type Turn } from "@/lib/interview-turn";

const history: Turn[] = [
  { role: "assistant", content: "Hi, I'm Maya. I saw you built a React dashboard for inventory tracking. What was your part in it?" },
  { role: "user", content: "I built the frontend." },
];

describe("interview turn guard", () => {
  it("catches a reworded repeat of an earlier question", () => {
    expect(repeatsEarlierQuestion("Okay. So what was your part in the React inventory tracking dashboard?", history)).toBe(true);
  });
  it("lets a new question through", () => {
    expect(repeatsEarlierQuestion("How would you find out why a page loads slowly?", history)).toBe(false);
  });
  it("detects a request to repeat", () => {
    expect(wantsRepeat("Sorry, can you repeat that?")).toBe(true);
    expect(wantsRepeat("I used Redux to keep state in one place and repeated the pattern elsewhere in the codebase for every feature we shipped that quarter")).toBe(false);
  });
});

describe("turn plan", () => {
  it("advances with each answer", () => {
    expect(turnPlan([], 0).stage).toBe("RESUME");
    const four = Array.from({ length: 4 }, () => history).flat();
    expect(turnPlan(four, 120).stage).toBe("TECHNICAL");
  });
  it("wraps up near the time limit", () => {
    expect(turnPlan(history, 480).stage).toBe("CANDIDATE_QUESTIONS");
    expect(turnPlan(history, 560).final).toBe(true);
  });
  it("lists questions already asked", () => {
    expect(turnNotes(history, 60).text).toContain("What was your part in it?");
  });
});

describe("unslop", () => {
  it("removes stock praise openers", () => {
    expect(unslop("Great answer! Thanks for sharing that. How did you test it?")).toBe("How did you test it?");
    expect(unslop("That's a really interesting approach. Why Postgres over Mongo?")).toBe("Why Postgres over Mongo?");
  });
  it("cleans formatting the voice would read aloud", () => {
    expect(unslop("So **caching** — how would you invalidate it?")).toBe("So caching, how would you invalidate it?");
  });
  it("keeps short replies intact", () => {
    expect(unslop("Got it.")).toBe("Got it.");
  });
});
