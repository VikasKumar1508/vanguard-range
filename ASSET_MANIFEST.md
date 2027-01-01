# Asset Manifest — Vanguard Range (Phase 0)

> [!IMPORTANT]
> All visual and audio assets in Phase 0 are **original temporary procedural development assets** created inside code. None are final production assets, and zero third-party/copyrighted assets from PUBG, Free Fire, or other games are used.

| Path / Generator | Type | Format / Res | Polycount / Budget | Status | Source / License |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `Scripts/Rendering/TextureFactory.ts` (`floor`) | Procedural Albedo Texture | Canvas 256/512px (Mipmaps ON) | N/A | Temporary Dev Asset | Original / Project MIT |
| `Scripts/Rendering/TextureFactory.ts` (`concrete`, `concreteHazard`, `steel`, `crate`, `wall`) | Procedural Albedo Textures | Canvas 256/512px (Mipmaps ON) | N/A | Temporary Dev Asset | Original / Project MIT |
| `Scripts/Rendering/TextureFactory.ts` (`contactShadow`) | Blob Shadow Texture | Canvas 128px radial alpha | 2 tris/enemy | Temporary Dev Asset | Original / Project MIT |
| `Prefabs/EnemyPrefab.ts` | Humanoid Bot Rig | 9 shared BoxGeometry parts + 2 PlaneGeometry | ~112 tris/enemy | Temporary Dev Asset | Original / Project MIT |
| `Prefabs/WeaponViewPrefab.ts` | First-Person Carbine & Sidearm | Shared BoxGeometry parts | ~120 tris | Temporary Dev Asset | Original / Project MIT |
| `Scenes/ArenaScene.ts` | Kestrel Proving Ground | Data-driven Boxes/Planes (`Data/arena.json`) | ~260 tris | Temporary Dev Asset | Original / Project MIT |
| `Scripts/Audio/AudioCuePlayer.ts` | Minimal Combat SFX Cues | Runtime Web Audio oscillators | Zero download | Temporary Dev Asset | Original / Project MIT |

## Missing / Deferred Assets (Phase 1–2)
- Skinned humanoid `.glb` rigs with skeletal locomotion/ADS/reload/hit-react animations (`NOT_IMPLEMENTED`).
- Baked ASTC/ETC2 PBR textures (normal/ORM maps) (`NOT_IMPLEMENTED`).
- Authored spatial weapon/foley/ambience `.ogg`/`.m4a` audio stems (`NOT_IMPLEMENTED`).
