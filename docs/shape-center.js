// Uniform surface mass for meshes; equal mass per sample for point clouds.
// Triangle weighting is independent of tessellation density and UV seams.
export function shapeCenter(positions, indices, pointCloud = false) {
  const center = [0, 0, 0];
  let weight = 0;
  if (!pointCloud) {
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
      const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
      const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      for (let axis = 0; axis < 3; axis++) center[axis] += area * (positions[a + axis] + positions[b + axis] + positions[c + axis]) / 3;
      weight += area;
    }
  }
  if (weight > 0) return center.map(value => value / weight);
  // Every point-cloud sample has the same symmetric glyph and vertex count.
  // Their vertex mean is therefore the mean of the original sample positions.
  center.fill(0);
  for (let i = 0; i < positions.length; i++) center[i % 3] += positions[i];
  return center.map(value => value / Math.max(1, positions.length / 3));
}
