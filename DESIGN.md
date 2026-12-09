# AI HR Design System

## Direction

An understated executive interview room viewed from the candidate’s chair. The room is dimensional and cinematic, while the interface is deliberately quiet and instrument-like.

The default interview scene uses three matched project-owned photorealistic female-interviewer plates—idle, speaking, and resume review—under `public/images/interview-room-female-*-v1.png`, with the interviewer centered for safe desktop and portrait crops. The authored 3D room remains available from the scene control.

## Palette

- Chalk: `#f4f1ea`
- Warm wall: `#d8d3c9`
- Oak: `#8b6546`
- Walnut: `#4b3328`
- Charcoal: `#202826`
- Forest: `#376d57`
- Sage: `#8aa695`
- Ink: `#1d2624`
- Muted: `#66706c`

## Type

Use Manrope for interface text and Cormorant Garamond sparingly for the wordmark and room title. Numerals use tabular figures where time or progress is shown.

## Shape and depth

Controls are compact pills only when their function is transient. Panels use 14px radii and either a border or a shadow, not both. Depth comes from soft, downward-cast shadows, perspective, and the 3D scene.

## Motion

The interviewer breathes, blinks, nods, and speaks with restrained physical movement. Interface transitions follow the interview state; reduced-motion mode removes nonessential movement.

The photorealistic scene uses opacity and transform only: a seven-second attentive breathing drift, a 4.4-second speaking-gesture cycle, and a 220ms state crossfade using the shared strong ease-in-out curve. Resume review is a stable reading pose rather than decorative motion. Reduced motion selects the appropriate still state.

## Responsive behavior

Desktop preserves the first-person room composition. Small screens crop the room cinematically, lift controls above the safe area, and convert detail panels to bottom sheets without turning the interview into chat.

During an active interview, the top bar carries the ten-minute countdown and conversation-interest signal. Candidate speech is transcribed in the upper-right subtitle panel; interviewer speech is captioned across the lower scene. Every dock control includes a short visible label.
