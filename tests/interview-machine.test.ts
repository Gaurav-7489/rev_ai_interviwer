import { describe, expect, it } from "vitest";
import { canTransition } from "@/lib/interview-machine";

describe("interview state machine", () => {
  it("allows the reliable happy path", () => {
    expect(canTransition("IDLE", "RESUME_UPLOADING")).toBe(true);
    expect(canTransition("RESUME_PROCESSING", "READY")).toBe(true);
    expect(canTransition("LISTENING", "TRANSCRIBING")).toBe(true);
    expect(canTransition("REPORT_GENERATING", "COMPLETED")).toBe(true);
  });
  it("rejects race-prone and invalid jumps", () => {
    expect(canTransition("IDLE", "SPEAKING")).toBe(false);
    expect(canTransition("THINKING", "TRANSCRIBING")).toBe(false);
    expect(canTransition("COMPLETED", "LISTENING")).toBe(false);
  });
});
