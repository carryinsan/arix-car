# Vehicle Specifications & Simulation Parameters

PROJECT APEX strictly separates **verified manufacturer-published specifications** from **estimated simulation parameters** used by the 120 Hz physics solver.

## 1. Verified Manufacturer Specifications

| Vehicle | Engine | Power | Torque | Gearbox & Drive | Curb Weight | Wheelbase | Claimed 0–100 km/h | Claimed Top Speed |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **BMW M5 Sedan (G90)** | 4.4L TwinPower Turbo V8 PHEV (4,395 cc) | 727 hp (535 kW) | 1,000 Nm | 8-Speed Auto, AWD (M xDrive) | 2,510 kg (EU) | 3,006 mm | 3.5 s | 250 km/h (305 km/h M Driver's Pack) |
| **Bugatti Chiron** | 8.0L Quad-Turbo W16 (7,993 cc) | 1,500 PS (1,103 kW) | 1,600 Nm | 7-Speed DCT, AWD | 1,996 kg | 2,711 mm | 2.4 s | 420 km/h (Speed Key) |
| **Porsche 911 GT3 RS (992)** | 4.0L NA Flat-6 (3,996 cc, 9,000 rpm) | 525 PS (386 kW) | 465 Nm | 7-Speed PDK, RWD | 1,450 kg (DIN) | 2,457 mm | 3.2 s | 296 km/h (860 kg downforce @ 285 km/h) |
| **Mercedes-AMG GT R (C190)** | 4.0L Biturbo V8 M178 (3,982 cc) | 585 PS (430 kW) | 700 Nm | 7-Speed DCT, RWD | 1,630 kg (EU) | 2,630 mm | 3.6 s | 318 km/h |
| **Mercedes-AMG GT 63 S 4MATIC+ (X290)** | 4.0L Biturbo V8 M177 (3,982 cc) | 639 PS (470 kW) | 900 Nm | 9-Speed MCT, AWD | 2,120 kg | 2,951 mm | 3.2 s | 315 km/h |

## 2. Estimated Simulation Parameters
Parameters not publicly disclosed by OEMs—such as exact CG heights, spring/damper N/m rates, anti-roll bar stiffness, combined-slip tyre peak friction coefficients (dry/wet), and aerodynamic front/rear lift distribution—are modeled in `src/data/vehicles.ts` under `simParams` and labeled as estimated simulation parameters inside the Garage Specs view.
