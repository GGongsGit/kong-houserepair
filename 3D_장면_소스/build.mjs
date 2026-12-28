// 사용법: npm install 후  node build.mjs "집수리_매뉴얼.html 경로"
// src를 한 덩어리로 묶어 HTML의 <script id="fx"> 안에 넣는다. HTML 하나만 있어도 인터넷 없이 동작한다.
import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";

const page = process.argv[2] ?? "../집수리_매뉴얼.html";
const out = await build({
  entryPoints: ["src/main.jsx"], bundle: true, minify: true, write: false, format: "iife", target: "es2022",
  jsx: "transform", charset: "utf8", legalComments: "none", define: { "process.env.NODE_ENV": '"production"' },
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--");
const html = await readFile(page, "utf8");
const a = html.lastIndexOf('<script id="fx">'), b = html.indexOf("</script>", a);
if (a < 0 || b < 0) throw new Error('<script id="fx"> 자리가 없습니다.');
await writeFile(page, html.slice(0, a) + '<script id="fx">/* three, React Three Fiber, drei, React Postprocessing(MIT), postprocessing(Zlib), GSAP(gsap.com/standard-license) */\n' + js + "\n" + html.slice(b));
console.log("묶음 크기", Math.round(js.length / 1024) + "KB");
