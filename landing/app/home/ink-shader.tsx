"use client";

import { useEffect, useRef } from "react";
import { paintKatanas } from "./katanas";
import styles from "./home.module.css";

// Sumi ink spreading in water over two crossed katanas. Nothing goes past 38% ink, and the middle stays light for the words.
const FRAGMENT = `
precision highp float;
uniform vec2 size;
uniform float time;
uniform sampler2D swords;
uniform vec3 ink, paper;

// A hash without sin(), which leaves diagonal stripes on some graphics chips.
float hash(vec2 p) {
  vec3 s = fract(vec3(p.xyx) * 0.1031);
  s += dot(s, s.yzx + 33.33);
  return fract((s.x + s.y) * s.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
  return v;
}

void main() {
  float unit = min(size.x, size.y);

  vec2 at = gl_FragCoord.xy;
  vec2 uv = at / size;
  vec2 p = at / unit;
  float t = time * 0.035;
  float side = step(0.5, uv.x) * 7.3; // each side gets its own cloud of the same weight
  vec2 s = vec2(abs(at.x - size.x * 0.5) / unit, p.y) + side;
  vec2 q = vec2(fbm(s * 1.6 + t), fbm(s * 1.6 - t + 4.2));
  vec2 r = vec2(fbm(s * 2.2 + 3.0 * q + vec2(1.7, 9.2) + t), fbm(s * 2.2 + 3.0 * q + vec2(8.3, 2.8)));
  float n = fbm(s * 1.4 + 2.6 * r);

  // Ink gathers evenly at the left and right edges and fades towards the words in the middle.
  float edge = smoothstep(0.17, 0.5, abs(uv.x - 0.5));
  float wash = edge * (0.25 + 0.75 * smoothstep(0.36, 0.7, n));
  float rim = edge * smoothstep(0.035, 0.0, abs(n - 0.54)) * 0.4;
  float cloud = clamp(wash + rim, 0.0, 1.0) * 0.34;

  // Swords: faint behind the words, darker towards the corners.
  float blade = texture2D(swords, uv).r;
  float steel = blade * (0.11 + 0.2 * smoothstep(0.23, 0.48, abs(uv.x - 0.5)));

  float amount = min(max(cloud, steel), 0.38);
  vec3 colour = mix(paper, ink, amount);
  colour += (hash(gl_FragCoord.xy) - 0.5) * 0.025;
  gl_FragColor = vec4(colour, 1.0);
}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

export default function InkShader({ dark }: { dark: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current!;
    const gl = canvas.getContext("webgl");
    if (!gl) return; // No WebGL: the plain paper colour behind is enough.

    const program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, "attribute vec2 a; void main() { gl_Position = vec4(a, 0, 1); }"],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return console.error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const at = (name: string) => gl.getUniformLocation(program, name);
    const [size, time] = [at("size"), at("time")];
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, wrap, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.uniform3f(at("ink"), ...rgb(dark ? "#f5f5f7" : "#1d1d1f"));
    gl.uniform3f(at("paper"), ...rgb(dark ? "#0b0b0d" : "#fbfbfa"));

    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const scale = Math.min(devicePixelRatio, 1.5) * 0.8; // sharp enough for the blades
    let frame = 0;
    let painted = ""; // the size the swords were last drawn at, for this run
    let swell = 0;

    function draw(now: number) {
      const width = Math.round(canvas.clientWidth * scale);
      const height = Math.round(canvas.clientHeight * scale);
      // Also true on the first frame after a theme change, when the canvas keeps its size but the swords are not loaded yet.
      if (painted !== `${width}x${height}`) {
        painted = `${width}x${height}`;
        canvas.width = width;
        canvas.height = height;
        gl!.viewport(0, 0, width, height);
        gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.LUMINANCE, gl!.LUMINANCE, gl!.UNSIGNED_BYTE, paintKatanas(width, height));
      }
      gl!.uniform2f(size, width, height);
      gl!.uniform1f(time, still ? 40 : 40 + now / 1000);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      if (!still) frame = requestAnimationFrame(draw);
    }

    const redraw = new ResizeObserver(() => still && draw(0));
    redraw.observe(canvas);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      redraw.disconnect();
    };
  }, [dark]);

  return <canvas ref={ref} className={styles.shader} aria-hidden="true" />;
}
