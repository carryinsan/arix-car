import { TrackDefinition, TrackId, TrackPoint } from '../types';

export interface SampledTrackNode {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent
  ty: number;
  tz: number;
  rx: number; // unit right vector
  ry: number;
  rz: number;
  width: number;
  bankingRad: number;
  curvature: number; // signed rad/m
  distanceM: number;
  feature: TrackPoint['feature'];
}

export const TRACKS: Record<TrackId, TrackDefinition> = {
  apex_gp_circuit: {
    id: 'apex_gp_circuit',
    name: 'Apex Grand Prix Circuit',
    subtitle: 'International Closed Racing Circuit',
    environmentType: 'circuit',
    closedLoop: true,
    lengthMeters: 3180,
    defaultLaps: 3,
    surfaceGripDry: 1.02,
    surfaceGripWet: 0.68,
    description:
      'FIA-style technical circuit with a 750 m main straight, heavy-braking Turn 1 hairpin, high-speed sweeping S-curves, elevation crest, chicane, kerbs, pit lane, and grandstands.',
    themeColors: {
      ground: '#2d4a29',
      rock: '#4b5563',
      barrierPrimary: '#dc2626',
      barrierSecondary: '#f3f4f6'
    },
    controlPoints: [
      { x: 0, y: 0, z: 0, width: 16, feature: 'pit' },
      { x: 0, y: 0.5, z: 240, width: 16, feature: 'pit' },
      { x: 0, y: 1.5, z: 480, width: 16, feature: 'normal' },
      { x: 35, y: 2.0, z: 620, width: 15, bankingDeg: 2, feature: 'kerb_both' },
      { x: 140, y: 2.5, z: 650, width: 15, bankingDeg: 3, feature: 'kerb_right' },
      { x: 240, y: 4.0, z: 560, width: 14.5, feature: 'kerb_left' },
      { x: 260, y: 7.5, z: 410, width: 14.5, feature: 'normal' },
      { x: 360, y: 11.0, z: 320, width: 14.5, bankingDeg: -2, feature: 'kerb_both' },
      { x: 470, y: 9.0, z: 210, width: 15, feature: 'kerb_right' },
      { x: 440, y: 5.0, z: 60, width: 15, bankingDeg: 3, feature: 'kerb_both' },
      { x: 310, y: 2.5, z: -20, width: 14.5, feature: 'normal' },
      { x: 280, y: 1.5, z: -170, width: 14.5, feature: 'kerb_left' },
      { x: 165, y: 0.5, z: -250, width: 15, bankingDeg: 2, feature: 'kerb_both' },
      { x: 35, y: 0, z: -210, width: 15.5, feature: 'kerb_right' },
      { x: 0, y: 0, z: -120, width: 16, feature: 'pit' }
    ]
  },

  alpine_crest_pass: {
    id: 'alpine_crest_pass',
    name: 'Alpine Crest Pass',
    subtitle: 'Closed Mountain Racing Course',
    environmentType: 'mountain',
    closedLoop: true,
    lengthMeters: 3540,
    defaultLaps: 2,
    surfaceGripDry: 0.96,
    surfaceGripWet: 0.62,
    description:
      'Closed high-altitude alpine circuit featuring sustained climbs, dramatic downhill hairpins, a lighted rock tunnel, roadside guardrails, and sweeping mountain switchbacks.',
    themeColors: {
      ground: '#354533',
      rock: '#525864',
      barrierPrimary: '#f59e0b',
      barrierSecondary: '#1f2937'
    },
    controlPoints: [
      { x: 0, y: 0, z: 0, width: 13.5, feature: 'normal' },
      { x: 0, y: 4.5, z: 220, width: 13.5, feature: 'normal' },
      { x: 85, y: 12.0, z: 390, width: 13, bankingDeg: 3, feature: 'kerb_right' },
      { x: 230, y: 21.0, z: 480, width: 13, feature: 'tunnel' },
      { x: 390, y: 26.0, z: 450, width: 13, feature: 'tunnel' },
      { x: 510, y: 29.0, z: 330, width: 13, bankingDeg: 4, feature: 'kerb_both' },
      { x: 530, y: 24.0, z: 160, width: 13, feature: 'kerb_left' },
      { x: 400, y: 18.0, z: 80, width: 13, bankingDeg: 3, feature: 'kerb_right' },
      { x: 420, y: 12.0, z: -80, width: 13, feature: 'normal' },
      { x: 310, y: 6.5, z: -220, width: 13, bankingDeg: 3, feature: 'kerb_both' },
      { x: 140, y: 3.0, z: -260, width: 13.5, feature: 'kerb_left' },
      { x: 15, y: 0.8, z: -170, width: 13.5, feature: 'normal' }
    ]
  },

  azure_coast_highway: {
    id: 'azure_coast_highway',
    name: 'Azure Coast Highway',
    subtitle: 'Closed Coastal Racing Circuit',
    environmentType: 'coastal',
    closedLoop: true,
    lengthMeters: 3420,
    defaultLaps: 2,
    surfaceGripDry: 0.98,
    surfaceGripWet: 0.64,
    description:
      'High-speed closed Mediterranean coastal course overlooking the ocean, linking fast sweeping cliffside curves, a suspension bridge crossing, and a headland tunnel.',
    themeColors: {
      ground: '#3f5a3c',
      rock: '#8d7c68',
      water: '#0c4a6e',
      barrierPrimary: '#0ea5e9',
      barrierSecondary: '#f8fafc'
    },
    controlPoints: [
      { x: 0, y: 2, z: 0, width: 15, feature: 'normal' },
      { x: 0, y: 3, z: 260, width: 15, feature: 'bridge' },
      { x: 40, y: 5, z: 500, width: 15, feature: 'bridge' },
      { x: 180, y: 9, z: 620, width: 14.5, bankingDeg: 3, feature: 'kerb_right' },
      { x: 370, y: 12, z: 580, width: 14.5, feature: 'normal' },
      { x: 490, y: 10, z: 420, width: 14, feature: 'tunnel' },
      { x: 480, y: 7, z: 210, width: 14.5, feature: 'normal' },
      { x: 380, y: 5, z: 30, width: 14.5, bankingDeg: 2, feature: 'kerb_left' },
      { x: 290, y: 4, z: -150, width: 14.5, feature: 'kerb_both' },
      { x: 140, y: 3, z: -240, width: 15, bankingDeg: 2, feature: 'normal' },
      { x: 20, y: 2, z: -160, width: 15, feature: 'normal' }
    ]
  },

  apex_proving_grounds: {
    id: 'apex_proving_grounds',
    name: 'Apex Proving Grounds',
    subtitle: 'Professional Vehicle Testing Facility',
    environmentType: 'testing',
    closedLoop: true,
    lengthMeters: 2850,
    defaultLaps: 3,
    surfaceGripDry: 1.04,
    surfaceGripWet: 0.70,
    description:
      'Dedicated automotive engineering test track combining a 1.0 km flat acceleration & braking straight, high-speed banked bowl corners, and a technical handling chicane for repeatable telemetry.',
    themeColors: {
      ground: '#3a4a35',
      rock: '#4b5563',
      barrierPrimary: '#eab308',
      barrierSecondary: '#111827'
    },
    controlPoints: [
      { x: 0, y: 0, z: 0, width: 18, feature: 'pit' },
      { x: 0, y: 0, z: 350, width: 18, feature: 'normal' },
      { x: 0, y: 0, z: 700, width: 18, feature: 'normal' },
      { x: 60, y: 1, z: 860, width: 17, bankingDeg: 7, feature: 'kerb_both' },
      { x: 210, y: 2, z: 900, width: 17, bankingDeg: 8, feature: 'kerb_right' },
      { x: 340, y: 1, z: 780, width: 16, bankingDeg: 6, feature: 'normal' },
      { x: 340, y: 0, z: 480, width: 16, feature: 'normal' },
      { x: 280, y: 0, z: 310, width: 15, feature: 'kerb_both' },
      { x: 350, y: 0, z: 140, width: 15, feature: 'kerb_both' },
      { x: 310, y: 0, z: -90, width: 16, bankingDeg: 5, feature: 'kerb_right' },
      { x: 160, y: 0, z: -180, width: 17, bankingDeg: 5, feature: 'normal' },
      { x: 20, y: 0, z: -120, width: 18, feature: 'pit' }
    ]
  },

  apex_drag_strip: {
    id: 'apex_drag_strip',
    name: 'Apex Quarter-Mile Drag Strip',
    subtitle: 'Measured 402.3 m Acceleration & Braking Strip',
    environmentType: 'drag',
    closedLoop: false,
    lengthMeters: 1400,
    defaultLaps: 1,
    surfaceGripDry: 1.10,
    surfaceGripWet: 0.72,
    description:
      'Laser-flat 1.4 km paved runway featuring an accurately measured 402.336 m (quarter-mile) trap, high-grip launch pad, Christmas tree start lights, and an extended high-speed top-speed & braking shutdown zone.',
    themeColors: {
      ground: '#3c4538',
      rock: '#4b5563',
      barrierPrimary: '#f97316',
      barrierSecondary: '#18181b'
    },
    controlPoints: [
      { x: 0, y: 0, z: -40, width: 20, feature: 'pit' },
      { x: 0, y: 0, z: 0, width: 20, feature: 'pit' },
      { x: 0, y: 0, z: 200, width: 20, feature: 'normal' },
      { x: 0, y: 0, z: 402.34, width: 20, feature: 'normal' },
      { x: 0, y: 0, z: 750, width: 20, feature: 'normal' },
      { x: 0, y: 0, z: 1100, width: 20, feature: 'normal' },
      { x: 0, y: 0, z: 1400, width: 20, feature: 'normal' }
    ]
  }
};

export const TRACK_LIST: TrackDefinition[] = [
  TRACKS.apex_gp_circuit,
  TRACKS.alpine_crest_pass,
  TRACKS.azure_coast_highway,
  TRACKS.apex_proving_grounds,
  TRACKS.apex_drag_strip
];

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/**
 * Generates a densely sampled, arc-length parameterized 3D spline for physics, AI, and mesh generation.
 */
export function sampleTrackSpline(track: TrackDefinition, samplesPerSegment = 24): SampledTrackNode[] {
  const pts = track.controlPoints;
  const n = pts.length;
  const raw: Array<{ x: number; y: number; z: number; width: number; bankingDeg: number; feature: TrackPoint['feature'] }> = [];

  const segCount = track.closedLoop ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const p0 = pts[track.closedLoop ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[track.closedLoop ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const p3 = pts[track.closedLoop ? (i + 2) % n : Math.min(n - 1, i + 2)];

    for (let s = 0; s < samplesPerSegment; s++) {
      const t = s / samplesPerSegment;
      raw.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        width: p1.width + (p2.width - p1.width) * t,
        bankingDeg: (p1.bankingDeg ?? 0) + ((p2.bankingDeg ?? 0) - (p1.bankingDeg ?? 0)) * t,
        feature: t < 0.5 ? p1.feature ?? 'normal' : p2.feature ?? 'normal'
      });
    }
  }
  if (!track.closedLoop) {
    const last = pts[n - 1];
    raw.push({
      x: last.x,
      y: last.y,
      z: last.z,
      width: last.width,
      bankingDeg: last.bankingDeg ?? 0,
      feature: last.feature ?? 'normal'
    });
  }

  const nodes: SampledTrackNode[] = [];
  let accumDist = 0;
  const m = raw.length;

  for (let i = 0; i < m; i++) {
    const prev = raw[track.closedLoop ? (i - 1 + m) % m : Math.max(0, i - 1)];
    const curr = raw[i];
    const next = raw[track.closedLoop ? (i + 1) % m : Math.min(m - 1, i + 1)];

    if (i > 0) {
      const dx = curr.x - raw[i - 1].x;
      const dy = curr.y - raw[i - 1].y;
      const dz = curr.z - raw[i - 1].z;
      accumDist += Math.hypot(dx, dy, dz);
    }

    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    let tz = next.z - prev.z;
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen;
    ty /= tLen;
    tz /= tLen;

    // Right vector = Up(0,1,0) x Tangent (left-handed Babylon coordinates: Right = Up x Forward)
    let rx = tz;
    let ry = 0;
    let rz = -tx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    rz /= rLen;

    // Signed curvature in XZ plane
    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;
    const cross = (v1x * v2z - v1z * v2x) / (l1 * l2);
    const segLen = (l1 + l2) * 0.5;
    const curvature = segLen > 0.01 ? Math.asin(Math.max(-1, Math.min(1, cross))) / segLen : 0;

    nodes.push({
      x: curr.x,
      y: curr.y,
      z: curr.z,
      tx,
      ty,
      tz,
      rx,
      ry,
      rz,
      width: curr.width,
      bankingRad: (curr.bankingDeg * Math.PI) / 180,
      curvature,
      distanceM: accumDist,
      feature: curr.feature
    });
  }

  return nodes;
}

export function getTrackTotalLength(nodes: SampledTrackNode[], closedLoop: boolean): number {
  if (nodes.length < 2) return 0;
  let total = nodes[nodes.length - 1].distanceM;
  if (closedLoop) {
    const a = nodes[nodes.length - 1];
    const b = nodes[0];
    total += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
  }
  return total;
}

export function findClosestTrackNode(
  nodes: SampledTrackNode[],
  x: number,
  z: number,
  hintIndex?: number
): { index: number; lateralOffset: number; distSq: number } {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  const n = nodes.length;

  if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < n) {
    const window = 28;
    for (let offset = -window; offset <= window; offset++) {
      const idx = ((hintIndex + offset) % n + n) % n;
      const node = nodes[idx];
      const dx = x - node.x;
      const dz = z - node.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 1800) {
      const node = nodes[bestIdx];
      const lateralOffset = (x - node.x) * node.rx + (z - node.z) * node.rz;
      return { index: bestIdx, lateralOffset, distSq: bestDistSq };
    }
  }

  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    const dx = x - node.x;
    const dz = z - node.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  const node = nodes[bestIdx];
  const lateralOffset = (x - node.x) * node.rx + (z - node.z) * node.rz;
  return { index: bestIdx, lateralOffset, distSq: bestDistSq };
}
