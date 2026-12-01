import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";

export type Ring = {
  y: number;
  rx: number;
  rz: number;
  ox?: number;
  oz?: number;
};

export type Vec3 = [number, number, number];

function outwardNormals(geometry: BufferGeometry) {
  geometry.computeVertexNormals();
  const position = geometry.getAttribute("position");
  const normal = geometry.getAttribute("normal");
  let maxX = -Infinity;
  let index = 0;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    if (x > maxX) {
      maxX = x;
      index = i;
    }
  }
  if (normal.getX(index) >= 0) return;

  const src = geometry.getIndex();
  if (!src) return;
  const flipped = Array.from(src.array);
  for (let i = 0; i < flipped.length; i += 3) {
    const swap = flipped[i + 1];
    flipped[i + 1] = flipped[i + 2];
    flipped[i + 2] = swap;
  }
  geometry.setIndex(flipped);
  geometry.computeVertexNormals();
}

function tubeIndices(rings: number, segments: number) {
  const indices: number[] = [];
  for (let r = 0; r < rings - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const i2 = (i + 1) % segments;
      const a = r * segments + i;
      const b = r * segments + i2;
      const c = (r + 1) * segments + i;
      const d = (r + 1) * segments + i2;
      indices.push(a, c, b, b, c, d);
    }
  }
  return indices;
}

export function loftEllipses(rings: Ring[], segments = 48): BufferGeometry {
  const sorted = [...rings].sort((a, b) => a.y - b.y);
  const positions: number[] = [];
  for (const ring of sorted) {
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      positions.push(
        (ring.ox ?? 0) + Math.cos(angle) * ring.rx,
        ring.y,
        (ring.oz ?? 0) + Math.sin(angle) * ring.rz,
      );
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(tubeIndices(sorted.length, segments));
  outwardNormals(geometry);
  return geometry;
}

export function loftTube(from: Vec3, to: Vec3, radii: number[], segments = 22): BufferGeometry {
  const start = new Vector3(...from);
  const end = new Vector3(...to);
  const dir = end.clone().sub(start);
  const length = dir.length() || 1;
  dir.multiplyScalar(1 / length);
  const hint = Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const xAxis = new Vector3().crossVectors(dir, hint).normalize();
  const zAxis = new Vector3().crossVectors(xAxis, dir).normalize();
  const positions: number[] = [];

  for (let r = 0; r < radii.length; r++) {
    const t = radii.length === 1 ? 0 : r / (radii.length - 1);
    const center = start.clone().lerp(end, t);
    const radius = radii[r];
    for (let i = 0; i < segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      const point = center
        .clone()
        .addScaledVector(xAxis, Math.cos(angle) * radius)
        .addScaledVector(zAxis, Math.sin(angle) * radius);
      positions.push(point.x, point.y, point.z);
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(tubeIndices(radii.length, segments));
  outwardNormals(geometry);
  return geometry;
}
