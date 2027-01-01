# Asset Manifest — Vanguard Range v3.0.0

> [!IMPORTANT]
> All v3.0.0 visual and audio assets are **original procedural/synthesized assets** created cleanly inside this repository. Zero copyrighted Free Fire, PUBG, or GTA VI assets are used, and the reference video-reel pack's internal script lock is respected (none of its proprietary scripts are bundled).

| Path / Generator | Type | Format / Res | Status | Source / License |
| :--- | :--- | :--- | :--- | :--- |
| `Prefabs/SculptedFaceFactory.ts` | Parametric 3D human/zombie faces (`42×34`), 3D fibrous irises, blinking eyelids, lips/teeth/fangs, veins/blood, hair dome/locks/ponytail, 8 expressions | Procedural BufferGeometry + 256px cached canvas maps | v3.0.0 Procedural Asset | Original / Project MIT |
| `Prefabs/CharacterRig.ts` | Articulated Human, Operator, Ally & Zombie Rigs + tapered collar + portrait mode + emotes | Procedural 3D joints + Fresnel rim shader | v3.0.0 Procedural Asset | Original / Project MIT |
| `Prefabs/EnvironmentProps.ts` | Map-specific coastal palms (8 curved fronds + coconuts), broad trees, royal cypress, snow pines, flowering bushes, benches | Procedural 3D meshes + wind sway | v3.0.0 Procedural Asset | Original / Project MIT |
| `RoomEnvironment` (`three/examples/jsm`) | PMREM IBL environment reflection map | Built-in runtime cubemap | v3.0.0 Runtime Asset | Three.js MIT |
| `Prefabs/WeaponViewPrefab.ts` | 6 weapons (Carbine, SMG, Shotgun, Sniper, LMG, Sidearm) with reload animations | Shared BoxGeometry PBR | v3.0.0 Procedural Asset | Original / Project MIT |
| `Scenes/ArenaScene.ts` | 3 City Maps (Mumbai Rail, Agra Monument, Frost Valley) with `InstancedMesh` sleepers & road dashes | Data-driven 3D geometry | v3.0.0 Procedural Asset | Original / Project MIT |
| `Scripts/Rendering/TextureFactory.ts` | Asphalt, ballast, hazard concrete, containers, steel, crate, contact shadow | Canvas 256/512px (Mipmaps ON) | v3.0.0 Procedural Asset | Original / Project MIT |
| `Scripts/Audio/AudioCuePlayer.ts` | Bus-architected audio engine + 3 map-specific theme music sequencers + bullet impact foley (`flesh`/`head`/`gloo`/`world`) | Web Audio synthesis | v3.0.0 Procedural Asset | Original / Project MIT |
| `android/` | Offline Android WebView APK launcher (`versionCode 4`, `versionName 3.0.0`) + adaptive SVG icon | Android API 35 Gradle | v3.0.0 Build Wrapper | Original / Project MIT |
