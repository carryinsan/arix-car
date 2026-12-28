# Physics & AI Documentation

## 1. Fixed-Timestep 4-Wheel Vehicle Physics (`src/physics/VehiclePhysics.ts`)
- **Integration**: Fixed `120 Hz` (`dt = 1/120 s`) accumulator decoupled from rendering frame rate, capped at 4 sub-steps per frame so low-end mobile devices never enter a spiral of death.
- **Units**: Strict SI units (meters, kilograms, seconds, Newtons, radians). Displayed speed (`km/h` and `mph`) is computed directly from `Math.hypot(vx, vz) * 3.6`.
- **Weight Transfer & Independent Suspension**: Each of the four wheels computes independent normal load `Fz` from static weight distribution, longitudinal acceleration transfer `(m * a_long * h_cg) / wheelbase`, lateral acceleration transfer split by front/rear anti-roll bar stiffness, and speed-squared aerodynamic downforce (`0.5 * rho * ClA * v^2`).
- **Combined-Slip Tyre Model**: Pacejka-inspired lateral force curve `F_lat = -D * sin(C * atan(B * alpha))` combined with longitudinal drive/brake forces clamped by a combined-slip friction ellipse. Peak friction `mu` scales dynamically with normal load sensitivity, tyre temperature (optimal 75–105 °C), tyre pressure (optimal ~2.3 bar), camber angle, tyre wear, off-road surface penalty, and weather wetness.
- **Powertrain & Assists**: Interpolated RPM-to-torque curves per vehicle, individual gear ratios, final drive scaling, automatic & manual paddle shifting, AWD/RWD torque splits, ABS brake lockup prevention, Traction Control wheelspin modulation, and ESC counter-yaw stabilization.
- **Mechanical Condition & Damage**: Impacts degrade engine power, per-corner suspension stiffness, steering alignment (inducing pull), braking efficiency, and aerodynamic downforce according to `off`, `light`, or `realistic` damage severity.

## 2. AI Behaviour (`src/ai/AIDriver.ts`)
- **Grid Sizes**: Supports any user-selected count from **5 to 20 AI opponents** plus the player. On mobile devices with >12 opponents, AI lookahead evaluation uses an adaptive frame budget (`aiSkip`) without ever reducing the grid size.
- **Shared Physics**: Every AI car is driven by throttle, brake, and steering inputs fed into the exact same `VehiclePhysics` class as the player—no hidden speed boosts or rubber-banding.
- **Difficulty Tiers**:
  - **BASIC**: Conservative corner-speed grip targets (70% peak mu), wider lines, higher mistake probability, lower throttle ceiling.
  - **NORMAL**: Competent apex-clipping racing lines, balanced braking horizon (84% peak mu), moderate overtaking & defensive moves.
  - **ADVANCED**: High-precision apex lines, late braking, active defensive positioning, low mistake rate, and strong wet-weather throttle/braking adaptation (96% peak mu).
