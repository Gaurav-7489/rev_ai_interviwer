import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CalendarDays, ChevronRight, ClipboardCheck, LogOut, Plus, Users } from "lucide-react";
import { cookieName, verifyAdminToken } from "@/lib/auth";
import { db } from "@/lib/db";

async function requireAdmin() {
  const jar = await cookies();
  if (!verifyAdminToken(jar.get(cookieName)?.value)) redirect("/admin/login");
}

async function createJob(form: FormData) {
  "use server";
  await requireAdmin();
  const owner = await db.user.findFirst(); if (!owner) throw new Error("Run the database seed first.");
  await db.job.create({ data: { ownerId: owner.id, title: String(form.get("title") || "").slice(0, 120), description: String(form.get("description") || "").slice(0, 4000), requiredSkills: String(form.get("skills") || "").slice(0, 1000), durationMinutes: Math.min(90, Math.max(10, Number(form.get("duration")) || 25)) } });
  revalidatePath("/admin");
}

async function createInvitation(form: FormData) {
  "use server";
  await requireAdmin();
  const jobId = String(form.get("jobId"));
  await db.interviewInvitation.create({ data: { jobId, token: crypto.randomUUID().replaceAll("-", ""), expiresAt: new Date(Date.now() + 7 * 86400000) } });
  revalidatePath("/admin");
}

export default async function AdminPage() {
  await requireAdmin();
  const [jobs, candidates, invitations] = await Promise.all([
    db.job.findMany({ include: { _count: { select: { candidates: true } } }, orderBy: { createdAt: "desc" } }),
    db.candidate.findMany({ include: { job: true, sessions: true }, orderBy: { createdAt: "desc" }, take: 12 }),
    db.interviewInvitation.findMany({ include: { job: true }, orderBy: { createdAt: "desc" }, take: 8 }),
  ]);
  return <main className="admin-page"><aside className="admin-nav"><div className="brand">AI <span>HR.</span></div><nav><a className="active" href="#overview"><ClipboardCheck size={17} /> Overview</a><a href="#jobs"><Plus size={17} /> Job openings</a><a href="#candidates"><Users size={17} /> Candidates</a><a href="#schedules"><CalendarDays size={17} /> Invitations</a></nav><form action="/api/auth/logout" method="post"><button><LogOut size={16} /> Sign out</button></form></aside><section className="admin-content"><header><div><h1>Recruitment workspace</h1><p>Human review remains the final decision point.</p></div><span className="sample-label">Local demonstration</span></header><section id="overview" className="admin-metrics"><div><span>Open roles</span><strong>{jobs.filter((j) => j.active).length}</strong></div><div><span>Candidates</span><strong>{candidates.length}</strong></div><div><span>Awaiting review</span><strong>{candidates.filter((c) => c.status === "AWAITING_HUMAN_REVIEW").length}</strong></div></section><section id="jobs" className="admin-section"><div className="section-title"><div><h2>Job openings</h2><p>The seeded role is sample configuration, not a real vacancy.</p></div></div><div className="job-list">{jobs.map((job) => <article key={job.id}><div><h3>{job.title}{job.isSample && <span>Sample</span>}</h3><p>{job.requiredSkills}</p><small>{job.durationMinutes} min · {job.difficulty.toLowerCase()} · {job._count.candidates} candidates</small></div><form action={createInvitation}><input type="hidden" name="jobId" value={job.id} /><button>Generate invitation <ChevronRight size={15} /></button></form></article>)}</div><details className="create-job"><summary><Plus size={16} /> Create job opening</summary><form action={createJob}><label>Job title<input name="title" required /></label><label>Description<textarea name="description" required /></label><label>Required skills<input name="skills" required /></label><label>Duration (minutes)<input name="duration" type="number" min="10" max="90" defaultValue="25" /></label><button>Create opening</button></form></details></section><section id="candidates" className="admin-section"><div className="section-title"><div><h2>Candidates</h2><p>Resume, transcript, and assessment records appear here after persisted sessions.</p></div></div>{candidates.length ? <div className="candidate-table">{candidates.map((candidate) => <div key={candidate.id}><strong>{candidate.name || "Unnamed candidate"}</strong><span>{candidate.job.title}</span><span>{candidate.status.replaceAll("_", " ").toLowerCase()}</span><span>{candidate.sessions.length} sessions</span></div>)}</div> : <div className="empty-admin">No candidate records yet. Generate an invitation to begin a persisted application.</div>}</section><section id="schedules" className="admin-section"><div className="section-title"><div><h2>Recent invitations</h2><p>Tokens expire after seven days and are stored separately from candidate records.</p></div></div>{invitations.length ? <div className="invitation-list">{invitations.map((invite) => <div key={invite.id}><span>{invite.job.title}</span><code>/invite/{invite.token}</code><small>Expires {invite.expiresAt.toLocaleDateString("en-IN")}</small></div>)}</div> : <div className="empty-admin">No invitations generated yet.</div>}</section></section></main>;
}
