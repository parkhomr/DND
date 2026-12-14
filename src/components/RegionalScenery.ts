import * as T from 'three';
import { regions, type TileKind } from '../lib/regions';
type Fixed = (
  shape: 'pine' | 'box' | 'post' | 'stone',
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  angle?: number,
) => void;

export function landscape(i: number, f: Fixed, random: () => number) {
  const { land, rock, accent, water, road } = regions[i];
  function grow(x: number, z: number, t: TileKind) {
    const h = 1.5 + random() * 2.8;
    if (t === 'rock') {
      const height = i === 1 ? h * 1.55 : i === 5 ? h * 0.55 : h;
      f('stone', rock, x, height * 0.29, z, 1.65, height, 1.64, random());
      if (i === 1) f('stone', land, x, height * 0.59, z, 1.4, height * 0.5, 1.44);
      if (i === 4) f('pine', rock, x, 9, z, 2, -h * 1.9, 2);
    } else if (t === 'forest') {
      if (i === 1) {
        f('post', 0x392d2a, x, 0.6, z, 0.22, 1.25, 0.22);
        for (let j = 0; j < 4; j++) {
          const w = 1.55 - 0.29 * j,
            y = h * (0.32 + j * 0.19);
          f('pine', 0x295054, x, y, z, w, 0.5 * h, w);
          f('pine', land, x, y + 0.13, z, w * 0.91, 0.48 * h, w * 0.91);
        }
      } else if (i === 4) {
        for (let k = 0; k < 3; k++) {
          const a = h / (k + 1);
          f('post', k ? 0x695bba : 0x2284a6, x + k * 0.22, a * 0.36, z, 0.47, a * 0.72, 0.4);
          f('pine', k ? 0xb399ff : accent, x + k * 0.22, a * 0.86, z, 0.47, a * 0.28, 0.4);
        }
      } else if (i === 5) {
        f('post', 0x467652, x, h * 0.25, z, 0.24, h * 0.5, 0.24);
        for (const s of [-1, 1]) {
          const y = h * (0.21 + s * 0.04);
          f('box', 0x497951, x + s * 0.16, y, z, 0.4, 0.13, 0.15);
          f('post', 0x588751, x + s * 0.34, y + 0.2, z, 0.15, 0.52, 0.15);
          f('stone', 0xd74253, x + s * 0.34, y + 0.46, z, 0.13, 0.14, 0.13);
        }
      } else {
        const leaf =
          i === 7
            ? [0xc44617, 0xffb331, 0x923618]
            : i === 8
              ? [0xaa63a1, 0x874f96, 0xdb9eca]
              : [0x486139, 0x697639, 0x344d34];
        f('post', 0x503329, x, h * 0.45, z, 0.24, h * 0.9, 0.24);
        for (let j = 0; j < 5; j++) {
          const u = x + 0.63 * Math.cos(j * 1.26),
            v = z + 0.63 * Math.sin(j * 1.26);
          f(
            'stone',
            leaf[j % 3],
            u,
            h + random() * 0.48,
            v,
            1.55,
            i === 6 ? 0.49 : 1.29,
            1.52,
            random(),
          );
          if (i === 2) f('pine', leaf[j % 3], u, h * 0.77, v, 0.37, -h * 0.67, 0.34);
        }
      }
    } else if (t === 'water') {
      if (i === 2 && random() < 0.23) f('post', 0x69934f, x, 0, z, 0.53, 0.025, 0.48);
      f(
        'box',
        i === 6 ? 0xa0e6f6 : accent,
        x + random() * 0.5,
        -0.043,
        z,
        0.46,
        0.01,
        0.045,
        random() * 0.45,
      );
    } else if (t === 'road') {
      f(
        'stone',
        i === 1 ? land : rock,
        x + random() - 0.5,
        0.002,
        z + random() - 0.5,
        0.14,
        0.022,
        0.08,
        random(),
      );
    } else if (i === 5) {
      if (random() < 0.23) f('stone', road, x, 0.025, z, 0.48, 0.11, 0.24, random());
    } else if (i === 3) {
      if (random() < 0.35) f('stone', rock, x, 0.04, z, 0.39, 0.26, 0.34, random());
    } else
      for (let j = 0; j < 3; j++) {
        const u = x + random() - 0.5,
          v = z + random() - 0.5,
          a = 0.12 + random() * (i === 2 ? 0.56 : 0.18);
        f(
          'pine',
          i === 1 ? 0x91aabd : i === 8 || i === 4 ? 0x6067a1 : 0x53683c,
          u,
          a * 0.45,
          v,
          0.092,
          a,
          0.09,
        );
        if (random() < 0.15) f('stone', accent, u, a, v, 0.105, 0.077, 0.1);
      }
  }
  function monument(x: number, z: number, site: boolean) {
    z -= 0.7;
    if (i === 6 && site) {
      for (let j = 0; j < 6; j++)
        f('post', j % 2 ? 0xb84e32 : 0xffe9c3, x, j + 0.5, z, 2 - j * 0.13, 1, 2 - j * 0.13);
      f('post', rock, x, 6, z, 2.5, 0.24, 2.5);
      f('post', accent, x, 6.63, z, 1, 1.12, 1);
      f('pine', rock, x, 7.6, z, 2, 0.92, 2);
    } else if ((i === 7 && site) || (i === 2 && !site)) {
      f('post', 0x523729, x, 2.5, z, 1.34, 5, 1.34);
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6;
        f('stone', 0x503223, x + Math.cos(a), 0.2, z + Math.sin(a), 1.9, 0.73, 0.44, -a);
        f(
          'stone',
          j % 2 ? land : accent,
          x + 2 * Math.cos(a),
          5 + random() * 2,
          z + 2 * Math.sin(a),
          3.7,
          3,
          3.7,
        );
      }
    } else if (i === 4 && !site) {
      for (let j = -2; j <= 2; j++) {
        const a = 1 + random() * 3;
        f('post', 0xc2a2da, x + j, a / 2, z, 0.3, a, 0.3);
        f('stone', j % 2 ? accent : 0xb279ff, x + j, a, z, 1.7, 0.9, 1.7);
      }
    } else if ((i === 2 && site) || (i === 6 && !site)) {
      for (let j = -4; j <= 4; j++) {
        const w = 1.5 - j * j * 0.077;
        f('box', 0x623322, x + j * 0.48, 0.28, z, 0.46, 0.24, w);
        for (const s of [-1, 1])
          f(
            'post',
            0x794b30,
            x + j * 0.48,
            0.48,
            z + (s * w) / 2,
            0.15,
            i === 2 ? 0.6 : 1 + random() * 2,
            0.15,
          );
      }
      f('post', rock, x, 1.45, z, 0.12, 2.9, 0.12);
      f('stone', accent, x, 2.66, z, 0.41, 0.56, 0.41);
    } else if ((i === 5 && site) || (i === 3 && site)) {
      f('post', rock, x, 0.47, z, 2.35, 0.94, 2.35);
      f('post', water, x, 0.95, z, 1.87, 0.05, 1.87);
      for (let j = 0; j < 14; j++)
        f(
          'box',
          road,
          x + Math.cos((j * Math.PI) / 7),
          1,
          z + Math.sin((j * Math.PI) / 7),
          0.34,
          0.33,
          0.43,
          (-j * Math.PI) / 7,
        );
    } else if (i === 8) {
      for (let j = 0; j < 32; j++) {
        const a = (j * Math.PI) / 16;
        f(
          'stone',
          j % 4 ? road : accent,
          x + 2 * Math.cos(a),
          site ? 2.35 + 2 * Math.sin(a) : 0.35,
          site ? z : z + 2 * Math.sin(a),
          0.44,
          0.44,
          0.44,
        );
      }
      f('stone', accent, x, 2.35, z, 1.34, 1.34, 1.34);
      f('pine', rock, x, 0.9, z, 0.57, 1.8, 0.57);
    } else if (!site && (i === 1 || i === 3)) {
      for (let j = -4; j <= 4; j++) {
        const a = 6 - Math.abs(j) + random();
        f('post', i === 1 ? 0x85c8e5 : rock, x + j * 0.51, a / 2, z, 0.57, a, 0.65);
        f('pine', accent, x + j * 0.51, a, z, 0.56, 1.12, 0.65);
      }
    } else {
      const n = i === 5 ? 2 : 1;
      for (let j = -n; j <= n; j++) {
        f('post', rock, x + j * 1.8, 1.8, z, 0.51, 3.6, 0.51);
        f('box', road, x + j * 1.8, 3.6, z, 1.87, 0.49, 0.87);
      }
      if (i === 1) {
        f('pine', 0xcda153, x, 2.62, z, 1.26, 1.69, 1.26);
        f('stone', accent, x, 1.79, z, 0.32, 0.46, 0.32);
      } else
        for (let j = -2; j <= 2; j++)
          f('pine', accent, x + j * 0.43, 1.85, z, 0.35, 2 - Math.abs(j) * 0.59, 0.35);
    }
  }
  return { grow, monument };
}

export function weather(i: number, scene: T.Scene, random: () => number) {
  const coords = new Float32Array((i === 1 || i === 2 ? 620 : 220) * 3);
  const seeds = coords.map(() => random());
  const geometry = new T.BufferGeometry(),
    attr = new T.BufferAttribute(coords, 3);
  geometry.setAttribute('position', attr);
  const material = new T.PointsMaterial({
    size: i === 7 ? 0.09 : 0.047,
    color: i === 1 ? 0xffffff : regions[i].accent,
    transparent: true,
    opacity: i === 2 ? 0.4 : 0.82,
    depthWrite: false,
  });
  material.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <opaque_fragment>',
      `diffuseColor.a*=1.-smoothstep(.2,.5,length(gl_PointCoord-.5));\n#include <opaque_fragment>`,
    );
  };
  const cloud = new T.Points(geometry, material);
  cloud.frustumCulled = false;
  scene.add(cloud);
  return {
    update(x: number, z: number, t: number, indoors: boolean, strength: number) {
      cloud.visible = !indoors;
      geometry.setDrawRange(0, Math.floor((0.2 + 0.8 * strength) * attr.count));
      const wrap = (v: number) => v - 20 * Math.floor(v / 20);
      for (let k = 0; k < coords.length; k += 3) {
        const phase = seeds[k] * 20 + t;
        coords[k] =
          x -
          10 +
          wrap(phase * (i === 5 ? 2.7 : 0.47) + seeds[k + 1] * 20 - x + Math.sin(phase) * 0.36);
        coords[k + 1] =
          wrap(seeds[k + 1] * 20 + t * [0.22, -2.4, -14, 1.1, 0.48, 0.07, 0.23, -1, 0.23][i]) * 0.4;
        coords[k + 2] = z - 10 + wrap(seeds[k + 2] * 20 - z + 0.24 * Math.sin(phase));
      }
      attr.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

// Share heights at tile edges, easing into a flat shoreline. Sample the same two
// triangles under moving feet as the renderer uses for the terrain mesh.
export function elevation(
  zone: number,
  offset: number,
  width: number,
  height: number,
  tile: (x: number, z: number) => TileKind,
) {
  if (!zone) return () => 0;
  const stride = width + 1;
  const values = new Float32Array(stride * (height + 1));
  const scale = [0, 1.15, 0.09, 0.35, 0.35, 0.94, 0.32, 0.53, 0.41][zone];
  for (let j = 0; j <= height; j++)
    for (let i = 0; i <= width; i++) {
      const x = i - 0.5,
        z = j - 0.5;
      let coast = 4;
      for (let u = i - 4; u <= i + 3; u++)
        for (let v = j - 4; v <= j + 3; v++) {
          if (tile(u + offset, v) === 'water') coast = Math.min(coast, Math.hypot(u - x, v - z));
        }
      const amplitude =
        T.MathUtils.smoothstep(coast, 0.72, 4) *
        T.MathUtils.smoothstep(Math.hypot(x - 30, z - 31), 6, 12);
      values[j * stride + i] =
        amplitude * scale * (Math.sin(x * 0.29 + z * 0.14) + 0.62 * Math.cos(z * 0.46));
    }
  return (x: number, z: number) => {
    const u = T.MathUtils.clamp(x - offset + 0.5, 0, width),
      v = T.MathUtils.clamp(z + 0.5, 0, height);
    const i = Math.min(width - 1, Math.floor(u)),
      j = Math.min(height - 1, Math.floor(v)),
      k = i + j * stride;
    const a = u - i,
      b = v - j;
    return (
      values[k] * (1 - Math.max(a, b)) +
      values[k + stride + 1] * Math.min(a, b) +
      values[k + (a > b ? 1 : stride)] * Math.abs(a - b)
    );
  };
}
