import type { GraphicsSettings } from './Graphics';
import { elevation, landscape, weather } from './RegionalScenery';
import { regionOf, regions, STRIDE } from '../lib/regions';
import { useEffect, useRef } from 'react';
import * as T from 'three';
import {
  PLACES,
  terrain,
  inside,
  encounter,
  distance,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  type RoomView,
  type Point,
} from '../lib/overworld';

type Props = {
  graphics: GraphicsSettings;
  room: RoomView;
  useTool: () => void;
  goal?: Point;
  waypoint?: Point;
  combat: boolean;
  scene?: RoomView['film'];
  select: (id: string) => void;
  fallback: () => void;
  heading: { current: number };
  clockOffset: { current: number };
};
const colors = [0xe6a14e, 0x43b4c3, 0xbb76e8, 0x6bc66e, 0xea6958, 0x80ffe8];
export default function Realm3D(props: Props) {
  const host = useRef<HTMLDivElement>(null),
    state = useRef(props);
  state.current = props;
  useEffect(() => {
    const node = host.current!;
    const settings = state.current.graphics;
    let renderer: T.WebGLRenderer;
    try {
      renderer = new T.WebGLRenderer({
        antialias: settings.aa && !navigator.userAgent.includes('Headless'),
        powerPreference: 'high-performance',
      });
    } catch {
      state.current.fallback();
      return;
    }
    const canvas = renderer.domElement;
    const gl = renderer.getContext(),
      info = gl.getExtension('WEBGL_debug_renderer_info');
    const software =
      info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    let dirty = true,
      version = -1;
    const figures = new T.Scene();
    renderer.autoClear = false;
    renderer.shadowMap.enabled = settings.shadows && !software;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const arrow = document.createElement('span');
    arrow.className = 'route-arrow';
    arrow.textContent = '➤';
    node.append(arrow);
    const lantern = new T.PointLight(0xff9838, 7, 5);
    figures.add(new T.AmbientLight(0xffc99a, 0.28));

    node.append(canvas);
    const scene = new T.Scene(),
      camera = new T.PerspectiveCamera(53, 1, 0.05, 95);
    const initial = state.current.room,
      zone = regionOf(initial.players.find((p) => p.id === initial.me)!),
      offset = zone * STRIDE,
      biome = regions[zone];
    const night = zone === 4 || zone === 8;
    scene.background = new T.Color(biome.sky);
    scene.fog = new T.FogExp2(
      biome.sky,
      [0.044, 0.055, 0.073, 0.052, 0.062, 0.036, 0.031, 0.045, 0.053][zone],
    );
    const skyLight = new T.HemisphereLight(
      night ? 0xabaefb : zone === 1 ? 0xe1f1ff : 0xfff4e0,
      zone === 3 ? 0xff6535 : 0x8a899c,
      night ? 1.19 : 1.65,
    );
    scene.add(skyLight);
    const sun = new T.DirectionalLight(
      night ? biome.accent : zone === 1 ? 0xc9ddff : 0xffdfad,
      night ? 1.05 : zone === 2 ? 1.35 : 2.25,
    );
    const air = weather(zone, scene, Math.random);
    const level = elevation(zone, offset, WORLD_WIDTH, WORLD_HEIGHT, terrain);
    sun.position.set(-10, 16, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, {
      left: -12,
      right: 12,
      top: 12,
      bottom: -12,
      near: 0.1,
      far: 55,
    });
    sun.shadow.normalBias = 0.035;
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target, lantern);
    figures.add(sun.clone(), skyLight.clone());
    const geo = {
      box: new T.BoxGeometry(),
      pine: new T.ConeGeometry(0.5, 1, 7),
      stone: new T.DodecahedronGeometry(0.5),
      post: new T.CylinderGeometry(0.5, 0.5, 1, 10),
      roof: new T.ConeGeometry(0.71, 1, 4).rotateY(Math.PI / 4),
    };
    type Shape = keyof typeof geo;
    const mats = new Map<number, T.MeshLambertMaterial>();
    function part(
      parent: T.Object3D,
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      kind: Shape = 'box',
    ) {
      if (!mats.has(color))
        mats.set(color, new T.MeshLambertMaterial({ color, flatShading: true }));
      const m = new T.Mesh(geo[kind], mats.get(color));
      m.position.set(x, y, z);
      m.scale.set(w, h, d);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    }
    let seed = 63 + zone;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const batch: Record<Shape, { matrix: T.Matrix4; color: T.Color }[]> = {
      box: [],
      pine: [],
      post: [],
      stone: [],
      roof: [],
    };
    function fixed(
      k: Shape,
      c: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rot = 0,
    ) {
      if (
        k === 'pine' &&
        w < 0.12 &&
        h < 0.9 &&
        Math.abs((Math.sin(x * 127 + z * 71) * 457.24) % 1) * 100 >= settings.grass
      )
        return;
      batch[k].push({
        matrix: new T.Matrix4()
          .makeRotationY(rot)
          .scale(new T.Vector3(w, h, d))
          .setPosition(x, y + level(x, z), z),
        color: new T.Color(c),
      });
    }
    const scenery = landscape(zone, fixed, rand);
    const groundPositions: number[] = [];
    // Sample continuous shore and trail masks while keeping the collision grid authoritative.
    const masks = new Uint8Array(WORLD_HEIGHT * WORLD_WIDTH * 4);
    const cover = new T.DataTexture(masks, WORLD_WIDTH, WORLD_HEIGHT);
    cover.magFilter = cover.minFilter = T.LinearFilter;
    cover.needsUpdate = true;
    for (let z = 0; z < WORLD_HEIGHT; z++)
      for (let x = offset; x < offset + WORLD_WIDTH; x++) {
        const t = terrain(x, z),
          road = t === 'road',
          water = t === 'water';
        if (zone) {
          masks.set(
            [water ? 255 : 0, road ? 255 : 0, Math.floor(220 + rand() * 35), 255],
            4 * (z * WORLD_WIDTH + x - offset),
          );
          for (const [dx, dz] of [
            [-0.5, -0.5],
            [-0.5, 0.5],
            [0.5, 0.5],
            [-0.5, -0.5],
            [0.5, 0.5],
            [0.5, -0.5],
          ]) {
            const u = x + dx,
              v = z + dz;
            groundPositions.push(u, level(u, v), v);
          }
          scenery.grow(x, z, t);
          continue;
        }
        fixed(
          'box',
          water ? 0x439fa6 : road ? 0xc29665 : t === 'forest' ? 0x57744d : 0x839855,
          x,
          water ? -0.16 : -0.11,
          z,
          1.002,
          0.22,
          1.002,
        );
        if (t === 'rock') fixed('stone', 0x777a74, x, 0.25, z, 1.7, 1 + rand() * 2, 1.6, rand());
        if (t === 'forest' && rand() > 0.46) {
          const h = 1.6 + rand() * 1.9;
          fixed('post', 0x593e2b, x, 0.72, z, 0.19, 1.55, 0.19);
          for (let j = 0; j < 5; j++)
            fixed(
              'stone',
              [0x536b32, 0x829141, 0x9c7530, 0x456438, 0x71803e][j],
              x + rand() - 0.5,
              h * 0.72 + rand() * 0.7,
              z + rand() - 0.5,
              1.28,
              1.32,
              1.4,
              rand(),
            );
        } else if (t === 'forest') {
          const h = 1.5 + rand() * 1.65;
          fixed('post', 0x67402c, x + 0.32, 0.43, z - 0.3, 0.16, 0.95, 0.16);
          for (let j = 0; j < 3; j++)
            fixed(
              'pine',
              [0x244941, 0x316250, 0x46785b][j],
              x + 0.32,
              h * (0.38 + j * 0.21),
              z - 0.3,
              1.25 - j * 0.26,
              h * 0.58,
              1.25 - j * 0.26,
            );
        }
        if (t === 'grass' && rand() < 0.83)
          for (let j = 0; j < 3; j++)
            fixed(
              'pine',
              j === 0 && rand() < 0.17 ? 0xede1ab : rand() < 0.5 ? 0x778747 : 0x556d3f,
              x + rand() - 0.5,
              0.08,
              z + rand() - 0.5,
              0.09,
              0.16 + rand() * 0.14,
              0.09,
            );
        if (road || water)
          fixed(
            'box',
            water ? 0x83c4bc : 0xd2aa79,
            x + rand() - 0.5,
            water ? -0.046 : 0.005,
            z + rand() - 0.5,
            0.13 + rand() * 0.3,
            0.009,
            0.06,
            rand(),
          );
      }
    const ground = new T.BufferGeometry(),
      surface = new T.MeshStandardMaterial({ roughness: 0.85 });
    const cycle = { value: 0 };
    if (zone) {
      ground.setAttribute('position', new T.Float32BufferAttribute(groundPositions, 3));

      ground.computeVertexNormals();
      const mesh = new T.Mesh(ground, surface);
      mesh.receiveShadow = true;
      scene.add(mesh);
      surface.onBeforeCompile = (s) => {
        s.uniforms.uTime = cycle;
        s.uniforms.uCover = { value: cover };
        s.uniforms.uLand = { value: new T.Color(biome.land) };
        s.uniforms.uTrail = { value: new T.Color(biome.road) };
        s.uniforms.uGrid = { value: new T.Vector3(offset, WORLD_WIDTH, WORLD_HEIGHT) };
        s.uniforms.uWater = { value: new T.Color(biome.water) };
        s.vertexShader =
          'varying vec3 vGround;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nvGround=position;',
          );
        s.fragmentShader =
          'varying vec3 vGround; uniform float uTime; uniform sampler2D uCover; uniform vec3 uWater,uLand,uTrail,uGrid;\n' +
          s.fragmentShader.replace(
            '#include <color_fragment>',
            `#include <color_fragment>
        vec2 q=vGround.xz;
        float grain=fract(42.83*sin(dot(floor(q*48.),vec2(31.732,43.254))));
        vec2 bend=sin(q.yx*3.1+sin(q.xy*2.7))*.105+.037*sin(q.xy*13.+q.yx*6.);
        vec3 mask=texture2D(uCover,(q+vec2(.5-uGrid.x,.5)+bend)/uGrid.yz).rgb;
        vec3 soil=mix(uLand,uTrail,smoothstep(.14,.86,mask.g+.15*(grain-.5)));
        soil*=mask.b*(.87+.2*grain+.09*sin(6.*q.y+2.*sin(3.*q.x)));
        float wave=sin(14.*q.y+2.*sin(4.*q.x+uTime)+uTime*2.);
        float depth=mask.r+.028*wave;
        float shore=1.-smoothstep(.02,.32,abs(depth-.49));
        vec3 lake=uWater*(1.45-.64*mask.r)+.13*pow(.5+.5*wave,6.);
        diffuseColor.rgb=mix(soil,lake,smoothstep(.42,.56,depth));
        diffuseColor.rgb+=shore*shore*(.19+.17*wave);
        totalEmissiveRadiance+=uWater*smoothstep(.4,.69,depth)*${zone === 3 ? '1.1' : '.13'};
        `,
          );
      };
    }
    for (let i = 0; i < 68; i++) {
      const a = (i * 6.28) / 68;
      fixed(
        'pine',
        zone ? biome.rock : 0x647778,
        offset + 32 + Math.cos(a) * 42,
        0,
        22 + Math.sin(a) * 34,
        14,
        zone === 5 ? 5 + rand() * 5 : 10 + rand() * 26,
        13,
      );
    }
    // Canvas-covered wagon beside the departure point.
    const wagon = zone ? offset + 34.4 : 14.6,
      wz = zone ? 31 : 24;
    fixed('box', 0x60341e, wagon, 0.61, wz, 1.32, 0.31, 2.54);
    for (let j = 0; j < 6; j++)
      fixed('stone', j % 2 ? 0xb49368 : 0xc5a779, wagon, 1.37, wz - 1 + j * 0.4, 1.57, 1.61, 0.8);
    for (const side of [-1, 1]) {
      fixed('box', 0x6f472e, wagon + side * 0.67, 0.89, wz, 0.12, 0.42, 2.5);
      fixed('box', 0x59301d, wagon + side * 0.48, 0.5, wz - 1.88, 0.09, 0.083, 1.68);
      for (const axle of [-0.82, 0.82]) {
        const wheel = part(
          scene,
          0x402824,
          wagon + side * 0.79,
          0.43,
          wz + axle,
          0.9,
          0.13,
          0.9,
          'post',
        );
        wheel.rotation.z = Math.PI / 2;
        for (let k = 0; k < 4; k++)
          part(scene, 0xab7741, wagon + side * 0.87, 0.43, wz + axle, 0.05, 0.8, 0.055).rotation.x =
            (Math.PI * k) / 4;
        fixed('stone', 0xc0a574, wagon + side * 0.93, 0.43, wz + axle, 0.17, 0.18, 0.18);
      }
    }
    const labels = new Map<string, HTMLButtonElement>();
    function label(id: string, name: string) {
      const b = document.createElement('button');
      b.textContent = name;
      b.className = 'realm-label';
      node.append(b);
      labels.set(id, b);
      return b;
    }
    const daylight = sun.intensity,
      skyPower = skyLight.intensity;
    const clearSky = new T.Color(biome.sky),
      dusk = new T.Color(0x263454);
    const normalFog = scene.fog.density;
    const houses = new Map<string, { roof: T.Group; door: T.Group }>();
    for (const p of PLACES.filter((p) => regionOf(p) === zone)) {
      const { x, y: z } = p;
      const dark = p.kind === 'horror',
        stone = zone ? biome.road : dark ? 0x585267 : 0xc8ae82,
        wood = 0x5b3729;
      label(p.id, p.name).onclick = () => state.current.select(p.id);
      if (zone && !p.id.startsWith('lodge')) {
        scenery.monument(x, z, p.id.startsWith('site'));
        continue;
      }
      if (['grove', 'shrine', 'bell', 'graves', 'warden'].includes(p.id)) {
        for (const i of [-1, 1])
          fixed('post', stone, x + i * 0.64, 0.88, z - 0.4, 0.32, 1.76, 0.32);
        fixed('box', wood, x, 1.84, z - 0.4, 1.8, 0.23, 0.43);
        fixed('stone', dark ? 0xce93ed : 0xffb534, x, 1.19, z - 0.4, 0.64, 0.84, 0.64);
      } else if (p.id === 'camp' || p.id === 'cache') {
        fixed('pine', 0xe4b770, x, 0.75, z - 0.55, 2, 1.5, 2);
        fixed('box', wood, x, 0.23, z + 0.18, 0.8, 0.46, 0.51);
      } else {
        const roof = new T.Group(),
          door = new T.Group();
        scene.add(roof, door);
        houses.set(p.id, { roof, door });
        const h = 2.45;
        fixed('box', stone, x, 1.2, z - 2.5, 3.08, h, 0.14);
        for (let j = 0; j < 15; j++)
          fixed('box', j % 2 ? 0x976746 : 0x865839, x, 0.035, z - 2.4 + j * 0.2, 3, 0.06, 0.195);
        fixed('box', dark ? 0x4b2647 : 0x903c2b, x, 0.08, z - 0.94, 1.25, 0.025, 2);
        fixed('box', wood, x - 0.84, 0.45, z - 1.9, 1, 0.12, 0.58);
        for (const i of [-1, 1]) {
          fixed('post', wood, x - 0.84 + i * 0.38, 0.24, z - 1.9, 0.085, 0.45, 0.09);
          fixed('box', wood, x + i * 1.42, 0.48, z - 1.55, 0.11, 0.96, 1.65);
          part(roof, stone, x + i * 1.5, h / 2, z - 1, 0.13, h, 3.1);
          part(roof, stone, x + i * 1.035, h / 2, z + 0.5, 0.97, h, 0.13);
          for (const j of [0.56, 1.5]) part(roof, wood, x + i * j, h / 2, z + 0.61, 0.12, h, 0.14);
          part(roof, 0xffc475, x + i * 1.02, 1.38, z + 0.59, 0.57, 0.73, 0.05);
          part(roof, wood, x + i * 1.02, 1.38, z + 0.64, 0.05, 0.82, 0.05);
          part(roof, wood, x + i * 1.02, 1.38, z + 0.65, 0.66, 0.05, 0.05);
          for (let j = 0; j < 6; j++)
            fixed('box', wood, x + i * 1.15, 0.25 + j * 0.3, z - 2.24, 0.49, 0.07, 0.38);
        }
        for (let j = 0; j < 28; j++)
          fixed(
            'box',
            [0xb68c51, 0x843337, 0x285459][j % 3],
            x + 1 + (j % 7) * 0.05,
            0.386 + Math.floor(j / 7) * 0.3,
            z - 2.22,
            0.045,
            0.22,
            0.16,
          );
        part(roof, wood, x, 2.25, z + 0.6, 3.45, 0.28, 0.18);
        part(
          roof,
          zone === 1
            ? biome.land
            : zone
              ? biome.rock
              : dark
                ? 0x403250
                : p.kind === 'detective'
                  ? 0x314957
                  : 0x873a2c,
          x,
          h + 0.84,
          z - 1,
          3.75,
          1.86,
          3.75,
          'roof',
        );
        // Timber braces, shutter pairs, sill planters and a masonry chimney crown.
        for (const side of [-1, 1]) {
          for (const y of [0.23, 1.95])
            part(roof, wood, x + side * 1.03, y, z + 0.625, 0.94, 0.082, 0.085);
          for (const edge of [-1, 1])
            part(roof, wood, x + side * 1.03 + edge * 0.347, 1.38, z + 0.65, 0.11, 0.86, 0.09);
          part(roof, wood, x + side * 1.03, 0.9, z + 0.71, 0.88, 0.17, 0.24);
          for (let j = 0; j < 6; j++) {
            part(
              roof,
              0x536932,
              x + side * 1.03 + (j - 2.5) * 0.125,
              1 + rand() * 0.04,
              z + 0.73,
              0.19,
              0.14,
              0.2,
              'stone',
            );
            if (!dark)
              part(
                roof,
                j % 2 ? biome.accent : 0xbd584b,
                x + side * 1.03 + (j - 2.5) * 0.125,
                1.08,
                z + 0.77,
                0.08,
                0.08,
                0.085,
                'stone',
              );
          }
        }
        part(roof, 0x47332d, x + 0.89, h + 1.96, z - 1.54, 0.58, 0.18, 0.6);
        part(roof, 0x785849, x + 0.89, h + 0.88, z - 1.54, 0.42, 2.1, 0.45);
        door.position.set(x - 0.53, 0, z + 0.51);
        for (let j = 0; j < 6; j++)
          part(door, j % 2 ? wood : 0x724735, 0.09 + j * 0.177, 1.06, 0, 0.17, 2.12, 0.1);
        for (const j of [0.33, 1.7]) part(door, 0x302928, 0.52, j, 0.06, 1, 0.075, 0.04);
        part(door, 0xf8cc70, 0.88, 0.89, 0.12, 0.12, 0.12, 0.12, 'stone');
      }
    }
    for (const k of Object.keys(batch) as Shape[]) {
      const chunks = new Map<string, typeof batch.box>();
      for (const item of batch[k]) {
        const e = item.matrix.elements,
          key = Math.floor(e[12] / 8) + ',' + Math.floor(e[14] / 8);
        if (!chunks.has(key)) chunks.set(key, []);
        chunks.get(key)!.push(item);
      }
      for (const items of chunks.values()) {
        const instances = new T.InstancedMesh(
          geo[k],
          new T.MeshLambertMaterial({ flatShading: true }),
          items.length,
        );
        items.forEach(({ matrix, color }, i) => {
          instances.setMatrixAt(i, matrix);
          instances.setColorAt(i, color);
        });
        instances.receiveShadow = true;
        instances.castShadow = true;
        instances.material.onBeforeCompile = (shader) => {
          shader.vertexShader =
            'varying vec3 vLand;\n' +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\n vLand=(instanceMatrix*vec4(position,1.)).xyz;',
            );
          shader.fragmentShader =
            'varying vec3 vLand;\n' +
            shader.fragmentShader.replace(
              '#include <color_fragment>',
              `#include <color_fragment>
          vec2 uvLand=vLand.xz+vLand.y*.35;
          float fleck=fract(sin(dot(floor(uvLand*47.),vec2(23.73,75.33)))*4312.);
          diffuseColor.rgb*=.86+.15*fleck+.07*sin(uvLand.x*8.+sin(uvLand.y*3.))+.045*cos(uvLand.y*19.);
          `,
            );
        };
        instances.computeBoundingSphere();
        scene.add(instances);
      }
    }
    function avatar(color: number, job: string) {
      const root = new T.Group(),
        body = new T.Group(),
        horse = new T.Group();
      figures.add(root);
      root.add(body, horse);
      const boot = 0x372b30,
        hair = 0x472c25,
        skin = 0xe7ab75;
      const arms: T.Group[] = [],
        hooves: T.Group[] = [];
      const limbs = [-1, 1].map((i) => {
        const leg = new T.Group(),
          arm = new T.Group();
        body.add(leg, arm);
        arms.push(arm);
        leg.position.set(i * 0.102, 0.54, 0);
        arm.position.set(i * 0.207, 0.962, 0);
        part(leg, 0x423941, 0, -0.14, 0, 0.154, 0.31, 0.165, 'post');
        part(leg, boot, 0, -0.36, 0, 0.14, 0.27, 0.15, 'post');
        part(leg, 0x261f22, 0, -0.482, -0.039, 0.154, 0.12, 0.24, 'stone');
        part(arm, 0xb8975a, 0, -0.02, 0, 0.21, 0.19, 0.225, 'stone');
        part(arm, color, 0, -0.15, 0, 0.12, 0.26, 0.14, 'post');
        part(arm, boot, 0, -0.316, -0.025, 0.126, 0.19, 0.13, 'post');
        part(arm, skin, 0, -0.445, -0.04, 0.115, 0.14, 0.12, 'stone');
        for (const j of [-1, 1]) {
          const hoof = new T.Group();
          horse.add(hoof);
          hooves.push(hoof);
          hoof.position.set(i * 0.155, 0.59, j * 0.32);
          part(hoof, 0x60351e, 0, -0.26, 0, 0.11, 0.52, 0.14, 'post');
          part(hoof, boot, 0, -0.54, -0.02, 0.145, 0.11, 0.18);
        }
        part(horse, 0x814029, i * 0.28, 0.66, 0.18, 0.18, 0.32, 0.4);
        return leg;
      });
      part(body, color, 0, 0.76, 0, 0.395, 0.54, 0.26, 'post');
      part(body, 0x503028, 0, 0.605, 0, 0.417, 0.096, 0.3, 'post');
      part(body, 0xf9ca68, 0, 0.6, -0.15, 0.098, 0.085, 0.025);
      const cape = part(body, color, 0, 0.69, 0.164, 0.51, 0.73, 0.095, 'post');
      part(body, 0x352425, 0, 1.008, 0, 0.46, 0.12, 0.37, 'post');
      part(body, skin, 0, 1.164, 0, 0.292, 0.366, 0.29, 'stone');
      part(body, hair, 0, 1.266, 0.032, 0.337, 0.245, 0.34, 'stone');
      for (const i of [-1, 1]) part(body, boot, i * 0.054, 1.176, -0.134, 0.032, 0.021, 0.023);
      if (job === 'mage') part(body, color, 0, 1.49, 0, 0.56, 0.54, 0.56, 'pine');
      else if (job === 'warrior') {
        part(body, 0x747b87, 0, 1.303, 0, 0.36, 0.244, 0.369, 'stone');
        part(body, 0xc29c54, 0, 1.248, 0, 0.367, 0.048, 0.37, 'post');
      } else part(body, color, 0, 1.274, 0.071, 0.4, 0.358, 0.39, 'stone');
      const prop = new T.Group();
      arms[1].add(prop);
      prop.position.set(0, -0.43, -0.05);
      const pipe = part(arms[1], 0xe8cc9e, 0, -0.52, -0.08, 0.044, 0.22, 0.045, 'post');
      const ember = part(arms[1], 0xff501d, 0, -0.641, -0.08, 0.056, 0.058, 0.058, 'stone');
      const staff = job === 'mage' || job === 'warden';
      part(
        prop,
        staff ? 0x865a35 : 0xaabfce,
        0,
        0,
        -0.31,
        0.052,
        0.065,
        staff ? 1.48 : job === 'rogue' ? 0.48 : 0.79,
      );
      part(
        prop,
        staff ? 0x70dffe : 0xe9b85a,
        0,
        0,
        staff ? -1.03 : -0.11,
        0.16,
        staff ? 0.23 : 0.27,
        0.095,
        'stone',
      );
      part(horse, 0x924e2c, 0, 0.62, 0, 0.48, 0.47, 0.95);
      part(horse, 0x874329, 0, 0.94, -0.44, 0.28, 0.65, 0.29).rotation.x = -0.24;
      part(horse, 0x874329, 0, 1.18, -0.59, 0.32, 0.28, 0.48);
      part(horse, hair, 0, 1.32, -0.47, 0.23, 0.13, 0.25);
      part(horse, hair, 0, 0.47, 0.54, 0.16, 0.58, 0.14).rotation.x = -0.32;
      const mist = Array.from({ length: 13 }, () => {
        const m = part(root, 0xd4eee4, 0, 0, 0, 0.1, 0.1, 0.1, 'stone');
        m.material = m.material.clone();
        m.material.transparent = true;
        m.material.depthWrite = false;
        return m;
      });
      const flare = part(root, 0x81deff, 0, 1, 0, 0.12, 0.12, 0.12, 'stone');
      part(horse, 0x352520, 0, 0.871, -0.32, 0.16, 0.66, 0.155, 'post');
      for (const i of [-1, 1]) {
        part(horse, hair, i * 0.087, 1.36, -0.52, 0.105, 0.22, 0.13, 'pine');
        part(horse, boot, i * 0.153, 1.21, -0.64, 0.044, 0.05, 0.052, 'stone');
      }

      part(root, 0x4c4c34, 0, 0.018, 0, 0.83, 0.025, 0.59, 'post');
      return {
        root,
        body,
        horse,
        limbs,
        mist,
        arms,
        prop,
        pipe,
        ember,
        flare,
        cape,
        hooves,
        cue: '',
        at: -10000,
      };
    }
    const warden = avatar(0xa73e45, 'mage');

    warden.root.position.set(17.72, 0, 20.48);
    warden.root.rotation.y = Math.PI;
    const patrol = avatar(0x507163, 'warden');
    const flames = new T.Group();
    scene.add(flames);
    for (let j = 0; j < 8; j++) {
      const a = (j * Math.PI) / 4;
      part(
        flames,
        0x6f6156,
        Math.cos(a) * 0.32,
        0.093,
        Math.sin(a) * 0.32,
        0.19,
        0.18,
        0.22,
        'stone',
      );
      part(
        flames,
        j % 2 ? 0xffbe57 : 0xe16128,
        Math.cos(a) * 0.12,
        0.24,
        Math.sin(a) * 0.12,
        0.24,
        0.5,
        0.25,
        'pine',
      );
    }
    const fire = new T.Group();
    scene.add(fire);
    const sparks = Array.from({ length: 18 }, (_, i) =>
      part(fire, i % 2 ? 0xffc458 : 0xff713c, 0, 0, 0, 0.06, 0.06, 0.06, 'stone'),
    );
    const birds = Array.from({ length: 7 }, () => {
      const bird = new T.Group();
      scene.add(bird);
      for (const i of [-1, 1]) part(bird, 0x383535, i * 0.14, 0, 0, 0.31, 0.035, 0.145, 'stone');
      return bird;
    });
    const warning = new T.Mesh(
      new T.RingGeometry(0.87, 1, 64),
      new T.MeshBasicMaterial({
        color: 0xff563b,
        transparent: true,
        opacity: 0.84,
        side: T.DoubleSide,
      }),
    );
    warning.rotation.x = -Math.PI / 2;
    scene.add(warning);
    const danger = new T.Mesh(
      new T.CircleGeometry(1, 48),
      new T.MeshBasicMaterial({
        color: 0xff472a,
        transparent: true,
        opacity: 0.3,
        side: T.DoubleSide,
      }),
    );
    danger.rotation.x = -Math.PI / 2;
    scene.add(danger);
    const beacon = part(scene, 0xf8c357, 0, 0, 0, 0.36, 0.69, 0.36, 'stone');
    const popup = new Map<string, { element: HTMLElement; at: number }>();
    const previous = new Map<string, number>();
    const actors = new Map<string, ReturnType<typeof avatar>>();
    let yaw = 0,
      zoom = zone ? 6.2 : 5.3,
      pitch = zone ? 0.39 : 0.54,
      drag = false,
      sx = 0,
      sy = 0;
    canvas.onpointerdown = (e) => {
      if (document.pointerLockElement === canvas) {
        drag = false;
        return;
      }
      canvas.setPointerCapture(e.pointerId);
      sx = e.clientX;
      sy = e.clientY;
      drag = false;
    };
    canvas.onpointermove = (e) => {
      if (document.pointerLockElement === canvas) {
        yaw -= e.movementX * 0.0035;
        pitch = T.MathUtils.clamp(pitch + e.movementY * 0.003, 0.13, 1.4);
        state.current.heading.current = yaw;
        dirty = true;
        return;
      }
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - sx,
        dy = e.clientY - sy;
      if (!drag && Math.abs(dx) + Math.abs(dy) < 4) return;
      dirty = true;
      drag = true;
      yaw -= dx * 0.009;
      pitch = T.MathUtils.clamp(pitch + dy * 0.007, 0.17, 1.31);
      sx = e.clientX;
      sy = e.clientY;
      state.current.heading.current = yaw;
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      dirty = true;
      zoom = T.MathUtils.clamp(zoom + e.deltaY * 0.006, 3, 10);
    };
    canvas.onpointerup = (e) => {
      if (drag) return;
      if (e.button === 0 && !state.current.scene) state.current.useTool();
    };
    const resize = new ResizeObserver(() => {
      const w = node.clientWidth,
        h = node.clientHeight;
      if (!w || !h) return;
      dirty = true;
      renderer.setPixelRatio(
        software ? 0.48 : (Math.min(devicePixelRatio, 1.5) * settings.scale) / 100,
      );
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    resize.observe(node);
    let last = performance.now(),
      filmId = '',
      started = 0;
    const startVersion = state.current.room.version;
    renderer.setAnimationLoop((now) => {
      if (now - last < 1000 / settings.fps - 1) return;
      if (software && now - last < 80 && !dirty && version === state.current.room.version) return;
      const dt = Math.min(0.14, (now - last) / 1000);
      last = now;
      const { room } = state.current;
      const time = now * 0.001,
        film = state.current.scene;
      if (film && filmId !== film.id) {
        filmId = film.id;
        started = now;
      }
      const elapsed = (now - started) / 1000;
      const me = room.players.find((a) => a.id === room.me)!;
      const center = film
        ? (room.players.find((a) => a.id === film.actor && regionOf(a) === zone) ?? me)
        : me;
      const foe = encounter(room, me);
      const interior = inside(center);
      for (const [id, h] of houses) {
        const house = PLACES.find((b) => b.id === id)!;
        const open = room.players.some((a) => Math.hypot(a.x - house.x, a.y - house.y - 0.5) < 1.2);
        h.roof.visible = interior?.id !== id;
        h.door.rotation.y += ((open ? -1.55 : 0) - h.door.rotation.y) * Math.min(1, dt * 8);
      }
      // Use the host clock so parties see the same hour and patrol phase after travel.
      const seconds = (Date.now() + state.current.clockOffset.current) / 1000;
      const phase = (seconds * Math.PI) / 600;
      const day = night ? 1 : T.MathUtils.smoothstep(Math.sin(phase), -0.58, 0.58);
      const weatherStrength = 0.5 + 0.5 * Math.sin(seconds * 0.038 + zone * 4);
      sun.intensity = daylight * (0.19 + 0.81 * day);
      skyLight.intensity = skyPower * (0.55 + 0.45 * day);
      (scene.background as T.Color).copy(clearSky).lerp(dusk, (1 - day) * 0.83);
      (scene.fog as T.FogExp2).color.copy(scene.background as T.Color);
      (scene.fog as T.FogExp2).density = normalFog * (0.82 + 0.39 * weatherStrength);
      cycle.value = time;
      air.update(me.x, me.y, time, !!interior || !settings.particles, weatherStrength);
      const camp =
        room.hearth && regionOf(room.hearth) === zone
          ? room.hearth
          : zone
            ? { x: offset + 29, y: 33 }
            : PLACES.find((p) => p.id === 'camp')!;
      flames.visible = !interior;
      flames.position.set(camp.x, level(camp.x, camp.y), camp.y + 0.5);
      flames.children.forEach((o, i) => {
        if (i % 2) o.scale.y = 0.47 + Math.sin(time * 8 + i) * 0.15;
      });
      warden.horse.visible =
        warden.pipe.visible =
        warden.ember.visible =
        warden.flare.visible =
          false;
      warden.mist.forEach((m) => (m.visible = false));
      warden.root.visible = !interior && distance(center, { x: 17, y: 20 }) < 12;
      warden.arms[0].rotation.x = film?.key === 'start' ? 1.2 + Math.sin(time * 3) * 0.45 : 0.18;
      warden.body.position.y = 0.026 * Math.sin(time * 2);
      warden.prop.visible = true;
      warden.arms[1].rotation.x = 1.49;

      fire.position.set(
        interior ? interior.x - 0.85 : camp.x,
        interior ? 0.53 : 0.1 + level(camp.x, camp.y),
        interior ? interior.y - 1.86 : camp.y + 0.5,
      );
      lantern.position.copy(fire.position);
      lantern.position.y += 0.35;
      lantern.intensity = 5 + Math.sin(time * 9);
      sparks.forEach((s, i) => {
        const u = (time * 1.38 + i / 18) % 1;
        s.position.set(Math.sin(i * 8 + time) * u * 0.24, u * 0.64, Math.cos(i) * u * 0.17);
        s.scale.setScalar(0.106 * (1 - u));
      });
      birds.forEach((b, i) => {
        b.position.set(
          offset + (zone ? 32 : 16) + Math.sin(time * 0.19 + i) * 11,
          4 + Math.sin(i + time * 0.68),
          20 + Math.cos(time * 0.19 + i) * 9,
        );
        b.visible = zone !== 4;
        b.rotation.y = time * 0.19 + i;
        b.children.forEach((w, j) => (w.rotation.z = Math.sin(time * 7 + i + j * Math.PI) * 0.59));
      });
      const watch = zone ? { x: offset + 31, y: 34 } : { x: 16, y: 22 };
      const step = seconds * 0.37;
      patrol.root.position.set(watch.x + Math.sin(step) * 3, 0, watch.y);
      patrol.root.rotation.y = Math.cos(step) > 0 ? -1.57 : 1.57;
      patrol.limbs.forEach((l, i) => (l.rotation.x = Math.sin(6 * time + i * Math.PI) * 0.34));
      patrol.prop.visible =
        patrol.pipe.visible =
        patrol.ember.visible =
        patrol.flare.visible =
          false;
      patrol.mist.forEach((m) => (m.visible = false));
      patrol.horse.visible = false;
      patrol.root.visible = !film && !interior && distance(center, watch) < 10;
      warning.visible = danger.visible = !!foe?.tell && !film;
      if (foe?.tell) {
        const t = foe.tell;
        warning.position.set(t.x, level(t.x, t.y) + 0.125, t.y);
        warning.scale.setScalar(t.radius);
        danger.position.copy(warning.position);
        danger.scale.setScalar(t.radius);
        danger.material.opacity = 0.28 + 0.14 * Math.sin(time * 12);
      }
      const goal = state.current.goal,
        dest = state.current.waypoint ?? goal;
      arrow.hidden = !goal || !!film || !!foe || distance(me, goal) <= 2;
      if (dest)
        arrow.style.transform =
          'rotate(' + (Math.atan2(dest.y - me.y, dest.x - me.x) + yaw) + 'rad)';
      beacon.visible = !!goal && !film && !foe;
      if (goal) {
        beacon.position.set(
          goal.x,
          level(goal.x, goal.y) + 2.15 + 0.16 * Math.sin(time * 2),
          goal.y + 0.96,
        );
        beacon.rotation.y = time;
      }

      dirty = false;
      version = room.version;
      const units = [
        ...room.players,
        ...room.enemies.map((e) => ({
          ...e,
          id: 'enemy-' + e.id,
          classId: 'enemy',
          riding: false,
          focus: 0,
        })),
      ].filter((p) => regionOf(p) === zone);
      const party = units.filter((p) => p.classId !== 'enemy');
      for (const [id, a] of actors)
        if (!units.some((u) => u.id === id)) {
          figures.remove(a.root);
          actors.delete(id);
          labels.get(id)?.remove();
          labels.delete(id);
        }
      units.forEach((p, i) => {
        let a = actors.get(p.id);
        const overlap = units.slice(0, i).filter((o) => o.x === p.x && o.y === p.y).length;
        let x = p.x + (overlap ? Math.cos(overlap * 1.55) * 0.73 : 0),
          z = p.y + (overlap ? Math.sin(overlap * 1.55) * 0.73 : 0);
        if (film && i < party.length) {
          x = center.x + (i - (party.length - 1) / 2) * 0.81;
          z = center.y + 0.88 + Math.abs(i - (party.length - 1) / 2) * 0.13;
        }
        if (!a) {
          a = avatar(
            p.classId === 'enemy' ? 0xb52a36 : colors[room.players.findIndex((h) => h.id === p.id)],
            p.classId,
          );
          actors.set(p.id, a);
          a.root.position.set(x, level(x, z), z);
          const b = label(p.id, p.name);
          b.classList.add('hero-tag');
          b.style.borderColor = '#' + (colors[i] ?? 0xff6666).toString(16);
        }
        const v = a.root.position,
          dx = x - v.x,
          dz = z - v.z,
          moving = Math.hypot(dx, dz) > 0.04;
        if (moving) dirty = true;
        if (moving) a.root.rotation.y = Math.atan2(-dx, -dz);
        v.lerp(new T.Vector3(x, level(x, z), z), 1 - Math.exp(-dt * 11));
        a.root.visible = v.distanceTo(actors.get(room.me)?.root.position ?? v) < 16;
        a.horse.visible = !!p.riding;
        a.body.position.y =
          (p.riding ? 0.64 : 0) + (moving ? 0.043 * Math.abs(Math.sin(now * 0.02)) : 0);
        a.limbs.forEach(
          (l, j) =>
            (l.rotation.x = p.riding
              ? 0.62
              : moving
                ? Math.sin(now * 0.022 + j * Math.PI) * 0.64
                : 0),
        );
        const hp = previous.get(p.id);
        if (hp !== undefined && hp !== p.hp) {
          const marker = document.createElement('span');
          marker.className = 'float-hit';
          marker.textContent = (p.hp > hp ? '+' : '') + (p.hp - hp) + ' HP';
          if (p.hp > hp) marker.style.color = '#aeffc1';
          popup.get(p.id)?.element.remove();
          node.append(marker);
          popup.set(p.id, { element: marker, at: now });
        }
        previous.set(p.id, p.hp);
        const cue = room.players.find((h) => h.id === p.id)?.cue;
        if (cue && cue.id !== a.cue) {
          a.cue = cue.id;
          a.at = room.version === startVersion ? -10000 : now;
        }
        const age = (now - a.at) * 0.001,
          kind = cue?.kind ?? '';
        const smoke = kind === 'smoke' && age < 3.3;
        const swing = ['attack', 'technique'].includes(kind) && age < 0.85;
        const talk = film || ['chat', 'start', 'rumor', 'check', 'accuse', 'listen'].includes(kind);
        const wave = Math.sin(Math.min(1, age / 1.4) * Math.PI);
        a.horse.visible = !!p.riding && !film;
        if (film) {
          a.root.rotation.y = Math.PI;
          a.body.position.y = 0;
        } else if (swing && cue?.target)
          a.root.rotation.y = Math.atan2(x - cue.target.x, z - cue.target.y);
        a.body.position.y += 0.012 * Math.sin(time * 3 + i);
        a.body.rotation.x = smoke
          ? -0.12
          : swing
            ? -0.23 * Math.sin(age * 3.7)
            : talk
              ? 0.038 * Math.sin(time * 5)
              : -0.24 * wave;
        a.cape.rotation.x = -0.18 - 0.07 * Math.sin(time * 4 + i) - (moving ? 0.25 : 0);
        a.hooves.forEach(
          (h, j) =>
            (h.rotation.x = moving ? Math.sin(time * 17 + [0, 1, 1, 0][j] * Math.PI) * 0.54 : 0),
        );
        a.arms.forEach((arm, j) => {
          arm.rotation.x = moving ? -a!.limbs[j].rotation.x * 0.78 : 0.07;
          arm.rotation.z = (j ? 1 : -1) * 0.1;
          if (j === 1 && age < 1.4) arm.rotation.x = wave * (talk ? 1.55 : 1.05);
          if (j === 1 && swing) arm.rotation.x = 2.55 - age * 3.25;
          if (j === 1 && smoke) {
            arm.rotation.x = 1.99 * Math.min(1, age * 3, (3.3 - age) * 3);
            arm.rotation.z = -0.24;
          }
          if (film && j === 0 && p.id === film.actor)
            arm.rotation.x = 0.92 + 0.33 * Math.sin(time * 5);
        });
        const react = popup.get(p.id);
        if (react && now - react.at < 450)
          a.body.rotation.x += Math.sin(((now - react.at) / 450) * Math.PI) * 0.32;
        if (p.classId === 'enemy') {
          a.root.rotation.y = Math.atan2(x - me.x, z - me.y);
          a.root.scale.setScalar(1.25);
          const ageHit = Date.now() - (foe?.impact?.at ?? 0);
          if (foe?.tell) a.arms[1].rotation.x = 2.25 + 0.2 * Math.sin(time * 8);
          else if (ageHit < 650) a.arms[1].rotation.x = 2.6 * (1 - ageHit / 650);
        }
        a.prop.visible = swing || (!!foe && !smoke);
        a.pipe.visible = a.ember.visible = smoke;
        a.flare.visible = swing;
        a.flare.position.set(0, 1, -0.4 - Math.min(4, age * 4));
        if (swing && p.classId !== 'mage' && p.classId !== 'warden') {
          a.flare.position.set(0.53 * Math.cos(age * 4), 1 + 0.28 * Math.sin(age * 5), -0.55);
          a.flare.scale.set(0.14, 0.04, 0.23);
        }
        a.flare.scale.setScalar(kind === 'technique' ? 0.33 : 0.115);
        a.mist.forEach((m, j) => {
          const u = (age - 0.55 - j * 0.11) / 1.78;
          m.visible = kind === 'smoke' && u > 0 && u < 1;
          if (m.visible) {
            m.position.set(
              0.1 + u * 0.27 * Math.sin(j + u * 4),
              a!.body.position.y + 1.13 + u * 0.85,
              -0.38 - u * 0.54,
            );
            m.scale.setScalar(0.065 + 0.38 * u);
            m.material.opacity = 0.58 * (1 - u);
          }
        });
      });
      const hero = actors.get(room.me)!.root.position;
      const smokeCue = actors.get(room.me)!;
      const inhaling = me.cue?.kind === 'smoke' && now - smokeCue.at < 3500;
      sun.position.set(hero.x + Math.cos(phase) * 12, hero.y + 16, hero.z + 8);
      sun.target.position.copy(hero);
      const radius = zoom * Math.cos(pitch);
      camera.position.set(
        hero.x + radius * Math.sin(yaw),
        hero.y + 0.86 + zoom * Math.sin(pitch),
        hero.z + radius * Math.cos(yaw),
      );
      camera.lookAt(hero.x, hero.y + 0.86, hero.z);
      if (inhaling && !foe && !film) {
        const a = smokeCue.root.rotation.y + 2.46 + (now - smokeCue.at) * 0.00021;
        const y = hero.y + smokeCue.body.position.y + 1.05;
        camera.position.set(hero.x + Math.sin(a) * 2.26, y + 0.42, hero.z + Math.cos(a) * 2.26);
        camera.lookAt(hero.x, y, hero.z);
      }
      if (interior && !inhaling) {
        camera.position.set(hero.x, 4.5, hero.z + 1.45);
        camera.lookAt(hero.x, 0.45, hero.z);
      }
      if (foe) {
        camera.position.set(
          hero.x + Math.sin(yaw) * zoom,
          hero.y + Math.max(3.5, Math.sin(pitch) * 10),
          hero.z + Math.cos(yaw) * zoom,
        );
        camera.lookAt(hero.x, hero.y + 0.4, hero.z);
      }
      if (film) {
        const span = Math.max(4, party.length * 1.14);
        camera.position.set(
          center.x + Math.sin(elapsed * 0.41 - 0.9) * 1.6,
          1.8 + 0.45 * Math.cos(elapsed * 0.5),
          center.y + span + 0.6,
        );
        camera.lookAt(center.x, 0.94, center.y + 0.88);
      }
      camera.updateMatrixWorld();
      for (const [id, item] of popup) {
        const actor = actors.get(id);
        if (!actor || now - item.at > 1100) {
          item.element.remove();
          popup.delete(id);
          continue;
        }
        const at = actor.root.position
          .clone()
          .add(new T.Vector3(0.22, 1.9 + (now - item.at) / 1450, 0))
          .project(camera);
        item.element.style.left = 50 + 50 * at.x + '%';
        item.element.style.top = 50 - 50 * at.y + '%';
      }
      for (const [id, b] of labels) {
        const place = PLACES.find((p) => p.id === id),
          a = actors.get(id);
        const pos = place
          ? new T.Vector3(place.x, level(place.x, place.y) + 3.1, place.y)
          : a!.root.position.clone().add(new T.Vector3(0, a!.horse.visible ? 2.4 : 1.7, 0));
        const far = pos.distanceTo(hero) > 16;
        pos.project(camera);
        b.hidden =
          (!!film && !!place) ||
          far ||
          pos.z > 1 ||
          pos.z < -1 ||
          Math.abs(pos.x) > 1 ||
          Math.abs(pos.y) > 1;
        if (!place && a && room.enemies.some((e) => 'enemy-' + e.id === id))
          b.classList.add('enemy-tag');
        if (!b.hidden) {
          b.style.left = 50 + pos.x * 50 + '%';
          b.style.top = 50 - pos.y * 50 + '%';
        }
      }
      for (const obj of scene.children)
        if (obj instanceof T.InstancedMesh)
          obj.visible =
            obj.boundingSphere!.center.distanceTo(hero) <
            settings.range + obj.boundingSphere!.radius;
      renderer.clear();
      renderer.render(scene, camera);
      renderer.clearDepth();
      renderer.render(figures, camera);
    });
    return () => {
      renderer.setAnimationLoop(null);
      resize.disconnect();
      scene.traverse((o) => {
        if (o instanceof T.InstancedMesh) {
          o.dispose();
          o.material.dispose();
        }
      });
      Object.values(geo).forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      node.querySelectorAll('button').forEach((b) => b.remove());
      warning.geometry.dispose();
      warning.material.dispose();
      danger.geometry.dispose();
      danger.material.dispose();
      sun.shadow.dispose();
      figures.traverse((o) => {
        if (o instanceof T.Mesh && o.material.transparent) o.material.dispose();
      });
      cover.dispose();
      ground.dispose();
      surface.dispose();
      air.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      node.replaceChildren();
    };
  }, []);
  const p = props.room.players.find((a) => a.id === props.room.me)!;
  return (
    <div
      ref={host}
      className="realm-3d"
      role="img"
      aria-label={`Открытый мир. ${p.name}: ${Math.round(p.x)}, ${Math.round(p.y)}. 3D`}
    />
  );
}
