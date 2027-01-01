# Game Design Document — Vanguard Range (Phase 0)

## Concept & Core Loop
**Vanguard Range** is a fast, readable, daylight 3D tactical arena shooter designed for mobile landscape thumb-zone play. Players drop into **Kestrel Proving Ground**, read sightlines and enemy positions via radar and clear silhouettes, use cover blocks, manage magazine/reload timing, switch between carbine and sidearm, and clear two escalating AI waves.

## Mode Scope (Phase 0)
- Single-player offline skirmish vertical slice.
- Wave 1: `2x Range Scout`, `1x Sector Trooper`.
- Wave 2: `1x Range Scout`, `2x Sector Trooper`, `1x Breach Flanker`.
- Victory: Eliminate both waves.
- Defeat: Player HP reaches 0.

## Weapons (`Data/weapons.json`)
| Weapon | Damage | Headshot Mult | RPM | Mag / Reserve | Reload | Auto |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **VX-14 Carbine** | 24 | 1.75x | 540 | 28 / 112 | 1.55s | Yes |
| **P9 Tactical** | 28 | 1.65x | 360 | 12 / 48 | 1.05s | No |

## Visual Direction
- Sunlit concrete-and-sand proving ground for strong mobile screen readability (no crushed blacks).
- High-contrast orange/crimson armor + bright visor strips so enemy silhouettes pop cleanly against muted grey/tan cover.
- Amber hazard stripes delineate low chest-high cover versus full-height concrete pillars and steel bunkers.

## Accessibility & UX
- Adjustable look sensitivity, ADS sensitivity ratio, aim-assist strength, touch button scale, master volume, mute, invert-Y, left-handed HUD mirror, and haptics toggle.
- Safe-area inset support for notched/cutout Android phones (16:9 to 21:9) and responsive tablet layout.
