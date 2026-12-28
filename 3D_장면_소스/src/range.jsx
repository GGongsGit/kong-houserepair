// 가스레인지 불꺼짐: 분해 과정을 한 단계씩 돌려 보며 따라 하는 3D 안내
// 버튼과 카메라는 guide.jsx에 있다.
import React, { useContext, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import { ZC } from "./kit.jsx";
import { canvasTexture } from "./shapes.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mix = THREE.MathUtils.lerp;
const BX = 1.55, BZ = -0.1; // 화구 두 곳의 위치
const SENSOR = [-BX - 0.5, 0, BZ + 0.74], PLUG = [-BX + 0.5, 0, BZ + 0.74], VALVE = [3.5, 1.35, -2.3];

// 처음 상태. 0은 제자리, 1은 움직인 상태
const START = { press: 0, turn: 0, turnR: 0, fl: 0, fr: 0, valve: 0, grate: 0, cap: 0, tilt: 0, face: 0, dirt: 1, wool: 0, rub: 0, brush: 0, sweep: 0, tray: 0, bat: 0, glow: 0 };
const off = { fl: 0, fr: 0, turn: 0, turnR: 0, valve: 1 }, apart = { ...off, grate: 1, cap: 1 };
// [시작 상태, 움직임, 카메라 위치, 바라보는 곳, 이름표]
const STEPS = [
  [{}, (t, Z) => t.to(Z, { press: 1, duration: 0.35 }).to(Z, { turn: 1, duration: 0.5 }).to(Z, { fl: 1, duration: 0.35 }).to(Z, { press: 0, duration: 0.5 }, "+=2.6"), [-3.2, 2.5, 6.6], [-1.3, -0.1, 0.8], ["hold"]],
  [{ turn: 1, turnR: 1, fl: 1, fr: 1 }, (t, Z) => t.to(Z, { fl: 0, duration: 0.5 }, "+=0.7"), [0, 4.2, 7.4], [0, 0, 0.3], ["dead", "alive"]],
  [{ turnR: 1, fr: 1 }, (t, Z) => t.to(Z, { fr: 0, turnR: 0, duration: 0.6 }, "+=0.3").to(Z, { valve: 1, duration: 0.9, ease: "power2.inOut" }, "+=0.3"), [1.3, 2.7, 5.4], [2.35, 0.55, -0.9], ["valve"]],
  [off, (t, Z) => t.to(Z, { grate: 1, duration: 1.2, ease: "power2.inOut" }, "+=0.2").to(Z, { cap: 1, duration: 0.9, ease: "power2.inOut" }).to(Z, { glow: 1, duration: 0.4, repeat: 3, yoyo: true }), [-1.9, 2.3, 5], [-1.55, 0.6, 0.1], ["cap", "sensor", "plug"]],
  [apart, (t, Z) => t.to(Z, { wool: 1, duration: 0.5 }).to(Z, { rub: 1, duration: 0.24, repeat: 11, yoyo: true, ease: "sine.inOut" }).to(Z, { dirt: 0, duration: 2.6, ease: "none" }, "<").to(Z, { wool: 0, duration: 0.5 }).to(Z, { glow: 1, duration: 0.35, repeat: 1, yoyo: true }), [-2.7, 1.5, 3.5], [-1.95, 0.34, 0.5], ["sensorTop"]],
  [{ ...apart, dirt: 0 }, (t, Z) => t.to(Z, { face: 1, duration: 0.8, ease: "power2.inOut" }).to(Z, { brush: 1, duration: 0.4 }).to(Z, { sweep: 1, duration: 0.42, repeat: 7, yoyo: true, ease: "sine.inOut" }).to(Z, { brush: 0, duration: 0.4 }), [-2.3, 2.1, 4.9], [-1.4, 1.3, 0.9], ["holes"]],
  [{ ...apart, dirt: 0 }, (t, Z) => t.to(Z, { cap: 0.13, tilt: 1, duration: 0.9, ease: "power2.inOut" }).to(Z, { tilt: 0, duration: 0.45 }, "+=1.1").to(Z, { cap: 0, duration: 0.35 }, "<0.15"), [-1.9, 1.6, 4.7], [-1.55, 0.3, 0.1], ["seat"]],
  [{ ...off, grate: 1, dirt: 0 }, (t, Z) => t.to(Z, { tray: 1, duration: 0.7, ease: "power2.inOut" }).to(Z, { bat: 1, duration: 1.8, ease: "none" }).to(Z, { tray: 0, duration: 0.7, ease: "power2.inOut" }, "+=0.5"), [1.3, 1.9, 5.8], [0, -0.3, 1.9], ["battery"]],
  [{ ...off, grate: 1, dirt: 0, bat: 1 }, (t, Z) => t.to(Z, { grate: 0, duration: 1.1, ease: "power2.inOut" }).to(Z, { valve: 0, duration: 0.7 }, "<0.3").to(Z, { press: 1, duration: 0.3 }).to(Z, { turn: 1, duration: 0.4 }).to(Z, { fl: 1, duration: 0.35 }).to(Z, { press: 0, duration: 0.5 }, "+=2").to(Z, { glow: 1, duration: 0.4 }), [-2.7, 2, 5.4], [-1.4, 0.05, 0.6], ["done"]],
];
const TAGS = {
  hold: ["누른 채 3~5초", [-BX, 0.02, 2.35]], dead: ["꺼짐", [-BX, 1.1, BZ]], alive: ["켜짐", [BX, 1.1, BZ]], valve: ["중간 밸브", [VALVE[0] - 0.1, VALVE[1] + 0.75, VALVE[2]]],
  cap: ["버너 뚜껑", [-BX, 1.62, BZ]], sensor: ["센서", [SENSOR[0] - 0.42, 0.42, SENSOR[2]]], plug: ["점화 플러그", [PLUG[0] + 0.6, 0.42, PLUG[2]]], sensorTop: ["센서 끝을 살살", [SENSOR[0], 1.12, SENSOR[2]]],
  holes: ["불꽃 구멍", [-BX + 0.1, 1.08, 1.6]], seat: ["홈에 맞춰 평평하게", [-BX, 0.98, BZ]], battery: ["건전지", [0, 0.42, 2.5]], done: ["불꽃이 센서에 닿게", [SENSOR[0] - 0.1, 0.92, SENSOR[2]]],
};

const mat = (color, o) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const C = {
  white: mat("#f7f9fc", { roughness: 0.4 }), plate: mat("#c9d2df", { metalness: 0.55, roughness: 0.32 }), iron: mat("#39435a", { roughness: 0.65 }), steel: mat("#aeb9ca", { metalness: 0.7, roughness: 0.3 }),
  cap: mat("#4b5670", { roughness: 0.5 }), hole: mat("#12182a"), brass: mat("#d9a94a", { metalness: 0.6, roughness: 0.35 }), yellow: mat("#ffc928", { roughness: 0.4 }), counter: mat("#e8e2d6", { roughness: 0.8 }),
  ceramic: mat("#ffffff", { roughness: 0.25 }), dirt: mat("#3a2a1e", { roughness: 1 }), wool: mat("#8d97a8", { metalness: 0.5, roughness: 0.55, flatShading: true }), blue: mat("#2f6fd6"), old: mat("#7d8798"), red: mat("#d9654f"),
  sensor: mat("#e8b04a", { metalness: 0.45, roughness: 0.35, emissive: "#ff9d00", emissiveIntensity: 0 }),
};
const flameOut = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.18, 0.5, 1.7), transparent: true, opacity: 0.82, toneMapped: false, depthWrite: false });
const flameIn = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.9, 1.5, 2.2), transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false });
const Cy = ({ r, r2 = r, h, m, seg = 32, ...p }) => <mesh material={C[m]} castShadow receiveShadow {...p}><cylinderGeometry args={[r, r2, h, seg]} /></mesh>;
const B = ({ s, m, r = 0.04, ...p }) => <RoundedBox args={s} radius={Math.min(r, Math.min(...s) / 2.1)} smoothness={3} material={C[m]} castShadow receiveShadow {...p} />;
const around = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * Math.PI * 2, i));

function Cap() {
  return <group>
    <Cy r={0.66} r2={0.72} h={0.12} m="cap" position={[0, 0.13, 0]} seg={48} /><Cy r={0.72} h={0.09} m="cap" position={[0, 0.045, 0]} seg={48} />
    {around(26, a => <mesh key={a} material={C.hole} position={[Math.cos(a) * 0.718, 0.045, Math.sin(a) * 0.718]} rotation-y={-a}><boxGeometry args={[0.02, 0.055, 0.05]} /></mesh>)}
    <mesh position={[0, 0.195, 0]} rotation-x={Math.PI / 2} material={C.iron}><torusGeometry args={[0.42, 0.018, 8, 40]} /></mesh>
  </group>;
}
const Flames = React.forwardRef((_, ref) => <group ref={ref} position={[0, 0.3, 0]}>{around(18, a => <group key={a} rotation-y={-a}><group position={[0.8, 0.14, 0]} rotation-z={-0.42}>
  <mesh material={flameOut}><coneGeometry args={[0.095, 0.42, 10]} /></mesh><mesh material={flameIn} position={[0, -0.09, 0]}><coneGeometry args={[0.05, 0.2, 8]} /></mesh></group></group>)}</group>);
const Grate = React.forwardRef((p, ref) => <group ref={ref} {...p}>
  <mesh position={[0, 0.5, 0]} rotation-x={Math.PI / 2} material={C.iron} castShadow><torusGeometry args={[1.12, 0.05, 10, 56]} /></mesh>
  {around(4, a => <group key={a} rotation-y={a + Math.PI / 4}><mesh position={[0.82, 0.62, 0]} material={C.iron} castShadow><boxGeometry args={[0.66, 0.09, 0.09]} /></mesh><mesh position={[1.12, 0.3, 0]} material={C.iron} castShadow><boxGeometry args={[0.09, 0.62, 0.09]} /></mesh></group>)}
</group>);
const Knob = React.forwardRef(({ m = "steel", ...p }, ref) => <group ref={ref} {...p}><group rotation-x={Math.PI / 2}><Cy r={0.33} r2={0.36} h={0.2} m={m} /></group><mesh position={[0, 0, 0.14]} material={C.iron}><boxGeometry args={[0.09, 0.56, 0.12]} /></mesh></group>);
const Cell = ({ m }) => <group rotation-z={Math.PI / 2}><Cy r={0.17} h={0.62} m={m} /><Cy r={0.172} h={0.14} m="iron" position={[0, 0.2, 0]} /><Cy r={0.06} h={0.07} m="steel" position={[0, -0.34, 0]} /></group>;

function Stove() {
  const Z = useContext(ZC);
  const r = useRef({}).current, set = k => e => { r[k] = e; };
  const wall = useMemo(() => { const t = canvasTexture(128, 128, (g, w, h) => { g.fillStyle = "#eef3fb"; g.fillRect(0, 0, w, h); g.strokeStyle = "#cfdaeb"; g.lineWidth = 4; g.strokeRect(0, 0, w, h); }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 9); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.5 }); }, []);
  const woolGeo = useMemo(() => { const g = new THREE.IcosahedronGeometry(0.3, 5), p = g.attributes.position, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 47 + v.y * 23) * Math.sin(v.y * 41 + v.z * 31) * Math.sin(v.z * 53 + v.x * 19); v.multiplyScalar(1 + n * 0.2); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, flick = calm ? 1 : 1 + Math.sin(t * 17) * 0.05 + Math.sin(t * 29) * 0.04;
    r.knob.position.z = 2.12 - Z.press * 0.1; r.knob.rotation.z = Z.turn * Math.PI / 2; r.knobR.rotation.z = Z.turnR * Math.PI / 2;
    for (const [f, v] of [[r.fl, Z.fl], [r.fr, Z.fr]]) { f.visible = v > 0.02; f.scale.set(mix(0.85, 1, v), Math.max(0.01, v * flick), mix(0.85, 1, v)); }
    r.valve.rotation.z = Z.valve * Math.PI / 2;
    r.grate.position.set(-BX - 3.1 * Z.grate, Math.sin(Math.PI * Z.grate) * 1.3 - 0.9 * Z.grate, BZ + 0.4 * Z.grate);
    r.cap.position.set(-BX + 0.1 * Z.face, 0.22 + Z.cap * 0.98 + Z.face * 0.22 + Z.tilt * 0.02, BZ + Z.face * 1);
    r.cap.rotation.set(Z.face * 0.12, 0, Z.tilt * 0.2);
    r.dirt.visible = Z.dirt > 0.01; r.dirt.scale.set(mix(0.6, 1, Z.dirt), Math.max(0.01, Z.dirt), mix(0.6, 1, Z.dirt));
    r.wool.visible = Z.wool > 0.01; r.wool.position.set(SENSOR[0] + (1 - Z.wool) * -0.9, 0.34 + Z.rub * 0.2 + (1 - Z.wool) * 0.5, SENSOR[2] + 0.06 + (1 - Z.wool) * 0.6); r.wool.rotation.y = Z.rub * 0.7; r.wool.scale.setScalar(mix(0.6, 1, Z.wool));
    r.brush.visible = Z.brush > 0.01; const bx = mix(-0.38, 0.38, Z.sweep); r.brush.position.set(-BX + 0.1 + bx, 1.4 + (1 - Z.brush) * 0.5, 0.92 + Math.sqrt(0.52 - bx * bx) + (1 - Z.brush) * 0.6); r.brush.scale.setScalar(mix(0.5, 1, Z.brush));
    r.tray.position.z = Z.tray * 0.78;
    const out = Math.min(1, Z.bat * 2), into = Math.max(0, Z.bat * 2 - 1); // 헌 건전지를 빼고 새 건전지를 넣음
    r.old.visible = out < 1; r.old.position.set(-out * 1.1, 0.02 + Math.sin(out * Math.PI / 2) * 0.8, 0); r.fresh.visible = into > 0; r.fresh.position.set((1 - into) * 1.1, 0.02 + (1 - into) * 0.8, 0);
    C.sensor.emissiveIntensity = Z.glow * 0.9;
  });
  return <>
    <mesh position={[0, 3, -2.6]} material={wall} receiveShadow><planeGeometry args={[34, 15]} /></mesh>
    <mesh position={[0, -1.02, 2]} material={C.counter} receiveShadow><boxGeometry args={[34, 0.2, 9.2]} /></mesh>
    <B s={[6, 0.92, 4]} m="white" r={0.12} position={[0, -0.47, 0]} /><B s={[5.7, 0.06, 3.7]} m="plate" r={0.03} position={[0, 0, 0]} />
    {[-BX, BX].map(x => <group key={x} position={[x, 0, BZ]}><Cy r={0.98} h={0.04} m="steel" position={[0, 0.04, 0]} seg={48} /><Cy r={0.56} r2={0.62} h={0.2} m="steel" position={[0, 0.12, 0]} seg={40} /><Cy r={0.36} h={0.06} m="brass" position={[0, 0.22, 0]} /><Cy r={0.16} h={0.02} m="hole" position={[0, 0.256, 0]} /></group>)}
    <group ref={set("cap")}><Cap /></group><group position={[BX, 0.22, BZ]}><Cap /></group>
    <Flames ref={e => { r.fl = e; e?.position.set(-BX, 0.18, BZ); }} /><Flames ref={e => { r.fr = e; e?.position.set(BX, 0.18, BZ); }} />
    <Grate ref={set("grate")} /><Grate position={[BX, 0, BZ]} />
    {[0, BX * 2].map(dx => <group key={dx} position={[dx, 0, 0]}>
      <group position={SENSOR}><Cy r={0.11} h={0.06} m="iron" position={[0, 0.06, 0]} /><Cy r={0.07} h={0.42} m={dx ? "brass" : "sensor"} position={[0, 0.24, 0]} seg={20} /><mesh position={[0, 0.45, 0]} material={dx ? C.brass : C.sensor} castShadow><sphereGeometry args={[0.07, 20, 14]} /></mesh></group>
      <group position={PLUG}><Cy r={0.09} h={0.26} m="ceramic" position={[0, 0.16, 0]} seg={20} /><Cy r={0.004} r2={0.024} h={0.22} m="iron" position={[0, 0.4, 0]} seg={10} /></group></group>)}
    <group position={[SENSOR[0], 0.41, SENSOR[2]]}><mesh ref={set("dirt")} material={C.dirt}><capsuleGeometry args={[0.083, 0.14, 6, 14]} /></mesh></group>
    <mesh ref={set("wool")} geometry={woolGeo} material={C.wool} castShadow />
    <group ref={set("brush")} rotation={[1, 0, 0.22]}><B s={[1.5, 0.1, 0.14]} m="blue" position={[0.62, 0.2, 0]} /><B s={[0.44, 0.17, 0.12]} m="white" r={0.02} position={[0.08, 0.08, 0]} /></group>
    <Knob ref={set("knob")} m="yellow" position={[-BX, -0.47, 2.12]} /><Knob ref={set("knobR")} position={[BX, -0.47, 2.12]} />
    <mesh position={[0, -0.5, 1.995]} material={C.hole}><boxGeometry args={[0.98, 0.5, 0.02]} /></mesh>
    <group ref={set("tray")}><B s={[1.04, 0.54, 0.05]} m="plate" r={0.02} position={[0, -0.5, 2.03]} /><mesh position={[0, -0.72, 1.62]} material={C.plate}><boxGeometry args={[0.92, 0.04, 0.78]} /></mesh>
      <group position={[0, -0.53, 1.66]}><group ref={set("old")}><Cell m="old" /></group><group ref={set("fresh")}><Cell m="yellow" /></group></group></group>
    <Cy r={0.09} h={7} m="steel" position={[VALVE[0], 2.4, VALVE[2]]} /><group position={VALVE}><Cy r={0.2} h={0.5} m="brass" /><group rotation-x={Math.PI / 2}><Cy r={0.09} h={0.3} m="brass" position={[0, 0.18, 0]} /></group><group ref={set("valve")} position={[0, 0, 0.34]}><B s={[0.17, 0.95, 0.09]} m="yellow" position={[0, 0.27, 0]} /></group></group>
  </>;
}

export const gasrange = { start: START, steps: STEPS.map(([from, move, eye, at, ids]) => ({ from, move, eye, at, tags: ids.map(k => TAGS[k]) })), Model: Stove };
