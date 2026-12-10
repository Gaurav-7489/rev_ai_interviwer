# AI HR design system

AI HR leads candidates from an executive reception to a seated interview. The interface uses Manrope for controls and Cormorant Garamond for editorial headings. The color system uses ink black `#090B0D`, graphite `#181C20`, walnut `#4B3529`, champagne `#C6AA7D`, and bone `#EDEAE3`. All candidate and HR surfaces use the same palette, typography, and focus styles.

## Candidate journey

1. Reception identifies the role and offers entry or a direct path to setup.
2. Preparation gathers explicit AI processing consent before upload, and separate optional consent before requesting a microphone or camera. The microphone permission check releases the stream afterward. Candidates can type every answer.
3. The interview camera passes through the opening suite doors and settles at seated height. The default photographic portrait then takes over while the same interview session continues. Candidates can choose to stay in the architectural view.
4. The listening status, interviewer captions, transcript, typed answers, media controls, and end confirmation sit outside the 3D canvas. A candidate can retry a failed turn or report without overwriting previously submitted answers.
5. The assessment uses a score breakdown and transcript excerpts. The report supports a PDF download, and it preserves missing-evidence and human-review language.

## Room and performance

The real-time room and still renders were authored specifically for this project. The environment contains a furnished lobby, beveled walnut and limestone joinery, pivot doors, a saddle-leather bench and chair, a panoramic skyline, and an executive desk. PBR materials use a compressed original veneer texture, tuned roughness, and metallic finishes. A small environment map generated from area emitters provides architectural reflections. Direct lighting and soft shadows give the room depth. In the seated 3D view, compatible desktop GPUs can apply a small depth-of-field pass focused near the desk and depth-based contact shading. The pass drops out at low adaptive resolution.

The GLB uses Draco geometry compression, with a decoder served locally. The render loop runs on demand and camera parallax stops for the interview. Adaptive scene quality lowers pixel ratio on narrow or touch viewports and during sustained high frame cost. The lightweight setting also disables shadows and antialiasing. The photographic interview uses no WebGL renderer. Reduced motion, graphics failure, and the still option use pre-rendered architectural WebP images.

The existing project-owned interviewer images are retained and served as smaller WebP equivalents. They crossfade among listening, speaking, and review poses. When measurable PCM audio is available, a Web Audio amplitude meter visualizes the recorded answer or provider speech stream. Browser speech synthesis does not expose PCM to the page.

## HR and recovery

The HR workspace keeps the protected sign-in, job creation, candidate records, and invitation generation. Provider diagnostics show the latest usage headers observed by that browser. Candidate-facing screens omit provider quota and conversation-interest displays. The interview, transcript, report, privacy, and evaluation API contracts stay on their existing endpoints.

Native dialogs provide focus containment and Escape dismissal. Keyboard-accessible controls, written descriptions, focus outlines, status announcements, still scenes, captions, and typed answers are available independently of the 3D view.
