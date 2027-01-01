# Vanguard Range — Phase 0 Vertical Slice

Mobile-first 3D tactical arena shooter built with **Three.js (WebGL 2)**, **TypeScript**, and **Vite**.

## Chosen Project Configuration
- **Engine / Framework:** Three.js WebGL 2 + TypeScript + Vite (selected because no Unity/Godot/Unreal binaries are installed in this environment).
- **Genre & Perspective:** 3D Tactical First-Person Arena Shooter.
- **Mode Scope:** Single-player offline Vertical Slice (2 tactical AI waves). Online multiplayer is strictly Phase 3 (`NOT_IMPLEMENTED`).
- **Target Orientation & Aspect:** Landscape (16:9 to 21:9, safe-area/notch aware, tablet 4:3 resilient, portrait rotate prompt).
- **Target OS / Min Spec:** Android Chrome / WebView (4 GB RAM mid-low GPU) to Flagship (physical device profiling marked `NEEDS_DEVICE_TEST`).

## Folder Structure
- `Art/` — Procedural texture specs & temporary dev asset documentation
- `Audio/` — Phase 0 audio cue notes & Phase 1 spatial bus roadmap
- `Animations/` — Phase 0 procedural motion notes & Phase 1 rigging roadmap
- `Prefabs/` — `EnemyPrefab.ts`, `WeaponViewPrefab.ts`
- `Data/` — Externalized JSON tuning tables (`weapons.json`, `enemies.json`, `arena.json`, `graphics_presets.json`, `controls.json`)
- `Scenes/` — `ArenaScene.ts` (Kestrel Proving Ground builder)
- `Scripts/Core/` — Types, `EventBus`, `GameStateMachine`, `FixedLoop`, `ObjectPool`, `Logger`, `CapabilityDetector`
- `Scripts/Input/` — `InputSystem.ts` (`MultiTouchTracker` + keyboard/mouse fallback)
- `Scripts/Simulation/` — Pure headless deterministic simulation (`GameSimulation`, `ArenaCollision`, `WeaponSystem`, `EnemyAI`)
- `Scripts/Rendering/` — `TextureFactory`, `SceneRenderer`
- `Scripts/Audio/` — `AudioCuePlayer` (minimal Phase 0 Web Audio SFX cues)
- `Scripts/Storage/` — `SaveManager` (versioned schema + corruption fallback)
- `Scripts/UI/` — `HudController` (safe-area HUD, radar, settings, onboarding, pause, victory/defeat)
- `Tests/` — Vitest automated test suite (`config_integrity.test.ts`, `simulation.test.ts`)
- `ThirdParty/` — Dependency license inventory

## Commands
```bash
npm install
npm run dev        # Start local dev server on port 5173
npm run typecheck  # Strict TypeScript check
npm test           # Run Vitest unit & gameplay acceptance suite
npm run build      # Typecheck + production build into dist/
npm run preview    # Preview production bundle on port 4173
```

## Controls
- **Mobile Touch:** Left thumbstick to move · Right screen area to drag-aim · `FIRE` (hold to shoot, drag while firing to track) · `ADS` · `R` Reload · `JMP` Jump · `CRH` Crouch · `SWP` Switch Weapon
- **Desktop Fallback:** `WASD` Move · Click canvas for Pointer Lock aim (or Arrow keys) · Left Click / `F` Fire · Right Click / `E` ADS · `R` Reload · `Space` Jump · `C` Crouch · `Q` Swap · `Esc` Pause

## Phase Gate Status
- **Phase 0 (Core Playable Vertical Slice):** Implemented, built, and verified in headless tests (`16/16` passed). Physical Android device profiling remains `NEEDS_DEVICE_TEST`.
- **Phases 1–4:** `NOT_IMPLEMENTED` (intentionally gated behind Phase 0 sign-off).
