// "평면도로 찾기"의 3D 집 모형. 방이나 물건을 누르면 그곳의 수리 방법이 열린다.
// ROOMS, THINGS, ITEMS, nav는 HTML 본문 스크립트에 있는 것을 그대로 쓴다.
import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls, RoundedBox } from "@react-three/drei";
import { mouse, outside, useWheelZoom } from "./zoom.js";
import { EffectComposer, N8AO, SMAA, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import gsap from "gsap";
import { canvasTexture } from "./shapes.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const W = 8.3, D = 7, H = 0.85, T = 0.1;
// 방: 왼쪽 x, 안쪽 z, 너비, 깊이, 이름표 높이
const AREA = {
  kitchen: [0, 0, 3, 3.6, 0.95], boiler: [3, 0, 2.3, 1.7, 1.25], room: [5.3, 0, 3, 3.6, 0.85], bath: [3, 1.7, 2.3, 1.9, 0.85],
  living: [0, 3.6, 5.3, 2.1, 0.8], entry: [5.3, 3.6, 3, 2.1, 0.8], balcony: [0, 5.7, 8.3, 1.3, 0.7],
};
// 물건 이름표 자리: 방, 방 한가운데에서 잰 x, 높이, z
const SPOT = {
  "t-sink": ["kitchen", -0.8, 0.95, -1.42], "t-gas": ["kitchen", 0.3, 0.75, -1.35], "t-boiler": ["boiler", -0.45, 1.2, -0.6], "t-toilet": ["bath", -0.95, 0.55, -0.35], "t-basin": ["bath", -0.15, 0.95, -0.7], "t-tub": ["bath", 0.8, 0.95, -0.6],
  "t-door": ["room", -0.9, 0.85, 1.8], "t-window": ["room", 0, 1.05, -1.8], "t-aircon": ["living", -2.45, 0.8, -0.6], "t-light": ["living", 1.05, 1.2, 0.8], "t-outlet": ["living", -0.05, 0.6, -0.98], "t-wall": ["living", 2.2, 0.75, -0.98],
  "t-breaker": ["entry", 1.05, 0.9, -0.97], "t-front": ["entry", 1.6, 0.85, 0.1],
};
const spot = id => { if (!SPOT[id]) { const [x, z] = center(id); return [x, AREA[id][4], z + (id === "living" ? -0.3 : 0.1)]; } const [r, x, y, z] = SPOT[id], c = center(r); return [c[0] + x, y, c[1] + z]; };
const center = k => { const [x, z, w, d] = AREA[k]; return [x + w / 2 - W / 2, z + d / 2 - D / 2]; };

const mat = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, ...o });
const C = {
  white: mat("#ffffff", { roughness: 0.45 }), wall: mat("#f7f8fb"), cut: mat("#3c4f7c"), wood: mat("#d9ad78"), dark: mat("#46536f"),
  blue: mat("#5f8ade"), pale: mat("#cfdcf4"), yellow: mat("#ffcf33"), red: mat("#d9654f"), green: mat("#5fae87"), steel: mat("#b9c4d6", { metalness: 0.5, roughness: 0.35 }),
  water: mat("#8ecbe6", { roughness: 0.15 }), pot: mat("#c98a63"), cream: mat("#f3e7d3"),
  glass: new THREE.MeshStandardMaterial({ color: "#a9d4f5", transparent: true, opacity: 0.42, roughness: 0.1, depthWrite: false }),
};

const tile = (base, line, nx, ny) => { const t = canvasTexture(128, 128, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); g.strokeStyle = line; g.lineWidth = 5; g.strokeRect(0, 0, w, h); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return t; };
const plank = (a, b, line, nx, ny) => { const t = canvasTexture(256, 128, (g, w, h) => { for (let r = 0; r < 4; r++) { g.fillStyle = r % 2 ? a : b; g.fillRect(0, r * 32, w, 32); g.fillStyle = line; g.fillRect(0, r * 32, w, 2); g.fillRect((r * 90 + 30) % w, r * 32, 2, 32); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return t; };
const FLOOR = {
  kitchen: () => tile("#f1f3f8", "#cfd6e4", 6, 7), boiler: () => tile("#dfe4ec", "#c3cbd9", 5, 4), bath: () => tile("#dcebfa", "#a9c6e6", 9, 7),
  room: () => plank("#ecd4ae", "#e5caa0", "#cfae80", 2, 3), living: () => plank("#ecd4ae", "#e5caa0", "#cfae80", 4, 2), entry: () => tile("#e3dccf", "#c9bfad", 5, 4), balcony: () => tile("#e6eaf1", "#bfc8d8", 14, 2),
};

// 누를 수 있는 물건. "물건별"일 때만 반응하고, 가리키면 노랗게 밝아진다.
const Pick = createContext({});
const lit = new Map(), glow = m => { if (!lit.has(m)) { const c = m.clone(); c.emissive = new THREE.Color("#ff9d00"); c.emissiveIntensity = 0.55; lit.set(m, c); } return lit.get(m); };
function Thing({ id, children }) {
  const { things, hot, setHot, go } = useContext(Pick), g = useRef(), on = hot === id, invalidate = useThree(s => s.invalidate);
  useEffect(() => {
    if (!on) return;
    const back = [];
    g.current.traverse(o => { if (o.isMesh) { back.push([o, o.material]); o.material = glow(o.material); } });
    invalidate();
    return () => { back.forEach(([o, m]) => { o.material = m; }); invalidate(); };
  }, [on]);
  return <group ref={g} onPointerOver={e => { if (!things) return; e.stopPropagation(); if (e.pointerType === "mouse") setHot(id); }} onPointerOut={() => { if (things) setHot(h => h === id ? null : h); }}
    onClick={e => { if (!things) return; e.stopPropagation(); if (e.delta < 7) go(id); }}>{children}</group>;
}

// 밑면 높이를 기준으로 놓는 상자, 원통
const B = ({ at, s, m, r = 0.03, ry = 0 }) => <RoundedBox args={s} radius={Math.min(r, Math.min(...s) / 2.1)} smoothness={2} position={[at[0], at[1] + s[1] / 2, at[2]]} rotation-y={ry} material={C[m]} castShadow receiveShadow />;
const Cy = ({ at, r, h, m, r2 = r, rot }) => <mesh position={[at[0], at[1] + h / 2, at[2]]} rotation={rot} material={C[m]} castShadow receiveShadow><cylinderGeometry args={[r, r2, h, 24]} /></mesh>;
const Plant = ({ at, k = 1 }) => <group position={at} scale={k}><Cy at={[0, 0, 0]} r={0.13} r2={0.1} h={0.2} m="pot" />{[[0, 0.36, 0, 0.17], [0.1, 0.27, 0.05, 0.12], [-0.1, 0.29, -0.03, 0.12]].map((p, i) => <mesh key={i} position={p.slice(0, 3)} material={C.green} castShadow><icosahedronGeometry args={[p[3], 1]} /></mesh>)}</group>;
const Tap = ({ at, ry = 0 }) => <group position={at} rotation-y={ry}><Cy at={[0, 0, 0]} r={0.02} h={0.2} m="steel" /><B at={[0, 0.18, 0.07]} s={[0.035, 0.035, 0.18]} m="steel" /></group>;

// 가구. 좌표는 방 한가운데가 0
const FURN = {
  kitchen: <>
    <B at={[-0.35, 0, -1.45]} s={[2.1, 0.5, 0.5]} m="blue" /><B at={[-0.35, 0.5, -1.45]} s={[2.14, 0.05, 0.54]} m="white" />
    <Thing id="t-sink"><B at={[-0.75, 0.52, -1.42]} s={[0.55, 0.045, 0.34]} m="steel" /><Tap at={[-0.75, 0.55, -1.64]} /></Thing>
    <Thing id="t-gas"><B at={[0.25, 0.55, -1.44]} s={[0.55, 0.025, 0.36]} m="dark" />{[0.12, 0.38].map(x => <Cy key={x} at={[x, 0.57, -1.44]} r={0.085} h={0.02} m="red" />)}</Thing>
    <B at={[1.12, 0, -1.4]} s={[0.55, 1.15, 0.6]} m="pale" /><B at={[1.12, 0.72, -1.085]} s={[0.55, 0.015, 0.02]} m="dark" /><B at={[0.93, 0.8, -1.07]} s={[0.03, 0.2, 0.03]} m="dark" />
    <Cy at={[-0.2, 0.4, 0.55]} r={0.5} h={0.05} m="wood" /><Cy at={[-0.2, 0, 0.55]} r={0.05} h={0.4} m="dark" />{[[-0.85, 0.55], [0.45, 0.55]].map(([x, z]) => <Cy key={x} at={[x, 0, z]} r={0.16} h={0.26} m="yellow" />)}
  </>,
  boiler: <>
    <Thing id="t-boiler"><B at={[-0.45, 0.35, -0.66]} s={[0.5, 0.72, 0.26]} m="white" /><B at={[-0.45, 0.78, -0.52]} s={[0.24, 0.1, 0.02]} m="dark" /><Cy at={[-0.45, 1.05, -0.66]} r={0.06} h={0.25} m="steel" />
    {[-0.6, -0.45, -0.3].map((x, i) => <Cy key={x} at={[x, 0, -0.66]} r={0.022} h={0.38} m={["blue", "yellow", "red"][i]} />)}</Thing>
    <B at={[0.55, 0, -0.42]} s={[0.62, 0.68, 0.58]} m="white" /><Cy at={[0.55, 0.22, -0.13]} r={0.2} h={0.04} m="dark" rot={[Math.PI / 2, 0, 0]} /><Cy at={[0.55, 0.22, -0.115]} r={0.15} h={0.04} m="water" rot={[Math.PI / 2, 0, 0]} />
  </>,
  bath: <>
    <Thing id="t-tub"><B at={[0.68, 0, -0.05]} s={[0.72, 0.38, 1.55]} m="white" r={0.08} /><B at={[0.68, 0.35, -0.05]} s={[0.54, 0.04, 1.32]} m="water" r={0.015} /><Tap at={[0.68, 0.37, -0.76]} /><Cy at={[0.9, 0.38, -0.82]} r={0.018} h={0.62} m="steel" /><B at={[0.9, 0.96, -0.74]} s={[0.17, 0.035, 0.2]} m="steel" /></Thing>
    <Thing id="t-toilet"><B at={[-0.75, 0.05, -0.72]} s={[0.42, 0.45, 0.2]} m="white" /><Cy at={[-0.75, 0, -0.42]} r={0.2} r2={0.14} h={0.26} m="white" /><Cy at={[-0.75, 0.26, -0.42]} r={0.21} h={0.04} m="pale" /></Thing>
    <Thing id="t-basin"><Cy at={[-0.1, 0, -0.62]} r={0.06} h={0.36} m="white" /><B at={[-0.1, 0.36, -0.62]} s={[0.46, 0.12, 0.34]} m="white" r={0.05} /><B at={[-0.1, 0.465, -0.58]} s={[0.32, 0.025, 0.2]} m="water" r={0.01} /><Tap at={[-0.1, 0.48, -0.74]} /></Thing>
  </>,
  room: <>
    <B at={[0.55, 0, -0.55]} s={[1.3, 0.22, 1.95]} m="wood" /><B at={[0.55, 0.2, -0.52]} s={[1.22, 0.18, 1.85]} m="white" r={0.07} /><B at={[0.55, 0.26, -0.18]} s={[1.28, 0.17, 1.2]} m="blue" r={0.07} /><B at={[0.55, 0, -1.55]} s={[1.36, 0.62, 0.1]} m="wood" />
    {[0.24, 0.86].map(x => <B key={x} at={[x, 0.36, -1.18]} s={[0.46, 0.13, 0.3]} m="cream" r={0.06} />)}
    <B at={[-1.12, 0, -0.6]} s={[0.5, 1.05, 1.5]} m="cream" /><B at={[-0.86, 0.06, -0.6]} s={[0.02, 0.92, 0.015]} m="dark" />{[-0.68, -0.52].map(z => <B key={z} at={[-0.85, 0.45, z]} s={[0.03, 0.16, 0.03]} m="dark" />)}
    <B at={[0.6, 0, 1.45]} s={[1.1, 0.42, 0.42]} m="wood" /><B at={[0.6, 0.42, 1.4]} s={[0.4, 0.26, 0.03]} m="dark" />
  </>,
  living: <>
    <B at={[-0.3, 0, 0.1]} s={[2.1, 0.02, 1.25]} m="pale" r={0.01} />
    <B at={[-0.3, 0, 0.68]} s={[1.75, 0.27, 0.55]} m="yellow" r={0.08} /><B at={[-0.3, 0.1, 0.92]} s={[1.75, 0.46, 0.16]} m="yellow" r={0.07} />{[-1.2, 0.6].map(x => <B key={x} at={[x, 0, 0.68]} s={[0.17, 0.4, 0.58]} m="yellow" r={0.07} />)}
    <B at={[-0.3, 0.14, 0.02]} s={[0.8, 0.06, 0.42]} m="wood" /><B at={[-0.3, 0, 0.02]} s={[0.6, 0.14, 0.26]} m="dark" />
    <B at={[0.95, 0, -0.85]} s={[1.5, 0.22, 0.28]} m="wood" /><B at={[0.95, 0.25, -0.86]} s={[1.15, 0.58, 0.05]} m="dark" />
    <Thing id="t-aircon"><B at={[-2.45, 0.42, -0.65]} s={[0.16, 0.22, 0.6]} m="white" /><B at={[-2.365, 0.45, -0.65]} s={[0.015, 0.03, 0.5]} m="dark" /></Thing>
    <Thing id="t-light"><Cy at={[1.05, 0, 0.8]} r={0.14} h={0.03} m="dark" /><Cy at={[1.05, 0.03, 0.8]} r={0.018} h={0.82} m="dark" /><Cy at={[1.05, 0.8, 0.8]} r={0.12} r2={0.2} h={0.22} m="cream" /></Thing>
    <Thing id="t-outlet"><B at={[-0.05, 0.22, -0.985]} s={[0.24, 0.22, 0.03]} m="pale" />{[-0.1, 0].map(x => <B key={x} at={[x, 0.31, -0.965]} s={[0.035, 0.035, 0.02]} m="dark" />)}</Thing>
    <Thing id="t-wall"><B at={[2.2, 0.03, -0.985]} s={[0.6, 0.76, 0.02]} m="cream" r={0.005} />{[-0.18, 0, 0.18].map(x => <B key={x} at={[2.2 + x, 0.03, -0.972]} s={[0.05, 0.76, 0.01]} m="blue" r={0.004} />)}<mesh position={[2.42, 0.66, -0.9]} rotation={[0.75, 0.2, -0.75]} material={C.white} castShadow><boxGeometry args={[0.3, 0.17, 0.012]} /></mesh></Thing>
    <Plant at={[-2.3, 0, 0.72]} k={1.25} /><Plant at={[2.3, 0, 0.75]} />
  </>,
  entry: <>
    <B at={[-0.1, 0, -0.78]} s={[1.5, 0.62, 0.36]} m="cream" />{[-0.48, -0.1, 0.28].map(x => <B key={x} at={[x, 0.06, -0.595]} s={[0.012, 0.5, 0.012]} m="dark" />)}<Plant at={[0.4, 0.62, -0.78]} k={0.7} />
    <B at={[0.85, 0, 0.05]} s={[0.75, 0.025, 0.9]} m="blue" r={0.01} />{[-0.1, 0.12].map(z => <B key={z} at={[0.1, 0, z]} s={[0.32, 0.09, 0.13]} m="red" r={0.04} />)}
    <B at={[-0.7, 0, 0.7]} s={[0.12, 0.42, 0.12]} m="dark" />
    <Thing id="t-breaker"><B at={[1.05, 0.36, -0.97]} s={[0.42, 0.34, 0.07]} m="pale" />{[-0.12, 0, 0.12].map((x, i) => <B key={x} at={[1.05 + x, 0.46, -0.93]} s={[0.07, 0.14, 0.03]} m={i ? "dark" : "red"} r={0.01} />)}</Thing>
  </>,
  balcony: <>
    {[[-3.7, 1], [-3.25, 0.8], [3.75, 1.1]].map(([x, k]) => <Plant key={x} at={[x, 0, 0.15]} k={k} />)}
    {[-0.9, 0.9].map(x => <group key={x}><B at={[x, 0, 0.05]} s={[0.04, 0.5, 0.5]} m="steel" /></group>)}{[-0.15, 0.05, 0.25].map(z => <B key={z} at={[0, 0.48, z]} s={[1.85, 0.025, 0.025]} m="steel" />)}
    <B at={[-0.4, 0.2, 0.05]} s={[0.45, 0.3, 0.03]} m="red" /><B at={[0.25, 0.14, 0.25]} s={[0.5, 0.36, 0.03]} m="white" />
    <B at={[2.4, 0, 0.1]} s={[0.75, 0.5, 0.4]} m="white" /><Cy at={[2.3, 0.1, 0.3]} r={0.16} h={0.03} m="dark" rot={[Math.PI / 2, 0, 0]} />
    <Cy at={[1.6, 0.005, 0.35]} r={0.09} h={0.02} m="dark" />
  </>,
};

// 벽: 방향, 고정 좌표, 시작, 끝, 뚫린 곳 [시작, 끝, 종류]
const WALLS = [
  ["x", 0, 0, 8.3, [[0.9, 2.1, "win"], [6.1, 7.5, "win"]]], ["z", 0, 0, 7, [[4.1, 5.2, "win"]]], ["z", 8.3, 0, 7, [[4.2, 5.1, "main"]]],
  ["z", 3, 0, 3.6, [[0.75, 1.4, "door"]]], ["x", 1.7, 3, 5.3, []], ["z", 5.3, 0, 5.7, [[4.2, 5.2, "open"]]],
  ["x", 3.6, 0, 8.3, [[0.8, 2.4, "open"], [3.75, 4.4, "door"], [5.6, 6.25, "door"]]], ["x", 5.7, 0, 8.3, [[0.8, 4.5, "slide"]]],
];
function Walls() {
  const out = [];
  let to = out, n = 0; // to: 지금 조각을 넣는 곳
  const thing = (id, f) => { to = []; f(); const part = to; to = out; out.push(<Thing key={n++} id={id}>{part}</Thing>); };
  const put = (dir, at, a, b, y, h, m, t = T) => {
    const mid = (a + b) / 2, len = b - a, p = dir === "x" ? [mid - W / 2, y + h / 2, at - D / 2] : [at - W / 2, y + h / 2, mid - D / 2];
    to.push(<mesh key={n++} position={p} material={C[m]} castShadow={m !== "glass"} receiveShadow><boxGeometry args={dir === "x" ? [len, h, t] : [t, h, len]} /></mesh>);
  };
  const solid = (dir, at, a, b) => { put(dir, at, a, b, 0, H, "wall"); put(dir, at, a, b, H, 0.03, "cut", T + 0.02); };
  for (const [dir, at, a, b, gaps] of WALLS) {
    let from = a - T / 2;
    for (const [g0, g1, kind] of gaps) {
      solid(dir, at, from, g0); from = g1;
      if (kind === "win") put(dir, at, g0, g1, 0, 0.32, "wall");
      if (kind === "win") thing("t-window", () => { put(dir, at, g0, g1, 0.32, 0.5, "glass", 0.03); put(dir, at, g0, g1, 0.82, 0.05, "blue"); put(dir, at, (g0 + g1) / 2 - 0.02, (g0 + g1) / 2 + 0.02, 0.32, 0.5, "blue", 0.05); });
      if (kind === "slide") thing("t-window", () => { put(dir, at, g0, g1, 0, 0.75, "glass", 0.03); for (let i = 0; i <= 3; i++) { const x = g0 + (g1 - g0) * i / 3; put(dir, at, x - 0.025, x + 0.025, 0, 0.78, "blue", 0.06); } put(dir, at, g0, g1, 0.78, 0.04, "blue", 0.06); });
      if (kind === "door" || kind === "main") {
        const len = g1 - g0, m = kind === "main" ? "blue" : "wood", turn = kind === "main" ? 0.55 : -1.05;
        const hinge = dir === "x" ? [g0 - W / 2, 0, at - D / 2] : [at - W / 2, 0, g0 - D / 2];
        out.push(<Thing key={n++} id={kind === "main" ? "t-front" : "t-door"}><group position={hinge} rotation-y={(dir === "x" ? 0 : -Math.PI / 2) + turn}><B at={[len / 2, 0, 0]} s={[len, 0.78, 0.05]} m={m} r={0.01} /><B at={[len - 0.1, 0.38, 0]} s={[0.05, 0.05, 0.14]} m="steel" /></group></Thing>);
      }
    }
    solid(dir, at, from, b + T / 2);
  }
  put("x", 7, -T / 2, 8.3 + T / 2, 0, 0.2, "wall"); put("x", 7, 0, 8.3, 0.2, 0.4, "glass", 0.03); put("x", 7, -T / 2, 8.3 + T / 2, 0.6, 0.04, "blue", 0.08);
  return <>{out}</>;
}

function Room({ id, hot, setHot, go }) {
  const { things } = useContext(Pick);
  const [x, z] = center(id), [, , w, d] = AREA[id], g = useRef(), invalidate = useThree(s => s.invalidate), on = hot === id;
  const floor = useMemo(() => new THREE.MeshStandardMaterial({ map: FLOOR[id](), roughness: 0.75 }), []);
  useEffect(() => {
    const o = { duration: calm ? 0 : 0.3, ease: "power2.out", overwrite: "auto", onUpdate: () => invalidate(), onComplete: () => invalidate() }, c = new THREE.Color(on ? "#8fb6ff" : "#ffffff");
    gsap.to(g.current.position, { ...o, y: on ? 0.14 : 0 });
    gsap.to(floor.color, { ...o, r: c.r, g: c.g, b: c.b });
  }, [on]);
  return <group ref={g} position={[x, 0, z]} onPointerOver={e => { e.stopPropagation(); if (!things && e.pointerType === "mouse") setHot(id); }} onPointerOut={() => setHot(h => h === id ? null : h)}
    onClick={e => { if (things) return; e.stopPropagation(); if (e.delta < 7) go(id); }}>
    <mesh position={[0, -0.06, 0]} material={floor} receiveShadow><boxGeometry args={[w - 0.04, 0.12, d - 0.04]} /></mesh>
    {FURN[id]}
  </group>;
}

const HOME = new THREE.Vector3(0.28, 1.12, 0.92).normalize(), HOME_NARROW = new THREE.Vector3(0.1, 1.5, 0.92).normalize(); // 좁은 화면은 더 위에서 봐서 이름표가 겹치지 않게
function View({ api }) {
  const { camera, size, invalidate } = useThree(), ctl = useRef(), unzoom = useWheelZoom();
  const home = () => {
    const aspect = size.width / size.height, narrow = aspect < 1.2, dist = 16.6 * Math.max(1, 1.36 / aspect);
    ctl.current.enabled = true; unzoom(true);
    ctl.current.target.set(0, 0, narrow ? 0.1 : 0.35);
    camera.position.copy(narrow ? HOME_NARROW : HOME).multiplyScalar(dist).add(ctl.current.target);
    ctl.current.update(); invalidate();
  };
  useEffect(() => { if (size.width) home(); }, [size.width, size.height]);
  api.home = home;
  api.fly = (id, done) => { // 누른 방이나 물건으로 다가간 뒤 수리 방법을 연다
    if (calm) return done();
    const [x, , z] = spot(id), near = SPOT[id] ? 0.66 : 0.52, to = new THREE.Vector3(x, 0.2, z), from = camera.position.clone().sub(ctl.current.target), t0 = ctl.current.target.clone(), s = { t: 0 };
    ctl.current.enabled = false;
    gsap.to(s, { t: 1, duration: 0.65, ease: "power2.inOut", onUpdate() {
      ctl.current.target.lerpVectors(t0, to, s.t);
      camera.position.copy(from).multiplyScalar(1 - near * s.t).add(ctl.current.target);
      camera.lookAt(ctl.current.target); invalidate();
    }, onComplete: done });
  };
  useEffect(() => { ctl.current.domElement.style.touchAction = "pan-y"; }, []); // 세로로 밀면 화면이 스크롤되게 둠
  return <OrbitControls ref={ctl} makeDefault enableZoom={false} enablePan={false} enableDamping={!calm} minAzimuthAngle={-0.45} maxAzimuthAngle={0.95} minPolarAngle={0.35} maxPolarAngle={1.02} rotateSpeed={0.6} />;
}

// 이름표 버튼을 방이나 물건 위로 옮김. 물건 이름표가 겹치면 위아래로 조금씩 벌림
function TagMover({ tags, things }) {
  const invalidate = useThree(s => s.invalidate);
  useEffect(() => invalidate(), [things]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const L = [];
    for (const id in tags) if (tags[id]) {
      const el = tags[id], w = el.offsetWidth, h = el.offsetHeight + 3; v.set(...spot(id)).project(camera);
      el.style.visibility = outside(camera, v) ? "hidden" : ""; if (el.style.visibility) continue;
      L.push({ el, w, h, x: THREE.MathUtils.clamp((v.x + 1) / 2 * size.width, w / 2 + 4, size.width - w / 2 - 4), y: (1 - v.y) / 2 * size.height - (things ? 12 : 0) });
    }
    if (things) for (let k = 0; k < 24; k++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], o = (a.h + b.h) / 2 - Math.abs(a.y - b.y);
      if (o > 0 && Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 3) { const d = (a.y <= b.y ? 1 : -1) * o / 2; a.y -= d; b.y += d; }
    }
    for (const t of L) t.el.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,-50%)`;
  });
  return null;
}

function House({ api, box, onReady, onLost }) {
  const [things, setThings] = useState(false), [hot, setHot] = useState(null), busy = useRef(false), tags = useRef({}).current;
  const go = id => {
    if (busy.current) return;
    busy.current = true; setHot(id);
    api.fly(id, () => { nav("fix", id); busy.current = false; setHot(null); });
  };
  const turn = t => { if (busy.current) return; setHot(null); setThings(t); box.classList.toggle("things", t); };
  return <>
    <Canvas shadows="percentage" dpr={[1, 1.75]} frameloop="demand" camera={{ fov: 30, near: 0.5, far: 90, position: [4, 13, 11] }} gl={{ antialias: false }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", onLost)}><Model api={api} onReady={onReady} things={things} hot={hot} setHot={setHot} go={go} /><TagMover tags={tags} things={things} /></Canvas>
    <div className="by house-by" role="group" aria-label="찾는 기준">{[[false, "방별"], [true, "물건별"]].map(([t, name]) => <button key={name} type="button" aria-pressed={things === t} onClick={() => turn(t)}>{name}</button>)}</div>
    {(things ? Object.entries(THINGS).map(([id, t]) => [id, t[0], t[1].length]) : Object.entries(ROOMS).map(([id, name]) => [id, name, ITEMS.filter(i => i.rooms.includes(id)).length])).map(([id, name, count]) => <button key={id} ref={b => { if (b) tags[id] = b; else delete tags[id]; }} type="button" className={"room-tag" + (hot === id ? " on" : "")} onClick={() => go(id)}
      onPointerEnter={() => setHot(id)} onPointerLeave={() => setHot(null)} onFocus={() => setHot(id)} onBlur={() => setHot(null)}><b>{name}</b> {!things && <span>{count}<i>가지</i></span>}</button>)}
  </>;
}

function Model({ api, onReady, things, hot, setHot, go }) {
  const invalidate = useThree(s => s.invalidate), gl = useThree(s => s.gl);
  useEffect(() => { gl.domElement.style.cursor = hot ? "pointer" : "grab"; }, [hot]);
  useEffect(() => { invalidate(); const t = setTimeout(() => { invalidate(); onReady(); }, 60); return () => clearTimeout(t); }, []);
  return <Pick.Provider value={{ things, hot, setHot, go }}>
    <color attach="background" args={["#e4edfb"]} />
    <hemisphereLight args={["#ffffff", "#d5deee", 1.1]} />
    <directionalLight position={[-5, 9, 4]} intensity={2.3} color="#fff4e0" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.02} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={7} shadow-camera-bottom={-7} />
    <mesh position={[0, -0.2, 0]} material={C.pale} receiveShadow><boxGeometry args={[W + 0.5, 0.16, D + 0.5]} /></mesh>
    <mesh position={[0, -0.29, 0]} rotation-x={-Math.PI / 2} receiveShadow><planeGeometry args={[60, 60]} /><meshStandardMaterial color="#e4edfb" roughness={1} /></mesh>
    <Walls />
    {Object.keys(ROOMS).map(id => <Room key={id} id={id} hot={hot} setHot={setHot} go={go} />)}
    <Environment resolution={64} frames={1} environmentIntensity={0.5}><Lightformer intensity={2} position={[0, 6, 2]} scale={[12, 8, 1]} rotation-x={Math.PI / 2} /></Environment>
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={0.6} intensity={2.2} distanceFalloff={0.8} quality="medium" halfRes color="#33456f" />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} /><SMAA />
    </EffectComposer>
    <View api={api} />
  </Pick.Provider>;
}

export function startHouse(Guard, canUse3D) {
  const page = document.querySelector("#p-plan"), flat = document.querySelector("#floor");
  if (!page || !flat || typeof THINGS === "undefined") return;
  const api = {};
  let box = null;
  const fail = () => { page.classList.remove("on3d"); box?.remove(); page.querySelector(".house-tip")?.remove(); }; // 원래 평면도로 되돌림
  const open = () => {
    if (page.hidden) return;
    if (box) { requestAnimationFrame(() => api.home?.()); return; }
    if (!canUse3D()) { box = document.createElement("div"); return; }
    box = document.createElement("div");
    box.className = "house"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "3D 집 모형에서 방이나 물건 선택");
    flat.before(box);
    const tip = document.createElement("p");
    tip.className = "house-tip"; tip.textContent = "물건별을 누르면 변기나 싱크대처럼 고장 난 물건을 바로 고를 수 있습니다. 옆으로 끌면 집이 돌아갑니다." + (mouse ? " 휠을 굴리면 확대·축소됩니다." : "");
    createRoot(box).render(<Guard onFail={fail}><House api={api} box={box} onLost={fail} onReady={() => { page.classList.add("on3d"); box.after(tip); }} /></Guard>);
  };
  new MutationObserver(open).observe(page, { attributes: true, attributeFilter: ["hidden"] });
  open();
}
