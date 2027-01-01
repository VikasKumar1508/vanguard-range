# Known Issues — Vanguard Range v3.0.0

| ID | Severity | Description | Reproduction / Status |
| :--- | :---: | :--- | :--- |
| **KI-001** | `P1 Major` | Physical Android/iOS touch ergonomics, thermal throttling, FPS, and RAM have not been measured on real hardware. | Remote Linux VM only (SwiftShader software GL renders ~4 FPS). Status: `NEEDS_DEVICE_TEST`. |
| **KI-002** | `P2 Minor` | Procedural sculpted rigs and synthesized Web Audio SFX/music are original procedural assets (not motion-captured GLB / studio-recorded stems / ElevenLabs VO). | Higher-tier photoreal GLB/VO requires external Blender/API assets. |
| **KI-003** | `P2 Minor` | Enemy AI uses geometric circle pushout + tangential corner slide rather than a full A*/NavMesh graph. | Adequate for open district maps; indoor multi-floor maps need NavMesh. |
| **KI-004** | `P2 Minor` | Full dynamic resolution scaling (DRS) feedback loop based on rolling frame-time is not yet automated; users switch presets manually. | Planned for future optimization pass. |
| **KI-005** | `P2 Minor` | Changing `graphicsPreset` live updates DPR/shadows/fog/contact shadow, while procedural texture resolution (`textureSize`) applies on next page load. | Safe current behavior. |
| **KI-006** | `P2 Minor` | `npm install` reported 6 audit advisories in transitive dev tooling (esbuild/vite ecosystem) and blocked esbuild postinstall scripts under npm 12. Production build & Vitest run cleanly. | Monitor during release hardening. |
| **KI-007** | `P1 Major` | v3.0.0 sculpted face sub-meshes + multi-segment palm trees emit ~457 draw calls on `SQUAD 4` in SwiftShader VM (above Low-tier <= 120 DC and Mid-tier <= 250 DC budgets). Needs geometry merging / LOD face tiering on Low/Mid presets for low-RAM Android devices. | `NEEDS_DEVICE_TEST` / future optimization pass. |
| **KI-008** | `P2 Minor` | Downloadable APK (`VanguardRange-v3.0.0.apk`) is debug-signed for sideloading/testing. Play Store distribution requires a private release keystore. | Disclosed honestly in Release notes. |
| **KI-009** | `P2 Minor` | Online multiplayer backend, matchmaking servers, voice chat, and anti-cheat server validation are not implemented (offline/bot-based simulation only). | `NOT_IMPLEMENTED`. |
