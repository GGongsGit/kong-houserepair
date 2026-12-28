// 마우스 휠로 확대, 축소. 마우스가 가리키는 곳을 중심으로 커지고 작아진다.
// 카메라는 그대로 두고 보이는 범위만 바꾸므로 단계가 넘어가며 카메라가 움직이는 중에도 쓸 수 있다.
import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import gsap from "gsap";

const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mouse = matchMedia("(hover: hover)").matches; // 휠 안내는 마우스를 쓰는 기기에서만

export function useWheelZoom(near = 3.5, far = 0.65) {
  const { camera, size, gl, invalidate } = useThree();
  const now = useRef({ x: 0, y: 0, s: 1 }).current, goal = useRef({ x: 0, y: 0, s: 1 }).current, dim = useRef(size); // s: 원래 화면에 견준 보이는 범위
  dim.current = size;
  const draw = () => {
    const { width: w, height: h } = dim.current;
    if (Math.abs(now.s - 1) < 1e-3 && goal.s === 1) camera.clearViewOffset(); else camera.setViewOffset(w, h, now.x * w, now.y * h, now.s * w, now.s * h);
    invalidate();
  };
  const run = d => gsap.to(now, { ...goal, duration: calm ? 0 : d, ease: "power2.out", overwrite: true, onUpdate: draw, onComplete: draw });
  useEffect(() => {
    const el = gl.domElement.closest(".g3-view,.house"); if (!el) return;
    const wheel = e => {
      if (!e.deltaY) return;
      e.preventDefault();
      const r = gl.domElement.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
      const step = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 33 : 1) * (e.ctrlKey ? 5 : 1)));
      let s = Math.min(1 / far, Math.max(1 / near, goal.s * Math.exp(step * 0.0015)));
      if (Math.abs(s - 1) < 0.03) s = 1;
      const put = (p, f) => s >= 1 ? (1 - s) / 2 : Math.min(1 - s, Math.max(0, p + f * (goal.s - s)));
      goal.x = put(goal.x, fx); goal.y = put(goal.y, fy); goal.s = s; run(0.25);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { el.removeEventListener("wheel", wheel); gsap.killTweensOf(now); };
  }, []);
  return quick => { if (goal.s === 1 && now.s === 1) return; goal.x = goal.y = 0; goal.s = 1; run(quick ? 0 : 0.9); };
}
// 확대했을 때 화면 밖으로 나간 이름표는 감춤
export const outside = (camera, v) => !!camera.view?.enabled && (Math.abs(v.x) > 1 || Math.abs(v.y) > 1);
