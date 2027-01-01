# Test Plan — Vanguard Range (Phase 0)

## Acceptance Criteria Mapping
1. **Cold startup & scene loading** — Browser launch, WebGL canvas rendered, Main Menu visible, zero console errors.
2. **All-direction movement & bounds** — Automated test `AT-01/AT-02` + live browser `KeyW` movement.
3. **Camera rotation & aiming** — Automated test `AT-03` (yaw rotation + pitch gimbal clamp).
4. **Shoot, reload & weapon switch** — Automated test `AT-04` + live browser firing.
5. **Swept hit registration & cover blocking** — Automated tests `AT-05/AT-07` & `AT-05b` (thin-plate slab raycast + crate occlusion).
6. **Enemy detection, engagement & defeat** — Automated test `AT-06/AT-08/AT-09 (Defeat)`.
7. **Victory wave progression & clean restart** — Automated test `AT-09/AT-10 (Victory & Clean Restart)` + live browser Pause → Restart.
8. **Multi-touch edge cases** — Automated test `AT-11` (simultaneous move/look/fire/ADS + cancel recovery) + physical Android check (`NEEDS_DEVICE_TEST`).
9. **Save/load round-trip & corrupt recovery** — Automated test in `Tests/simulation.test.ts`.
10. **Fixed timestep clamping, FSM & listener leaks** — Automated test in `Tests/simulation.test.ts`.
11. **Pool & simulation soak check** — 3,600 pool ticks + 6,000 simulation ticks (`100s` simulated play with periodic restarts).
12. **Responsive aspect ratios** — Live browser inspection across 1280×720 (16:9), 915×412 (20:9), 1024×768 (4:3).
13. **Config integrity** — `Tests/config_integrity.test.ts` validating spawns, waypoints, cover nodes, weapons, waves, presets.
