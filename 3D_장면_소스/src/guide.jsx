// 3D로 따라 하기: 모든 수리 항목이 함께 쓰는 틀(카메라, 이름표, 버튼, 전체 재생)
// 단계 글은 HTML의 ITEMS에서 그대로 가져온다. 항목별 모형은 scenes 폴더와 range.jsx에 있다.
//
// 장면: { start: 처음 값, steps: [단계], Model: 모형, up: 아래에서 올려다볼 수 있음 }
// 단계: s([카메라], [바라보는 곳], [[이름표, 위치]], [움직임], 시작할 때 바꿀 값)
// 움직임: ["값", 목표, 초] 차례로 / 네 번째에 "<"를 넣으면 앞 움직임과 동시에
//         ["값", "~3", 초] 0에서 1까지 세 번 왕복 / "+공구" 그 단계에서만 나타남 / "-공구" 사라짐
import React, { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import gsap from "gsap";
import { ZC } from "./kit.jsx";
import { mouse, outside, useWheelZoom } from "./zoom.js";
import { SCENES } from "./scenes/index.js";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

function compile(scene) {
  if (scene.ready) return scene;
  const start = { ...scene.start };
  for (const { moves = [] } of scene.steps) for (const m of moves) { const k = typeof m === "string" ? m.slice(1) : m[0]; start[k] ??= 0; }
  let now = { ...start };
  for (const st of scene.steps) {
    if (st.from) { st.begin = { ...start, ...st.from }; continue; }
    now = { ...now, ...st.set }; st.begin = { ...now };
    const tools = [];
    for (const m of st.moves) if (typeof m === "string") tools.push(m.slice(1)); else if (typeof m[1] === "number") now[m[0]] = m[1];
    for (const k of tools) now[k] = 0;
    st.move = (t, Z) => {
      for (const m of st.moves) {
        if (typeof m === "string") { t.to(Z, { [m.slice(1)]: m[0] === "+" ? 1 : 0, duration: 0.35, ease: "power2.out" }); continue; }
        const [k, v, d = 0.8, at] = m;
        if (typeof v === "number") t.to(Z, { [k]: v, duration: d, ease: d > 1.4 ? "none" : "power2.inOut" }, at);
        else t.to(Z, { [k]: 1, duration: d, repeat: +v.slice(1) * 2 - 1, yoyo: true, ease: "sine.inOut" }, at);
      }
    };
  }
  scene.start = start; scene.ready = true;
  return scene;
}

function Eye({ api, scene }) {
  const { camera, size, invalidate } = useThree(), ctl = useRef(), unzoom = useWheelZoom();
  api.look = (n, quick) => {
    const { eye, at } = scene.steps[n], k = Math.max(1, 1.75 / (size.width / size.height)), to = new THREE.Vector3(...at), end = new THREE.Vector3(...eye).sub(to).multiplyScalar(k).add(to);
    if (!ctl.current) return;
    unzoom(quick);
    gsap.killTweensOf([camera.position, ctl.current.target]);
    const draw = () => { ctl.current?.update(); invalidate(); }, o = { duration: quick || calm ? 0 : 0.9, ease: "power2.inOut", onUpdate: draw, onComplete: draw };
    gsap.to(ctl.current.target, { x: to.x, y: to.y, z: to.z, ...o }); gsap.to(camera.position, { x: end.x, y: end.y, z: end.z, ...o });
  };
  useEffect(() => { if (size.width) api.look(api.step, true); }, [size.width, size.height]);
  return <OrbitControls ref={ctl} makeDefault enableZoom={false} enablePan={false} enableDamping={!calm} minAzimuthAngle={-1.25} maxAzimuthAngle={1.25} minPolarAngle={0.25} maxPolarAngle={scene.up ? 2.5 : 1.5} rotateSpeed={0.7}
    onStart={() => gsap.killTweensOf([camera.position, ctl.current.target])} />;
}

function Pins({ pins, api, Z, scene }) {
  const v = useMemo(() => new THREE.Vector3(), []), { invalidate, gl } = useThree();
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    const L = [];
    for (const i in pins) if (pins[i]) {
      const t = scene.steps[api.step].tags[i]; if (!t) continue;
      v.set(...(typeof t[1] === "function" ? t[1](Z) : t[1])).project(camera);
      pins[i].style.visibility = outside(camera, v) ? "hidden" : ""; if (pins[i].style.visibility) continue;
      const half = pins[i].offsetWidth / 2 + 6;
      L.push({ el: pins[i], half, x: THREE.MathUtils.clamp((v.x + 1) / 2 * size.width, half, size.width - half), y: THREE.MathUtils.clamp((1 - v.y) / 2 * size.height, 18, size.height - 18) });
    }
    for (let k = 0; k < 8; k++) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { // 겹치면 위아래로 벌림
      const a = L[i], b = L[j], o = 33 - Math.abs(a.y - b.y);
      if (o > 0 && Math.abs(a.x - b.x) < a.half + b.half - 6) { const d = (a.y <= b.y ? 1 : -1) * o / 2; a.y -= d; b.y += d; }
    }
    for (const t of L) t.el.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,-50%)`;
  });
  useEffect(() => { // 움직이는 중이거나 불꽃처럼 계속 흔들리는 것이 있을 때만, 화면에 보일 때만 그림
    let seen = true, last = 0;
    const io = new IntersectionObserver(e => { seen = e[0].isIntersecting; api.tl?.paused(!seen); });
    io.observe(gl.domElement);
    api.draw = invalidate;
    const live = () => Z.fl > 0 || Z.fr > 0 || Z.flow > 0 || Z.spin > 0;
    const tick = t => { if (seen && !document.hidden && t - last > 0.031 && (api.tl?.isActive() || (!calm && live()))) { last = t; invalidate(); } };
    gsap.ticker.add(tick);
    return () => { io.disconnect(); gsap.ticker.remove(tick); };
  }, []);
  return null;
}

function Guide({ scene, steps, first, onStep, onReady, onLost }) {
  const [n, setN] = useState(first), [auto, setAuto] = useState(false), api = useRef({ step: first }).current, pins = useRef({}).current, Z = useMemo(() => ({ ...scene.start }), []);
  // all: 전체 재생. 움직임이 끝나고 설명을 읽을 시간이 지나면 다음 단계로 넘어간다.
  const play = (i, quick, all) => {
    api.step = i; onStep(i); setAuto(!!all); api.tl?.kill(); api.wait?.kill(); gsap.killTweensOf(Z);
    const st = scene.steps[i], tl = api.tl = gsap.timeline({ onUpdate: () => api.draw?.(), onComplete: () => api.draw?.() });
    tl.to(Z, { ...st.begin, duration: quick ? 0 : 0.6, ease: "power2.inOut" }); st.move(tl, Z);
    const read = 1.5 + steps[i].length * 0.075, next = () => { if (i + 1 < steps.length) { setN(i + 1); play(i + 1, false, true); } else setAuto(false); };
    if (calm) { tl.progress(1); if (all) api.wait = gsap.delayedCall(read, next); }
    else if (all) tl.to({}, { duration: Math.max(1.2, read - tl.duration()) }).add(next);
    api.look?.(i); api.draw?.();
  };
  const go = i => { setN(i); play(i); };
  const stop = () => { api.wait?.kill(); play(n); };
  const all = () => { setN(0); play(0, false, true); };
  useEffect(() => { play(first, true); const t = setTimeout(onReady, 120); return () => { clearTimeout(t); api.tl?.kill(); api.wait?.kill(); gsap.killTweensOf(Z); }; }, []);
  const Model = scene.Model;
  return <>
    <div className="g3-view">
      <Canvas shadows="percentage" dpr={[1, 1.75]} frameloop="demand" camera={{ fov: 32, near: 0.1, far: 60, position: scene.steps[first].eye }} gl={{ antialias: false }} onCreated={({ gl }) => { gl.domElement.style.cursor = "grab"; gl.domElement.addEventListener("webglcontextlost", onLost); }}>
        <color attach="background" args={["#eaf1fc"]} />
        <hemisphereLight args={["#ffffff", "#d9d2c4", 1]} />
        <directionalLight position={scene.up ? [-4, -3, 7] : [-4, 7, 6]} intensity={2.2} color="#fff5e4" castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.02} shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={6} shadow-camera-bottom={-5} />
        <ZC.Provider value={Z}><Model /></ZC.Provider>
        <Environment resolution={64} frames={1} environmentIntensity={0.7}><Lightformer intensity={2.5} position={[0, 5, 3]} scale={[10, 5, 1]} rotation-x={Math.PI / 2} /><Lightformer intensity={1.5} position={[-6, 2, 3]} scale={[4, 5, 1]} rotation-y={Math.PI / 2} /></Environment>
        <EffectComposer multisampling={0}><N8AO aoRadius={0.5} intensity={1.8} distanceFalloff={0.7} quality="medium" halfRes color="#33456f" /><Bloom mipmapBlur intensity={0.5} luminanceThreshold={1} /><ToneMapping mode={ToneMappingMode.NEUTRAL} /><SMAA /></EffectComposer>
        <Eye api={api} scene={scene} /><Pins pins={pins} api={api} Z={Z} scene={scene} />
      </Canvas>
      {scene.steps[n].tags.map((t, i) => <span key={n + "-" + i} ref={e => { if (e) pins[i] = e; else delete pins[i]; }} className="g3-pin" aria-hidden="true">{t[0]}</span>)}
      <span className="g3-tip">{mouse ? "끌어서 돌리고, 휠로 확대·축소하세요" : "끌어서 돌려 보세요"}</span>
    </div>
    <div className="g3-text" aria-live="polite"><b>{n + 1}</b><p>{steps[n]}</p></div>
    <div className="g3-bar">
      <button type="button" disabled={!n} onClick={() => go(n - 1)}>이전</button>
      <span className="g3-dots">{steps.map((_, i) => <button key={i} type="button" aria-label={i + 1 + "단계"} aria-current={i === n ? "step" : undefined} onClick={() => go(i)}>{i + 1}</button>)}</span>
      <button type="button" className={"all" + (auto ? " on" : "")} aria-pressed={auto} onClick={auto ? stop : all}>{auto ? "멈춤" : "전체 재생"}</button>
      <button type="button" className="again" onClick={() => play(n)}>다시 보기</button>
      <button type="button" className="next" disabled={n === steps.length - 1} onClick={() => go(n + 1)}>다음</button>
    </div>
  </>;
}

export function startGuides(Guard, canUse3D) {
  if (typeof ITEMS === "undefined") return;
  let ok; // 3D를 쓸 수 있는지는 처음 항목을 열 때 한 번만 확인
  for (const item of ITEMS) {
    const d = document.getElementById(item.id), list = d?.querySelector(".body ol");
    if (!list || SCENES[item.id]?.steps.length !== item.steps.length) continue;
    const steps = item.steps.map(t => t.replace(/<[^>]+>/g, ""));
    let box = null, root = null, first = 0, dead = false;
    const close = () => { if (!root) return; const r = root; root = null; box.classList.remove("ready"); box.style.minHeight = box.offsetHeight ? box.offsetHeight + "px" : ""; r.unmount(); };
    const fail = () => { if (!root) return; dead = true; root = null; box.remove(); }; // 3D가 안 되면 아래 그림만 보임
    const show = () => {
      if (root || dead) return;
      const r = root = createRoot(box.firstChild ?? box.appendChild(document.createElement("div")));
      r.render(<Guard onFail={fail}><Guide scene={compile(SCENES[item.id])} steps={steps} first={first} onStep={i => { first = i; }} onLost={() => { if (root === r) fail(); }} onReady={() => { if (root === r) { box.classList.add("ready"); box.style.minHeight = ""; } }} /></Guard>);
    };
    const open = () => {
      if (!d.open || box || matchMedia("print").matches || !(ok ??= canUse3D())) return;
      box = document.createElement("div");
      box.className = "guide3d"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "3D로 따라 하기");
      (list.previousElementSibling?.matches(".key") ? list.previousElementSibling : list).before(box);
      // 여러 항목을 열어도 화면 가까이 있는 것만 켜 둠(브라우저가 한꺼번에 켤 수 있는 3D 수가 정해져 있음)
      new IntersectionObserver(e => { e[e.length - 1].isIntersecting ? show() : close(); }, { rootMargin: "500px" }).observe(box);
    };
    d.addEventListener("toggle", open);
    open();
  }
}
