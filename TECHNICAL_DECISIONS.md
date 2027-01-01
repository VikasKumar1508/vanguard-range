# Technical Decisions Log

## TD-001: Engine Selection — Three.js WebGL 2 + TypeScript + Vite
- **Context:** No Unity, Godot, or Unreal Engine binaries are installed in the execution environment; Node.js v22, npm v12, and browser tooling are available.
- **Decision:** Build using Three.js (`^0.172.0`), TypeScript (`^5.7.2`, strict mode), Vite (`^6.0.7`), and Vitest (`^2.1.8`).
- **Consequences:** Enables genuine 3D WebGL playability in mobile/desktop browsers, deterministic headless unit/soak testing, fast iteration, and compact ~147 kB gzipped initial download. Native Android APK/Play Store packaging (e.g., Capacitor/Trusted Web Activity) can be evaluated later if required.

## TD-002: Decoupled Headless Fixed-Timestep Simulation
- **Context:** Mobile frame rates fluctuate between 24–90 FPS and browser tabs suspend unpredictably.
- **Decision:** Keep all physics, collision, AI, and weapon math in `Scripts/Simulation/` at a fixed 60 Hz step with `maxFrameDeltaSec = 0.05` clamping and zero DOM/Three.js imports.
- **Consequences:** Eliminates lag-spike tunneling and enables fast automated Vitest acceptance testing without needing a GPU.

## TD-003: Swept Raycast Hit Detection
- **Context:** High-velocity projectiles tunnel through thin cover and characters on low-FPS frames.
- **Decision:** Use slab ray-AABB intersection against world geometry first, then sweep enemy head sphere + body AABB within the world occlusion distance.
- **Consequences:** Guarantees zero bullet tunneling and exact cover blocking.

## TD-004: Temporary Procedural Assets in Phase 0
- **Context:** No licensed external 3D `.glb` characters or PBR textures were supplied.
- **Decision:** Generate original procedural canvas textures and low-poly articulated box rigs clearly documented as temporary development assets in `ASSET_MANIFEST.md`.
- **Consequences:** Zero copyright risk, zero missing-asset errors, fast startup; ready to swap with authored GLB/ASTC assets in Phase 1/2.
