import { z } from "zod";

export const resumeProfileSchema = z.object({
  name: z.string().nullable(),
  education: z.array(z.string()),
  experience: z.array(z.string()),
  technicalSkills: z.array(z.string()),
  projects: z.array(z.string()),
  certifications: z.array(z.string()),
  achievements: z.array(z.string()),
  relevantExperience: z.string(),
});

export const interviewerReplySchema = z.object({
  spokenResponse: z.string().min(1).max(1200),
  stage: z.enum(["BACKGROUND", "RESUME", "PROJECTS", "TECHNICAL", "PROBLEM_SOLVING", "BEHAVIORAL", "CANDIDATE_QUESTIONS", "CONCLUSION"]),
  shouldEnd: z.boolean(),
  interestLevel: z.number().int().min(0).max(100),
});

export const messageSchema = z.object({
  role: z.enum(["assistant", "user"]),
  content: z.string().min(1).max(6000),
});

export const interviewRequestSchema = z.object({
  sessionId: z.string().uuid().optional(),
  resume: z.string().max(18000),
  jobTitle: z.string().min(1).max(200),
  messages: z.array(messageSchema).max(50),
  currentInterest: z.number().int().min(0).max(100).default(100),
  elapsedSeconds: z.number().min(0).max(36000).optional(),
});

export const assessmentSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  nextSteps: z.array(z.string()),
  competencies: z.array(z.object({
    name: z.string(),
    score: z.number().int().min(0).nullable(),
    maxScore: z.number().int().positive(),
    explanation: z.string(),
    evidence: z.array(z.string()),
    missingInformation: z.string().nullable(),
  })),
  advisoryNotice: z.string(),
});
