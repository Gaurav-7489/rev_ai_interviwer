# AI HR — Autonomous Virtual Interviewer

AI HR is a voice-led virtual interview application built around an immersive first-person office rather than a chatbot. A candidate submits a resume on the virtual desk, explicitly consents to data/media use, speaks with a stateful Groq-backed interviewer, and receives an evidence-bound advisory report. HR staff get a separately protected recruitment workspace.

This repository is a functional local-first implementation for a college final-year project. It does not fabricate AI output when Groq is unavailable: extraction still works, while provider-dependent interview and assessment actions return a visible configuration error.

## What works

- A real-time React Three Fiber reception and executive suite with moving doors and a first-person camera approach. At the seat, an articulated 3D human interviewer sits in a studio with practical lighting and a boom microphone.
- WebGL detection, reduced motion, and offline-rendered room images for the still scene.
- PDF, DOCX, and TXT extraction with file type/size validation and scanned-PDF guidance.
- Optional structured resume analysis through a server-only Groq client.
- Explicit 15-state interview state machine with persisted resume/transcript recovery.
- Hands-free turn taking: after each question the mic opens on its own, detects when the candidate starts and stops talking, and sends the answer for Groq Whisper transcription. Push-to-talk, captions, and typed answers remain available.
- A per-turn interview plan (resume, projects, technical, problem solving, behavioral, candidate questions, wrap-up) with a server-side guard that rejects repeated questions and strips stock filler phrases from Maya's replies.
- Spoken questions and follow-ups, captions, a candidate transcript, and a ten-minute session timer. The underlying transcript-only stop rule still concludes a conversation at 5%.
- Groq response-header diagnostics in the protected HR workspace show the last observed organization-wide usage snapshot in that browser.
- Camera preview with optional participation, stream cleanup, echo cancellation, and noise suppression.
- Evidence-bound structured assessment, “not assessed” handling, competency chart, transcript, and real client-generated PDF.
- Protected `/admin` route, seeded sample job, job creation, expiring invitation-token generation, candidate view, and SQLite persistence.
- Provider/configuration, permission, rate-limit, empty-audio, invalid-output, and network failure states.
- Responsive desktop/mobile UI, reduced-motion support, keyboard focus, and local fonts.

## Quick start

Requirements: Linux or macOS, Node.js 22+, npm, and an optional Groq API key for live AI/STT.

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`. The administration route is `http://localhost:3000/admin`.

The sample local login is `admin@aihr.local` / `change-me`. Change `ADMIN_PASSWORD` and `AUTH_SECRET` before exposing the app beyond your machine.

Run the configuration check after editing `.env`:

```bash
npm run setup:check
```

## Environment

Copy `.env.example` to `.env`. Never commit `.env`, resumes, API keys, or the SQLite database.

| Variable | Purpose | Default/example |
|---|---|---|
| `DATABASE_URL` | Prisma SQLite URL | `file:./dev.db` |
| `GROQ_API_KEY` | Server-only Groq credential | none |
| `GROQ_CHAT_MODEL` | Interview and assessment model | `openai/gpt-oss-20b` |
| `GROQ_STT_MODEL` | Speech recognition | `whisper-large-v3-turbo` |
| `GROQ_TTS_MODEL` | Optional Groq speech model | `canopylabs/orpheus-v1-english` |
| `GROQ_CHAT_FALLBACK_MODELS` | Models tried in order when the primary is rate-limited or out of tokens | `llama-3.3-70b-versatile,llama-3.1-8b-instant` |
| `GROQ_STT_FALLBACK_MODELS` | Speech models tried after the primary | `whisper-large-v3` |
| `BACKUP_AI_BASE_URL` / `BACKUP_AI_API_KEY` | Optional OpenAI-compatible backup provider, used only after every Groq attempt fails | none |
| `BACKUP_AI_CHAT_MODEL` / `BACKUP_AI_STT_MODEL` / `BACKUP_AI_TTS_MODEL` | Models for the backup provider; leave blank to skip that capability | none |
| `TTS_PROVIDER` | Voice output provider | `browser` |
| `AUTH_SECRET` | Signs admin session cookies | no production default |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Local administrator | sample values only |
| `APP_URL` | Local origin | `http://localhost:3000` |

The model defaults were checked against the [Groq model documentation](https://console.groq.com/docs/models), [speech-to-text guide](https://console.groq.com/docs/speech-to-text), and [text-to-speech guide](https://console.groq.com/docs/text-to-speech). They remain environment variables because provider availability changes.

### Reliability

An interview never stops because an AI service fails. Each AI request tries, in order: the primary Groq model, the Groq backup models (each has its own quota), then the optional backup provider. If all of them fail, the app continues with:

- scripted interview questions and a transcript-only report, marked as a fallback so no score is implied;
- the browser's voice when AI speech is unavailable;
- typed answers when speech-to-text is unavailable, with the microphone held rather than retried in a loop;
- a still image in place of the 3D scene if WebGL is lost.

## Architecture

```mermaid
flowchart LR
    Browser[Next.js client] -->|validated HTTPS requests| Routes[App Router API routes]
    Browser --> WebAudio[MediaRecorder + Web Audio]
    Browser --> Speech[Browser SpeechSynthesis]
    Browser --> Camera[Local MediaDevices preview]
    Routes --> Groq[Groq chat + Whisper]
    Routes --> Extract[PDF / Mammoth / TXT extraction]
    Routes --> Prisma[Prisma ORM]
    Prisma --> SQLite[(SQLite)]
    Admin[Protected HR workspace] --> Prisma
```

### Interview data flow

```mermaid
sequenceDiagram
    participant C as Candidate
    participant UI as Interview room
    participant API as Server routes
    participant G as Groq
    C->>UI: Consent and submit resume
    UI->>API: Resume file
    API->>API: Validate and extract text
    API->>G: Untrusted resume excerpt
    G-->>API: Validated structured facts
    API-->>UI: Resume text/profile
    C->>UI: Record answer
    UI->>API: Audio blob
    API->>G: Whisper transcription
    G-->>API: Transcript text
    API->>G: Job + resume + bounded history
    G-->>API: Structured next turn
    UI-->>C: Browser TTS + avatar speaking state
    UI->>API: Completed transcript
    API->>G: Evidence-bound assessment schema
    G-->>UI: Advisory report or explicit error
```

### Interview state machine

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> RESUME_UPLOADING
    RESUME_UPLOADING --> RESUME_PROCESSING
    RESUME_PROCESSING --> READY
    READY --> GREETING
    GREETING --> SPEAKING
    SPEAKING --> LISTENING
    LISTENING --> TRANSCRIBING
    TRANSCRIBING --> THINKING
    THINKING --> SPEAKING
    LISTENING --> PAUSED
    PAUSED --> LISTENING
    LISTENING --> COMPLETING
    COMPLETING --> REPORT_GENERATING
    REPORT_GENERATING --> COMPLETED
    COMPLETED --> IDLE
    THINKING --> RECONNECTING
    RECONNECTING --> THINKING
    IDLE --> ERROR
    ERROR --> READY
```

### Entity relationship diagram

```mermaid
erDiagram
    USER ||--o{ JOB : owns
    USER ||--o{ REVIEWER_NOTE : writes
    JOB ||--o{ EVALUATION_RUBRIC : defines
    JOB ||--o{ CANDIDATE : receives
    JOB ||--o{ INTERVIEW_INVITATION : issues
    CANDIDATE ||--o{ RESUME : submits
    CANDIDATE ||--o{ INTERVIEW_SESSION : attends
    CANDIDATE ||--o{ CANDIDATE_CONSENT : grants
    CANDIDATE ||--o{ INTERVIEW_SCHEDULE : has
    CANDIDATE ||--o{ REVIEWER_NOTE : receives
    INTERVIEW_SESSION ||--o{ INTERVIEW_MESSAGE : contains
    INTERVIEW_SESSION ||--o{ INTERVIEW_QUESTION : asks
    INTERVIEW_SESSION ||--o{ CAMERA_EVENT : records
    INTERVIEW_SESSION ||--o{ COMPETENCY_ASSESSMENT : evaluates
    INTERVIEW_SESSION ||--o| INTERVIEW_REPORT : produces
```

### Use cases

```mermaid
flowchart TB
    Candidate --> Submit[Submit/correct resume]
    Candidate --> Consent[Control media consent]
    Candidate --> Attend[Attend voice interview]
    Candidate --> Report[Read/download report]
    HR[HR administrator] --> Jobs[Manage job configuration]
    HR --> Invite[Generate invitations]
    HR --> Review[Review candidate evidence]
    HR --> Decision[Record human recruitment status]
    System[AI HR] --> Ask[Ask adaptive questions]
    System --> Assess[Generate advisory evidence]
    Assess -. never automatic .-> Decision
```

## API reference

| Method | Route | Function |
|---|---|---|
| `GET` | `/api/health` | Non-secret provider/config status |
| `POST` | `/api/resume` | Validate, extract, and optionally analyze resume |
| `POST` | `/api/interview` | Generate one validated interview turn |
| `POST` | `/api/transcribe` | Transcribe a bounded audio blob through Groq |
| `POST` | `/api/speech` | Generate the female interviewer voice through Groq Orpheus |
| `POST` | `/api/report` | Generate a validated evidence-bound assessment |
| `POST` | `/api/auth/login` | Create an HttpOnly signed admin session |
| `POST` | `/api/auth/logout` | Revoke the admin session cookie |

All AI routes fail closed: malformed model JSON is rejected by Zod and no substitute score or question is fabricated.

The candidate client records the provider’s rate-limit headers. The protected HR workspace displays the latest observed request and token snapshot from that browser.

## Security and privacy

- Groq keys are read only in Node server modules.
- Resume content and answers are delimited and explicitly treated as untrusted prompt data.
- Upload size and extension, request sizes, transcript count, and provider output are bounded.
- Admin cookies are HttpOnly, SameSite Strict, time-limited, and HMAC-signed.
- Camera processing is local. Raw webcam and audio recordings are not persisted.
- Reports exclude automatic hire/reject decisions and require human review.
- Appearance, emotion, honesty, eye movement, protected attributes, and accessibility needs are prohibited evaluation inputs.

For deployment, add an upstream rate limiter, CSRF protection for administrator mutations, encrypted object storage if original resumes must be retained, HTTPS, password hashing/identity-provider login, and a retention worker.

## Testing report

Verified on 9 December 2026:

- `npm run typecheck` — passed.
- `npm run lint` — passed.
- `npm test` — 4 unit tests passed (state transitions and provider schemas).
- `npm run build` — production build passed; all routes compiled.
- Prisma schema validation, SQLite push, and sample seed — passed.
- Desktop 1440×900 and mobile 390×844 browser renders — visually inspected.
- Consent dismissal, admin sign-in, protected-route redirect, seeded job render, health route, and browser console — manually checked with headless Chrome; no console/page errors in the final captures.
- Live Groq interview/STT/assessment — not executed because no API key was provided.
- Real camera/microphone hardware permission behavior — requires manual verification on the target demonstration laptop.

## Known limitations

- Voice capture currently uses an explicit record/stop control rather than production-grade continuous voice-activity detection. This is intentionally described as turn-based, not full duplex.
- The 3D interviewer uses head articulation, blinking, expressions, and audio-amplitude jaw movement. Browser SpeechSynthesis is available for setup guidance and for interviewer playback when Groq is unavailable. It does not expose a waveform to the app. Phoneme-level lip synchronization remains future work.
- Camera support currently covers permission, preview, on/off state, and disconnection fallback; MediaPipe face/multi-person/lighting checks are not yet included.
- Invitation tokens can be generated and stored, but a complete invitation redemption/email workflow is future work.
- Candidate interview persistence is represented in the relational schema; the browser demo keeps the active transcript in local storage and report in session storage. Wiring every live turn to an invitation-owned database session remains future work.
- Admin candidate status changes, reviewer notes, CSV export, schedules, and deletion are modeled but not all have UI controls in this build.
- The local credential login is suitable for a college demonstration, not an internet deployment.

These limitations are not silently mocked. Provider-dependent flows show explicit errors and preserve the candidate’s local transcript.

## Project abstract

AI HR explores whether a remote interview can preserve conversational flow without becoming a chat application. The system combines document extraction, bounded generative interviewing, request-based speech recognition, browser speech output, a lightweight 3D environment, and evidence-grounded assessment. Its design separates operational camera events from evaluation, rejects automatic employment decisions, and keeps a human administrator accountable for recruitment outcomes.

## Objectives

1. Create an immersive but low-cost interview experience that works on ordinary laptops.
2. Produce adaptive questions from real resume/job context rather than a fixed script.
3. Make every reported score traceable to transcript evidence or explicitly “not assessed.”
4. Demonstrate privacy-conscious media handling and server-side AI credentials.
5. Keep the architecture local-first and portable from SQLite to PostgreSQL.

## Future scope

- Calibrated local VAD with interruption support and echo-aware barge-in.
- MediaPipe Tasks Vision for local-only face presence, multiple-person, and lighting events.
- VRM avatar with open-licensed animation clips and phoneme visemes.
- Invitation redemption, persisted sessions, schedules, reviewer notes, exports, and retention deletion worker.
- Ollama and local Whisper adapters behind the provider interfaces.
- PostgreSQL production profile, object storage, OAuth/SSO, queue-backed assessment, and end-to-end Playwright media fixtures.

## Viva preparation

- **Why a state machine?** It prevents duplicate turns and impossible overlap such as recording while the interviewer is speaking.
- **Why browser TTS?** It provides a zero-cost baseline and keeps the interview usable without another paid provider.
- **Why structured output plus Zod?** Provider text is untrusted. Runtime schemas prevent malformed assessments from becoming application data.
- **Why are camera events excluded from scores?** Face visibility and lighting are operational signals affected by hardware, environment, and accessibility; they are not evidence of competence.
- **Why SQLite and Prisma?** SQLite simplifies a local demonstration; Prisma keeps the relational model and migration path compatible with PostgreSQL.
- **How is prompt injection addressed?** Resume/answer content is delimited, described as untrusted, excluded from system authority, and constrained by a version-controlled interviewer prompt.
- **Is the conversation streaming?** No. It is a reliable request-based turn pipeline and does not falsely claim full-duplex streaming.

## Useful commands

```bash
npm run dev          # local development
npm run build        # production compilation
npm run start        # run the production build
npm run lint         # ESLint
npm run typecheck    # strict TypeScript
npm test             # Vitest suite
npm run db:push      # sync local SQLite schema
npm run db:seed      # seed sample admin/job/rubric
npm run setup:check  # report missing or weak configuration
```

## Asset and license record

The executive suite mesh, furniture, veneer, skyline, and still renders were authored for this project. The Draco-compressed model and WebP renders live in `public/scenes`. The bundled Draco decoder is from the installed Three.js distribution and ships with its Apache 2.0 notice. Maya, the fictional 3D interviewer, adapts CC0 MakeHuman assets distributed by VRM Avatar Maker. The studio includes original furnishings and a matched fallback still. Inter is self-hosted under the SIL Open Font License. Attribution is available inside Scene settings. See [DESIGN.md](DESIGN.md) for the scene, design system, and fallback behavior.
