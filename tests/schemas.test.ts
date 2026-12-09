import { describe, expect, it } from "vitest";
import { interviewerReplySchema, resumeProfileSchema } from "@/lib/schemas";
import { normalizeResumeProfile } from "@/lib/resume-profile";

describe("provider output validation", () => {
  it("accepts evidence-shaped interviewer replies", () => expect(interviewerReplySchema.safeParse({ spokenResponse: "Tell me about a project you owned.", stage: "PROJECTS", shouldEnd: false, interestLevel: 92 }).success).toBe(true));
  it("rejects incomplete resume analysis", () => expect(resumeProfileSchema.safeParse({ name: "A Candidate" }).success).toBe(false));
  it("normalizes object-shaped provider resume fields", () => {
    const profile = normalizeResumeProfile({
      candidateName: "A Candidate",
      education: [{ degree: "B.Tech", institution: "Example University" }],
      skills: ["TypeScript", "React"],
      projects: [{ title: "Interview platform", stack: ["Next.js", "SQLite"] }],
    });
    expect(profile.name).toBe("A Candidate");
    expect(profile.education[0]).toContain("B.Tech");
    expect(profile.technicalSkills).toEqual(["TypeScript", "React"]);
    expect(profile.projects[0]).toContain("Interview platform");
  });
});
