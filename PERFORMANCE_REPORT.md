# Performance Report — Vanguard Range (Phase 0)

> [!NOTE]
> Physical Android/iOS hardware profiling has **not** been executed inside this remote Linux VM. All FPS, 1% low, RAM, and thermal budget metrics for physical mobile tiers are strictly labeled `ESTIMATE — NEEDS_DEVICE_TEST`.

## Measured Build Output (VERIFIED_BY_RUN)
- `dist/index.html`: 11.49 kB (gzip: 3.07 kB)
- `dist/assets/index-BHMtAMKT.css`: 11.81 kB (gzip: 3.17 kB)
- `dist/assets/index-D2hZjqrC.js`: 77.57 kB (gzip: 24.86 kB)
- `dist/assets/three-C00Vak5U.js`: 466.14 kB (gzip: 116.31 kB)
- **Total Gzipped Initial Payload:** ~147.4 kB (raw ~567.0 kB)

## Mobile Budget Targets vs Current Status
| Profile Tier | Target FPS / Frame Time | 1% Low Target | Peak RAM Target | Draw Calls Target | Active Tris Budget | Measured Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Low (4 GB RAM)** | 30 FPS (<= 33.3 ms) | >= 24 FPS | <= 1.2 GB | <= 80–120 | <= 100k–150k | `ESTIMATE — NEEDS_DEVICE_TEST` |
| **Mid (6–8 GB RAM)** | 45–60 FPS (<= 22 / 16.6 ms) | >= 38 FPS | <= 1.8 GB | <= 180–250 | <= 250k–400k | `ESTIMATE — NEEDS_DEVICE_TEST` |
| **High (Flagship)** | 60–90 FPS (<= 16.6 / 11.1 ms) | >= 55 FPS | <= 2.8 GB | <= 350 | <= 500k+ | `ESTIMATE — NEEDS_DEVICE_TEST` |

## Phase 0 Engineering Guardrails Implemented
- Object pooling for bullet tracers and impact sparks (`ObjectPool`) with zero per-frame allocations on hot shot path.
- Graphics presets (`low`, `medium`, `high`) controlling DPR cap, shadow maps, fog distance, texture size, and particle pool caps.
- Shader pre-compilation (`renderer.compile`) during initialization to prevent first-shot stutter.
- Shared `BoxGeometry` / `PlaneGeometry` across enemy rigs and arena blocks to minimize geometry memory.
