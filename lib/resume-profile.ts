import { resumeProfileSchema } from "@/lib/schemas";

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as UnknownRecord : {};
}

function readable(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(readable).filter(Boolean).join(", ");
  const record = asRecord(value);
  return Object.entries(record)
    .map(([key, item]) => {
      const text = readable(item);
      return text ? `${key.replace(/([A-Z])/g, " $1").replaceAll("_", " ")}: ${text}` : "";
    })
    .filter(Boolean)
    .join(" · ");
}

function stringList(...values: unknown[]) {
  const selected = values.find((value) => value !== undefined && value !== null);
  if (selected === undefined || selected === null) return [];
  const items = Array.isArray(selected) ? selected : [selected];
  return items.map(readable).filter(Boolean);
}

export function normalizeResumeProfile(value: unknown) {
  const input = asRecord(value);
  const candidateName = input.name ?? input.candidateName ?? input.fullName;
  const normalized = {
    name: typeof candidateName === "string" && candidateName.trim() ? candidateName.trim() : null,
    education: stringList(input.education, input.academicBackground),
    experience: stringList(input.experience, input.workExperience, input.employment),
    technicalSkills: stringList(input.technicalSkills, input.skills, input.technologies),
    projects: stringList(input.projects, input.projectExperience),
    certifications: stringList(input.certifications, input.certificates),
    achievements: stringList(input.achievements, input.professionalAchievements),
    relevantExperience: readable(input.relevantExperience ?? input.summary ?? ""),
  };
  return resumeProfileSchema.parse(normalized);
}
