import * as THREE from 'three';

/**
 * Creates a flat annular sector in the XZ plane matching helpers.cpp::drawCircle:
 * vertices at (r * cos(theta), 0, r * sin(theta)), facing +Y.
 */
export function createRingSectorGeometry(
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number,
  segments = 48,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const theta = startAngle + (endAngle - startAngle) * t;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    // Outer vertex (2*i)
    positions.push(outerRadius * cosT, 0, outerRadius * sinT);
    normals.push(0, 1, 0);
    uvs.push(t * 4, 1);

    // Inner vertex (2*i + 1)
    positions.push(innerRadius * cosT, 0, innerRadius * sinT);
    normals.push(0, 1, 0);
    uvs.push(t * 4, 0);
  }

  for (let i = 0; i < segments; i += 1) {
    const a = i * 2;
    const b = a + 1;
    const c = a + 2;
    const d = a + 3;
    // Counter-clockwise when viewed from +Y (since +theta moves clockwise in XZ)
    indices.push(a, b, c);
    indices.push(b, d, c);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/**
 * Creates a solid 3D curved barrier wall (top cap + inner & outer vertical walls)
 * matching track.cpp::drawCurvedWall + drawCircle.
 */
export function createCurvedWallGeometry(
  innerRadius: number,
  outerRadius: number,
  height: number,
  startAngle: number,
  endAngle: number,
  segments = 48,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const pushQuad = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
  ) => {
    const base = positions.length / 3;
    positions.push(...p0, ...p1, ...p2, ...p3);
    normals.push(...n, ...n, ...n, ...n);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };

  for (let i = 0; i < segments; i += 1) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const th0 = startAngle + (endAngle - startAngle) * t0;
    const th1 = startAngle + (endAngle - startAngle) * t1;
    const thMid = (th0 + th1) * 0.5;

    const c0 = Math.cos(th0);
    const s0 = Math.sin(th0);
    const c1 = Math.cos(th1);
    const s1 = Math.sin(th1);
    const cm = Math.cos(thMid);
    const sm = Math.sin(thMid);

    // Top face (y = height)
    pushQuad(
      [outerRadius * c0, height, outerRadius * s0],
      [outerRadius * c1, height, outerRadius * s1],
      [innerRadius * c1, height, innerRadius * s1],
      [innerRadius * c0, height, innerRadius * s0],
      [0, 1, 0],
    );

    // Outer vertical wall
    pushQuad(
      [outerRadius * c0, 0, outerRadius * s0],
      [outerRadius * c1, 0, outerRadius * s1],
      [outerRadius * c1, height, outerRadius * s1],
      [outerRadius * c0, height, outerRadius * s0],
      [cm, 0, sm],
    );

    // Inner vertical wall (only if innerRadius > 0)
    if (innerRadius > 0.001) {
      pushQuad(
        [innerRadius * c1, 0, innerRadius * s1],
        [innerRadius * c0, 0, innerRadius * s0],
        [innerRadius * c0, height, innerRadius * s0],
        [innerRadius * c1, height, innerRadius * s1],
        [-cm, 0, -sm],
      );
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * Evaluates the exact 4x4 cubic Bezier hill patch from environment.cpp::hillPoints.
 */
export function createBezierHillGeometry(gridSegments = 24): THREE.BufferGeometry {
  const controlPoints: [number, number, number][][] = [
    [[-1.5, 0.0, -1.5], [-0.5, 0.0, -1.5], [0.5, 0.0, -1.5], [1.5, 0.0, -1.5]],
    [[-1.5, 0.0, -0.5], [-0.5, 1.0, -0.5], [0.5, 1.0, -0.5], [1.5, 0.0, -0.5]],
    [[-1.5, 0.0, 0.5], [-0.5, 1.0, 0.5], [0.5, 1.0, 0.5], [1.5, 0.0, 0.5]],
    [[-1.5, 0.0, 1.5], [-0.5, 0.0, 1.5], [0.5, 0.0, 1.5], [1.5, 0.0, 1.5]],
  ];

  const bernstein = (i: number, t: number): number => {
    const u = 1 - t;
    if (i === 0) return u * u * u;
    if (i === 1) return 3 * t * u * u;
    if (i === 2) return 3 * t * t * u;
    return t * t * t;
  };

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= gridSegments; iy += 1) {
    const v = iy / gridSegments;
    for (let ix = 0; ix <= gridSegments; ix += 1) {
      const u = ix / gridSegments;
      let px = 0;
      let py = 0;
      let pz = 0;

      for (let i = 0; i < 4; i += 1) {
        const bi = bernstein(i, u);
        for (let j = 0; j < 4; j += 1) {
          const w = bi * bernstein(j, v);
          const pt = controlPoints[i][j];
          px += pt[0] * w;
          py += pt[1] * w;
          pz += pt[2] * w;
        }
      }

      positions.push(px, py, pz);
      uvs.push(u * 4, v * 4);
    }
  }

  const stride = gridSegments + 1;
  for (let iy = 0; iy < gridSegments; iy += 1) {
    for (let ix = 0; ix < gridSegments; ix += 1) {
      const a = iy * stride + ix;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
