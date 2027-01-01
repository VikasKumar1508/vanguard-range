# Changelog

## [3.0.0] — 2027-01-01 (Analytic Sculpted Faces, Face Lab, IBL Reflections, Flora & City Themes)
### Added
- `Prefabs/SculptedFaceFactory.ts`: mobile-optimized (`42×34`) analytic parametric 3D human & zombie face generator adapted from `engine/char.js` math (nose bridge/tip, nostril wings, eye sockets, cheekbones, chin, vertex-colored blush/sockets, dual-layer ears, 3D sclera eyeballs + 70-fiber radial iris canvas textures + corneal specular glints + blinking eyelids/lashes, arched brows, curved matte lips/teeth/zombie fangs, curved blood/infection veins, full smooth hair dome + side locks + ponytail, and 8 live expressions: `neutral`, `angry`, `scared`, `shocked`, `smile`, `evil`, `hurt`, `dead`).
- Interactive **Face Lab** (`FACES` button on lobby, `#face-lab-overlay`): inspect all 4 operators (`AURA`, `BLITZ`, `IRON`, `SHADE`) + `ZOMBIE` up close with live emotion switching, lowered/hidden weapon portrait mode, tapered tactical collar, and dedicated portrait key light.
- `Prefabs/EnvironmentProps.ts`: map-specific procedural flora with wind sway — **Mumbai Rail District** (8-frond curved drooping coastal palms with coconuts, leafy street trees, flowering bushes, benches), **Agra Monument Grounds** (royal cypress trees, flowering bushes, benches), and **Frost Valley Outpost** (snow-capped conifer pines).
- Built-in Three.js `RoomEnvironment` + `PMREMGenerator` IBL reflections in `Scripts/Rendering/SceneRenderer.ts` (MIT, zero external download) for realistic PBR metallic/gun/skin highlights.
- **3 distinct map-specific synthesized theme soundtracks** (Mumbai syncopated percussion, Agra golden-hour minor motif, Frost glacial ambient pulse) + **bullet impact foley** (`flesh`, `head`, `gloo`, `world`) in `Scripts/Audio/AudioCuePlayer.ts`.
- Offline Android APK **`VanguardRange-v3.0.0.apk`** (`versionCode 4`, `233,493` bytes; `assets/www/index.html` = `712,382` bytes).

### Fixed (3-Pass Visual QA Loop)
- Guarded `pow(max(0.0001, ...), ...)` in Fresnel rim shaders and switched eyelids/inner ears to plain `MeshStandardMaterial` to eliminate GLSL ES NaN black patches on SwiftShader.
- Replaced blocky square pore dots with soft radial mottled skin variation (`makeSkinPoreTexture`).
- Replaced intersecting forehead hair cap (`thetaLength 0.58`) with clean high hairline dome (`0.45`) + back cranium wrap + swept bangs/side locks.
- Adjusted lip depth (`surf - 0.006`) and symmetric smile curves so full lips and teeth render cleanly.
- Moved Face Lab showcase rig to clear south courtyard lane `(0, 0, 25.5)` (avoids `center_barrier_s` occlusion), reset camera FOV to `68` on exit, and flipped tactical collar to taper inward.

## [2.0.0] — 2027-01-01 (Ultimate Battle Royale & Sculpted Character Upgrade)
### Added
- `SKILL_UTILIZATION_REPORT.md` & `FEASIBILITY_ARCHITECTURE_REPORT.md` auditing all 33 files of `Tech-Unlocked-3D-Horror-Reels-5x3vfk.zip`.
- Smooth Fresnel rim-lit PBR shader + sculpted ellipsoidal heads, 3D blinking eyes with radial iris textures & corneal specular, nose, ears, animated brows/lips/fangs, and articulated capsule limbs (`Prefabs/CharacterRig.ts`).
- 4 diverse playable operators (`AURA`, `BLITZ`, `IRON`, `SHADE`) with distinct genders, builds, heights, skin tones, natural hair, and active skills.
- 6 weapon categories (`VX-14 Carbine`, `MP-7 Viper SMG`, `K-88 Breach Shotgun`, `M24 Sentinel Sniper`, `L-90 Bastion LMG`, `P9 Tactical`) with `1x/2x/4x` scope overlay, physical reload mag/pump/blowback animations, and Prone stance.
- Tactical deployable **Gloo Wall** (`WALL` / `B`) with real bullet occlusion & durability HP + parabolic **Frag Grenade** (`GRN` / `N`) with bounce, fuse, AoE blast & explosion VFX/SFX.
- **3 Distinct Playable City Maps** (`Mumbai Rail District`, `Agra Monument Grounds` with dome/minarets/reflecting pool, `Frost Valley Outpost` with alpine peaks & snowfall) + `InstancedMesh` batching for railway sleepers & road dashes.
- **4 Working Game Modes** (`Battle Royale`, `Clash Squad`, `Rescue Ops` with hostage escort & descending helicopter extraction, `Training Ground`) + **5 Difficulty Levels** (`Easy` → `Extremely Tough`) + XP progression.
- **4-Stage Shrinking Safe Zone** with 3D translucent boundary wall, radar circle, warning vignette, countdown timer, and escalating out-of-zone damage.
- `Smooth / Balanced / High / Ultra` graphics presets + `HUD Opacity` slider + Schema v3 SaveManager migration.
- Updated offline Android APK **`VanguardRange-v2.0.0.apk`** (`versionCode 3`).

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
