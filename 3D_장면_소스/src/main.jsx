// 꽁스 집수리 상단 3D 장면(플라잉수원과 화성)과 화면 움직임
import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, GradientTexture, Instance, Instances, Lightformer, Line, Stars, useCursor } from "@react-three/drei";
import { Bloom, EffectComposer, SMAA, TiltShift2, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import gsap from "gsap";
import { archBlock, balloonTexture, roofGeometry, stoneTexture, wallParts } from "./shapes.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
// GSAP이 바꾸고 3D 장면이 매 프레임 읽는 값
const S = { night: 0, rise: calm ? 1 : 0, boost: 0, px: 0, py: 0, view: 0 };
const mix = THREE.MathUtils.lerp;
const ground = (x, z) => 0.32 * Math.sin(x * 0.32 + 1) + 0.18 * Math.sin(x * 0.7 + z) - 0.02 * z;

const M = {
  wood: new THREE.MeshStandardMaterial({ color: "#c9563f", roughness: 0.7 }),
  green: new THREE.MeshStandardMaterial({ color: "#4f9f84", roughness: 0.7 }),
  ridge: new THREE.MeshStandardMaterial({ color: "#2e4f96", roughness: 0.6 }),
  roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }),
  room: new THREE.MeshStandardMaterial({ color: "#fff6e6", emissive: "#ffb347", emissiveIntensity: 0, roughness: 0.9 }),
  stone: new THREE.MeshStandardMaterial({ map: stoneTexture(1.1, 1.1), roughness: 0.95 }),
  wall: new THREE.MeshStandardMaterial({ map: stoneTexture(0.7, 1.3), roughness: 0.95 }),
  cap: new THREE.MeshStandardMaterial({ color: "#eef2fa", roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: "#33456f", roughness: 1 }),
  cloud: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 1, emissive: "#dfe9ff", emissiveIntensity: 0.35 }),
};

function Tier({ w, d, h, posts, roof }) {
  const geo = useMemo(() => roofGeometry(...roof), []);
  const xs = Array.from({ length: posts }, (_, i) => -w / 2 + i * w / (posts - 1));
  return <group>
    <mesh position={[0, h / 2, 0]} material={M.room}><boxGeometry args={[w * 0.97, h, d * 0.9]} /></mesh>
    <mesh position={[0, h - 0.05, 0]} material={M.green}><boxGeometry args={[w + 0.08, 0.13, d + 0.06]} /></mesh>
    {[1, -1].flatMap(s => xs.map(x => <mesh key={s + ":" + x} position={[x, h / 2, s * d / 2]} material={M.wood} castShadow><cylinderGeometry args={[0.045, 0.05, h, 8]} /></mesh>))}
    <mesh geometry={geo} position={[0, h, 0]} material={M.roof} castShadow receiveShadow />
    <mesh position={[0, h + roof[3] + 0.03, 0]} material={M.ridge} castShadow><boxGeometry args={[roof[2] + 0.2, 0.12, 0.12]} /></mesh>
  </group>;
}

function Wall({ curve, count, height, thick, shape = ground }) {
  const p = useMemo(() => wallParts(curve, count, shape), []);
  return <>
    <Instances limit={count} material={M.wall} castShadow receiveShadow frames={1}><boxGeometry />
      {p.body.map((b, i) => <Instance key={i} position={[b.position[0], b.position[1] + height / 2 - 0.5, b.position[2]]} rotation={b.rotation} scale={[b.len * 1.06, height + 1, thick]} />)}
    </Instances>
    <Instances limit={count} material={M.cap} castShadow frames={1}><boxGeometry />
      {p.teeth.map((b, i) => <Instance key={i} position={[b.position[0], b.position[1] + height + 0.09, b.position[2]]} rotation={b.rotation} scale={[b.len * 0.68, 0.2, thick * 0.8]} />)}
    </Instances>
  </>;
}

// 장안문: 석축, 2층 문루, 앞을 감싼 반원 옹성
function Gate(props) {
  const base = useMemo(() => archBlock(3.5, 1.25, 1.3, 0.72, 0.95), []);
  const front = useMemo(() => archBlock(1, 0.92, 0.32, 0.56, 0.7, 0), []);
  const arc = r => new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => { const a = Math.PI * r[0] + Math.PI * (r[1] - r[0]) * i / 11; return new THREE.Vector3(Math.cos(a) * 1.75, 0, 0.6 + Math.sin(a) * 1.35); }));
  const left = useMemo(() => arc([1, 0.6]), []), right = useMemo(() => arc([0.4, 0]), []);
  const flat = () => 0;
  return <group {...props}>
    <mesh geometry={base} material={M.stone} castShadow receiveShadow />
    <mesh position={[0, 0.45, 0]} material={M.dark}><boxGeometry args={[0.7, 0.9, 0.5]} /></mesh>
    <group position={[0, 1.25, 0]}><Tier w={2.6} d={0.95} h={0.52} posts={6} roof={[3.7, 1.9, 2.3, 0.62]} /></group>
    <group position={[0, 2.12, 0]}><Tier w={2} d={0.7} h={0.36} posts={5} roof={[3, 1.5, 1.7, 0.6]} /></group>
    <Wall curve={left} count={9} height={0.72} thick={0.24} shape={flat} />
    <Wall curve={right} count={9} height={0.72} thick={0.24} shape={flat} />
    <mesh geometry={front} material={M.stone} position={[0, 0, 1.95]} castShadow receiveShadow />
    <Flag position={[-1.95, 0.9, 0.5]} color="#ffcf33" /><Flag position={[1.95, 0.9, 0.5]} color="#e0654e" />
  </group>;
}

function Flag({ color, ...props }) {
  const cloth = useRef(), geo = useMemo(() => new THREE.PlaneGeometry(0.42, 0.26, 8, 1).translate(0.21, 0, 0), []);
  useFrame(({ clock }) => {
    if (calm) return;
    const p = cloth.current.geometry.attributes.position, t = clock.elapsedTime * 5;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9 - t) * 0.12 * p.getX(i) * 2);
    p.needsUpdate = true;
  });
  return <group {...props}>
    <mesh position={[0, 0.35, 0]} material={M.dark}><cylinderGeometry args={[0.015, 0.015, 0.8, 6]} /></mesh>
    <mesh ref={cloth} geometry={geo} position={[0, 0.6, 0]}><meshStandardMaterial color={color} side={THREE.DoubleSide} /></mesh>
  </group>;
}

function Balloon({ x: wideX, z }) {
  const { size } = useThree(), narrow = size.width / size.height < NARROW, x = narrow ? -1.1 : wideX, top = narrow ? 1.35 : 2.05;
  const g = useRef(), rope = useRef(), skin = useRef(), [hot, setHot] = useState(false), map = useMemo(balloonTexture, []);
  const floor = ground(x, z);
  useCursor(hot);
  useFrame(({ clock }) => {
    const t = calm ? 0 : clock.elapsedTime;
    const y = floor + mix(0.55, top, S.rise) + S.boost * 0.32 + Math.sin(t * 0.7) * 0.07 * S.rise;
    g.current.position.set(x + Math.sin(t * 0.45) * 0.08, y, z);
    g.current.rotation.set(Math.sin(t * 0.5) * 0.02, t * 0.12 - 0.5 + S.boost * 2.5, Math.sin(t * 0.45) * 0.03);
    const h = y - floor;
    rope.current.scale.y = h; rope.current.position.set(x, floor + h / 2, z);
    skin.current.emissiveIntensity = mix(0.2, 0.85, S.night);
  });
  const lift = () => { if (!calm) gsap.timeline({ overwrite: true }).to(S, { boost: 1, duration: 1.4, ease: "power2.out" }).to(S, { boost: 0, duration: 2.6, ease: "sine.inOut" }); };
  const ring = n => Array.from({ length: n }, (_, i) => i / n * Math.PI * 2);
  return <>
    <group ref={g} onClick={lift} onPointerOver={() => setHot(true)} onPointerOut={() => setHot(false)}>
      <mesh position={[0, 1.5, 0]} castShadow><sphereGeometry args={[1.05, 48, 32]} />
        <meshPhysicalMaterial ref={skin} map={map} emissiveMap={map} emissive="#ffffff" emissiveIntensity={0} roughness={0.38} clearcoat={0.5} clearcoatRoughness={0.35} /></mesh>
      {ring(8).map(a => <Line key={a} points={[[Math.cos(a) * 0.93, 1.02, Math.sin(a) * 0.93], [Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36]]} color="#41527c" lineWidth={1} />)}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} material={M.wood} castShadow><torusGeometry args={[0.36, 0.075, 10, 32]} /></mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.17, 0]} material={M.cap}><torusGeometry args={[0.37, 0.015, 8, 32]} /></mesh>
    </group>
    <mesh ref={rope} material={M.dark}><cylinderGeometry args={[0.012, 0.012, 1, 6]} /></mesh>
  </>;
}

function Trees({ list }) {
  return <>
    <Instances limit={list.length} castShadow frames={1}><cylinderGeometry args={[0.04, 0.06, 0.5, 6]} /><meshStandardMaterial color="#8a6a55" />
      {list.map(([x, z, k], i) => <Instance key={i} position={[x, ground(x, z) + 0.2 * k, z]} scale={k} />)}</Instances>
    {[[0.62, 0.34, "#5fae87"], [0.92, 0.25, "#74c096"]].map(([y, r, c]) => <Instances key={y} limit={list.length} castShadow frames={1}><icosahedronGeometry args={[r, 1]} /><meshStandardMaterial color={c} flatShading roughness={0.9} />
      {list.map(([x, z, k], i) => <Instance key={i} position={[x, ground(x, z) + y * k, z]} scale={[k, k * 0.85, k]} />)}</Instances>)}
  </>;
}

const PUFF = [[0, 0, 0, 0.5], [0.55, -0.08, 0.05, 0.38], [-0.55, -0.1, 0, 0.36], [0.2, 0.22, -0.1, 0.36], [1, -0.16, 0, 0.24], [-0.95, -0.17, 0, 0.22]];
const Cloud = ({ position, scale }) => <Float speed={calm ? 0 : 1.2} rotationIntensity={0} floatIntensity={0.5} position={position}>
  <group scale={scale}>{PUFF.map((p, i) => <mesh key={i} position={p.slice(0, 3)} scale={[p[3], p[3] * 0.8, p[3]]} material={M.cloud}><sphereGeometry args={[1, 20, 14]} /></mesh>)}</group></Float>;

function Land() {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(60, 16, 120, 32).rotateX(-Math.PI / 2).translate(0, 0, -2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)) - 0.03);
    g.computeVertexNormals();
    return g;
  }, []);
  return <>
    <mesh geometry={geo} receiveShadow><meshStandardMaterial color="#a8d3b0" roughness={1} /></mesh>
    {[[-14, -9, 9, 2.1, "#b7d0ee"], [-3, -10, 8, 2.9, "#a9c5ea"], [7, -10, 9, 2.5, "#b7d0ee"], [16, -9, 8, 3.2, "#a9c5ea"]].map(([x, z, w, h, c]) =>
      <mesh key={x} position={[x, -0.4, z]} scale={[w, h, 2]}><sphereGeometry args={[1, 40, 20]} /><meshStandardMaterial color={c} roughness={1} /></mesh>)}
  </>;
}

// 낮과 밤 하늘을 겹쳐 두고 투명도로 섞음
function Sky() {
  const night = useRef(), stars = useRef(), moon = useRef();
  useFrame(() => {
    night.current.opacity = S.night;
    stars.current.visible = S.night > 0.3;
    moon.current.scale.setScalar(Math.max(0.001, S.night));
  });
  return <>
    <mesh position={[0, 5, -16]} scale={[90, 22, 1]} renderOrder={-3}><planeGeometry /><meshBasicMaterial depthWrite={false} toneMapped={false}><GradientTexture stops={[0.23, 0.55, 0.77]} colors={["#a3c9fb", "#d9e9ff", "#f6faff"]} /></meshBasicMaterial></mesh>
    <mesh position={[0, 5, -15.9]} scale={[90, 22, 1]} renderOrder={-2}><planeGeometry /><meshBasicMaterial ref={night} transparent depthWrite={false} toneMapped={false}><GradientTexture stops={[0.23, 0.59, 0.79]} colors={["#0a1638", "#1d3470", "#56619f"]} /></meshBasicMaterial></mesh>
    <group ref={stars} position={[0, 2, -4]}><Stars radius={6} depth={8} count={700} factor={1.1} fade speed={calm ? 0 : 0.6} /></group>
    <mesh ref={moon} position={[7, 5, -12]}><sphereGeometry args={[0.55, 32, 24]} /><meshBasicMaterial color={[1.7, 1.55, 1.15]} toneMapped={false} /></mesh>
  </>;
}

const NARROW = 2.4; // 이보다 좁은 화면(휴대폰)은 장면을 아래로 내려 제목 자리를 비움
const VIEWS = [[0, 0, 0], [1.6, -0.2, -1.1]]; // 매뉴얼과 업체 화면에서 조금 다른 시점
function Rig({ children }) {
  const world = useRef(), sun = useRef(), fill = useRef(), { camera, size, scene } = useThree();
  const aspect = size.width / size.height, narrow = aspect < NARROW;
  const day = useMemo(() => new THREE.Color("#fff2d8"), []), moonlight = useMemo(() => new THREE.Color("#8fb0ff"), []);
  useFrame(() => {
    const v = k => mix(VIEWS[0][k], VIEWS[1][k], S.view);
    const dist = narrow ? 19.5 : 14.2, half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist * aspect;
    world.current.position.x = half - (narrow ? THREE.MathUtils.clamp(5.2 + (aspect - 1.45) * 1.2, 5.2, 6.3) : 7.1); // 오른쪽 끝을 기준으로 놓아 제목 자리를 비움
    camera.position.set(v(0) + S.px * 0.9, 2.5 + v(1) - S.py * 0.35, dist + v(2));
    camera.lookAt(v(0) * 0.6, narrow ? 3.3 : 1.95, 0);
    sun.current.intensity = mix(3.1, 0.75, S.night);
    sun.current.color.lerpColors(day, moonlight, S.night);
    fill.current.intensity = mix(1.15, 0.5, S.night);
    M.room.emissiveIntensity = S.night * 2.4;
    M.cloud.emissiveIntensity = mix(0.35, 0.02, S.night);
    scene.environmentIntensity = mix(0.55, 0.16, S.night);
  });
  return <>
    <directionalLight ref={sun} position={[-6, 9, 8]} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0006} shadow-normalBias={0.03}
      shadow-camera-left={-14} shadow-camera-right={14} shadow-camera-top={9} shadow-camera-bottom={-6} />
    <hemisphereLight ref={fill} args={["#dcebff", "#9ec7a6", 1]} />
    <group ref={world}>{children}</group>
  </>;
}

// 1초에 30장만 그리고, 화면 밖이거나 다른 탭을 볼 때는 쉼
function Clock() {
  const { invalidate, gl } = useThree();
  useEffect(() => {
    if (calm) { drawOnce = invalidate; invalidate(); return; }
    let seen = true, last = 0;
    const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; });
    io.observe(gl.domElement);
    const tick = t => { if (seen && !document.hidden && t - last > 0.031) { last = t; invalidate(); } };
    gsap.ticker.add(tick);
    return () => { io.disconnect(); gsap.ticker.remove(tick); };
  }, []);
  return null;
}
let drawOnce = () => {};

function Ready({ onReady }) {
  const n = useRef(0);
  useFrame(() => { if (++n.current === 3) onReady(); else if (n.current < 3 && calm) drawOnce(); });
  return null;
}

const wallCurve = new THREE.CatmullRomCurve3([[-30, 0, -3.2], [-20, 0, -1.6], [-12, 0, -2.4], [-6, 0, -1.2], [-1.5, 0, -0.6], [1.7, 0, -0.1]].map(p => new THREE.Vector3(...p)));
const wallRight = new THREE.CatmullRomCurve3([[5.2, 0, -0.1], [8, 0, -0.8], [13, 0, -2]].map(p => new THREE.Vector3(...p)));
const TREES = [[-9.4, 0.2, 1], [-8.5, 0.9, 0.8], [-6.3, 0.6, 1.15], [-4.2, 1.1, 0.8], [-0.4, 1.3, 0.95], [0.35, 1.9, 0.7], [6.7, 1.1, 1.05], [-15, 0.2, 1.1], [-12.4, 1, 0.85], [-5.4, -2.6, 1.2], [0.6, -2, 1.3], [6.4, -2.2, 1.3]];

function Scene({ onReady }) {
  return <>
    <Sky />
    <Rig>
      <Land />
      <Wall curve={wallCurve} count={92} height={0.55} thick={0.3} />
      <Wall curve={wallRight} count={24} height={0.55} thick={0.3} />
      <Gate position={[3.45, ground(3.45, 0) - 0.12, 0]} rotation={[0, -0.16, 0]} />
      <Balloon x={-2.4} z={0.9} />
      <Trees list={TREES} />
      <Cloud position={[-5.6, 3.7, -3]} scale={0.8} /><Cloud position={[0.6, 4.1, -5]} scale={0.75} /><Cloud position={[6.6, 3.5, -4]} scale={0.7} />
    </Rig>
    <Environment resolution={64} frames={1}><Lightformer intensity={2} position={[0, 6, 3]} scale={[12, 5, 1]} rotation-x={Math.PI / 2} /><Lightformer intensity={1.2} color="#cfe0ff" position={[-6, 2, 4]} scale={[4, 6, 1]} rotation-y={Math.PI / 2} /></Environment>
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={0.75} luminanceThreshold={1} luminanceSmoothing={0.2} />
      <TiltShift2 blur={0.07} taper={0.62} start={[0, 0.5]} end={[1, 0.5]} />
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      <SMAA />
    </EffectComposer>
    <Clock /><Ready onReady={onReady} />
  </>;
}

class Guard extends Component {
  state = { bad: false };
  static getDerivedStateFromError() { return { bad: true }; }
  componentDidCatch(e) { console.warn("3D 장면을 표시하지 못해 그림으로 대신합니다.", e); this.props.onFail(); }
  render() { return this.state.bad ? null : this.props.children; }
}

function start3D(top) {
  const probe = document.createElement("canvas").getContext("webgl2", { failIfMajorPerformanceCaveat: !window.__force3D });
  if (!probe) return; // 그래픽 가속이 없으면 지금 그림을 그대로 씀
  probe.getExtension("WEBGL_lose_context")?.loseContext();
  const box = document.createElement("div");
  box.className = "scene3d"; box.setAttribute("aria-hidden", "true");
  top.prepend(box);
  const button = document.createElement("button");
  button.type = "button"; button.className = "sky-btn"; button.hidden = true;
  top.append(button);
  let night = false;
  const setNight = (on, quick) => {
    night = on;
    button.textContent = on ? "낮 풍경 보기" : "밤 풍경 보기";
    top.classList.toggle("night", on && !button.hidden);
    gsap.to(S, { night: on ? 1 : 0, duration: quick || calm ? 0 : 1.6, ease: "sine.inOut", overwrite: "auto", onComplete: () => drawOnce() });
  };
  const hour = new Date().getHours();
  setNight(hour >= 18 || hour < 6, true);
  button.onclick = () => setNight(!night);
  const fail = () => { top.classList.remove("on3d", "night"); button.hidden = true; box.hidden = true; };
  const ready = () => {
    top.classList.add("on3d"); button.hidden = false; setNight(night, true);
    if (!calm) gsap.to(S, { rise: 1, duration: 3.2, ease: "power2.out", delay: 0.2 });
  };
  createRoot(box).render(<Guard onFail={fail}>
    <Canvas shadows="percentage" dpr={[1, 1.5]} frameloop="demand" camera={{ fov: 24, near: 0.1, far: 80, position: [0, 2.5, 14] }} gl={{ antialias: false, powerPreference: "low-power" }}
      onCreated={({ gl }) => gl.domElement.addEventListener("webglcontextlost", fail)}><Scene onReady={ready} /></Canvas></Guard>);
  if (!calm) {
    const x = gsap.quickTo(S, "px", { duration: 1.2, ease: "power3" }), y = gsap.quickTo(S, "py", { duration: 1.2, ease: "power3" });
    top.addEventListener("pointermove", e => { if (e.pointerType !== "mouse") return; const r = top.getBoundingClientRect(); x((e.clientX - r.left) / r.width * 2 - 1); y((e.clientY - r.top) / r.height * 2 - 1); });
    top.addEventListener("pointerleave", () => { x(0); y(0); });
  }
}

// 화면 움직임: 사용자가 누른 것에만 반응
function motion() {
  let group = document.body.dataset.group;
  new MutationObserver(() => {
    if (document.body.dataset.group === group) return;
    group = document.body.dataset.group;
    gsap.to(S, { view: group === "firms" ? 1 : 0, duration: calm ? 0 : 1.8, ease: "power2.inOut", overwrite: "auto", onComplete: () => drawOnce() });
  }).observe(document.body, { attributes: true, attributeFilter: ["data-group"] });
  if (calm) return;
  document.addEventListener("click", e => {
    const d = e.target.closest?.("summary")?.parentElement;
    if (d && !d.open) requestAnimationFrame(() => { // 수리 항목을 열면 1번 그림부터 차례로 나타남
      const steps = d.querySelectorAll(".body ol>li");
      gsap.fromTo(steps, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.06, ease: "power2.out", clearProps: "opacity,transform" });
    });
    const h = e.target.closest?.("#nav h2 a");
    if (h) requestAnimationFrame(() => {
      const ul = h.parentElement.nextElementSibling?.matches("[data-group]") ? h.parentElement.nextElementSibling : null;
      if (ul && !ul.hidden) gsap.from(ul, { height: 0, overflow: "hidden", duration: 0.28, ease: "power2.out", clearProps: "height,overflow" });
    });
  }, true);
  addEventListener("beforeprint", () => gsap.globalTimeline.getChildren(true, true, false).forEach(t => t.targets().some(x => x instanceof Element) && t.progress(1)));
}

motion();
const top3 = document.querySelector(".top");
if (top3) start3D(top3);
