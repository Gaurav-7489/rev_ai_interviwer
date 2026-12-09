import { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";

const db = new PrismaClient();

async function main() {
  const user = await db.user.upsert({ where: { email: "admin@aihr.local" }, update: {}, create: { email: "admin@aihr.local", passwordHash: createHash("sha256").update("change-me").digest("hex"), role: "ADMIN" } });
  const existing = await db.job.findFirst({ where: { isSample: true } });
  if (!existing) {
    const job = await db.job.create({ data: { ownerId: user.id, title: "Junior Software Developer", description: "Sample local configuration for demonstrating an entry-level software engineering interview. This is not a real vacancy.", requiredSkills: "JavaScript, TypeScript, React, APIs, SQL, Git, problem-solving", difficulty: "JUNIOR", durationMinutes: 25, isSample: true } });
    await db.evaluationRubric.createMany({ data: [
      { jobId: job.id, competency: "Technical knowledge", weight: 30, guidance: "Accuracy and working understanding" },
      { jobId: job.id, competency: "Problem-solving", weight: 25, guidance: "Decomposition, tradeoffs, and verification" },
      { jobId: job.id, competency: "Project understanding", weight: 20, guidance: "Ownership and depth of explanation" },
      { jobId: job.id, competency: "Answer relevance", weight: 15, guidance: "Direct, structured responses" },
      { jobId: job.id, competency: "Role-specific knowledge", weight: 10, guidance: "Fit with configured responsibilities" },
    ] });
  }
}

main().finally(() => db.$disconnect());
