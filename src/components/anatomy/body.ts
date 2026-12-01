import { Euler, Matrix4, Quaternion, Vector3 } from "three";
import type { Ring, Vec3 } from "@/components/anatomy/loft";
import type { BodyMuscle } from "@/components/anatomy/regions";

type Vec4 = [number, number, number, number];

export type MuscleSpec = {
  muscle: BodyMuscle;
  position: Vec3;
  quaternion: Vec4;
  scale: Vec3;
};

export const torsoRings: Ring[] = [
  { y: 0.82, rx: 0.092, rz: 0.086, oz: -0.01 },
  { y: 0.88, rx: 0.142, rz: 0.108, oz: -0.018 },
  { y: 0.94, rx: 0.15, rz: 0.112, oz: -0.01 },
  { y: 1.0, rx: 0.136, rz: 0.104, oz: -0.002 },
  { y: 1.07, rx: 0.114, rz: 0.092, oz: 0.004 },
  { y: 1.13, rx: 0.12, rz: 0.098, oz: 0.012 },
  { y: 1.19, rx: 0.136, rz: 0.112, oz: 0.018 },
  { y: 1.25, rx: 0.15, rz: 0.124, oz: 0.02 },
  { y: 1.31, rx: 0.154, rz: 0.126, oz: 0.016 },
  { y: 1.36, rx: 0.146, rz: 0.11, oz: 0.006 },
  { y: 1.4, rx: 0.15, rz: 0.098, oz: -0.004 },
  { y: 1.44, rx: 0.096, rz: 0.076, oz: 0 },
  { y: 1.49, rx: 0.056, rz: 0.05, oz: 0.004 },
  { y: 1.545, rx: 0.044, rz: 0.042, oz: 0.008 },
];

export const rightJoints = {
  shoulder: [0.168, 1.395, 0.012] as Vec3,
  elbow: [0.224, 1.072, 0.05] as Vec3,
  wrist: [0.25, 0.792, 0.068] as Vec3,
  hip: [0.098, 0.9, -0.004] as Vec3,
  knee: [0.104, 0.462, 0.018] as Vec3,
  ankle: [0.1, 0.078, -0.008] as Vec3,
};

export const armRadii = [0.05, 0.052, 0.048, 0.044, 0.04, 0.038];
export const forearmRadii = [0.04, 0.038, 0.034, 0.03, 0.026];
export const thighRadii = [0.074, 0.07, 0.062, 0.054, 0.046];
export const shinRadii = [0.044, 0.042, 0.04, 0.034, 0.028];

function flipX(point: Vec3): Vec3 {
  return [-point[0], point[1], point[2]];
}

export function mirrorJoint(point: Vec3): Vec3 {
  return flipX(point);
}

export const leftJoints = {
  shoulder: mirrorJoint(rightJoints.shoulder),
  elbow: mirrorJoint(rightJoints.elbow),
  wrist: mirrorJoint(rightJoints.wrist),
  hip: mirrorJoint(rightJoints.hip),
  knee: mirrorJoint(rightJoints.knee),
  ankle: mirrorJoint(rightJoints.ankle),
};

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: Vec3, amount: number): Vec3 {
  return [a[0] * amount, a[1] * amount, a[2] * amount];
}

function lerp(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function length(a: Vec3) {
  return Math.hypot(a[0], a[1], a[2]);
}

function norm(a: Vec3): Vec3 {
  const span = length(a) || 1;
  return [a[0] / span, a[1] / span, a[2] / span];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function basisQuaternion(x: Vec3, y: Vec3, z: Vec3): Vec4 {
  const matrix = new Matrix4().makeBasis(new Vector3(...x), new Vector3(...y), new Vector3(...z));
  const quaternion = new Quaternion().setFromRotationMatrix(matrix);
  return [quaternion.x, quaternion.y, quaternion.z, quaternion.w];
}

function eulerQuaternion(rotation: Vec3): Vec4 {
  const quaternion = new Quaternion().setFromEuler(new Euler(rotation[0], rotation[1], rotation[2]));
  return [quaternion.x, quaternion.y, quaternion.z, quaternion.w];
}

function sampleRing(y: number): Ring {
  const rings = torsoRings;
  if (y <= rings[0].y) return rings[0];
  const last = rings[rings.length - 1];
  if (y >= last.y) return last;
  for (let i = 0; i < rings.length - 1; i++) {
    const a = rings[i];
    const b = rings[i + 1];
    if (y < a.y || y > b.y) continue;
    const t = (y - a.y) / (b.y - a.y);
    return {
      y,
      rx: a.rx + (b.rx - a.rx) * t,
      rz: a.rz + (b.rz - a.rz) * t,
      ox: (a.ox ?? 0) + ((b.ox ?? 0) - (a.ox ?? 0)) * t,
      oz: (a.oz ?? 0) + ((b.oz ?? 0) - (a.oz ?? 0)) * t,
    };
  }
  return rings[0];
}

function surfaceZ(y: number, x: number, front: boolean) {
  const ring = sampleRing(y);
  const nx = Math.min(Math.abs(x) / Math.max(ring.rx, 0.001), 0.94);
  const dz = ring.rz * Math.sqrt(1 - nx * nx);
  return front ? (ring.oz ?? 0) + dz : (ring.oz ?? 0) - dz;
}

function pair(muscle: BodyMuscle, position: Vec3, size: Vec3, rotation: Vec3 = [0, 0, 0]): MuscleSpec[] {
  const [rx, ry, rz] = rotation;
  return [
    { muscle, position, scale: size, quaternion: eulerQuaternion(rotation) },
    {
      muscle,
      position: flipX(position),
      scale: size,
      quaternion: eulerQuaternion([rx, -ry, -rz]),
    },
  ];
}

function sheet(muscle: BodyMuscle, x: number, y: number, size: Vec3, rotation: Vec3, face: "front" | "back"): MuscleSpec[] {
  const surface = surfaceZ(y, x, face === "front");
  const z = face === "front" ? surface - size[2] * 0.22 : surface + size[2] * 0.22;
  return pair(muscle, [x, y, z], size, rotation);
}

function alongBone(muscle: BodyMuscle, from: Vec3, to: Vec3, t: number, offset: Vec3, size: Vec3): MuscleSpec[] {
  return [1, -1].map((side) => {
    const start = side === 1 ? from : flipX(from);
    const end = side === 1 ? to : flipX(to);
    const yAxis = norm(sub(end, start));
    let hint: Vec3 = [0, 0, 1];
    if (Math.abs(dot(yAxis, hint)) > 0.85) hint = [1, 0, 0];
    const xAxis = norm(cross(yAxis, hint));
    const zAxis = norm(cross(xAxis, yAxis));
    const center = add(lerp(start, end, t), [offset[0] * side, offset[1], offset[2]]);
    return {
      muscle,
      position: center,
      quaternion: basisQuaternion(xAxis, yAxis, zAxis),
      scale: size,
    };
  });
}

function beyond(from: Vec3, to: Vec3, distance: number, side: 1 | -1): Vec3 {
  const start = side === 1 ? from : flipX(from);
  const end = side === 1 ? to : flipX(to);
  return add(end, scale(norm(sub(end, start)), distance));
}

const { shoulder, elbow, wrist, hip, knee, ankle } = rightJoints;

export const muscles: MuscleSpec[] = [
  ...sheet("klatka", 0.058, 1.292, [0.072, 0.05, 0.034], [0.42, 0.12, -0.42], "front"),
  ...sheet("klatka", 0.086, 1.348, [0.05, 0.032, 0.026], [0.55, 0.32, -0.5], "front"),
  ...sheet("brzuch", 0.03, 1.208, [0.027, 0.022, 0.016], [0.12, 0, 0], "front"),
  ...sheet("brzuch", 0.029, 1.154, [0.026, 0.021, 0.016], [0.08, 0, 0], "front"),
  ...sheet("brzuch", 0.027, 1.1, [0.025, 0.02, 0.015], [0.05, 0, 0], "front"),
  ...sheet("brzuch", 0.025, 1.048, [0.023, 0.019, 0.014], [0.02, 0, 0], "front"),
  ...sheet("brzuch", 0.092, 1.14, [0.036, 0.078, 0.028], [0.28, 0.35, -0.48], "front"),
  ...sheet("plecy", 0.055, 1.45, [0.058, 0.034, 0.024], [0.72, 0.15, -0.62], "back"),
  ...sheet("plecy", 0.07, 1.372, [0.072, 0.03, 0.02], [0.12, 0, -0.12], "back"),
  ...sheet("plecy", 0.028, 1.29, [0.032, 0.05, 0.016], [-0.18, 0, 0], "back"),
  ...sheet("plecy", 0.118, 1.22, [0.058, 0.098, 0.026], [0.32, -0.22, 0.38], "back"),
  ...sheet("plecy", 0.09, 1.1, [0.048, 0.068, 0.022], [0.12, 0, 0.16], "back"),
  ...sheet("plecy", 0.026, 1.15, [0.02, 0.12, 0.018], [0, 0, 0], "back"),
  ...sheet("posladki", 0.072, 0.905, [0.07, 0.055, 0.048], [-0.28, 0.18, 0.08], "back"),
  ...sheet("posladki", 0.112, 0.96, [0.038, 0.032, 0.028], [-0.1, 0.2, 0.15], "back"),
  ...pair("barki", [shoulder[0] - 0.012, shoulder[1] - 0.008, shoulder[2] + 0.05], [0.046, 0.05, 0.038], [0.48, 0.22, -0.32]),
  ...pair("barki", [shoulder[0] + 0.04, shoulder[1] - 0.028, shoulder[2]], [0.038, 0.058, 0.04], [0, 0, -0.18]),
  ...pair("barki", [shoulder[0] - 0.006, shoulder[1] - 0.012, shoulder[2] - 0.048], [0.044, 0.05, 0.036], [-0.42, -0.16, 0.18]),
  ...alongBone("biceps", shoulder, elbow, 0.55, [0, 0, 0.034], [0.034, 0.09, 0.03]),
  ...alongBone("triceps", shoulder, elbow, 0.52, [0, 0, -0.032], [0.032, 0.098, 0.03]),
  ...alongBone("triceps", shoulder, elbow, 0.62, [0.02, 0, -0.014], [0.024, 0.072, 0.024]),
  ...alongBone("przedramiona", elbow, wrist, 0.5, [0, 0, 0.022], [0.024, 0.082, 0.02]),
  ...alongBone("przedramiona", elbow, wrist, 0.48, [0.01, 0, -0.012], [0.02, 0.074, 0.018]),
  ...alongBone("czworoglowe", hip, knee, 0.42, [0.006, 0, 0.044], [0.042, 0.155, 0.04]),
  ...alongBone("czworoglowe", hip, knee, 0.48, [0.038, 0, 0.01], [0.034, 0.14, 0.038]),
  ...alongBone("czworoglowe", hip, knee, 0.72, [-0.016, 0, 0.026], [0.03, 0.068, 0.03]),
  ...alongBone("dwuglowe", hip, knee, 0.42, [0.018, 0, -0.04], [0.032, 0.14, 0.03]),
  ...alongBone("dwuglowe", hip, knee, 0.5, [-0.012, 0, -0.03], [0.026, 0.125, 0.026]),
  ...alongBone("lydki", knee, ankle, 0.32, [-0.012, 0, -0.028], [0.03, 0.086, 0.032]),
  ...alongBone("lydki", knee, ankle, 0.36, [0.022, 0, -0.02], [0.026, 0.078, 0.028]),
  ...alongBone("lydki", knee, ankle, 0.58, [0, 0, -0.016], [0.03, 0.05, 0.024]),
  ...alongBone("lydki", knee, ankle, 0.48, [0.004, 0, 0.026], [0.016, 0.09, 0.014]),
];

export function sidePoint(from: Vec3, to: Vec3, distance: number, side: 1 | -1) {
  return beyond(from, to, distance, side);
}

export function boneQuaternion(from: Vec3, to: Vec3, side: 1 | -1): Vec4 {
  const start = side === 1 ? from : flipX(from);
  const end = side === 1 ? to : flipX(to);
  const yAxis = norm(sub(end, start));
  let hint: Vec3 = [0, 0, 1];
  if (Math.abs(dot(yAxis, hint)) > 0.85) hint = [1, 0, 0];
  const xAxis = norm(cross(yAxis, hint));
  const zAxis = norm(cross(xAxis, yAxis));
  return basisQuaternion(xAxis, yAxis, zAxis);
}
