# Test Results — Vanguard Range (Phase 0)

## Automated Test Suite (`npm run typecheck && npm test && npm run build`)
- **Command:** `tsc --noEmit && vitest run && vite build`
- **Status:** `PASS` (`VERIFIED_BY_RUN`)
- **Results:**
  - `Tests/config_integrity.test.ts`: **5 / 5 passed** (6 ms)
  - `Tests/simulation.test.ts`: **11 / 11 passed** (291 ms)
  - Total: **16 / 16 passed**, **0 failed**, **0 TypeScript errors**
- **Production Bundle:** `dist/index.html` + CSS + app chunk + Three.js chunk (~147.4 kB gzip total)

## Gameplay Acceptance Test Matrix (Phase 0)
| # | Test | Status Tag | Evidence |
| :---: | :--- | :---: | :--- |
| 1 | Game launches without fatal error | `VERIFIED_BY_RUN` | HTTP 200 on `http://localhost:4173`, Main Menu rendered with 3D arena, zero JS runtime errors. |
| 2 | Move in all directions & bounds clamp | `VERIFIED_BY_RUN` | `AT-01/AT-02` unit test + browser `KeyW` movement verified visually & on radar. |
| 3 | Camera rotation & aiming (pitch clamp) | `VERIFIED_BY_RUN` | `AT-03` unit test verified yaw rotation and `[-1.32, +1.32]` rad pitch clamp. |
| 4 | Shoot, reload & weapon switch | `VERIFIED_BY_RUN` | `AT-04` unit test + browser `#btn-fire` / `KeyF` reduced ammo `28 -> 23`. |
| 5 | Swept hit registration & cover blocking | `VERIFIED_BY_RUN` | `AT-05/AT-07` thin-plate raycast & enemy kill + `AT-05b` crate occlusion verified. |
| 6 | Enemy detects and attacks player | `VERIFIED_BY_RUN` | `AT-06` unit test + live browser HUD showed `HP 90 / AR 42` after enemy fire. |
| 7 | Enemy takes damage and dies | `VERIFIED_BY_RUN` | `AT-05/AT-07` verified `ENEMY_KILLED` event, `alive=false`, kill counter increment. |
| 8 | Player health & damage feedback | `VERIFIED_BY_RUN` | `AT-08` unit test verified armor absorb, HP drop, damage source angle; live HUD updated `HP 90 / AR 42`. |
| 9 | Win and defeat conditions | `VERIFIED_BY_RUN` | `AT-09` unit tests verified Wave 1→2→`VICTORY` and HP→0→`DEFEAT`. |
| 10 | Restart creates clean new match | `VERIFIED_BY_RUN` | `AT-10` unit test + browser Pause → Restart reset `HP=100`, `AR=50`, `28/112`, `WAVE 1/2`, `3 HOSTILES`. |
| 11 | Simultaneous multi-touch move/aim/fire | `VERIFIED_BY_RUN` / `NEEDS_DEVICE_TEST` | `MultiTouchTracker` unit test (`AT-11`) passed; physical Android thumb ergonomics require device test. |
| 12 | No critical console errors | `VERIFIED_BY_RUN` | Zero JS runtime errors. Initial `/favicon.ico` 404/403 fixed via inline SVG favicon in `index.html`. |

## Responsive Layout Browser Check (`VERIFIED_BY_RUN`)
- **1280×720 (16:9):** 24 visible HUD elements checked, `0` clipped/overflowing.
- **915×412 (20:9 mobile landscape):** 23 visible HUD elements checked, `0` clipped/overflowing.
- **1024×768 (4:3 tablet):** 23 visible HUD elements checked, `0` clipped/overflowing.
- **Observed VM Telemetry:** `19–23 FPS · 56 DC` under headless software WebGL (NOT representative of real Android GPU hardware).
- **Tool Limitation Noted:** `window.__VANGUARD_DEBUG__` JS evaluation was disabled inside the browser QA sandbox; state assertions relied on live DOM readouts, screenshots, and Vitest.
