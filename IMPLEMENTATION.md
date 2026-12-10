# AI HR cinematic frontend implementation

Branch `feat/cinematic-ai-hr`
Baseline `e945f621fee8bc7b37ee3bf412052571307f5a01`
Validation date 10 December 2026

## Application coverage

| Area | Implementation files | Result |
|---|---|---|
| Candidate reception and setup | `app/page.tsx`, `components/Brand.tsx`, `components/RoomBackdrop.tsx`, `app/globals.css` | Architectural reception, approach to the suite, skip and reduced motion, résumé upload, independent privacy and media consent, device checks |
| Executive suite | `components/InterviewRoom3D.tsx`, `components/RoomFocus.tsx`, `public/scenes/` | Original GLB, PBR materials, real-time camera and doors, window skyline, scene-detail settings, still-room fallback |
| Candidate interview | `app/page.tsx`, `components/InterviewDialog.tsx`, `hooks/use-interview-session.ts`, `hooks/use-audio-meter.ts`, `store/interview.ts` | Stable seated view, photographic interviewer, microphone and typed answers, captions, transcript, timer, local camera preview, end confirmation, completion and retries |
| Assessment | `app/report/page.tsx` | Advisory overview, score bars and missing evidence, transcript, downloadable PDF, empty state |
| HR | `app/admin/login/page.tsx`, `app/admin/page.tsx`, `app/admin/loading.tsx`, `components/ProviderDiagnostics.tsx` | Protected sign-in, existing job and invitation actions, candidate records, browser-local quota diagnostics |
| Shared paths | `app/error.tsx`, `app/not-found.tsx`, `app/icon.svg`, `DESIGN.md`, `README.md`, `eslint.config.mjs` | Branded errors and 404, unified design guide, asset notes, lint exclusion for third-party decoder distribution |

## Dependencies and assets

No npm dependencies were added. A narrow compatibility fix in `app/api/resume/route.ts` passes a Uint8Array to the existing PDF parser. The original parser rejected a valid test PDF when it received a Node Buffer. The upload route and response schema stay the same. The implementation uses the existing React Three Fiber, Drei, Three.js, Zustand, Lucide, and jsPDF dependencies. The approximately 294 KB Draco GLB contains the authored architecture and furnishings. The browser loads the compressed model and its decoder from the same origin. Offline architectural stills and the existing project-owned interviewer frames are delivered as WebP. The Draco distribution includes its Apache 2.0 license and credit in `public/scenes/draco/`.

## Verification

| Check | Baseline | Cinematic branch |
|---|---|---|
| `npm run lint` | Pass | Pass |
| `npm run typecheck` | Pass | Pass |
| `npm run test` | 7 passed | 7 passed |
| `npm run build` | Pass | Pass |

Chromium testing covered desktop at 1440 × 900, tablet at 820 × 1180, and mobile at 390 × 844. The run exercised real text résumé extraction, consent gates, microphone permission and recording, camera preview, permission-denial recovery, typed answers, captions, pause and resume, transcript, both end-dialog choices, completion, the report, and PDF download. Separate requests to the built resume endpoint passed PDF, DOCX, and TXT extraction. Browser testing also exercised the real SQLite-backed admin sign-in, job creation, invitation generation, diagnostics, and sign-out. The tablet tested the real missing-key API response and browser reload recovery. The mobile run forced the WebGL fallback and included an interview-turn failure and retry. Interview, speech, transcription, and assessment success responses used browser test fixtures. A browser media fixture supplied camera and microphone input.

The screenshot archive includes the real-time desktop reception, the still seated suite, and desktop, tablet, and mobile examples of preparation, devices, captions, recording, transcript, settings, recovery, completion, assessment, HR sign-in, and the HR workspace. The report and recruitment screenshots contain synthetic data from the isolated local test run.

## Remaining limitations

- Live Groq calls, human speech recognition, and physical camera and microphone behavior need verification with configured credentials and target hardware. The browser tests used intercepted provider responses and synthetic media.
- The interviewer uses the existing photo plates, with no rigged character or lip synchronization. Browser SpeechSynthesis remains available as a fallback and does not provide a waveform to the app.
- The real-time reception rendered in headless Chromium. The software renderer timed out during seated WebGL screenshot readback, so the seated architectural screenshot shows the still view. The 60 FPS target has not been benchmarked on physical desktop GPUs. The render loop sleeps between movements, lowers resolution if frame cost rises, and disables the enhanced depth pass on compact or low-quality profiles.
- The existing backend invitation redemption and candidate persistence limitations remain. Admin can generate invitation records, and the candidate interview restores its local draft and transcript in the same browser.
