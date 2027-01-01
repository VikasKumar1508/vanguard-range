# Technical Architecture — Vanguard Range

## Layer Separation
1. **Core (`Scripts/Core/`)**: Shared types, `EventBus`, `GameStateMachine` (strict lifecycle transition table), `FixedLoop` (60 Hz clamped accumulator), `ObjectPool`, `GameLogger` (ring buffer), `CapabilityDetector`.
2. **Simulation (`Scripts/Simulation/`)**: Pure headless TypeScript with **zero DOM or WebGL imports**.
   - `ArenaCollision.ts`: World perimeter bounds, two-pass circle-vs-AABB cover pushout, ground-height check, slab ray-AABB, ray-sphere, enemy body+head hitboxes, line-of-sight.
   - `WeaponSystem.ts`: Data-driven spread, distance falloff, headshot multiplier, reload start/complete, weapon switching.
   - `EnemyAI.ts`: FSM (`PATROL`, `INVESTIGATE`, `ENGAGE`, `TAKE_COVER`, `RELOAD`, `DEAD`), FOV cone, hearing range, fair reaction latency, burst cadence, cover node selection, stuck-recovery timer, distance-based perception tick LOD.
   - `GameSimulation.ts`: Deterministic seeded PRNG (`mulberry32`), player kinematics, anti-tunneling swept hit detection, wave pacing, victory/defeat, clean `reset()`.
3. **Rendering (`Scripts/Rendering/`, `Scenes/`, `Prefabs/`)**:
   - `TextureFactory.ts`: Procedural canvas PBR textures with mipmaps.
   - `ArenaScene.ts`: Data-driven arena meshes, daylight hemisphere/sun/rim lighting, orientation landmarks.
   - `SceneRenderer.ts`: WebGLRenderer with preset tiers (`low`/`medium`/`high`), shader pre-warmup (`renderer.compile`), pooled bullet tracers & sparks (`ObjectPool`), zero per-frame shot vector allocations, frame-time ring buffer telemetry.
4. **Input (`Scripts/Input/InputSystem.ts`)**:
   - Isolated `MultiTouchTracker` guaranteeing independent `pointerId` tracking across virtual joystick, right-side look pad, fire (with drag-aim), ADS, reload, jump, crouch, and swap.
   - Global `pointercancel`, `blur`, and `resize` cleanup to eliminate stuck inputs.
   - Desktop keyboard + pointer-lock mouse fallback.
5. **Storage & Audio (`Scripts/Storage/`, `Scripts/Audio/`)**:
   - `SaveManager.ts`: Versioned JSON schema (`v1`) with strict clamping and corrupted-JSON recovery fallback.
   - `AudioCuePlayer.ts`: Minimal Phase 0 Web Audio SFX cues (full spatial bus deferred to Phase 1).
6. **UI (`Scripts/UI/HudController.ts`)**:
   - Vanilla DOM + CSS safe-area overlays, radar minimap canvas, dynamic crosshair, hit markers, damage direction arc, pause/settings/result/error screens, dismissible onboarding card.

## Game State Machine
`BOOT → LOADING → MENU ↔ PLAYING ↔ PAUSED`, `PLAYING → VICTORY | DEFEAT → PLAYING | MENU`, any state `→ ERROR → MENU | LOADING`.
