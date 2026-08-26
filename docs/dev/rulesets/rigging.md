---
title: Rigging Ruleset
when: tasks creating or modifying skeletons, skinning/weights, or character rigs
---
# Rigging Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Set bone orientation and roll before binding.** Never change them after — weights bind to the original deformation axes, so altering them post-skin twists the mesh. In Blender, changing bone roll after weight painting distorts limbs.
- **Don't move bones after binding; re-derive the rest pose instead.** Editing bone positions post-skin breaks the bind — reload rather than patch it. In Blender, pose the armature then apply the pose as the new rest, which rebinds the mesh; if the applied rest under-deforms, bake the posed mesh via the evaluated depsgraph and re-bind.
- **Automatic weighting tracks mesh quality.** It needs clean, manifold, ideally quad topology with UVs, and fails on all-triangle or non-manifold meshes (typical of AI/scan imports). Check topology first; fall back to position/proximity-based weights for poor meshes.
- **Aim each bone to match the mesh's facing.** A bone pointed opposite the mesh makes that part (foot, head, hand) point or articulate the wrong way — verify each bone's aim against the mesh's forward before skinning. (Bend *direction* is a separate concern — that's roll, above.)
- **Cap bone influences per vertex to the engine limit.** Skinning beyond the cap (commonly 4 for glTF; confirm against the project's budgets) is silently dropped on export, changing deformation.
- **Mark deform bones and name by convention.** Flag which bones deform/export versus which are helpers, and use the left/right suffix the target engine expects.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->
