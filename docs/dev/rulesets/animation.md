---
title: Animation Ruleset
when: tasks creating or editing animation, actions/clips, or animation export
---
# Animation Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Keyframes record current values.** Change the transform before inserting a key, or every frame is identical; set neutral poses explicitly rather than relying on a "clear transforms" op to produce a keyable neutral.
- **Poses are relative to the rest pose, not world space.** Author the rest pose for the most common state and size rotations to overcome the rest offset.
- **Before animating a bone, verify its rotation mode, local axes, and roll** against reference motion — local axes rarely align with world axes; test from the side view. For awkwardly-oriented bones, aim at a world-space target instead of guessing per-axis angles.
- **Keyframe the channel that matches each bone's rotation mode** (euler vs quaternion); a mismatched channel silently fails to animate.
- **Interpolation takes the shortest path.** Add intermediate keys for large rotations (roughly every 90° beyond 180°) so paths don't swing through the mesh.
- **Loop cleanly:** bridge back to the start with a transition pose rather than duplicating frame 1, which causes a visible pause.
- **On export, confirm clips are actually included and not duplicated:** clear any overriding active action, unmute clip tracks, dedupe, and verify the file grew to reflect the animation data.
- **Respect the rig's deformation range** — rotations beyond what the skinning supports warp the mesh; design within tested limits.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->
