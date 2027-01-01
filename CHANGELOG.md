# Changelog

## [1.0.0-phase1] — 2027-01-01 (Phase 1 — Rail Outbreak Edition & Android APK)
### Added
- `MASTER_ENHANCEMENT_PROMPT.md` synthesizing user requirements and reference character/sound design principles.
- Articulated human, operator, squad ally, and zombie rigs (`Prefabs/CharacterRig.ts`) with procedural expressive face textures, veins, fangs, glowing eyes, blood wounds, claw lunges, and operator emotes (`salute`, `victory`, `wave`).
- Playable Operators (`AURA` with healing Pulse Aura ring & `BLITZ` with Overdrive speed/reload burst) + Main Menu `SQUAD 4` / `SOLO` and `DUSK` / `DAY` selectors.
- 3 Detailed First-Person Weapons (`VX-14 Carbine` with holo sight & ejecting mag, `K-88 Breach` 7-pellet shotgun with pump recoil, `P9 Tactical` with slide blowback).
- Backflip dodge (`FLIP` / `X`), Med/Revive kits with automatic **Self-Revive** (`MED` / `H`), pickups, blood splatter overlay, and drivable tactical SUV (`DRV` / `V`) with zombie ramming.
- **Kestrel Rail District** (`Scenes/ArenaScene.ts`): railway track, sleepers, raised station platforms with tubular handrails & canopies, moving commuter train with horn, parked cars, skyline silhouettes, and circling patrol helicopter with spotlight beam & strobe.
- Bus-architected audio engine (`Scripts/Audio/AudioCuePlayer.ts`): `Master`/`Music`/`SFX`/`Ambience` buses, ducking, synthesized driving tactical-horror theme music, layered weapon cracks, synced footsteps, reload rack, zombie snarls, kill/headshot chimes, low-HP heartbeat, train horn, rotor chop, SUV engine.
- Offline Android WebView Gradle wrapper (`android/`) producing signed installable `VanguardRange-RailOutbreak-v1.0.0.apk`.
- Automated Phase 1 Vitest suite (`14/14` passing).

### Fixed (Visual Screenshot Review)
- Aligned character rig rifle barrel along forearm axis so guns point forward horizontally instead of vertically.
- Offset `NOVA` squad ally slightly ahead-left so 3rd-person emote camera stays unobstructed.

## [0.1.0] — 2027-01-01 (Phase 0 Vertical Slice)
### Added
- Strict modular folder structure (`Art/`, `Audio/`, `Animations/`, `Prefabs/`, `Data/`, `Scenes/`, `Scripts/`, `Tests/`, `ThirdParty/`).
- Data-driven JSON configs for weapons, enemies/waves, arena layout, graphics presets, and controls.
- Headless deterministic 60 Hz simulation (`GameSimulation`, `ArenaCollision`, `WeaponSystem`, `EnemyAI`).
- Three.js WebGL 2 renderer (`SceneRenderer`, `TextureFactory`, `ArenaScene`, `EnemyPrefab`, `WeaponViewPrefab`) with shader warmup and pooled tracer/spark VFX.
- Multi-touch `InputSystem` (`MultiTouchTracker`) + desktop keyboard/mouse fallback.
- Responsive landscape safe-area HUD, tactical radar, hit markers, directional damage arc, settings modal, onboarding banner, pause menu, victory/defeat screens, and portrait guard.
- Versioned `SaveManager` with corruption fallback.
- Automated Vitest verification suite (16 passing tests).
- Required engineering documentation suite.

### Fixed (Self-Improvement Pass 1)
- Fixed relative import paths in `Prefabs/EnemyPrefab.ts` and `Scenes/ArenaScene.ts`.
- Eliminated per-shot `new THREE.Vector3` allocation and redundant quaternion copy in `SceneRenderer.ts`.
- Preserved horizontal mirror transform on pressed buttons in left-handed mode (`styles.css`).
- Added explicit cover-occlusion assertion (`AT-05b`) and aligned unobstructed LOS lanes in `Tests/simulation.test.ts`.

### Fixed (Self-Improvement Pass 2 — From Live Browser Screenshot Inspection)
- Added inline SVG favicon in `index.html` to eliminate `/favicon.ico` 404 console error.
- Added left/right support pillars under the north range gantry in `Scenes/ArenaScene.ts` (eliminates floating geometry).
- Raised weapon viewmodel albedo (`0x475569`) and reduced `metalness` (`0.18`) in `Prefabs/WeaponViewPrefab.ts` to eliminate crushed-black shading without an IBL environment map.
