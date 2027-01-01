# Known Issues — Vanguard Range (Phase 0)

| ID | Severity | Description | Reproduction / Status |
| :--- | :---: | :--- | :--- |
| **KI-001** | `P1 Major` | Physical Android/iOS touch ergonomics, thermal throttling, FPS, and RAM have not been measured on real hardware. | Remote Linux VM only. Status: `NEEDS_DEVICE_TEST`. |
| **KI-002** | `P2 Minor` | Procedural box-rig characters and synthesized oscillator SFX are temporary Phase 0 dev assets. | Phase 1 replaces with skinned GLB rigs and spatial audio stems. |
| **KI-003** | `P2 Minor` | Enemy AI uses geometric circle pushout + tangential corner slide rather than a full A*/NavMesh graph. | Adequate for open proving-ground layout; complex indoor maps require NavMesh in Phase 1/2. |
| **KI-004** | `P2 Minor` | Full dynamic resolution scaling (DRS) feedback loop based on rolling frame-time is not yet automated; users switch presets manually. | Planned for Phase 2. |
| **KI-005** | `P2 Minor` | Changing `graphicsPreset` live updates DPR/shadows/fog/contact shadow, while procedural texture resolution (`textureSize`) applies on next page load. | Safe current behavior; live texture regeneration deferred to Phase 2. |
| **KI-006** | `P2 Minor` | `npm install` reported 6 audit vulnerabilities in transitive dev tooling (esbuild/vite ecosystem) and blocked esbuild postinstall scripts under npm 12. Production build & Vitest run cleanly. | Monitor during Phase 4 release hardening. |
