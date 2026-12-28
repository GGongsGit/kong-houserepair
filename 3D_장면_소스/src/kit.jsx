// 3D 수리 순서에서 함께 쓰는 재료, 기본 도형, 공구
// 공구는 모두 끝(닿는 곳)이 원점이고 손잡이가 위(+y)로 뻗는다.
import React, { createContext, useContext, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { canvasTexture } from "./shapes.js";

export const PI = Math.PI, mix = THREE.MathUtils.lerp, cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const v3 = (a, b, t) => a.map((x, i) => mix(x, b[i], t));
const mat = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const clear = (color, opacity, o) => mat(color, { transparent: true, opacity, roughness: 0.12, depthWrite: false, ...o });
export const C = {
  white: mat("#f7f9fc", { roughness: 0.35 }), cream: mat("#f1e6d2", { roughness: 0.8 }), plaster: mat("#e9edf4", { roughness: 0.9 }), wall: mat("#dfe7f3", { roughness: 0.9 }), pale: mat("#c9d8f0"), grey: mat("#aab4c6"), wood: mat("#d3a46c", { roughness: 0.7 }), wood2: mat("#b98550", { roughness: 0.7 }), wood3: mat("#ecd2a8", { roughness: 0.75 }),
  dark: mat("#39435a"), black: mat("#171c29", { roughness: 0.8 }), steel: mat("#c6cfdc", { metalness: 0.12, roughness: 0.36 }), chrome: mat("#e0e7f1", { metalness: 0.22, roughness: 0.18 }), brass: mat("#e0b050", { metalness: 0.35, roughness: 0.35 }), copper: mat("#d08a5b", { metalness: 0.5, roughness: 0.4 }),
  blue: mat("#2f6fd6"), sky: mat("#8fb9f2"), red: mat("#d9533f"), yellow: mat("#ffc928", { roughness: 0.4 }), green: mat("#4fa67a"), teal: mat("#3f9296"), orange: mat("#f08a3c"), skin: mat("#f3c9a5", { roughness: 0.7 }), foam: mat("#f4dd8e", { roughness: 1 }), mold: mat("#3d4a3c", { roughness: 1 }), rust: mat("#a9b8a0", { roughness: 1 }),
  water: clear("#5fb3ea", 0.62), ice: clear("#c5ecff", 0.72, { flatShading: true }), glass: clear("#a9d4f5", 0.36), film: clear("#dcecff", 0.42), haze: clear("#8d97a8", 0.55, { roughness: 1 }), net: null, // 방충망은 아래에서 만듦
  glow: new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.35, 0.95), toneMapped: false }), led: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 1.5, 0.6), toneMapped: false }), beam: new THREE.MeshBasicMaterial({ color: "#ffe9a0", transparent: true, opacity: 0.35, depthWrite: false }),
};
{ const t = canvasTexture(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = "#3b4660"; g.lineWidth = 7; g.strokeRect(0, 0, w, h); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(26, 32); C.net = new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.8 }); }
const tex = (w, h, draw, nx, ny, o) => { const t = canvasTexture(w, h, draw); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(nx, ny); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.55, ...o }); };
const FACE = {
  tile: () => tex(128, 128, (g, w, h) => { g.fillStyle = "#eef3fb"; g.fillRect(0, 0, w, h); g.strokeStyle = "#cbd7ea"; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, 16, 10),
  floor: () => tex(128, 128, (g, w, h) => { g.fillStyle = "#dfe6f0"; g.fillRect(0, 0, w, h); g.strokeStyle = "#bccadf"; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }, 18, 8),
  wood: () => tex(256, 128, (g, w, h) => { for (let r = 0; r < 4; r++) { g.fillStyle = r % 2 ? "#ecd4ae" : "#e5caa0"; g.fillRect(0, r * 32, w, 32); g.fillStyle = "#cfae80"; g.fillRect(0, r * 32, w, 2); g.fillRect((r * 90 + 30) % w, r * 32, 2, 32); } }, 6, 5, { roughness: 0.7 }),
  paper: () => tex(128, 128, (g, w, h) => { g.fillStyle = "#f2ead9"; g.fillRect(0, 0, w, h); g.fillStyle = "#e4d7bd"; g.fillRect(0, 0, 14, h); g.fillRect(64, 0, 14, h); }, 20, 1, { roughness: 0.9 }),
  plain: () => mat("#e3eaf5", { roughness: 0.9 }), ceil: () => mat("#f3f5fa", { roughness: 0.9 }), stone: () => mat("#cfd3da", { roughness: 0.95 }),
};
// 뒤쪽 벽(z)과 바닥(y)
export function Room({ wall = "plain", floor = "floor", y = 0, z = 0 }) {
  const a = useMemo(() => wall && FACE[wall](), []), b = useMemo(() => floor && FACE[floor](), []);
  return <>{wall && <mesh position={[0, y + 6, z]} material={a} receiveShadow><planeGeometry args={[26, 16]} /></mesh>}{floor && <mesh position={[0, y, z + 6]} rotation-x={-PI / 2} material={b} receiveShadow><planeGeometry args={[26, 16]} /></mesh>}</>;
}

const signs = new Map();
// 글자나 숫자가 적힌 판
export function Sign({ at, ro, w, h, text, bg = "#ffffff", fg = "#1c2a4a", px = 0.6 }) {
  const m = useMemo(() => { const k = [w, h, text, bg, fg, px].join("|"); if (!signs.has(k)) signs.set(k, new THREE.MeshStandardMaterial({ roughness: 0.6, map: canvasTexture(256, Math.round(256 * h / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = fg; g.font = `700 ${H * px}px "Malgun Gothic", sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, W / 2, H / 2, W * 0.94); }) })); return signs.get(k); }, []);
  return <mesh position={at} rotation={ro} material={m}><planeGeometry args={[w, h]} /></mesh>;
}
// 안쪽 폭 1짜리를 a에서 b까지 늘림. f(z)가 [시작, 끝]을 돌려줌
export const Span = ({ f, at = [0, 0, 0], children }) => <G at={at}><M f={z => { const [a, b] = f(z); return { p: [(a + b) / 2, 0, 0], s: [Math.max(0.001, b - a), 1, 1], v: b - a > 0.005 ? 1 : 0 }; }}>{children}</M></G>;
export const Clock = ({ k, at, r = 0.42 }) => <V k={k} at={at}><K r={r} h={0.08} m="dark" ax="z" /><K at={[0, 0, 0.03]} r={r * 0.87} h={0.05} m="white" ax="z" /><M f={z => ({ p: [0, 0, 0.07], r: [0, 0, -(z.hour || 0) * PI * 4] })}><B at={[0, r * 0.3, 0]} s={[0.04, r * 0.66, 0.02]} m="red" /></M><B at={[r * 0.18, 0, 0.065]} s={[r * 0.4, 0.05, 0.02]} m="dark" /></V>;

export const ZC = createContext({});
// 움직이는 묶음. f(z)가 위치 p, 회전 r, 크기 s, 보임 v(0~1)를 돌려줌
export function M({ f, children }) {
  const z = useContext(ZC), g = useRef();
  useFrame(({ clock }) => {
    const { p, r, s = 1, v } = f(z, clock.elapsedTime), o = g.current;
    if (p) o.position.set(...p); if (r) o.rotation.set(...r);
    const k = v === undefined ? 1 : mix(0.55, 1, cl(v)); o.visible = v === undefined || v > 0.02;
    typeof s === "number" ? o.scale.setScalar(Math.max(0.001, s * k)) : o.scale.set(...s.map(x => Math.max(0.001, x * k)));
  });
  return <group ref={g}>{children}</group>;
}
export const V = ({ k, at, ro, children }) => <G at={at} ro={ro}><M f={z => ({ v: z[k] })}>{children}</M></G>; // 변수 k만큼 나타남
export const G = ({ at = [0, 0, 0], ro = [0, 0, 0], k = 1, children }) => <group position={at} rotation={ro} scale={k}>{children}</group>;
const sh = m => { const t = C[m].transparent; return { material: C[m], castShadow: !t, receiveShadow: true }; };
export const B = ({ at = [0, 0, 0], s, m, r = 0.03, ro }) => Math.min(...s) < 0.05 || !r ? <mesh position={at} rotation={ro} {...sh(m)}><boxGeometry args={s} /></mesh> : <RoundedBox args={s} radius={Math.min(r, Math.min(...s) / 2.1)} smoothness={2} position={at} rotation={ro} {...sh(m)} />;
const AX = { x: [0, 0, PI / 2], y: [0, 0, 0], z: [PI / 2, 0, 0] };
export const K = ({ at = [0, 0, 0], r, r2 = r, h, m, ax = "y", n = 28, open = false }) => <mesh position={at} rotation={AX[ax]} {...sh(m)}><cylinderGeometry args={[r, r2, h, n, 1, open]} /></mesh>;
export const O = ({ at = [0, 0, 0], r = 1, m, s = [1, 1, 1] }) => <mesh position={at} scale={s} {...sh(m)}><sphereGeometry args={[r, 24, 16]} /></mesh>;
const TX = { z: [0, 0, 0], y: [PI / 2, 0, 0], x: [0, PI / 2, 0] };
export const T = ({ at = [0, 0, 0], r, t, m, ax = "z", arc = PI * 2 }) => <mesh position={at} rotation={TX[ax]} {...sh(m)}><torusGeometry args={[r, t, 10, 36, arc]} /></mesh>;
export const L = ({ at = [0, 0, 0], pts, m, s = [1, 1, 1] }) => { const g = useMemo(() => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 40), []); const q = useMemo(() => { const c = C[m].clone(); c.side = THREE.DoubleSide; return c; }, []); return <mesh position={at} scale={s} geometry={g} material={q} castShadow receiveShadow />; };
export const W = ({ pts, r = 0.04, m, n = 48 }) => { const g = useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, "catmullrom", 0.35), n, r, 10), []); return <mesh geometry={g} {...sh(m)} />; };
const X = new THREE.Vector3(1, 0, 0), aim = (a, b) => { const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), len = d.length(); return [len, new THREE.Quaternion().setFromUnitVectors(X, d.normalize())]; };
// 치수선: 변수 k만큼 길어짐
export function Dim({ a, b, k, m = "red" }) { const [len, q] = useMemo(() => aim(a, b), []); return <group position={a} quaternion={q}><M f={z => ({ s: [cl(z[k]), 1, 1], v: z[k] > 0.02 ? 1 : 0 })}><B at={[len / 2, 0, 0]} s={[len, 0.035, 0.035]} m={m} />{[0, len].map(x => <B key={x} at={[x, 0, 0]} s={[0.035, 0.2, 0.2]} m={m} />)}</M></group>; }
export function Arrow({ a, b, k, m = "red" }) { const [len, q] = useMemo(() => aim(a, b), []); return <group position={a} quaternion={q}><M f={z => ({ v: k ? z[k] : 1 })}><B at={[(len - 0.2) / 2, 0, 0]} s={[len - 0.2, 0.06, 0.06]} m={m} /><group position={[len - 0.12, 0, 0]} rotation-z={-PI / 2}><K r={0.001} r2={0.13} h={0.26} m={m} /></group></M></group>; }
// 위에서 아래로 떨어지는 물줄기
export const Fall = ({ at, h, r = 0.05, k, m = "water" }) => <M f={(z, t) => ({ p: [at[0], at[1] - h * cl(z[k]) / 2, at[2]], s: [1 + Math.sin(t * 23) * 0.06, cl(z[k]), 1 + Math.sin(t * 19) * 0.06], v: z[k] > 0.02 ? 1 : 0 })}><K r={r} h={h} m={m} /></M>;
export const Ban = ({ at, r = 0.45 }) => <G at={at}><T r={r} t={0.06} m="red" /><B s={[r * 1.9, 0.11, 0.08]} m="red" ro={[0, 0, -PI / 4]} /></G>;

export const Driver = ({ m = "blue" }) => <><K at={[0, 0.35, 0]} r={0.035} h={0.7} m="steel" /><K at={[0, 0.98, 0]} r={0.12} r2={0.09} h={0.56} m={m} n={8} /></>;
export const Spanner = () => <><K r={0.26} h={0.1} m="steel" ax="z" /><K r={0.14} h={0.12} m="dark" ax="z" n={6} /><B at={[0, 0.85, 0]} s={[0.17, 1.25, 0.08]} m="steel" /></>;
export const Tooth = ({ m = "blue" }) => <><B at={[0, 0.09, 0]} s={[0.38, 0.18, 0.13]} m="white" r={0.02} /><B at={[0.55, 0.22, 0]} s={[1.5, 0.09, 0.12]} m={m} /></>;
export const Knife = () => <><B at={[0, 0.22, 0]} s={[0.1, 0.46, 0.02]} m="steel" /><B at={[0, 0.85, 0]} s={[0.17, 0.85, 0.1]} m="yellow" /></>;
export const Cloth = ({ m = "sky" }) => <><O s={[0.36, 0.13, 0.28]} m={m} /><O at={[0.13, 0.07, 0.05]} s={[0.2, 0.11, 0.18]} m={m} /><O at={[-0.15, 0.06, -0.04]} s={[0.18, 0.1, 0.17]} m={m} /></>;
export const Gun = () => <><K at={[0, 0.2, 0]} r={0.085} r2={0.02} h={0.4} m="white" /><K at={[0, 0.88, 0]} r={0.15} h={0.95} m="sky" /><K at={[0, 1.55, 0]} r={0.025} h={0.5} m="steel" /><B at={[0.02, 1.38, 0]} s={[0.34, 0.1, 0.34]} m="red" /><B at={[0.32, 1.25, 0]} s={[0.5, 0.13, 0.13]} m="red" ro={[0, 0, -0.4]} /></>;
export const Spat = ({ m = "yellow", w = 0.5 }) => <><B at={[0, 0.2, 0]} s={[w, 0.4, 0.025]} m="steel" /><K at={[0, 0.72, 0]} r={0.075} r2={0.095} h={0.66} m={m} /></>;
export const Plunger = () => <><L pts={[[0.44, 0], [0.42, 0.16], [0.26, 0.32], [0.08, 0.36], [0, 0.37]]} m="red" /><K at={[0, 1.25, 0]} r={0.05} h={1.8} m="wood" /></>;
export const Bucket = ({ m = "blue" }) => <><L pts={[[0, 0], [0.36, 0], [0.47, 0.66], [0.43, 0.66], [0.33, 0.05], [0, 0.05]]} m={m} /><T at={[0, 0.64, 0]} r={0.46} t={0.02} m="steel" arc={PI} /></>;
export const Drill = () => <><K at={[0, 0.2, 0]} r={0.025} h={0.4} m="steel" /><K at={[0, 0.48, 0]} r={0.12} r2={0.07} h={0.2} m="dark" /><K at={[0, 0.92, 0]} r={0.19} h={0.72} m="teal" /><B at={[0.42, 1.05, 0]} s={[0.72, 0.24, 0.2]} m="teal" /><B at={[0.82, 1.03, 0]} s={[0.2, 0.42, 0.3]} m="dark" /></>;
export const Saw = () => <><B at={[0, 0.16, 0]} s={[1.6, 0.3, 0.025]} m="steel" /><B at={[1.0, 0.24, 0]} s={[0.45, 0.42, 0.1]} m="orange" /></>;
export const Phone = () => <><B s={[0.62, 1.06, 0.07]} m="black" r={0.06} /><B at={[0, 0, -0.045]} s={[0.54, 0.94, 0.01]} m="sky" r={0} /><B at={[0, 0, 0.04]} s={[0.54, 0.94, 0.01]} m="sky" r={0} /><O at={[0, 0, 0.05]} s={[0.13, 0.13, 0.02]} m="white" /></>;
export const Hand = () => <>{[-0.15, -0.05, 0.05, 0.15].map((x, i) => <mesh key={x} position={[x, 0.24 - (i % 3 ? 0 : 0.04), 0]} material={C.skin} castShadow><capsuleGeometry args={[0.05, 0.36, 4, 10]} /></mesh>)}<B at={[0, 0.62, 0]} s={[0.42, 0.44, 0.15]} m="skin" r={0.07} /><mesh position={[0.27, 0.5, 0.03]} rotation-z={-0.5} material={C.skin} castShadow><capsuleGeometry args={[0.055, 0.24, 4, 10]} /></mesh><K at={[0, 1.12, 0]} r={0.2} r2={0.17} h={0.62} m="teal" /></>;
export const Tester = () => <><K at={[0, 0.13, 0]} r={0.05} r2={0.012} h={0.26} m="steel" /><K at={[0, 0.68, 0]} r={0.09} h={0.86} m="yellow" /><K at={[0, 0.5, 0]} r={0.094} h={0.1} m="dark" /></>;
export const Level = ({ w = 1.4 }) => <><B s={[w, 0.18, 0.1]} m="yellow" /><B at={[0, 0.02, 0.03]} s={[0.36, 0.1, 0.07]} m="green" /><O at={[0, 0.03, 0.06]} s={[0.06, 0.035, 0.02]} m="white" /></>;
export const Roller = ({ m = "yellow", w = 0.5 }) => <><K r={0.13} h={w} m={m} ax="x" /><W pts={[[w / 2, 0, 0], [w / 2 + 0.12, 0, 0], [w / 2 + 0.12, 0.3, 0], [0, 0.42, 0], [0, 0.6, 0]]} r={0.022} m="steel" /><K at={[0, 0.85, 0]} r={0.075} h={0.55} m="blue" /></>;
export const Dryer = () => <><K at={[0, 0.2, 0]} r={0.2} r2={0.15} h={0.4} m="dark" /><K at={[0, 0.72, 0]} r={0.27} r2={0.2} h={0.66} m="red" /><B at={[0.42, 0.85, 0]} s={[0.7, 0.22, 0.2]} m="red" r={0.08} /></>;
export const Screw = ({ m = "yellow" }) => <><K at={[0, 0, 0]} r={0.075} h={0.05} m={m} /><B at={[0, 0.028, 0]} s={[0.1, 0.01, 0.02]} m="dark" /><K at={[0, -0.16, 0]} r={0.03} r2={0.015} h={0.28} m="steel" /></>;
export const Pry = () => <><B at={[0, 0.7, 0]} s={[0.1, 1.5, 0.07]} m="blue" /><B at={[0, -0.02, 0.06]} s={[0.16, 0.06, 0.22]} m="blue" /></>;
export const Vac = () => <><B at={[0, 0.06, 0]} s={[0.5, 0.12, 0.18]} m="dark" /><K at={[0, 0.7, 0]} r={0.075} h={1.2} m="steel" /></>;
export const Tray = ({ at, m = "wood3" }) => <B at={at} s={[1, 0.05, 0.7]} m={m} />;
// 여러 장면에 나오는 작은 차단기. k: 1이면 내려감
export const MiniBreaker = ({ at, k, note }) => <G at={at}><B s={[0.9, 1.15, 0.16]} m="pale" r={0.06} /><B at={[0, 0, 0.09]} s={[0.5, 0.78, 0.05]} m="white" /><M f={z => ({ p: [0, mix(0.13, -0.13, cl(z[k])), 0.15] })}><B s={[0.24, 0.3, 0.13]} m="yellow" /></M>{note && <V k={note} at={[0, -0.12, 0.27]}><B s={[0.66, 0.34, 0.02]} m="red" /><B at={[0, 0, 0.012]} s={[0.46, 0.05, 0.01]} m="white" /></V>}</G>;
export const Plug = ({ m = "white", cord }) => <><B at={[0, 0, 0.17]} s={[0.26, 0.26, 0.26]} m={m} r={0.06} />{[-0.06, 0.06].map(x => <K key={x} at={[x, 0, 0]} r={0.022} h={0.16} m="brass" ax="z" />)}{cord && <W pts={[[0, 0, 0.28], [0, -0.05, 0.42], ...cord]} r={0.03} m="dark" />}</>;
export const Outlet = ({ m = "white" }) => <><B s={[0.86, 0.86, 0.08]} m={m} r={0.06} /><K at={[0, 0, 0.045]} r={0.3} h={0.03} m="pale" ax="z" />{[-0.06, 0.06].map(x => <K key={x} at={[x, 0, 0.064]} r={0.03} h={0.01} m="black" ax="z" />)}</>;
// 앞이 트인 문틀. 구멍 너비 1.8, 높이 4
export const Doorway = ({ frame = "white", bare, g = 0 }) => <><B at={[-2.3 - g, 2.5, -0.05]} s={[2.4, 5, 0.42]} m="wall" r={0} /><B at={[2.3 + g, 2.5, -0.05]} s={[2.4, 5, 0.42]} m="wall" r={0} /><B at={[0, 4.68 + g / 2, -0.05]} s={[2.2 + g * 2, 0.66 - g, 0.42]} m="wall" r={0} />{!bare && <Frame m={frame} />}</>;
export const Frame = ({ m = "white" }) => <>{[-1, 1].map(x => <B key={x} at={[x, 2.08, 0]} s={[0.18, 4.16, 0.56]} m={m} r={0.02} />)}<B at={[0, 4.24, 0]} s={[2.18, 0.18, 0.56]} m={m} r={0.02} /></>;
export const HY = [0.6, 3.5];
export const Hinge = ({ m = "yellow" }) => <><K r={0.045} h={0.44} m={m} /><B at={[0.12, 0, 0]} s={[0.2, 0.4, 0.03]} m={m} />{[-0.12, 0.12].map(y => <K key={y} at={[0.13, y, 0.02]} r={0.025} h={0.02} m="dark" ax="z" />)}</>;
export const Leaf = ({ m = "wood", knob = "steel", hole }) => <><B at={[0.88, 2.02, 0]} s={[1.72, 4, 0.12]} m={m} r={0.02} />{[1.05, 3].map(y => <B key={y} at={[0.88, y, 0.062]} s={[1.15, 1.45, 0.02]} m={m === "wood" ? "wood2" : "wood3"} r={0} />)}{knob && <LeafKnob m={knob} />}{hole && <K at={[1.56, 1.95, 0]} r={0.09} h={0.17} m="black" ax="z" />}</>;
export const LeafKnob = ({ m = "steel" }) => <G at={[1.56, 1.95, 0]}>{[1, -1].map(d => <React.Fragment key={d}><K at={[0, 0, 0.08 * d]} r={0.13} h={0.04} m={m} ax="z" /><O at={[0, 0, 0.24 * d]} r={0.12} m={m} /></React.Fragment>)}</G>;
