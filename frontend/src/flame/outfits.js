/**
 * How the wardrobe's accessories (flame/wardrobe.js) are made and how they
 * arrive: the old one flies away, the new one falls (or "pops" out) and she
 * squashes when it touches her, like Mochi's clothes. The soft parts (the
 * headband's tails, the hair clip's beads, the lantern) lag behind on a
 * spring when she turns or jumps.
 *
 * All in drop units, with the origin at the bulb's centre (the `pivot`'s
 * pin): bulb of radius R, tip TIP above the centre. The hats cover the tip,
 * which sways in the flame's shader: that's why they bend with the same
 * shader (same uniforms), otherwise the tip pokes through them. The ink
 * outline is a skin pushed along the normals, not a scaled copy: it stays
 * even on pieces far from the centre.
 */

import * as THREE from 'three';

import { canvasTexture, glowSprite, INK, ink, SPHERE, toon } from './look.js';
import { EASE } from './motion.js';
import { EXTRAS, OUTFITS } from './wardrobe.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const R = 0.42;
const TIP = 1.2 - R;
const INK_HEX = '#1d1529';

/** The drop's radius at height `y` above (or below) the bulb's centre. */
export function radiusAt(y) {
  if (y <= 0) return Math.sqrt(Math.max(0, R * R - y * y));
  const k = clamp(y / TIP, 0, 1);
  return R * Math.cos((k * Math.PI) / 2) ** 1.5;
}

// ------------------------------------------------------------------ materials
/**
 * A piece's material: `soft` bends it like the flame's tip (it needs the
 * flame's uniforms), `skin` > 0 inflates it along the normals (the outline,
 * seen from behind). `rigid` = [bottom, top]: a stiff hat doesn't bend with
 * the tip like cloth, it tilts as one piece along the line joining where the
 * tip is at its brim and at its top (so the tip stays inside it).
 */
function shaded(material, { uniforms = null, skin = 0, rigid = null } = {}) {
  const soft = Boolean(uniforms);
  material.onBeforeCompile = (shader) => {
    if (soft) Object.assign(shader.uniforms, uniforms);
    const tip = TIP.toFixed(3);
    const head = soft
      ? `uniform float uTime;\nuniform float uSway;\nuniform float uLean;
         float tsukumoSway(float y) {
           float h = smoothstep(0.0, ${tip}, y);
           return sin(uTime * 3.2 + y * 3.0) * 0.1 * uSway * h - uLean * h * h * 0.55;
         }\n`
      : '';
    let bend = '';
    if (soft && rigid) {
      const [low, high] = rigid.map((y) => y.toFixed(3));
      bend = `float d0 = tsukumoSway(${low});
         float tilt = atan(tsukumoSway(${high}) - d0, ${high} - ${low});
         vec2 p = vec2(transformed.x, transformed.y - ${low});
         transformed.x = d0 + p.x * cos(tilt) + p.y * sin(tilt);
         transformed.y = ${low} - p.x * sin(tilt) + p.y * cos(tilt);
         transformed.z += cos(uTime * 2.6 + ${low} * 2.0) * 0.04 * uSway * smoothstep(0.0, ${tip}, ${low});`;
    } else if (soft) {
      bend = `float h = smoothstep(0.0, ${tip}, position.y);
         transformed.x += tsukumoSway(position.y);
         transformed.z += cos(uTime * 2.6 + position.y * 2.0) * 0.04 * uSway * h;`;
    }
    const grow = skin ? `transformed += normalize(normal) * ${skin.toFixed(4)};` : '';
    shader.vertexShader = `${head}${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${grow}\n${bend}`);
  };
  const stiff = rigid ? `-${rigid.join('-')}` : '';
  material.customProgramCacheKey = () => `tsukumo-outfit-${soft ? 's' : 'r'}${stiff}-${skin ? 'i' : 'b'}`;
  return material;
}

/**
 * A piece with its outline. `geometry` is already in the right position
 * (baking it makes the soft shader work, since it looks at the real y).
 */
function piece(parent, geometry, color, { uniforms = null, rigid = null, line = 0.012, map = null, side = THREE.FrontSide, emissive = 0x000000 } = {}) {
  const material = shaded(toon(color, { map, side, emissive }), { uniforms, rigid });
  const mesh = new THREE.Mesh(geometry, material);
  if (line) {
    const outline = new THREE.Mesh(geometry, shaded(new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide, toneMapped: false }), { uniforms, rigid, skin: line }));
    mesh.add(outline);
  }
  parent.add(mesh);
  return mesh;
}

/** A painted decal (mask, flower, glasses): a curved plane facing out of the bulb. */
function decal(parent, texture, width, height, { at, normal, roll = 0, curve = 0 }) {
  const geometry = new THREE.PlaneGeometry(width, height, 8, 8);
  if (curve) {
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setZ(i, -curve * (p.getX(i) ** 2 + 0.4 * p.getY(i) ** 2));
  }
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  mesh.position.copy(at);
  mesh.lookAt(at.clone().add(normal));
  mesh.rotateZ(roll);
  mesh.renderOrder = 2;
  parent.add(mesh);
  return mesh;
}

/** A point on the bulb's surface: height `y`, angle `deg` (0 in front, + to the right), lifted by `lift`. */
function onSurface(y, deg, lift = 0) {
  const a = (deg * Math.PI) / 180;
  const r = radiusAt(y) + lift;
  return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
}

function outward(y, deg, up = 0.25) {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a), up, Math.cos(a)).normalize();
}

/** A surface of revolution from a profile [[radius, y], ...], then `warp` on the vertices. */
function lathe(profile, warp = null, segments = 48) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)),
    segments,
  );
  if (warp) {
    const p = geometry.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 1) {
      v.fromBufferAttribute(p, i);
      warp(v);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geometry.computeVertexNormals();
  }
  return geometry;
}

/** Any geometry moved and turned into its position (baked). */
function baked(geometry, { pos = null, rot = null } = {}) {
  const m = new THREE.Matrix4();
  if (rot) m.makeRotationFromEuler(new THREE.Euler(...rot));
  if (pos) m.setPosition(pos);
  geometry.applyMatrix4(m);
  return geometry;
}

// ------------------------------------------------------------------ textures
const TEXTURES = {};
function texture(name) {
  if (!TEXTURES[name]) TEXTURES[name] = DRAW[name]();
  return TEXTURES[name];
}

const DRAW = {
  // The festival fox mask: white, red ears and make-up, a little flame on the
  // forehead (her).
  kitsune: () =>
    canvasTexture((g, s) => {
      const face = () => {
        g.beginPath();
        g.moveTo(s * 0.5, s * 0.93);
        g.bezierCurveTo(s * 0.3, s * 0.86, s * 0.14, s * 0.66, s * 0.14, s * 0.5);
        g.lineTo(s * 0.17, s * 0.08);
        g.lineTo(s * 0.4, s * 0.3);
        g.quadraticCurveTo(s * 0.5, s * 0.27, s * 0.6, s * 0.3);
        g.lineTo(s * 0.83, s * 0.08);
        g.lineTo(s * 0.86, s * 0.5);
        g.bezierCurveTo(s * 0.86, s * 0.66, s * 0.7, s * 0.86, s * 0.5, s * 0.93);
        g.closePath();
      };
      face();
      g.fillStyle = '#fbf7f2';
      g.fill();
      g.fillStyle = '#d8343f';
      for (const k of [1, -1]) {
        const x = (v) => s * (0.5 + k * (v - 0.5));
        g.beginPath();
        g.moveTo(x(0.21), s * 0.16);
        g.lineTo(x(0.23), s * 0.38);
        g.lineTo(x(0.37), s * 0.31);
        g.closePath();
        g.fill();
        // The make-up above the eyes and the whiskers.
        g.beginPath();
        g.ellipse(x(0.33), s * 0.47, s * 0.11, s * 0.045, k * -0.35, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = s * 0.022;
        g.strokeStyle = '#d8343f';
        g.lineCap = 'round';
        for (const dy of [0, 0.05, 0.1]) {
          g.beginPath();
          g.moveTo(x(0.2), s * (0.62 + dy));
          g.lineTo(x(0.32), s * (0.64 + dy * 0.6));
          g.stroke();
        }
      }
      // Slit eyes.
      ink(g, s, 0.05);
      for (const k of [1, -1]) {
        g.beginPath();
        g.moveTo(s * (0.5 + k * 0.08), s * 0.52);
        g.quadraticCurveTo(s * (0.5 + k * 0.17), s * 0.56, s * (0.5 + k * 0.26), s * 0.5);
        g.stroke();
      }
      // The little flame on the forehead.
      g.fillStyle = '#d8343f';
      g.beginPath();
      g.moveTo(s * 0.5, s * 0.3);
      g.bezierCurveTo(s * 0.53, s * 0.36, s * 0.56, s * 0.39, s * 0.53, s * 0.43);
      g.arc(s * 0.5, s * 0.41, s * 0.035, 0.3, Math.PI - 0.3);
      g.bezierCurveTo(s * 0.44, s * 0.39, s * 0.47, s * 0.36, s * 0.5, s * 0.3);
      g.fill();
      // Snout and nose.
      g.fillStyle = INK_HEX;
      g.beginPath();
      g.ellipse(s * 0.5, s * 0.78, s * 0.04, s * 0.028, 0, 0, Math.PI * 2);
      g.fill();
      ink(g, s, 0.045);
      face();
      g.stroke();
    }, 256),
  // The cherry blossom: five petals notched at the tip.
  sakura: () =>
    canvasTexture((g, s) => {
      const c = s / 2;
      for (let i = 0; i < 5; i += 1) {
        g.save();
        g.translate(c, c);
        g.rotate((i * Math.PI * 2) / 5);
        g.beginPath();
        g.moveTo(0, -s * 0.04);
        g.bezierCurveTo(-s * 0.2, -s * 0.12, -s * 0.16, -s * 0.38, -s * 0.05, -s * 0.44);
        g.lineTo(0, -s * 0.38);
        g.lineTo(s * 0.05, -s * 0.44);
        g.bezierCurveTo(s * 0.16, -s * 0.38, s * 0.2, -s * 0.12, 0, -s * 0.04);
        g.closePath();
        g.fillStyle = '#ffc0dc';
        g.fill();
        g.lineWidth = s * 0.035;
        g.strokeStyle = INK_HEX;
        g.lineJoin = 'round';
        g.stroke();
        g.restore();
      }
      g.fillStyle = '#ff6fa5';
      g.beginPath();
      g.arc(c, c, s * 0.09, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffd36b';
      for (let i = 0; i < 5; i += 1) {
        const a = (i * Math.PI * 2) / 5 + Math.PI / 5;
        g.beginPath();
        g.arc(c + Math.sin(a) * s * 0.12, c - Math.cos(a) * s * 0.12, s * 0.025, 0, Math.PI * 2);
        g.fill();
      }
    }, 128),
  // Round golden glasses.
  glasses: () =>
    canvasTexture(
      (g, w, h) => {
        const r = h * 0.36;
        const centers = [w * 0.247, w * 0.753];
        g.lineCap = 'round';
        for (const x of centers) {
          g.beginPath();
          g.arc(x, h * 0.5, r, 0, Math.PI * 2);
          g.fillStyle = 'rgba(255,255,255,0.14)';
          g.fill();
          g.lineWidth = h * 0.1;
          g.strokeStyle = INK_HEX;
          g.stroke();
          g.lineWidth = h * 0.055;
          g.strokeStyle = '#d9ad4f';
          g.stroke();
          g.strokeStyle = 'rgba(255,255,255,0.8)';
          g.lineWidth = h * 0.04;
          g.beginPath();
          g.arc(x, h * 0.5, r * 0.62, Math.PI * 1.1, Math.PI * 1.4);
          g.stroke();
        }
        // The bridge and the temples.
        for (const [width, color] of [[h * 0.09, INK_HEX], [h * 0.045, '#d9ad4f']]) {
          g.lineWidth = width;
          g.strokeStyle = color;
          g.beginPath();
          g.moveTo(centers[0] + r, h * 0.47);
          g.quadraticCurveTo(w * 0.5, h * 0.36, centers[1] - r, h * 0.47);
          g.moveTo(centers[0] - r, h * 0.46);
          g.lineTo(w * 0.04, h * 0.42);
          g.moveTo(centers[1] + r, h * 0.46);
          g.lineTo(w * 0.96, h * 0.42);
          g.stroke();
        }
      },
      256,
      128,
    ),
  // The striped scarf.
  scarf: () => {
    const t = canvasTexture(
      (g, w, h) => {
        for (let i = 0; i < 8; i += 1) {
          g.fillStyle = i % 2 ? '#f5ead8' : '#d9434e';
          g.fillRect((i * w) / 8, 0, w / 8, h);
        }
      },
      128,
      16,
    );
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(5, 1);
    return t;
  },
  // Woven straw: dense lines from the centre to the edge.
  straw: () =>
    canvasTexture(
      (g, w, h) => {
        g.fillStyle = '#ecc771';
        g.fillRect(0, 0, w, h);
        for (let i = 0; i < 48; i += 1) {
          g.fillStyle = i % 2 ? 'rgba(170,120,40,0.35)' : 'rgba(255,240,190,0.35)';
          g.fillRect((i * w) / 48, 0, w / 96, h);
        }
      },
      256,
      32,
    ),
  // The party hat: stripes and dots.
  party: () =>
    canvasTexture((g, s) => {
      g.fillStyle = '#ff7eb6';
      g.fillRect(0, 0, s, s);
      g.fillStyle = '#ffffff';
      for (let i = -4; i < 8; i += 2) {
        g.beginPath();
        g.moveTo((i * s) / 6, s);
        g.lineTo(((i + 1) * s) / 6, s);
        g.lineTo(((i + 4) * s) / 6, 0);
        g.lineTo(((i + 3) * s) / 6, 0);
        g.closePath();
        g.fill();
      }
      g.fillStyle = '#ffd166';
      for (let i = 0; i < 9; i += 1) {
        g.beginPath();
        g.arc(((i * 37) % 128) * (s / 128) + 6, ((i * 53) % 128) * (s / 128) + 6, s * 0.04, 0, Math.PI * 2);
        g.fill();
      }
    }, 128),
  // The lantern's paper: red, with ribs and a darker rim.
  lantern: () =>
    canvasTexture(
      (g, w, h) => {
        const shade = g.createLinearGradient(0, 0, 0, h);
        shade.addColorStop(0, '#b52d26');
        shade.addColorStop(0.2, '#e8483c');
        shade.addColorStop(0.8, '#e8483c');
        shade.addColorStop(1, '#b52d26');
        g.fillStyle = shade;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(120,20,16,0.45)';
        for (let i = 1; i < 9; i += 1) g.fillRect(0, (i * h) / 9 - 1, w, 2);
        // A white circle with the little flame, in front.
        g.fillStyle = '#fff4e6';
        g.beginPath();
        g.arc(w * 0.25, h * 0.5, h * 0.16, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#e8483c';
        g.beginPath();
        g.moveTo(w * 0.25, h * 0.38);
        g.bezierCurveTo(w * 0.265, h * 0.45, w * 0.29, h * 0.5, w * 0.27, h * 0.56);
        g.arc(w * 0.25, h * 0.545, h * 0.05, 0.3, Math.PI - 0.3);
        g.bezierCurveTo(w * 0.21, h * 0.5, w * 0.235, h * 0.45, w * 0.25, h * 0.38);
        g.fill();
      },
      256,
      128,
    ),
};

// ------------------------------------------------------------------ the accessories
/**
 * Each accessory: `head` (follows the gaze and the squashes, child of
 * pivot), `side` (floats beside her, child of root), `swing(dx, dy, t)` for
 * the soft parts, `hat` if it falls from above, `top` how much it raises the
 * tip, `left`/`right` how far it reaches sideways (the island's slot fits her).
 */
const BUILD = {
  hachimaki(u) {
    const head = new THREE.Group();
    const y = 0.2;
    const band = baked(new THREE.CylinderGeometry(radiusAt(y + 0.045) + 0.012, radiusAt(y - 0.045) + 0.014, 0.09, 48, 1, true), { pos: new THREE.Vector3(0, y, 0) });
    piece(head, band, 0xf7f4ff, { uniforms: u });
    // The red sun in front.
    const slope = Math.atan((radiusAt(y - 0.045) - radiusAt(y + 0.045)) / 0.09);
    const sun = baked(new THREE.CircleGeometry(0.05, 32), { pos: onSurface(y, 0, 0.016), rot: [-slope, 0, 0] });
    piece(head, sun, 0xe0404a, { uniforms: u, line: 0 });
    // The knot behind on the right, and the two tails flapping.
    const knot = new THREE.Group();
    knot.position.copy(onSurface(y, 118, 0.02));
    head.add(knot);
    piece(knot, new THREE.SphereGeometry(0.04, 16, 12), 0xf7f4ff);
    const tails = [0, 1].map((i) => {
      const tail = new THREE.Group();
      tail.rotation.z = 1.0 + i * 0.4;
      knot.add(tail);
      piece(tail, baked(new THREE.BoxGeometry(0.05, 0.22, 0.012), { pos: new THREE.Vector3(0, -0.11, 0) }), 0xf7f4ff, { line: 0.008 });
      return tail;
    });
    return {
      head,
      swing(dx, dy, t) {
        tails.forEach((tail, i) => {
          tail.rotation.z = 1.0 + i * 0.4 + dx * 0.6 - dy * 0.3 + Math.sin(t * 6 + i * 1.7) * 0.07;
        });
      },
    };
  },

  kitsune() {
    const head = new THREE.Group();
    decal(head, texture('kitsune'), 0.46, 0.46, { at: onSurface(0.17, 40, 0.05), normal: outward(0.17, 40, 0.3), roll: -0.3, curve: 1.1 });
    return { head };
  },

  sakura() {
    const head = new THREE.Group();
    const at = onSurface(0.27, -38, 0.03);
    decal(head, texture('sakura'), 0.3, 0.3, { at, normal: outward(0.27, -38, 0.3), roll: 0.3, curve: 0.8 });
    decal(head, texture('sakura'), 0.17, 0.17, { at: onSurface(0.13, -58, 0.03), normal: outward(0.13, -58, 0.2), roll: -0.5, curve: 0.8 });
    // The beads hanging from the flower.
    const chain = new THREE.Group();
    chain.position.copy(at).add(new THREE.Vector3(-0.02, -0.04, 0.02));
    head.add(chain);
    piece(chain, baked(new THREE.CylinderGeometry(0.004, 0.004, 0.11, 6), { pos: new THREE.Vector3(0, -0.055, 0) }), 0xd9ad4f, { line: 0 });
    piece(chain, baked(new THREE.SphereGeometry(0.026, 12, 10), { pos: new THREE.Vector3(0, -0.07, 0) }), 0xffffff, { line: 0.008 });
    piece(chain, baked(new THREE.SphereGeometry(0.032, 12, 10), { pos: new THREE.Vector3(0, -0.125, 0) }), 0xff86bd, { line: 0.008 });
    return {
      head,
      swing(dx, dy, t) {
        chain.rotation.z = -0.15 + dx * 0.9 + Math.sin(t * 2.2) * 0.05;
        chain.rotation.x = dy * 0.5;
      },
    };
  },

  lantern() {
    // A chochin floating beside her: tsukumogami are lanterns too.
    const side = new THREE.Group();
    side.position.set(0.78, 0.14 + R + 0.42, 0.05);
    const hang = new THREE.Group();
    side.add(hang);
    const body = new THREE.Group();
    body.position.y = -0.27;
    hang.add(body);
    piece(body, new THREE.SphereGeometry(1, 32, 20).scale(0.19, 0.22, 0.19), 0xffffff, { map: texture('lantern'), emissive: 0x5a1a0c });
    for (const y of [0.205, -0.205]) piece(body, baked(new THREE.CylinderGeometry(0.1, 0.1, 0.05, 24), { pos: new THREE.Vector3(0, y, 0) }), 0x2a1d2e, { line: 0.01 });
    piece(hang, baked(new THREE.TorusGeometry(0.06, 0.011, 6, 16, Math.PI), { pos: new THREE.Vector3(0, -0.04, 0) }), 0x2a1d2e, { line: 0 });
    const light = glowSprite(0xffb347, 1.0, 0.45);
    light.position.set(0, -0.27, 0.05);
    hang.add(light);
    body.rotation.y = 0;
    return {
      side,
      right: 0.98,
      swing(dx, dy, t) {
        hang.position.y = Math.sin(t * 1.7) * 0.03;
        hang.rotation.z = -dx * 0.5 + Math.sin(t * 1.3) * 0.08;
        hang.rotation.x = dy * 0.3;
        light.material.opacity = 0.38 + Math.sin(t * 7.3) * 0.04 + Math.sin(t * 2.1) * 0.03;
      },
    };
  },

  glasses() {
    const head = new THREE.Group();
    const lens = decal(head, texture('glasses'), 0.6, 0.3, { at: new THREE.Vector3(0, 0.035, R + 0.055), normal: new THREE.Vector3(0, 0, 1), curve: 0.5 });
    return { head, glasses: lens };
  },

  scarf() {
    const head = new THREE.Group();
    const y = -0.25;
    piece(head, baked(new THREE.TorusGeometry(radiusAt(y) - 0.005, 0.058, 12, 64), { pos: new THREE.Vector3(0, y, 0), rot: [Math.PI / 2, 0, 0] }), 0xffffff, { map: texture('scarf') });
    const tail = new THREE.Group();
    tail.position.copy(onSurface(y - 0.02, -30, 0.05));
    head.add(tail);
    piece(tail, baked(new THREE.BoxGeometry(0.1, 0.2, 0.03), { pos: new THREE.Vector3(0, -0.09, 0) }), 0xffffff, { map: texture('scarf') });
    return {
      head,
      swing(dx, dy, t) {
        tail.rotation.z = -0.12 + dx * 0.7 + Math.sin(t * 1.9) * 0.04;
        tail.rotation.x = 0.15 + dy * 0.6;
      },
    };
  },

  kasa(u) {
    // Conical straw hat: the flame's tip comes out of the hole at the top.
    const head = new THREE.Group();
    const cone = lathe([
      [0.62, 0.29],
      [0.4, 0.38],
      [0.17, 0.5],
    ]);
    const stiff = { uniforms: u, rigid: [0.29, 0.5] };
    piece(head, cone, 0xffffff, { ...stiff, map: texture('straw'), side: THREE.DoubleSide });
    piece(head, lathe([[0.25, 0.462], [0.212, 0.482]]), 0xd9434e, { ...stiff, line: 0.006 });
    return { head, hat: true, top: 0, left: 0.64, right: 0.64 };
  },

  witch(u) {
    const head = new THREE.Group();
    const droop = (v) => {
      if (v.y > 0.62) {
        const d = ((v.y - 0.62) / 0.48) ** 2;
        v.x += 0.22 * d;
        v.y -= 0.06 * d;
      }
    };
    const profile = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return [0.37 * (1 - t) ** 1.1, 0.24 + t * 0.86];
    });
    piece(head, lathe(profile, droop), 0x5b3fa8, { uniforms: u });
    piece(
      head,
      lathe([
        [0.31, 0.228],
        [0.58, 0.22],
        [0.62, 0.236],
        [0.58, 0.25],
        [0.31, 0.256],
        [0.31, 0.228],
      ]),
      0x4d3494,
      { uniforms: u },
    );
    piece(head, lathe([[0.37, 0.25], [0.335, 0.325]]), 0xf59e2b, { uniforms: u, line: 0.006 });
    const slope = Math.atan(0.035 / 0.075);
    piece(head, baked(new THREE.BoxGeometry(0.075, 0.06, 0.015), { pos: new THREE.Vector3(0, 0.287, 0.357), rot: [-slope, 0, 0] }), 0xffd166, { uniforms: u, line: 0.006 });
    return { head, hat: true, top: 0.28, left: 0.64, right: 0.64 };
  },

  santa(u) {
    const head = new THREE.Group();
    const droop = (v) => {
      if (v.y > 0.7) {
        const d = ((v.y - 0.7) / 0.34) ** 2;
        v.x += 0.3 * d;
        v.y -= 0.15 * d;
      }
    };
    const profile = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return [0.37 * (1 - t) ** 0.9, 0.24 + t * 0.8];
    });
    piece(head, lathe(profile, droop), 0xd63846, { uniforms: u });
    piece(head, baked(new THREE.TorusGeometry(0.385, 0.062, 12, 48), { pos: new THREE.Vector3(0, 0.23, 0), rot: [Math.PI / 2, 0, 0] }), 0xf7f4ef, { uniforms: u });
    piece(head, baked(new THREE.SphereGeometry(0.08, 16, 12), { pos: new THREE.Vector3(0.3, 0.89, 0) }), 0xf7f4ef, { uniforms: u });
    return { head, hat: true, top: 0.16 };
  },

  party(u) {
    const head = new THREE.Group();
    const stiff = { uniforms: u, rigid: [0.4, 0.96] };
    piece(head, baked(new THREE.CylinderGeometry(0.0, 0.258, 0.56, 32, 1, true), { pos: new THREE.Vector3(0, 0.68, 0) }), 0xffffff, { ...stiff, map: texture('party') });
    piece(head, baked(new THREE.SphereGeometry(0.055, 14, 10), { pos: new THREE.Vector3(0, 0.975, 0) }), 0xffd166, stiff);
    return { head, hat: true, top: 0.24 };
  },

  bowtie() {
    // A red bow tie low on the bulb, under the mouth: she dresses up.
    const head = new THREE.Group();
    const y = -0.235;
    const at = onSurface(y, 0, 0.014);
    const bow = new THREE.Group();
    bow.position.copy(at);
    bow.lookAt(at.clone().add(at.clone().normalize()));
    head.add(bow);
    const knotted = new THREE.Group();
    bow.add(knotted);
    const wing = new THREE.Shape();
    wing.moveTo(0.02, 0);
    wing.bezierCurveTo(0.06, 0.022, 0.1, 0.078, 0.14, 0.064);
    wing.quadraticCurveTo(0.168, 0, 0.14, -0.064);
    wing.bezierCurveTo(0.1, -0.078, 0.06, -0.022, 0.02, 0);
    const right = extruded(wing, 0.028);
    // The left one is the right one turned round: same winding, same outline.
    for (const geometry of [right, right.clone().rotateY(Math.PI)]) piece(knotted, geometry, 0xd63846, { line: 0.007 });
    piece(knotted, new THREE.SphereGeometry(1, 16, 12).scale(0.036, 0.043, 0.03), 0xb02a3a, { line: 0.007 });
    return {
      head,
      swing(dx, dy, t) {
        knotted.rotation.z = dx * 0.25 + Math.sin(t * 2.4) * 0.03;
      },
    };
  },

  crown(u) {
    // A little golden crown on the upper bulb: the tip comes out of the top.
    const head = new THREE.Group();
    const gold = 0xf2c14e;
    const stiff = { uniforms: u, rigid: [0.3, 0.55] };
    piece(head, lathe([[0.336, 0.3], [0.35, 0.4]]), gold, { ...stiff, side: THREE.DoubleSide });
    for (const [y, r] of [[0.3, 0.338], [0.4, 0.352]]) {
      piece(head, baked(new THREE.TorusGeometry(r, 0.013, 8, 48), { pos: new THREE.Vector3(0, y, 0), rot: [Math.PI / 2, 0, 0] }), 0xd9a43a, { ...stiff, line: 0.006 });
    }
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      const x = Math.sin(a) * 0.35;
      const z = Math.cos(a) * 0.35;
      piece(head, baked(new THREE.ConeGeometry(0.05, 0.13, 12), { pos: new THREE.Vector3(x, 0.465, z) }), gold, { ...stiff, line: 0.007 });
      piece(head, baked(new THREE.SphereGeometry(0.023, 12, 10), { pos: new THREE.Vector3(x, 0.537, z) }), gold, { ...stiff, line: 0.006 });
    }
    // A ruby in front, two sapphires on the sides.
    for (const [deg, size, color] of [[0, 0.036, 0xe0404a], [-62, 0.025, 0x5ec8ff], [62, 0.025, 0x5ec8ff]]) {
      const a = (deg * Math.PI) / 180;
      const gem = new THREE.SphereGeometry(1, 14, 10).scale(size, size, size * 0.5);
      piece(head, baked(gem, { pos: new THREE.Vector3(Math.sin(a) * 0.352, 0.35, Math.cos(a) * 0.352), rot: [0, a, 0] }), color, { ...stiff, line: 0.005, emissive: 0x220808 });
    }
    return { head, hat: true, top: 0 };
  },

  angel(u) {
    // A halo floating above the tip (it follows her sway) and two small wings behind.
    const head = new THREE.Group();
    const halo = new THREE.Group();
    head.add(halo);
    piece(halo, baked(new THREE.TorusGeometry(0.17, 0.024, 12, 48), { pos: new THREE.Vector3(0, TIP + 0.17, 0), rot: [Math.PI / 2 - 0.42, 0, 0] }), 0xffd166, { uniforms: u, line: 0.007, emissive: 0x6b4a00 });
    const shine = glowSprite(0xffe9a8, 0.75, 0.3);
    shine.position.set(0, TIP + 0.17, 0);
    halo.add(shine);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(0.05, 0.13, 0.2, 0.21, 0.31, 0.17);
    shape.quadraticCurveTo(0.28, 0.11, 0.23, 0.1);
    shape.quadraticCurveTo(0.26, 0.04, 0.18, 0.03);
    shape.quadraticCurveTo(0.19, -0.035, 0.11, -0.025);
    shape.quadraticCurveTo(0.05, -0.045, 0, 0);
    const feathers = extruded(shape, 0.02).scale(1.2, 1.2, 1);
    const wings = [1, -1].map((side) => {
      const wing = new THREE.Group();
      wing.position.copy(onSurface(0.03, side * 112, -0.03));
      wing.rotation.y = side * 0.55;
      head.add(wing);
      piece(wing, side > 0 ? feathers : feathers.clone().rotateY(Math.PI), 0xfdfcff, { line: 0.008 });
      return wing;
    });
    return {
      head,
      top: 0.26,
      left: 0.76,
      right: 0.76,
      swing(dx, dy, t) {
        halo.position.y = Math.sin(t * 2) * 0.012;
        wings.forEach((wing, i) => {
          const side = i ? -1 : 1;
          wing.rotation.y = side * (0.55 + Math.sin(t * 3.1) * 0.16 + dy * 0.4) + dx * 0.3;
        });
      },
    };
  },

  devil(u) {
    // Two little horns on the upper bulb and a pointed tail wagging behind.
    const head = new THREE.Group();
    const red = 0xc92a3e;
    for (const side of [1, -1]) {
      // A lathe, not a cone: the tip keeps a tiny radius, or its triangles have no
      // area and the normals break up into speckles. Curled sideways, then leaning
      // out of her surface (radially): along it, it would sink into her.
      const horn = lathe(
        [[0.066, 0], [0.062, 0.05], [0.052, 0.1], [0.037, 0.15], [0.019, 0.2], [0.0005, 0.235]],
        (v) => {
          v.x += side * 0.07 * (v.y / 0.235) ** 2;
        },
        20,
      );
      const deg = side * 48;
      const base = onSurface(0.28, deg, -0.015);
      horn.applyMatrix4(new THREE.Matrix4().makeRotationX(0.5));
      horn.applyMatrix4(new THREE.Matrix4().makeRotationY((deg * Math.PI) / 180));
      horn.translate(base.x, base.y, base.z);
      piece(head, horn, red, { uniforms: u, line: 0.008 });
    }
    const tail = new THREE.Group();
    tail.position.copy(onSurface(-0.2, 150, -0.02));
    head.add(tail);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, -0.06, -0.06),
      new THREE.Vector3(0.22, -0.05, -0.1),
      new THREE.Vector3(0.32, 0.05, -0.08),
      new THREE.Vector3(0.34, 0.16, -0.05),
    ]);
    piece(tail, new THREE.TubeGeometry(curve, 32, 0.019, 8), red, { line: 0.007 });
    const end = curve.getPoint(1);
    const spade = new THREE.ConeGeometry(0.06, 0.12, 4).scale(1, 1, 0.35);
    piece(tail, baked(spade, { pos: end.clone().add(new THREE.Vector3(0.005, 0.04, 0)), rot: [0, 0, -0.1] }), red, { line: 0.006 });
    return {
      head,
      right: 0.62,
      swing(dx, dy, t) {
        tail.rotation.y = Math.sin(t * 2.6) * 0.3 + dx * 0.8;
        tail.rotation.z = Math.sin(t * 1.7) * 0.12 + dy * 0.4;
      },
    };
  },

  headphones() {
    // Big headphones, for dancing to Spotify: the band goes behind the tip.
    const head = new THREE.Group();
    const dark = 0x2b2533;
    const y = 0.02;
    piece(head, baked(new THREE.TorusGeometry(0.49, 0.03, 10, 48, Math.PI), { pos: new THREE.Vector3(0, y, 0), rot: [-0.78, 0, 0] }), dark, { line: 0.01 });
    for (const side of [1, -1]) {
      const x = side * (radiusAt(y) + 0.03);
      piece(head, baked(new THREE.TorusGeometry(0.088, 0.032, 10, 28), { pos: new THREE.Vector3(x, y, 0), rot: [0, Math.PI / 2, 0] }), 0x3a3344, { line: 0.008 });
      piece(head, baked(new THREE.CylinderGeometry(0.118, 0.118, 0.075, 28), { pos: new THREE.Vector3(x + side * 0.05, y, 0), rot: [0, 0, Math.PI / 2] }), dark, { line: 0.01 });
      piece(head, baked(new THREE.TorusGeometry(0.07, 0.013, 8, 28), { pos: new THREE.Vector3(x + side * 0.09, y, 0), rot: [0, Math.PI / 2, 0] }), 0xff7eb6, { line: 0, emissive: 0x3a0f22 });
    }
    return { head, left: 0.6, right: 0.6 };
  },

  catears() {
    // Cat ears high on the bulb, which twitch now and then. Each one is a
    // rounded cone flattened front to back, its base sunk into her (so it
    // grows out of her, no gap), with a pink pad in front. Flat triangles
    // looked like paper cut-outs and vanished from the side.
    const head = new THREE.Group();
    const H = 0.27;
    const profile = [[0.118, -0.03], [0.116, 0.03], [0.1, 0.1], [0.072, 0.17], [0.036, 0.23], [0.01, 0.262], [0.0005, H]];
    const back = (y) => 0.035 * (Math.max(0, y) / H) ** 2; // the tip bent back a little
    const outer = lathe(profile, (v) => {
      v.z = v.z * 0.5 - back(v.y);
    }, 24);
    // The pad hugs the ear's front face: a thin lens just proud of it in the
    // middle, sunk under it at the rim (no wall, no z-fighting edge).
    const radius = (y) => {
      const i = profile.findIndex(([, py]) => py >= y);
      if (i <= 0) return profile[Math.max(0, i)][0];
      const [[r0, y0], [r1, y1]] = [profile[i - 1], profile[i]];
      return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    };
    const inner = lathe([[0.074, 0.0], [0.064, 0.08], [0.042, 0.15], [0.016, 0.205], [0.0005, 0.222]], (v) => {
      const facing = v.z / Math.max(1e-4, Math.hypot(v.x, v.z));
      v.z = 0.5 * Math.sqrt(Math.max(0, radius(v.y) ** 2 - v.x * v.x)) - back(v.y) + 0.008 * facing - 0.002;
    }, 20);
    const ears = [1, -1].map((side) => {
      const deg = side * 34;
      const base = new THREE.Group();
      base.position.copy(onSurface(0.32, deg, -0.035));
      // Up and a little outwards along her surface, the flat face to the front.
      const up = new THREE.Vector3(0, 1, 0).lerp(outward(0.32, deg, 0), 0.42).normalize();
      const front = new THREE.Vector3(Math.sin((deg * Math.PI) / 180) * 0.45, 0, 1);
      front.addScaledVector(up, -front.dot(up)).normalize();
      base.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, front), up, front));
      head.add(base);
      const ear = new THREE.Group();
      base.add(ear);
      piece(ear, outer, 0x2b2533, { line: 0.009 });
      piece(ear, inner, 0xff9ec7, { line: 0 });
      return ear;
    });
    return {
      head,
      swing(dx, dy, t) {
        // A quick twitch every few seconds, one ear at a time.
        ears.forEach((ear, i) => {
          const side = i ? -1 : 1;
          const twitch = Math.max(0, Math.sin(t * 1.3 + i * 2.1)) ** 30;
          ear.rotation.z = -side * twitch * 0.3 + dx * 0.18;
          ear.rotation.x = -dy * 0.25 - twitch * 0.12;
        });
      },
    };
  },

  tophat(u) {
    // A gentleman's top hat with a red ribbon: it covers the tip. Stiff: it
    // tilts with her sway as one piece (bending like cloth it looked broken).
    const head = new THREE.Group();
    const black = 0x262130;
    const stiff = { uniforms: u, rigid: [0.27, 0.9] };
    // Straight sides flaring a little, a small bevel at the lid: a waist and a
    // sharp corner both read as a crease in the toon shading.
    piece(head, lathe([[0.322, 0.27], [0.326, 0.5], [0.338, 0.875], [0.33, 0.897], [0.29, 0.904], [0.0005, 0.905]]), black, stiff);
    piece(
      head,
      lathe([
        [0.31, 0.255],
        [0.52, 0.25],
        [0.555, 0.272],
        [0.52, 0.286],
        [0.31, 0.29],
        [0.31, 0.255],
      ]),
      black,
      stiff,
    );
    // The ribbon stands clear of the crown's ink outline (0.012), or the
    // outline shows through it in steps at an angle.
    piece(head, lathe([[0.344, 0.288], [0.345, 0.374]]), 0xc8324a, { ...stiff, line: 0.006 });
    return { head, hat: true, top: 0.14, left: 0.57, right: 0.57 };
  },

  chef(u) {
    // A tall puffy chef's toque: the band hugs her, the puff covers the tip.
    const head = new THREE.Group();
    const stiff = { uniforms: u, rigid: [0.25, 0.86] };
    piece(head, lathe([[0.335, 0.25], [0.34, 0.42], [0.4, 0.47], [0.45, 0.58], [0.44, 0.7], [0.36, 0.8], [0.2, 0.85], [0.0005, 0.86]]), 0xfdfcff, stiff);
    piece(head, lathe([[0.34, 0.25], [0.345, 0.3], [0.345, 0.4], [0.34, 0.42]]), 0xeceaf2, { ...stiff, line: 0.006 });
    return { head, hat: true, top: 0.1, left: 0.5, right: 0.5 };
  },

  pirate(u) {
    // A black tricorn with a gold trim: the brim turns up in three points.
    const head = new THREE.Group();
    const stiff = { uniforms: u, rigid: [0.26, 0.86] };
    piece(head, lathe([[0.325, 0.27], [0.33, 0.55], [0.27, 0.74], [0.14, 0.84], [0.0005, 0.86]]), 0x221d2b, stiff);
    const upturn = (v) => {
      const r = Math.hypot(v.x, v.z);
      const a = Math.atan2(v.x, v.z) + Math.PI / 3;
      v.y += 0.2 * Math.max(0, (r - 0.31) / 0.3) * (0.5 + 0.5 * Math.cos(3 * a)) ** 2;
    };
    const brim = [[0.31, 0.25], [0.58, 0.245], [0.61, 0.262], [0.58, 0.276], [0.31, 0.282], [0.31, 0.25]];
    piece(head, lathe(brim, upturn, 72), 0x221d2b, { ...stiff, side: THREE.DoubleSide });
    piece(head, lathe([[0.6, 0.256], [0.615, 0.27]], upturn, 72), 0xf2c14e, { ...stiff, line: 0.005 });
    return { head, hat: true, top: 0.12, left: 0.64, right: 0.64 };
  },

  beret(u) {
    // A red painter's beret, worn sideways on the tip, with its little stalk.
    const head = new THREE.Group();
    const stiff = { uniforms: u, rigid: [0.5, 0.8] };
    piece(head, baked(new THREE.SphereGeometry(1, 32, 16).scale(0.32, 0.12, 0.32), { pos: new THREE.Vector3(0.06, 0.68, 0), rot: [0, 0, -0.32] }), 0xd63846, stiff);
    piece(head, baked(new THREE.TorusGeometry(0.2, 0.025, 10, 40), { pos: new THREE.Vector3(0.02, 0.58, 0), rot: [Math.PI / 2, -0.32, 0] }), 0xb02a3a, { ...stiff, line: 0.006 });
    piece(head, baked(new THREE.CylinderGeometry(0.012, 0.016, 0.07, 8), { pos: new THREE.Vector3(0.1, 0.8, 0), rot: [0, 0, -0.32] }), 0xb02a3a, { ...stiff, line: 0.005 });
    return { head, hat: true, top: 0.06, left: 0.45, right: 0.5 };
  },

  flowers(u) {
    // A crown of little flowers around her head, on a green vine.
    const head = new THREE.Group();
    const y = 0.3;
    const r = radiusAt(y) + 0.02;
    const stiff = { uniforms: u, rigid: [0.25, 0.4] };
    piece(head, baked(new THREE.TorusGeometry(r, 0.018, 8, 56), { pos: new THREE.Vector3(0, y, 0), rot: [Math.PI / 2, 0, 0] }), 0x5fae5a, { ...stiff, line: 0.006 });
    const colors = [0xff9ec7, 0xffd166, 0xfdfcff, 0xc59bff];
    for (let i = 0; i < 12; i += 1) {
      const a = (i * Math.PI * 2) / 12;
      const at = new THREE.Vector3(Math.sin(a) * (r + 0.02), y + 0.012, Math.cos(a) * (r + 0.02));
      for (let k = 0; k < 5; k += 1) {
        const b = (k * Math.PI * 2) / 5;
        const petal = new THREE.SphereGeometry(1, 10, 8).scale(0.026, 0.026, 0.014);
        const off = new THREE.Vector3(Math.cos(b) * 0.026, Math.sin(b) * 0.026, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        piece(head, baked(petal, { pos: at.clone().add(off), rot: [0, a, 0] }), colors[i % colors.length], { ...stiff, line: 0.004 });
      }
      piece(head, baked(new THREE.SphereGeometry(0.016, 8, 6), { pos: at.clone().add(new THREE.Vector3(Math.sin(a) * 0.012, 0, Math.cos(a) * 0.012)) }), 0xf59e2b, { ...stiff, line: 0 });
    }
    return { head, hat: true, top: 0 };
  },

  graduation(u) {
    // A graduation cap: the square board on top, the tassel swinging from it.
    const head = new THREE.Group();
    const black = 0x221d2b;
    const stiff = { uniforms: u, rigid: [0.26, 0.82] };
    piece(head, lathe([[0.33, 0.26], [0.32, 0.5], [0.24, 0.7], [0.12, 0.79], [0.0005, 0.8]]), black, stiff);
    piece(head, baked(new THREE.BoxGeometry(0.66, 0.035, 0.66), { pos: new THREE.Vector3(0, 0.81, 0), rot: [0, Math.PI / 4, 0] }), black, stiff);
    piece(head, baked(new THREE.SphereGeometry(0.03, 10, 8), { pos: new THREE.Vector3(0, 0.835, 0) }), 0xf2c14e, { ...stiff, line: 0.005 });
    const tassel = new THREE.Group();
    tassel.position.set(0.44, 0.82, 0);
    head.add(tassel);
    piece(tassel, baked(new THREE.CylinderGeometry(0.008, 0.008, 0.18, 6), { pos: new THREE.Vector3(0, -0.09, 0) }), 0xf2c14e, { line: 0.004 });
    piece(tassel, baked(new THREE.ConeGeometry(0.03, 0.08, 10), { pos: new THREE.Vector3(0, -0.2, 0), rot: [Math.PI, 0, 0] }), 0xf2c14e, { line: 0.005 });
    return {
      head,
      hat: true,
      top: 0.1,
      left: 0.5,
      right: 0.52,
      swing(dx, dy, t) {
        tassel.rotation.z = Math.sin(t * 2.2) * 0.12 + dx * 0.5;
        tassel.rotation.x = -dy * 0.4;
      },
    };
  },

  bunny(u) {
    // Long bunny ears, white with pink inside, that flop now and then.
    const head = new THREE.Group();
    const ears = [1, -1].map((side) => {
      const deg = side * 24;
      const base = new THREE.Group();
      base.position.copy(onSurface(0.36, deg, -0.03));
      base.rotation.z = -side * 0.22;
      head.add(base);
      const ear = new THREE.Group();
      base.add(ear);
      piece(ear, new THREE.SphereGeometry(1, 20, 14).scale(0.075, 0.27, 0.04).translate(0, 0.24, 0), 0xfdfcff, { line: 0.009 });
      piece(ear, new THREE.SphereGeometry(1, 16, 12).scale(0.042, 0.2, 0.012).translate(0, 0.25, 0.033), 0xff9ec7, { line: 0 });
      return ear;
    });
    return {
      head,
      top: 0.12,
      swing(dx, dy, t) {
        ears.forEach((ear, i) => {
          const side = i ? -1 : 1;
          const flop = Math.max(0, Math.sin(t * 0.9 + i * 2.4)) ** 24;
          ear.rotation.z = -side * flop * 0.5 + dx * 0.25;
          ear.rotation.x = -dy * 0.3 - flop * 0.15;
        });
      },
    };
  },

  cowboy(u) {
    // A brown cowboy hat: a dented crown and a wide brim curling up at the sides.
    const head = new THREE.Group();
    const brown = 0x9a6233;
    const stiff = { uniforms: u, rigid: [0.26, 0.82] };
    const dent = (v) => {
      v.y -= 0.06 * Math.exp(-((v.x / 0.08) ** 2)) * Math.max(0, (v.y - 0.6) / 0.2);
    };
    piece(head, lathe([[0.33, 0.27], [0.34, 0.5], [0.33, 0.7], [0.27, 0.8], [0.0005, 0.82]], dent), brown, stiff);
    const curl = (v) => {
      v.y += 0.13 * Math.max(0, (Math.abs(v.x) - 0.3) / 0.35) ** 2;
    };
    const brim = [[0.31, 0.25], [0.64, 0.245], [0.67, 0.262], [0.64, 0.276], [0.31, 0.282], [0.31, 0.25]];
    piece(head, lathe(brim, curl, 72), brown, { ...stiff, side: THREE.DoubleSide });
    piece(head, lathe([[0.343, 0.29], [0.344, 0.35]]), 0x4a2f1a, { ...stiff, line: 0.006 });
    return { head, hat: true, top: 0.06, left: 0.7, right: 0.7 };
  },

  beanie(u) {
    // A soft knitted beanie with a ribbed cuff and a pompom: it bends with the tip.
    const head = new THREE.Group();
    piece(head, lathe([[0.37, 0.24], [0.37, 0.34], [0.34, 0.54], [0.25, 0.71], [0.12, 0.81], [0.0005, 0.83]]), 0x3fb6a8, { uniforms: u });
    piece(head, lathe([[0.37, 0.2], [0.392, 0.23], [0.395, 0.29], [0.38, 0.33], [0.37, 0.34]], null, 48), 0x2f8f84, { uniforms: u });
    piece(head, baked(new THREE.SphereGeometry(0.1, 16, 12), { pos: new THREE.Vector3(0, 0.89, 0) }), 0xfdfcff, { uniforms: u });
    return { head, hat: true, top: 0.2 };
  },

  reindeer() {
    // Reindeer antlers high on the bulb, and a shiny red nose under the eyes.
    const head = new THREE.Group();
    const brown = 0x8a5a33;
    const tube = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), 16, radius, 8, false);
    const antlers = [1, -1].map((side) => {
      const base = new THREE.Group();
      base.position.copy(onSurface(0.3, side * 32, -0.02));
      head.add(base);
      const antler = new THREE.Group();
      antler.scale.setScalar(1.35);
      base.add(antler);
      const s = side;
      piece(antler, tube([[0, 0, 0], [s * 0.05, 0.1, 0], [s * 0.12, 0.2, -0.01], [s * 0.14, 0.3, -0.02]], 0.022), brown, { line: 0.007 });
      piece(antler, tube([[s * 0.06, 0.12, 0], [s * 0.0, 0.2, 0.01], [s * -0.01, 0.26, 0.01]], 0.017), brown, { line: 0.006 });
      piece(antler, tube([[s * 0.12, 0.2, -0.01], [s * 0.2, 0.24, -0.01], [s * 0.23, 0.3, -0.01]], 0.016), brown, { line: 0.006 });
      return antler;
    });
    piece(head, baked(new THREE.SphereGeometry(0.048, 16, 12), { pos: onSurface(-0.08, 0, 0.02) }), 0xe0303c, { line: 0.007, emissive: 0x4a0a10 });
    return {
      head,
      top: 0.1,
      left: 0.6,
      right: 0.6,
      swing(dx, dy, t) {
        antlers.forEach((antler, i) => {
          antler.rotation.z = (i ? 1 : -1) * Math.sin(t * 1.6) * 0.04 + dx * 0.12;
        });
      },
    };
  },

  elf(u) {
    // A green elf hat with a red cuff, floppy at the end, with a little bell.
    const head = new THREE.Group();
    const droop = (v) => {
      if (v.y > 0.66) {
        const d = ((v.y - 0.66) / 0.42) ** 2;
        v.x -= 0.34 * d;
        v.y -= 0.12 * d;
      }
    };
    const profile = Array.from({ length: 15 }, (_, i) => {
      const t = i / 14;
      return [0.37 * (1 - t) ** 1.05, 0.25 + t * 0.85];
    });
    piece(head, lathe(profile, droop), 0x2f9e57, { uniforms: u });
    piece(head, lathe([[0.37, 0.2], [0.4, 0.23], [0.4, 0.29], [0.37, 0.31]]), 0xd63846, { uniforms: u });
    piece(head, baked(new THREE.SphereGeometry(0.055, 14, 10), { pos: new THREE.Vector3(-0.34, 0.99, 0) }), 0xffd166, { uniforms: u, emissive: 0x3a2a00 });
    return { head, hat: true, top: 0.22, left: 0.55 };
  },

  earmuffs() {
    // Fluffy pink earmuffs on a white band, for the cold days.
    const head = new THREE.Group();
    const y = 0.04;
    piece(head, baked(new THREE.TorusGeometry(0.47, 0.024, 10, 48, Math.PI), { pos: new THREE.Vector3(0, y, 0), rot: [-0.7, 0, 0] }), 0xf7f4ef, { line: 0.008 });
    for (const side of [1, -1]) {
      const x = side * (radiusAt(y) + 0.04);
      piece(head, baked(new THREE.SphereGeometry(1, 18, 14).scale(0.06, 0.12, 0.12), { pos: new THREE.Vector3(x, y, 0) }), 0xff9ec7, { line: 0.01 });
    }
    return { head, left: 0.56, right: 0.56 };
  },
};

/** A flat shape made thick (centred on its plane), with soft edges. */
function extruded(shape, depth, bevel = 0.006) {
  const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

/** A point on the lower bulb (a sphere): the direction (x, y, z) from its centre, lifted by `lift`. */
function onBulb(x, y, z, lift = 0) {
  return new THREE.Vector3(x, y, z).normalize().multiplyScalar(R + lift);
}

// ------------------------------------------------------------------ the decorations
/**
 * Worn on top of any outfit (flame/wardrobe.js, EXTRAS), each on or off.
 * Placed where the outfits leave room: the bow under the hats' brims, the
 * muzzle between the eyes and the mouth (which must still open to speak).
 */
const EXTRA_BUILD = {
  bow() {
    // A big hair bow on the upper bulb, on her left (the viewer's right): two
    // puffy loops, the knot, two short tails that swing.
    const head = new THREE.Group();
    const at = onSurface(0.15, 50, 0.014);
    const bow = new THREE.Group();
    bow.position.copy(at);
    bow.lookAt(at.clone().add(outward(0.15, 50, 0.35)));
    bow.rotateZ(-0.35);
    head.add(bow);
    const knotted = new THREE.Group();
    bow.add(knotted);
    const pink = 0xff5c8f;
    const loop = new THREE.Shape();
    loop.moveTo(0.02, 0);
    loop.bezierCurveTo(0.05, 0.05, 0.095, 0.1, 0.14, 0.084);
    loop.quadraticCurveTo(0.182, 0, 0.14, -0.084);
    loop.bezierCurveTo(0.095, -0.1, 0.05, -0.05, 0.02, 0);
    const right = extruded(loop, 0.03, 0.012);
    // The left one is the right one turned round: same winding, same outline.
    for (const geometry of [right, right.clone().rotateY(Math.PI)]) piece(knotted, geometry, pink, { line: 0.008 });
    piece(knotted, new THREE.SphereGeometry(1, 16, 12).scale(0.04, 0.048, 0.036), 0xe0447a, { line: 0.008 });
    const strip = new THREE.Shape();
    strip.moveTo(-0.02, 0);
    strip.lineTo(0.02, 0);
    strip.lineTo(0.032, -0.12);
    strip.lineTo(0.01, -0.102);
    strip.lineTo(-0.01, -0.126);
    strip.closePath();
    const tail = extruded(strip, 0.012, 0.005);
    const tails = [1, -1].map((side) => {
      const hang = new THREE.Group();
      hang.position.set(side * 0.012, -0.02, -0.006);
      knotted.add(hang);
      piece(hang, side > 0 ? tail : tail.clone().rotateY(Math.PI), pink, { line: 0.006 });
      return hang;
    });
    return {
      head,
      swing(dx, dy, t) {
        knotted.rotation.z = dx * 0.2 + Math.sin(t * 2.1) * 0.03;
        tails.forEach((hang, i) => {
          const side = i ? -1 : 1;
          hang.rotation.z = side * 0.32 + dx * 0.6 + Math.sin(t * 2.6 + i * 1.3) * 0.06;
          hang.rotation.x = dy * 0.5;
        });
      },
    };
  },

  whiskers() {
    // A cat's muzzle: two soft pads under a pink nose, between the eyes and
    // the mouth, and three whiskers a side poking out of her outline.
    const head = new THREE.Group();
    const muzzle = (geometry, at, color, line) => {
      const mesh = piece(head, geometry, color, { line });
      mesh.position.copy(at);
      mesh.lookAt(at.clone().multiplyScalar(2));
    };
    for (const side of [1, -1]) muzzle(new THREE.SphereGeometry(1, 18, 12).scale(0.052, 0.04, 0.018), onBulb(side * 0.1, -0.18, 1, 0.003), 0xfff2f7, 0.006);
    muzzle(new THREE.SphereGeometry(1, 16, 10).scale(0.03, 0.02, 0.013), onBulb(0, -0.1, 1, 0.017), 0xff7fa6, 0.005);
    const sides = [1, -1].map((side) => {
      const cheek = new THREE.Group();
      cheek.position.copy(onBulb(side * 0.42, -0.2, 0.88, -0.004));
      head.add(cheek);
      for (const k of [-1, 0, 1]) {
        const length = 0.2 - Math.abs(k) * 0.02;
        const whisker = baked(new THREE.CylinderGeometry(0.0032, 0.0052, length, 6), { pos: new THREE.Vector3(0, length / 2, 0) });
        const direction = new THREE.Vector3(side, 0.03 + k * 0.17, -0.3).normalize();
        whisker.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction));
        whisker.translate(0, k * 0.022, 0);
        piece(cheek, whisker, 0x1d1529, { line: 0 });
      }
      return cheek;
    });
    return {
      head,
      swing(dx, dy, t) {
        // Now and then a twitch, like a cat sniffing.
        const twitch = Math.max(0, Math.sin(t * 0.9)) ** 40;
        sides.forEach((cheek, i) => {
          const side = i ? -1 : 1;
          cheek.rotation.z = side * (twitch * 0.12 + Math.sin(t * 1.6) * 0.015) - dy * 0.15;
          cheek.rotation.y = dx * 0.1;
        });
      },
    };
  },
};

/**
 * What she wears and the change: `set(name)` (one of OUTFITS or 'none'),
 * then `update()` every frame. `onArrive` fires when the new accessory
 * touches her (the flame squashes).
 */
export class Wardrobe {
  /**
   * @param {THREE.Object3D} root the flame (position and size)
   * @param {THREE.Object3D} pivot the head (gaze, tilt, squashes)
   * @param {object} uniforms the tip shader's ones (uTime, uSway, uLean)
   */
  constructor(root, pivot, uniforms) {
    this.root = root;
    this.pivot = pivot;
    this.uniforms = uniforms;
    this.items = {};
    this.wearing = 'none';
    this.wanted = 'none';
    this.presence = 0;
    this.onArrive = null;
    this.t = 0;
    // The soft parts' spring (like Mochi: stiffness 60, damping 9).
    this.dx = 0;
    this.dy = 0;
    this.vx = 0;
    this.vy = 0;
    this._prev = null;
    /** The decorations: for each one `{item, presence, wanted}`, built the first time. */
    this.extras = {};
  }

  /** How far above the tip what she wears reaches (for speech bubbles and "!"). */
  get top() {
    return this.wearing === 'none' ? 0 : (this.items[this.wearing]?.top ?? 0) * this.presence;
  }

  /** How far right of the centre it reaches (the lantern floats beside her, wings open), in drop units. */
  get right() {
    const right = this.wearing === 'none' ? R : (this.items[this.wearing]?.right ?? R);
    return R + (right - R) * this.presence;
  }

  /** The same on the left. */
  get left() {
    const left = this.wearing === 'none' ? R : (this.items[this.wearing]?.left ?? R);
    return R + (left - R) * this.presence;
  }

  get busy() {
    const extras = Object.values(this.extras).some((state) => (state.wanted ? state.presence < 1 : state.presence > 0));
    return extras || this.wearing !== this.wanted || (this.wearing !== 'none' && this.presence < 1) || Math.abs(this.vx) + Math.abs(this.vy) > 0.02;
  }

  set(name) {
    this.wanted = OUTFITS.includes(name) ? name : 'none';
  }

  /** The decorations to wear (a list of EXTRAS): the others leave, the new ones pop out. */
  setExtras(list) {
    const wanted = new Set(Array.isArray(list) ? list : []);
    for (const name of EXTRAS) {
      if (wanted.has(name)) this.extras[name] ??= { item: null, presence: 0, wanted: true };
      if (this.extras[name]) this.extras[name].wanted = wanted.has(name);
    }
  }

  _item(name) {
    if (!this.items[name]) {
      const item = BUILD[name](this.uniforms);
      if (item.head) this.pivot.add(item.head);
      if (item.side) this.root.add(item.side);
      this.items[name] = item;
      this._show(item, 0, true);
    }
    return this.items[name];
  }

  /** How much of it there is (0..1): hats fall from above, the rest "pops" out. */
  _show(item, presence, entering) {
    const visible = presence > 0.001;
    for (const group of [item.head, item.side]) {
      if (!group) continue;
      group.visible = visible;
      if (!visible) continue;
      if (item.hat) {
        group.position.y = entering ? (1 - EASE.in(presence)) * 0.6 : (1 - presence) * 0.35;
        group.scale.setScalar(entering ? 1 : 0.4 + 0.6 * presence);
      } else {
        group.scale.setScalar(Math.max(0.001, entering ? EASE.back(presence) : presence));
      }
    }
  }

  /**
   * @param {number} dt
   * @param {object} motion `{yaw, lean, y, glasses}`: how she moves (for the
   * spring) and how much of the "cool" reaction's sunglasses there is.
   */
  update(dt, motion) {
    this.t += dt;
    if (dt <= 0) return;
    // The change: the old one leaves (180 ms), the new one arrives (350 ms).
    if (this.wearing !== this.wanted) {
      const old = this.wearing === 'none' ? null : this.items[this.wearing];
      this.presence = old ? Math.max(0, this.presence - dt / 0.18) : 0;
      if (old) this._show(old, this.presence, false);
      if (this.presence <= 0) {
        this.wearing = this.wanted;
        this.presence = 0;
        this._entering = true;
      }
    } else if (this.wearing !== 'none' && this.presence < 1) {
      this.presence = Math.min(1, this.presence + dt / 0.35);
      if (this.presence >= 1 && this._entering) {
        this._entering = false;
        this.onArrive?.(this.items[this.wearing]);
      }
    }
    const item = this.wearing === 'none' ? null : this._item(this.wearing);
    if (item) this._show(item, this.presence, this.wearing === this.wanted);
    const extras = this._updateExtras(dt);
    if (!item && !extras.length) {
      this._prev = null;
      return;
    }

    // The soft parts lag behind when she turns her head, bends or jumps.
    const prev = this._prev ?? motion;
    // A finished twirl goes back from 2*PI to 0: that jump isn't movement.
    const turn = motion.yaw - prev.yaw;
    const yawSpeed = Math.abs(turn) > Math.PI ? 0 : turn / dt;
    const ySpeed = (motion.y - prev.y) / dt;
    this._prev = { yaw: motion.yaw, y: motion.y };
    const tx = clamp(-yawSpeed * 0.35 - motion.lean * 2, -1, 1);
    const ty = clamp(ySpeed * 0.5, -1, 1);
    this.vx += (60 * (tx - this.dx) - 9 * this.vx) * dt;
    this.vy += (60 * (ty - this.dy) - 9 * this.vy) * dt;
    this.dx += this.vx * dt;
    this.dy += this.vy * dt;
    for (const worn of item ? [item, ...extras] : extras) worn.swing?.(this.dx, this.dy, this.t);

    // The "cool" reaction's sunglasses take the place of the round ones.
    if (item?.glasses) item.glasses.visible = (motion.glasses ?? 0) < 0.05;
  }

  /** The decorations come and go on their own, like the outfit (350 ms in, 180 out); returns the visible ones. */
  _updateExtras(dt) {
    const shown = [];
    for (const [name, state] of Object.entries(this.extras)) {
      if (!state.wanted && state.presence <= 0) continue;
      if (!state.item) {
        state.item = EXTRA_BUILD[name](this.uniforms);
        this.pivot.add(state.item.head);
      }
      const before = state.presence;
      state.presence = state.wanted ? Math.min(1, before + dt / 0.35) : Math.max(0, before - dt / 0.18);
      if (state.wanted && before < 1 && state.presence >= 1) this.onArrive?.(state.item);
      this._show(state.item, state.presence, state.wanted);
      if (state.presence > 0) shown.push(state.item);
    }
    return shown;
  }
}
