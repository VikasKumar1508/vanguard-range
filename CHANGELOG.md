# Changelog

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
