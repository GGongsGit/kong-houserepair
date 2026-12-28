import * as THREE from "three";

// 추녀가 들린 한옥 지붕. w,d는 처마 크기, rw는 용마루 길이, h는 높이
export function roofGeometry(w, d, rw, h, lift = 0.22) {
  const N = 36, T = 8, pos = [], col = [], idx = [];
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];
  const a = new THREE.Color("#4f7fdc"), b = new THREE.Color("#3a64bd");
  for (let s = 0; s < 4; s++) {
    const [x0, z0] = corners[s], [x1, z1] = corners[(s + 1) % 4], base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const u = i / N, ex = (x0 + (x1 - x0) * u) * w / 2, ez = (z0 + (z1 - z0) * u) * d / 2;
      const rx = (x0 + (x1 - x0) * u) * rw / 2, c = Math.pow(Math.abs(u * 2 - 1), 3);
      for (let j = 0; j <= T; j++) {
        const t = j / T;
        pos.push(ex + (rx - ex) * t, h * Math.pow(t, 1.55) + lift * c * (1 - t) ** 2, ez * (1 - t));
        const k = i % 2 ? a : b; // 기와 골
        col.push(k.r, k.g, k.b);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < T; j++) {
      const p = base + i * (T + 1) + j, q = p + T + 1;
      idx.push(p, q, p + 1, q, q + 1, p + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 아치문이 뚫린 석축
export function archBlock(w, h, d, aw, ah, taper = 0.12) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 - taper, 0); s.lineTo(w / 2 + taper, 0); s.lineTo(w / 2, h); s.lineTo(-w / 2, h); s.closePath();
  if (aw) {
    const p = new THREE.Path();
    p.moveTo(-aw / 2, 0.001); p.lineTo(-aw / 2, ah - aw / 2); p.absarc(0, ah - aw / 2, aw / 2, Math.PI, 0, true); p.lineTo(aw / 2, 0.001); p.closePath();
    s.holes.push(p);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 16 });
  g.translate(0, 0, -d / 2);
  return g;
}

// 곡선을 따라 성벽 조각과 여장(위쪽 톱니) 자리를 계산
export function wallParts(curve, count, ground) {
  const body = [], teeth = [], pts = curve.getSpacedPoints(count);
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[i + 1], x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, len = a.distanceTo(b);
    const yaw = Math.atan2(-(b.z - a.z), b.x - a.x), y = ground(x, z);
    body.push({ position: [x, y, z], rotation: [0, yaw, 0], len, tone: i % 3 });
    teeth.push({ position: [x, y, z], rotation: [0, yaw, 0], len });
  }
  return { body, teeth };
}

export function canvasTexture(w, h, draw) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// 돌을 쌓은 무늬
export const stoneTexture = (rx, ry) => {
  const t = canvasTexture(256, 128, (g, w, h) => {
    const tones = ["#e9eef8", "#dfe6f3", "#d5deee", "#e4e6ea"];
    g.fillStyle = "#b3bfd6"; g.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) for (let c = -1; c < 5; c++) {
      g.fillStyle = tones[(r * 3 + c * 5 + 8) % 4];
      g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 32 + 2, 60, 28);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
};

// 노란 바탕에 파란 띠를 두른 기구
export const balloonTexture = () => canvasTexture(1024, 512, (g, w, h) => {
  g.fillStyle = "#ffcf33"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#f8bd16"; for (let i = 0; i < 16; i += 2) g.fillRect(i * w / 16, 0, w / 16, h);
  g.fillStyle = "#2f62d4"; g.fillRect(0, h * 0.43, w, h * 0.17);
  g.fillStyle = "#fff"; g.fillRect(0, h * 0.415, w, h * 0.016); g.fillRect(0, h * 0.6, w, h * 0.016);
  g.font = "700 58px 'Malgun Gothic',sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
  for (let i = 0; i < 4; i++) g.fillText("수원", (i + 0.5) * w / 4, h * 0.516);
});
