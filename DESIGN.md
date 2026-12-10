# AI HR design system

AI HR leads candidates from an executive reception into a production-style interview studio. Inter, warm ivory `#FFFDF5`, charcoal `#262324`, and architectural finishes draw on the typography and palette of Bhoomi Builders. The candidate interface adds a centered live 3D host, angled boom microphone, softboxes, and olive acoustic detailing.

## Candidate journey

1. Reception identifies the role and offers entry or a direct path to setup.
2. Preparation gathers explicit AI processing consent before upload, and separate optional consent before requesting a microphone or camera. The microphone permission check releases the stream afterward. Candidates can type every answer.
3. The camera moves closer during preparation. At the start of the interview, the live studio opens at seated eye level. The same scene is available as a still in reduced-motion mode and on devices without WebGL.
4. The listening status, interviewer captions, transcript, typed answers, media controls, and end confirmation sit outside the 3D canvas. A candidate can retry a failed turn or report without overwriting previously submitted answers.
5. The assessment uses a score breakdown and transcript excerpts. The report supports a PDF download, and it preserves missing-evidence and human-review language.

## Room and performance

The real-time room and still renders were authored specifically for this project. The environment contains a furnished lobby, beveled walnut and limestone joinery, pivot doors, a saddle-leather bench and chair, a panoramic skyline, and an executive desk. PBR materials use a compressed original veneer texture, tuned roughness, and metallic finishes. A small environment map generated from area emitters provides architectural reflections. Direct lighting and soft shadows give the room depth.

The GLB uses Draco geometry compression, with a decoder served locally. The render loop runs on demand and camera parallax stops for the interview. Adaptive scene quality lowers pixel ratio on narrow or touch viewports and during sustained high frame cost. The lightweight setting also disables shadows and antialiasing. The interview studio loads independently, with a lighter frame rate and pixel ratio for compact screens. Reduced motion, graphics failure, and the still option use matching pre-rendered WebP images.

Maya is a fictional female 3D interviewer built from CC0 MakeHuman assets. She blinks and moves her head as the session progresses. Actual audio amplitude moves the jaw during provider speech when the browser can read the waveform. Groq Orpheus Hannah voices the interviewer by default, with the device voice as a fallback. The candidate journey uses device speech for optional guidance, while assessment reading begins on request. Browser speech synthesis does not expose audio samples to the page. Credits are bundled in `public/scenes/studio/ATTRIBUTION.txt`.

## HR and recovery

The HR workspace keeps the protected sign-in, job creation, candidate records, and invitation generation. Provider diagnostics show the latest usage headers observed by that browser. Candidate-facing screens omit provider quota and conversation-interest displays. The interview, transcript, report, privacy, and evaluation API contracts stay on their existing endpoints.

Native dialogs provide focus containment and Escape dismissal. Keyboard-accessible controls, written descriptions, focus outlines, status announcements, still scenes, captions, and typed answers are available independently of the 3D view.
