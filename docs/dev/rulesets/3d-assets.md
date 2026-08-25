---
title: 3D Assets Ruleset
when: tasks creating or modifying 3D models, materials, textures, or asset import/export
---
# 3D Assets Ruleset
<!-- BASELINE v5.1.0 — refreshed by dev-upgrade-docs; do not hand-edit this zone -->
- **Real-world scale, consistent units.** Agree on the unit (1u = 1m unless the engine dictates otherwise) and model to it; fix scale at source, never with engine-side scale hacks.
- **Deliberate origins/pivots.** Place the origin where the engine will rotate/snap from (feet for characters, hinge for doors, center-bottom for props).
- **Apply transforms before export.** Rotation/scale baked to identity; no negative scales (they flip normals downstream).
- **Name for the pipeline.** Lowercase kebab or snake, no spaces/unicode; meshes, materials, and textures share a stem (`crate-wood`, `crate-wood_albedo`).
- **Budgets are part of the spec.** Poly count, texture resolution, and material count per asset class live in Project Additions; check before authoring, not after import.
- **Topology serves deformation.** Quads where it bends, triangulate at export; no n-gons into the engine.
- **UVs: no overlaps in lightmap channels; consistent texel density within an asset class.** Overlaps corrupt bakes; mismatched density reads as blur next to crisp.
- **Export via a runbook.** Every engine import path (formats, axes, flags) is a runbooks/ entry — follow it, and update it when the pipeline changes.
- **Preserve an imported asset's existing materials/textures.** Never replace baked PBR maps with procedural or solid materials unless asked — in Blender, check for image-texture nodes before authoring new materials; a textured model that exports far smaller than its source has lost its maps.
- **Reduce dense imported/AI/scanned meshes by edge-collapse decimation, not remeshing.** Voxel/quad remesh replaces the surface and destroys captured detail at any resolution; decimation removes edges while keeping the shape.
<!-- END BASELINE -->

## Project Additions

<!-- Project rules and promoted learnings go below. Upgrades never touch this zone. -->
