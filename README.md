# PROJECT APEX: ROAD RACING

A single-player 3D production-car browser racing simulator built with **Babylon.js 7**, **TypeScript**, and **Vite**, engineered for **Windows laptops/desktops** and **Android smartphones**, and structured for **free-tier GitHub & Vercel** static hosting.

## Key Features
- **5 Production Road Cars**: BMW M5 Sedan (G90), Bugatti Chiron, Porsche 911 GT3 RS (992), Mercedes-AMG GT R (C190), and Mercedes-AMG GT 63 S 4MATIC+ (X290), each with distinct 3D geometry, cockpit interior, live digital instrument cluster, verified manufacturer specs, and vehicle-specific physics.
- **120 Hz 4-Wheel Vehicle Physics (`src/physics/VehiclePhysics.ts`)**: Independent suspension springs/dampers/anti-roll bars, longitudinal & lateral weight transfer, Pacejka-inspired combined-slip tyre model (load sensitivity, pressure, camber, temperature, wear, dry/wet grip), torque curves, 7/8/9-speed auto & manual gearboxes, AWD/RWD drivetrain splits, brake fade, ABS/TC/ESC, aero drag & downforce, and mechanical damage.
- **5 Drivable 3D Environments**: Apex Grand Prix Circuit, Alpine Crest Pass (Mountain), Azure Coast Highway (Coastal), Apex Proving Grounds (Testing Facility), and Apex Quarter-Mile Drag Strip.
- **5–20 Configurable AI Opponents**: Individualized driver personalities across **BASIC**, **NORMAL**, and **ADVANCED** difficulty tiers using the exact same `VehiclePhysics` engine as the player (zero hidden speed boosts).
- **9 Camera Views**: Cockpit, Driver Eye-Level, Dashboard, Bonnet, Front Bumper, Close Chase, Far Chase, Cinematic Follow, and Replay Trackside.
- **Weather & Time of Day**: Clear, Cloudy, Light Rain, Heavy Rain, and Fog across Early Morning, Morning, Afternoon, Sunset, and Night (with headlights and wet asphalt reflections).
- **Real-Time Telemetry & Post-Race Analytics**: 20 Hz simulation recording, 10 distance-series charts + lap comparison chart, session overlay comparison, and data-driven Driver Intelligence coaching.
- **Automatic Device Adaptation**: Auto-detects Desktop (WASD + Gamepad) vs Android Mobile (Landscape Touch Buttons / Virtual Wheel / Gyroscope Tilt) and selects `LOW`, `BALANCED`, or `HIGH` graphics profiles with WebGPU + WebGL2 fallback.

## Running Locally
```bash
npm install
npm run dev
```
Open `http://localhost:5173` in Chrome, Edge, or Android Chrome.

To build for production:
```bash
npm run build
npm run preview
```
You can also serve the prebuilt `dist/` directory directly with any static HTTP server.

## Deploying to Free-Tier GitHub & Vercel
1. Push all files in this archive directly to a GitHub repository (every file is well below GitHub's 100 MB limit and no `node_modules` folder is included).
2. Import the repository in **Vercel** (Free Hobby tier). `vercel.json` is pre-configured with `framework: "vite"`, `buildCommand: "npm run build"`, and `outputDirectory: "dist"`.
3. Click **Deploy** — Vercel builds and hosts the app globally with immutable asset caching.

## Documentation
- `docs/VEHICLE_SPECIFICATIONS.md` — Verified manufacturer data vs. estimated simulation parameters
- `docs/PHYSICS_DOCUMENTATION.md` — 4-wheel dynamics, tyre model, drivetrain, aero, and damage math
- `docs/AI_BEHAVIOUR.md` — 5–20 AI grid, difficulty levels, and overtaking/defensive logic
- `docs/CONTROLS_AND_DEVICES.md` — Desktop, Gamepad, Android touch/tilt, and graphics presets
- `docs/ASSET_CATALOGUE.md` — Complete inventory of procedural 3D meshes, PBR textures, skyboxes, and audio
- `docs/TEST_REPORT_AND_LIMITATIONS.md` — Verified simulation test outputs and honest engineering limitations
