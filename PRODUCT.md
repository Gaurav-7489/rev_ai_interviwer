# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js App Router, React, TypeScript, Tailwind-compatible CSS, React Three Fiber, Zustand, Prisma, and SQLite. This stack is explicitly required by the supplied master brief.

## Users

- Candidates attending a voice-led virtual interview from a desktop or mobile browser.
- HR administrators configuring jobs, inviting candidates, and reviewing evidence-based assessments.
- College evaluators assessing the project as a functioning final-year software system.

## Product Purpose

AI HR makes a remote screening interview feel like entering a professional interview room. It combines resume analysis, a stateful voice interview, local camera-quality signals, and advisory assessment reports while keeping hiring decisions under human control.

## Positioning

The interview itself is the interface: a continuous, first-person virtual office rather than a chatbot, questionnaire, or generic recruiting dashboard.

## Operating Context

Candidates open an invitation, submit a PDF, DOCX, or TXT resume on the virtual desk, explicitly consent to media use, and complete a turn-based spoken interview. HR staff use a separate protected administration area. Local Linux development, SQLite, browser TTS, and a free-tier-compatible Groq integration are required.

## Capabilities and Constraints

- Resume extraction and structured analysis; resume text is treated as untrusted content.
- Groq-backed chat and Whisper-compatible transcription through server-only endpoints.
- Browser SpeechSynthesis is the no-cost default; optional Groq TTS remains configurable.
- Explicit interview state machine, persistent client recovery, permission/error handling, and typed-answer fallback.
- Local camera checks are operational signals only, never hiring evidence.
- Reports require transcript evidence and must not issue automatic hire/reject decisions.
- The experience must remain usable without WebGL, camera access, or paid services.
- API keys, raw audio, and webcam recordings are not stored by default.

## Brand Commitments

The product name is “AI HR.” The supplied reference image is binding for the first-person composition: warm neutral office, interviewer centered behind a natural wood desk, resume on the desk, candidate preview at lower right, and compact controls along the lower edge. Voice is calm, concise, transparent, and professional.

## Evidence on Hand

- The master development brief supplied as an attachment.
- The supplied interview-room reference image in the conversation.
- No customer claims, production benchmarks, live-provider results, or candidate data are available and none may be fabricated.

## Product Principles

1. The candidate speaks; the interface recedes.
2. Every assessment is evidence-bound and advisory.
3. Privacy and consent are visible, revocable, and conservative by default.
4. Graceful fallback is a product feature, not an error state.
5. The immersive room must never compromise interview reliability.

## Accessibility & Inclusion

Keyboard operation, captions, typed responses, reduced-motion behavior, strong contrast, permission-denial recovery, and camera-optional participation are required. The system must not infer protected or sensitive traits from appearance, voice, or behavior.
