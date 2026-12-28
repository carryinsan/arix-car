# Controls, Device Adaptation & Asset Catalogue

## 1. Desktop Controls (Windows / macOS / Linux)
- `W` / `↑`: Accelerate
- `S` / `↓`: Brake / Reverse (in Automatic mode)
- `A` / `D` or `←` / `→`: Steer Left / Right
- `Space`: Handbrake
- `E` / `Q`: Manual Gear Up / Gear Down
- `V`: Cycle all 9 Camera Perspectives
- `R`: Reset vehicle onto track centerline
- `P` / `Esc`: Pause / Resume
- **Gamepad / Steering Wheel**: Standard HTML5 Gamepad API support (Axis 0 steering, RT/LT analog throttle/brake, RB/LB paddle shifts, A/B handbrake).
- Mobile touch buttons are **never** rendered when a desktop device is detected.

## 2. Android Mobile Controls & Device Adaptation
- Automatic detection (`src/graphics/DeviceDetector.ts`) inspects touch support, screen dimensions, Android UA, hardware concurrency, WebGPU, and WebGL2 support.
- Provides a dedicated landscape touch HUD with three selectable steering modes: **Left/Right Touch Buttons**, **Virtual Steering Wheel**, and **Gyroscope Tilt Steering** (with calibration offset), plus configurable button size, opacity, sensitivity, and haptic vibration.
- Touch-interruption safety (`blur`, `visibilitychange`, `touchcancel`) clears all held inputs so pedals/steering never stick.
- Three graphics presets (**LOW**, **BALANCED**, **HIGH**) plus manual resolution scaling keep frame rates smooth on weak phones and older laptops.

## 3. Asset Catalogue & Licensing
All visual, 3D, texture, and audio assets in PROJECT APEX are 100% original procedural creations released under MIT / CC0 (zero ripped models or third-party proprietary assets):
- **3D Vehicles & Interiors (`src/graphics/CarMeshBuilder.ts`)**: Parametric PBR Babylon.js models for BMW M5 G90, Bugatti Chiron, Porsche 911 GT3 RS (992), Mercedes-AMG GT R, and Mercedes-AMG GT 63 S with clear-coat paint, carbon-fibre accents, perforated brake discs, calipers, and live cockpit instrument clusters.
- **3D Environments (`src/graphics/TrackBuilder.ts`)**: Catmull-Rom spline road ribbons, kerbs, barriers, tunnels, bridges, grandstands, start gantries, and weather rain particles for all 5 tracks.
- **PBR Textures (`public/assets/textures/`)**: 17 seamlessly tileable high-resolution JPEG textures (asphalt albedo/normal/roughness, wet asphalt roughness, carbon-fibre weave albedo/normal, kerb stripes, grass albedo/normal, mountain rock albedo/normal, garage concrete floor, perforated brake disc, and 5 equirectangular skyboxes for Early Morning, Morning, Afternoon, Sunset, and Night).
- **Audio (`public/assets/audio/` + `src/audio/AudioEngine.ts`)**: 8 synthesized WAV loops/impacts (5 distinct engine signatures, tyre squeal, rain ambience, collision impact) paired with real-time Web Audio API multi-harmonic RPM/load/turbo synthesis.
