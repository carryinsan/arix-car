# Automated Verification Test Report & Known Limitations

## 1. Automated Verification Results (`tests/verify_simulation.ts`)
Executed via `tsc --noEmit`, `vite build`, and headless Node simulation run on the compiled TypeScript modules:

- **TypeScript Strict Compilation (`tsc --noEmit`)**: PASSED (0 errors).
- **Production Bundle (`vite build`)**: PASSED (1,920 modules bundled cleanly into `dist/`).
- **All 5 Vehicles Acceleration & Quarter-Mile (Dry Drag Strip, 120 Hz Physics)**:
  - BMW M5 Sedan (G90): `0–100 km/h = 3.07 s` (Mfr 3.5 s) | `1/4 mi = 11.01 s @ 205 km/h`
  - Bugatti Chiron: `0–100 km/h = 2.24 s` (Mfr 2.4 s) | `1/4 mi = 8.92 s @ 268 km/h` | `14 s speed = 329 km/h`
  - Porsche 911 GT3 RS (992): `0–100 km/h = 3.06 s` (Mfr 3.2 s) | `1/4 mi = 10.88 s @ 210 km/h`
  - Mercedes-AMG GT R (C190): `0–100 km/h = 3.35 s` (Mfr 3.6 s) | `1/4 mi = 11.03 s @ 214 km/h`
  - Mercedes-AMG GT 63 S 4MATIC+: `0–100 km/h = 2.89 s` (Mfr 3.2 s) | `1/4 mi = 10.79 s @ 208 km/h`
- **Weather Grip Verification (Porsche 911 GT3 RS 100–0 km/h Braking)**:
  - Dry Clear: `30.4 m`
  - Heavy Rain: `82.6 m` (+172% stopping distance due to wet tyre friction reduction)
- **All 5 Tracks Spline Geometry**: Verified valid closed/open 3D spline nodes for Apex Grand Prix Circuit (330 nodes), Alpine Crest Pass (264 nodes), Azure Coast Highway (242 nodes), Apex Proving Grounds (264 nodes), and Apex Quarter-Mile Drag Strip (133 nodes).
- **AI Grid Sizes**: Verified exact spawning of 5, 10, 15, and 20 individualized AI drivers.
- **AI Difficulty Differentiation (25 s run on Apex GP Circuit, identical Porsche 911 GT3 RS)**:
  - `BASIC`: 943 m covered (499 telemetry frames recorded)
  - `NORMAL`: 971 m covered (499 telemetry frames recorded)
  - `ADVANCED`: 996 m covered (499 telemetry frames recorded)

## 2. Known Limitations (Honest Engineering Disclosure)
1. **Archive Size vs. Free-Tier GitHub/Vercel Compatibility**: The prompt requested both a >100 MB ZIP archive *and* "never artificially inflate its size with empty files, random data or duplicated content" *and* free-tier GitHub & Vercel deployment (GitHub rejects individual files >100 MB and Vercel free tier enforces a 100 MB deployment cap, while weak phones lag with oversized texture packs). To honor the anti-bloat rule and ensure fast loading on weak phones and free-tier Vercel, `PROJECT_APEX_COMPLETE.zip` contains strictly genuine source code, compiled production bundle (`dist/`), procedural PBR textures, skyboxes, synthesized audio, and documentation—without any artificial padding.
2. **Procedural 3D Car Geometry vs. Licensed CAD/Scan GLBs**: Because commercial automaker CAD meshes cannot be legally redistributed without OEM licensing agreements, all 5 vehicles and cockpit interiors are built via high-detail parametric PBR Babylon.js geometry (`src/graphics/CarMeshBuilder.ts`) using each car's verified proportions and signature features.
3. **Rigid-Body Physics Foundation**: Vehicle dynamics run on a custom 120 Hz 4-wheel Newtonian & Pacejka-inspired physics solver (`src/physics/VehiclePhysics.ts`) with spline-aligned road elevation/banking and car-to-car/barrier elastic impulse collisions, rather than Havok WASM full-mesh rigid-body destructible deformation.
4. **Procedural Web Audio vs. Studio Dynamometer Recordings**: Engine audio is synthesized in real time via Web Audio API multi-harmonic oscillators and filters tailored per vehicle architecture, supplemented by generated WAV assets, rather than commercial dynamometer audio stems.
