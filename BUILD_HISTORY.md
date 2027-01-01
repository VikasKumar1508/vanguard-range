# Build History

| Build | Version | Date (UTC) | Typecheck | Unit Tests | Production Build | Notes |
| :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `#001` | `0.1.0-alpha` | 2027-01-01 | FAIL (3 import path errors) | Not Run | Not Run | Fixed `Prefabs/` and `Scenes/` imports to `../Scripts/`. |
| `#002` | `0.1.0-alpha` | 2027-01-01 | PASS | FAIL (2/15 — crate occluded test lanes) | Not Run | Pass 1 audit fixed `SceneRenderer` scratch vector, left-handed CSS press transform, and test sightline setup. |
| `#003` | `0.1.0` | 2027-01-01 | PASS | PASS (16/16) | PASS (1.40s, ~147.4 kB gzip) | Phase 0 green build. Live browser QA passed (caught favicon 404, floating gantry, dark viewmodel). |
| `#004` | `0.1.0` | 2027-01-01 | PASS | PASS (16/16) | PASS (clean) | Pass 2 fixes: inline favicon, gantry legs, weapon material readability. Git checkpoint committed. |
