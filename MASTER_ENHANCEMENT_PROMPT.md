# MASTER ENHANCEMENT PROMPT — VANGUARD RANGE: RAIL OUTBREAK (v2.0)

> Synthesized from the user's enhancement request and architectural study of the attached 3D character/environment/sound reference pack. All characters, rigs, textures, audio, and code implemented in this repository are **100% original** (no copyrighted Free Fire, PUBG, or GTA VI assets, and the reference pack's internal video-reel credit lock is respected by keeping its proprietary scripts out of the repo).

## 1. Core Creative Vision & Reference Extraction
Transform **Vanguard Range** from a Phase 0 proving-ground vertical slice into a **high-impact, mobile-first 3D Tactical Survival & Action Shooter** with:
- **Articulated Human & Zombie Characters:** Jointed torso, shoulders, upper/lower arms, hands/claws, pelvis, thighs, calves, boots, and helmets/hair.
- **Procedural Face & Expression System:** Dynamic 2D canvas face textures with brows, eyelids, irises, mouths, glowing zombie eyes, face veins, fangs, and blood splatter stains—shifting expressions across `neutral`, `alert`, `angry`, `hurt`, and `dead`.
- **Two Original Playable Operators (Hero Skills):**
  - **AURA** (*Support Tactician*): `PULSE AURA` — emits a golden musical ring that heals HP and boosts movement speed for 6 seconds.
  - **BLITZ** (*Kinetic Recon*): `OVERDRIVE` — burst movement speed, faster reload, and reduced recoil for 5 seconds.
- **Mode Options:**
  - `SOLO` vs `SQUAD 4` (3 friendly AI squadmates fighting alongside the player with callouts, radar indicators, and covering fire).
  - Atmosphere toggle: `DAYLIGHT` (crisp sunlit tactical city) vs `OUTBREAK DUSK` (atmospheric horror fog, glowing eyes, vehicle headlights, helicopter strobe).
- **Rich Action Mechanics:**
  - **3 Realistic Detailed Weapons:** `VX-14 Carbine` (picatinny rail, holographic optic, magazine eject/insert), `K-88 Shotgun` (multi-pellet spread, pump recoil), `P9 Tactical` (fast sidearm).
  - **Backflip Dodge (`FLIP` / `X`):** 360° airborne acrobatic dodge with momentum impulse, cooldown, and whoosh SFX.
  - **Emotes (`EMOTE` / `G`):** Temporary 3rd-person orbit camera showcasing the articulated player executing `Salute`, `Victory Fist`, or `Wave`.
  - **Sprint & Med/Revive Kit (`MED` / `H`):** Carryable medkits that heal actively AND trigger **Self-Revive** when downed with a kit remaining; defeated enemies drop bonus kits.
  - **Driveable Tactical Vehicle (`VEH` / `V`):** Enter/exit an armored SUV inside the rail district with steering, headlights, engine audio, and ramming impact against zombies.
- **Alive Open-District World ("Kestrel Rail District"):**
  - Ground railway track line with sleepers, steel rails, station platform, yellow tactile edge, **handrails**, and a **moving commuter train** traveling between stations with horn SFX.
  - Parked civilian/tactical vehicles, street lamps, cargo containers, concrete Jersey barriers, and an **overhead patrol helicopter** circling with spinning rotors, spotlight, and strobe.
- **Full Audio Bus & Original Theme Music:**
  - Separate `Master`, `Music`, `SFX`, and `Ambience` controls with combat ducking.
  - Synthesized driving tactical-horror **Theme Song** sequencer (plus drop-in support for an external Google AI Studio / Lyria `.ogg` theme).
  - Layered weapon fire, reload rack, footsteps synced to gait, zombie snarls, kill/headshot chimes, low-HP heartbeat, train horn, helicopter rotor, SUV engine, backflip whoosh, and Pulse Aura chime.
- **Deliverables:**
  - Automated headless Vitest test suite validating every new system.
  - Updated live **GitHub Pages** build (`https://vikaskumar1508.github.io/vanguard-range/`).
  - **Real downloadable Android `.apk`** compiled via Gradle + Android SDK and attached to a **GitHub Release**.

## 2. Mobile Budget Guardrails
- Keep Low / Medium / High runtime graphics presets.
- Share base geometries across rigs, cars, rails, and props; pool tracers, sparks, blood bursts, and shell casings.
- Cap draw calls tightly by grouping static station props and minimizing per-frame allocations.
- Maintain offline WebView compatibility inside the Android APK (`file:///android_asset/www/index.html` or `WebViewAssetLoader`).
