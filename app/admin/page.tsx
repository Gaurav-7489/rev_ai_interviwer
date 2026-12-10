import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { CalendarDays, ChevronRight, ClipboardCheck, LogOut, Plus, Users } from "lucide-react";
import { ListenButton } from "@/components/ListenButton";
import { Brand } from "@/components/Brand";
import { ProviderDiagnostics } from "@/components/ProviderDiagnostics";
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
  return <main className="admin-page">
    <header className="workspace-top"><Brand /><div className="header-audio"><ListenButton text="This is the recruitment workspace. Review open roles, invitations, and candidate evidence. Hiring decisions remain with your team." /><form action="/api/auth/logout" method="post">
      <button className="button button--quiet"><LogOut size={16} /> Sign out</button>
    </form></div></header>
    <div className="workspace-layout">
      <aside className="workspace-nav">
        <nav aria-label="Recruitment workspace">
          <a href="#overview"><ClipboardCheck size={16} /> Overview</a>
          <a href="#jobs"><Plus size={16} /> Job openings</a>
          <a href="#candidates"><Users size={16} /> Candidates</a>
          <a href="#schedules"><CalendarDays size={16} /> Invitations</a>
        </nav>
      </aside>
      <div className="workspace-content">
        <header className="page-heading" id="overview">
          <p className="eyebrow"><span /> Administration</p>
          <h1>Recruitment workspace.</h1>
          <p>Manage interview preparation and review candidate evidence. Hiring decisions remain with your team.</p>
        </header>
        <dl className="workspace-metrics">
          <div><dt>Open roles</dt><dd>{jobs.filter((job) => job.active).length}</dd></div>
          <div><dt>Recent candidates</dt><dd>{candidates.length}</dd></div>
          <div><dt>Awaiting review</dt><dd>{candidates.filter((candidate) => candidate.status === "AWAITING_HUMAN_REVIEW").length}</dd></div>
        </dl>
        <section className="workspace-section" id="jobs">
          <h2>Job openings</h2>
          <div className="job-list">
            {jobs.map((job) => <article key={job.id}>
              <div><h3>{job.title}{job.isSample && <span className="sample-label">Sample</span>}</h3><p>{job.requiredSkills}</p>
                <small>{job.durationMinutes} min · {job.difficulty.toLowerCase()} · {job._count.candidates} candidates</small>
              </div>
              <form action={createInvitation}><input type="hidden" name="jobId" value={job.id} />
                <button className="button button--outline">Generate invitation <ChevronRight size={14} /></button>
              </form>
            </article>)}
            {!jobs.length && <p className="workspace-empty">No job openings yet.</p>}
          </div>
          <details className="workspace-disclosure">
            <summary>Create job opening</summary>
            <form action={createJob} className="job-form">
              <label>Job title<input name="title" maxLength={120} required /></label>
              <label>Duration (minutes)<input name="duration" type="number" min="10" max="90" defaultValue="25" /></label>
              <label>Description<textarea name="description" maxLength={4000} required /></label>
              <label>Required skills<input name="skills" maxLength={1000} required /></label>
              <button className="button button--primary">Create opening</button>
            </form>
          </details>
        </section>
        <section className="workspace-section" id="candidates">
          <h2>Candidates</h2>
          {candidates.length ? <div className="workspace-table">
            <table><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Sessions</th></tr></thead><tbody>
              {candidates.map((candidate) => <tr key={candidate.id}>
                <th scope="row">{candidate.name || "Unnamed candidate"}</th><td>{candidate.job.title}</td>
                <td>{candidate.status.replaceAll("_", " ").toLowerCase()}</td><td>{candidate.sessions.length}</td>
              </tr>)}
            </tbody></table>
          </div> : <p className="workspace-empty">No candidate records yet.</p>}
        </section>
        <section className="workspace-section" id="schedules">
          <h2>Recent invitations</h2>
          {invitations.length ? <div className="workspace-table">
            <table><thead><tr><th>Role</th><th>Invitation path</th><th>Expiry</th></tr></thead><tbody>
              {invitations.map((invite) => <tr key={invite.id}><th scope="row">{invite.job.title}</th><td><code>/invite/{invite.token}</code></td>
                <td>{invite.expiresAt.toLocaleDateString("en-IN")}</td></tr>)}
            </tbody></table>
          </div> : <p className="workspace-empty">No invitations generated yet.</p>}
        </section>
        <ProviderDiagnostics />
      </div>
    </div>
  </main>;
}
