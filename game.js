'use strict';
// 瓶中世界 · 漂在海上的手工玻璃瓶，瓶里是三关横版平台
// 全部用代码生成：three.js 渲染，Canvas 画贴图，WebAudio 出音效和配乐，没有任何外部素材。

// ---------- 尺寸 ----------
const B = 0.09, COLS = 40, ROWS = 9;
const X0 = -1.8, Y0 = -0.45, DEPTH = 0.34, GROUND_DEPTH = 0.56, BOTTLE_R = 0.55;
const GRAV = 32 * B, JUMP = 15 * B, SPEED = 5.2 * B, SPRING = 19 * B;

// ---------- 关卡 ----------
// R([[列, '字符'], [[起,止], '字符'], ...]) 拼一行，列从 0 开始
const R = (items) => {
  const a = new Array(COLS).fill('.');
  for (const [c, ch] of items) {
    if (typeof c === 'number') a[c] = ch; else for (let i = c[0]; i <= c[1]; i++) a[i] = ch;
  }
  return a.join('');
};
// 字符：G 地面 B 砖 ? 问号砖 P 水管 o 金币 e 敌人 S 尖刺 J 弹簧 K 存档点 F 旗杆 . 空
// plats：移动平台中心的活动范围（列）；patrol：敌人的巡逻范围（格）
const LEVELS = [
  {
    name: '黄昏', key: 0, bpm: 118,
    theme: {
      tint: [1.0, 1.0, 1.0], hor: [1.0, 0.60, 0.34], zen: [0.14, 0.32, 0.52], glow: [1.0, 0.72, 0.42],
      deep: [0.02, 0.13, 0.19], shallow: [0.09, 0.36, 0.42], sun: [-0.5, 0.22, -0.83],
      keyCol: 0xfff0d8, keyInt: 2.1, hemiSky: 0xfff4e0, hemiGround: 0x3a2e22, hemiInt: 1.25, stars: 0.3, glass: 0xbfe6d8,
    },
    plats: [], patrol: { 12: 1.6, 22: 2.0 },
    rows: [
      R([]), R([]), R([]), R([]),
      R([[6, '?'], [7, 'B'], [8, '?'], [14, 'o'], [15, 'o'], [16, 'o'], [[26, 28], 'B']]),
      R([[26, 'B'], [27, '?'], [28, 'B']]),
      R([]),
      R([[12, 'e'], [22, 'e'], [33, 'S'], [38, 'F']]),
      R([[[0, 16], 'G'], [[19, 39], 'G']]),
    ],
  },
  {
    name: '夜航', key: -3, bpm: 126,
    theme: {
      tint: [0.62, 0.74, 1.0], hor: [0.14, 0.20, 0.38], zen: [0.03, 0.06, 0.16], glow: [0.05, 0.07, 0.12],
      deep: [0.01, 0.035, 0.09], shallow: [0.05, 0.14, 0.26], sun: [-0.22, 0.07, -0.97],
      keyCol: 0xc4d8ff, keyInt: 1.9, hemiSky: 0x9db8ff, hemiGround: 0x18223a, hemiInt: 1.2, stars: 1.0, glass: 0xa8d0f0, moon: true,
    },
    plats: [[23, 25]], patrol: { 9: 2.0, 32: 1.2 },
    rows: [
      R([]), R([]), R([]), R([]),
      R([[5, '?'], [6, 'B'], [7, '?'], [16, 'o'], [17, 'o'], [30, 'B'], [31, '?'], [32, 'B']]),
      R([[15, 'o'], [18, 'o'], [[36, 37], 'B']]),
      R([[[36, 37], 'B']]),
      R([[9, 'e'], [20, 'K'], [28, 'S'], [29, 'S'], [32, 'e'], [34, 'J'], [39, 'F']]),
      R([[[0, 11], 'G'], [[14, 21], 'G'], [[26, 39], 'G']]),
    ],
  },
  {
    name: '晨曦', key: 2, bpm: 134,
    theme: {
      tint: [1.0, 0.90, 0.94], hor: [1.0, 0.74, 0.72], zen: [0.36, 0.56, 0.82], glow: [1.0, 0.86, 0.76],
      deep: [0.05, 0.20, 0.28], shallow: [0.20, 0.50, 0.56], sun: [0.55, 0.16, -0.82],
      keyCol: 0xffe6dc, keyInt: 2.0, hemiSky: 0xfff0f0, hemiGround: 0x40302c, hemiInt: 1.3, stars: 0.0, glass: 0xd6e8e0,
    },
    plats: [[17, 19], [32, 34]], patrol: { 4: 1.4, 29: 1.0 },
    rows: [
      R([]), R([]), R([]),
      R([[17, 'o'], [18, 'o']]),
      R([[12, '?'], [13, 'B'], [14, '?'], [20, 'o'], [21, 'o'], [30, 'o'], [31, 'o'], [[37, 38], 'B']]),
      R([[9, 'o'], [10, 'o'], [[37, 38], 'B']]),
      R([[[37, 38], 'B']]),
      R([[4, 'e'], [15, 'K'], [22, 'S'], [23, 'S'], [29, 'e'], [35, 'J'], [39, 'F']]),
      R([[[0, 8], 'G'], [[11, 15], 'G'], [[20, 25], 'G'], [[28, 30], 'G'], [[35, 39], 'G']]),
    ],
  },
];
LEVELS.forEach((lv, n) => lv.rows.forEach((row, k) => {
  if (row.length !== COLS) throw new Error('关卡 ' + n + ' 第 ' + k + ' 行长度 ' + row.length);
}));

let L = 0, grid = [];
const cell = (i, j) => (i < 0 || i >= COLS || j < 0 || j >= ROWS) ? '.' : grid[j][i];
const isSolid = (i, j) => { const c = cell(i, j); return c === 'G' || c === 'B' || c === '?' || c === 'P' || c === 'X'; };
const cx = (i) => X0 + (i + 0.5) * B;
const cy = (j) => Y0 + (j + 0.5) * B;

// ---------- 渲染器 ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400);
const hemi = new THREE.HemisphereLight(0xfff4e0, 0x3a2e22, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 2.1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -3.3, right: 3.3, top: 1.5, bottom: -1.5, near: 0.5, far: 12 });
sun.shadow.bias = -0.0008; scene.add(sun);
const fill = new THREE.DirectionalLight(0x9fc4ff, 0.5);
fill.position.set(2.5, 1.5, 2.0); scene.add(fill);

// ---------- 贴图 ----------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function speckle(g, w, h, n, colors, s) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    const r = 1 + ((i * 7919) % s);
    g.fillRect((i * 3571) % w, (i * 2909) % h, r, r);
  }
}
const texBrick = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#b9671f'; g.fillRect(0, 0, w, h);
  const bh = 64, bw = 128;
  for (let y = 0; y < h; y += bh) for (let x = -bw; x < w; x += bw) {
    const ox = x + (y / bh % 2) * bw / 2;
    g.fillStyle = '#c9742a'; g.fillRect(ox + 5, y + 5, bw - 10, bh - 10);
    g.fillStyle = 'rgba(255,230,190,.35)'; g.fillRect(ox + 5, y + 5, bw - 10, 6);
    g.fillStyle = 'rgba(60,25,5,.30)'; g.fillRect(ox + 5, y + bh - 11, bw - 10, 6);
    g.fillStyle = 'rgba(60,25,5,.22)'; g.fillRect(ox + bw - 11, y + 5, 6, bh - 10);
  }
  g.fillStyle = '#7d4312';
  for (let y = 0; y < h; y += bh) g.fillRect(0, y, w, 5);
  for (let y = 0; y < h; y += bh) for (let x = (y / bh % 2) * bw / 2; x < w; x += bw) g.fillRect(x, y, 5, bh);
  speckle(g, w, h, 260, ['rgba(255,220,170,.18)', 'rgba(50,20,5,.18)'], 5);
});
const texQ = canvasTex(256, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, '#ffcf3d'); gr.addColorStop(1, '#e39d12');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#9a5f06'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
  g.strokeStyle = 'rgba(255,245,190,.6)'; g.lineWidth = 5; g.strokeRect(18, 18, w - 36, h - 36);
  g.fillStyle = '#6b4204';
  for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  g.font = 'bold 170px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(90,50,0,.55)'; g.fillText('?', w / 2 + 7, h / 2 + 16);
  g.fillStyle = '#fff6d8'; g.fillText('?', w / 2, h / 2 + 8);
  speckle(g, w, h, 140, ['rgba(255,255,220,.20)', 'rgba(120,70,0,.14)'], 4);
});
const texQUsed = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8f7248'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#5f4a2c'; g.lineWidth = 14; g.strokeRect(7, 7, w - 14, h - 14);
  g.fillStyle = '#5f4a2c';
  for (const [x, y] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) { g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
  speckle(g, w, h, 200, ['rgba(255,230,190,.14)', 'rgba(40,25,10,.18)'], 5);
});
const texGrass = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#4caf3f'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = ['#3d9432', '#66c858', '#2f7d27', '#7ad66a'][i % 4];
    g.fillRect((i * 3571) % w, (i * 2909) % h, 3 + (i % 5), 6 + (i % 9));
  }
});
const texDirt = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#8b5a2b'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    g.fillStyle = ['#6f4520', '#a06c38', '#5b3718', '#b07c44'][i % 4];
    const r = 5 + (i % 12);
    g.beginPath(); g.ellipse((i * 3571) % w, (i * 2909) % h, r, r * 0.7, i, 0, 7); g.fill();
  }
});
const texGroundSide = canvasTex(256, 256, (g, w, h) => {
  g.drawImage(texDirt.image, 0, 0);
  g.fillStyle = '#4caf3f'; g.fillRect(0, 0, w, 58);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = ['#3d9432', '#66c858', '#2f7d27'][i % 3];
    const x = (i * 97) % w;
    g.beginPath(); g.moveTo(x, 58); g.lineTo(x + 10, 58 + 14 + (i % 16)); g.lineTo(x + 20, 58); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 58, w, 8);
});
const texPipe = canvasTex(128, 256, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, '#1f7a2c'); gr.addColorStop(0.25, '#5fd06d'); gr.addColorStop(0.5, '#35a043'); gr.addColorStop(1, '#1a6425');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
  speckle(g, w, h, 120, ['rgba(255,255,255,.10)', 'rgba(0,40,0,.16)'], 4);
});

const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.85 }, o));
const matBrick = std({ map: texBrick });
const matQ = std({ map: texQ, roughness: 0.55 });
const matQUsed = std({ map: texQUsed });
const matGrass = std({ map: texGrass, roughness: 0.95 });
const matDirt = std({ map: texDirt, roughness: 0.95 });
const matGroundSide = std({ map: texGroundSide, roughness: 0.9 });
const matPipe = std({ map: texPipe, roughness: 0.35, metalness: 0.15 });
const matCoin = std({ color: 0xffcf33, roughness: 0.25, metalness: 0.7, emissive: 0x6a4500 });
const matSpike = std({ color: 0xc9d2d8, roughness: 0.3, metalness: 0.8 });
const matSpring = std({ color: 0xe2483a, roughness: 0.4, metalness: 0.3 });
const matPlat = std({ color: 0x8f6a3a, roughness: 0.6, metalness: 0.2 });
const TINTED = [matBrick, matQ, matQUsed, matGrass, matDirt, matGroundSide, matPipe];

function roundedBox(w, h, d, r, seg) {
  const g = new THREE.BoxGeometry(w, h, d, seg || 4, seg || 4, seg || 4);
  const p = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    v.sub(c).normalize().multiplyScalar(r).add(c);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
const shadow = (m, cast, recv) => { m.castShadow = cast !== false; m.receiveShadow = recv !== false; return m; };

// ---------- 瓶子 ----------
const profile = [
  [0.00, -2.05], [0.30, -2.05], [0.45, -2.00], [0.52, -1.95], [0.55, -1.85],
  [0.55, 1.85], [0.52, 1.98], [0.42, 2.12], [0.26, 2.22], [0.20, 2.32],
  [0.19, 2.62], [0.215, 2.64], [0.215, 2.68],
].map(([r, x]) => new THREE.Vector2(r, x));
const bottleGeo = new THREE.LatheGeometry(profile, 128);
const glassMat = new THREE.ShaderMaterial({
  uniforms: { uTint: { value: new THREE.Color(0xbfe6d8) }, uLight: { value: new THREE.Vector3(-0.5, 0.8, 0.6).normalize() } },
  vertexShader: `
    varying vec3 vN; varying vec3 vV; varying vec3 vO;
    void main(){
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vN = normalize(mat3(modelMatrix) * normal);
      vV = normalize(cameraPosition - wp.xyz);
      vO = position;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
  fragmentShader: `
    uniform vec3 uTint; uniform vec3 uLight;
    varying vec3 vN; varying vec3 vV; varying vec3 vO;
    float hash(vec3 p){ p = fract(p * 0.3183099 + vec3(.1, .2, .3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vnoise(vec3 x){
      vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
    }
    void main(){
      vec3 V = normalize(vV);
      vec3 q = vO;
      // 手工玻璃：环向波纹 + 不规则起伏，把法线打歪
      float ring = sin(q.x * 34.0 + vnoise(q * 2.6) * 7.0);
      float wav = vnoise(q * vec3(7.0, 4.0, 4.0)) - 0.5;
      float wav2 = vnoise(q * vec3(19.0, 11.0, 11.0)) - 0.5;
      vec3 N = normalize(vN + vec3(ring * 0.16 + wav * 0.34 + wav2 * 0.12, wav * 0.20 + wav2 * 0.10, wav * 0.20 + wav2 * 0.10));
      float f = pow(1.0 - abs(dot(N, V)), 2.4);
      float spec = pow(max(dot(reflect(-uLight, N), V), 0.0), 46.0);
      float spec2 = pow(max(dot(reflect(normalize(vec3(0.6, 0.3, 0.7)), N), V), 0.0), 90.0);
      vec3 g3 = q * 26.0; float bub = step(0.955, hash(floor(g3))) * smoothstep(0.22, 0.06, length(fract(g3) - 0.5));   // 气泡
      float scr = smoothstep(0.90, 1.0, vnoise(vec3(q.x * 1.6, q.y * 70.0, q.z * 70.0)));                              // 划痕
      float dust = smoothstep(0.35, 0.85, vnoise(q * 3.1)) * 0.10 + smoothstep(0.1, -0.5, q.y) * 0.10;                // 灰尘、底部加厚
      float a = clamp(0.045 + f * 0.60 + spec + spec2 * 0.7 + bub * 0.55 + scr * 0.22 + dust, 0.0, 1.0);
      vec3 col = uTint * (0.26 + 0.74 * f) + vec3(1.0) * (spec * 0.9 + spec2 * 0.6 + bub * 0.8 + scr * 0.35);
      gl_FragColor = vec4(pow(col, vec3(2.2)), a);
    }`,
  transparent: true, depthWrite: false,
});
const bottleBack = new THREE.Mesh(bottleGeo, glassMat.clone());
bottleBack.material.side = THREE.BackSide; bottleBack.renderOrder = 2;
const bottleFront = new THREE.Mesh(bottleGeo, glassMat.clone());
bottleFront.material.side = THREE.FrontSide; bottleFront.renderOrder = 3;
const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.168, 0.158, 0.24, 40), std({ color: 0xb08a5a, roughness: 0.95 }));
cork.rotation.z = -Math.PI / 2; cork.position.set(2.62, 0, 0); shadow(cork);
// 瓶子里的一切挂在同一个组里，随波浮动
const rig = new THREE.Group(); scene.add(rig);
for (const m of [bottleBack, bottleFront]) { m.rotation.z = -Math.PI / 2; rig.add(m); }
rig.add(cork);

// ---------- 天空、海 ----------
const SKY_GLSL = `
uniform vec3 uSun, uHor, uZen, uGlow;
vec3 skyColor(vec3 d){
  float y = max(d.y, 0.0);
  vec3 c = mix(uHor, uZen, pow(y, 0.42));
  float s = max(dot(d, uSun), 0.0);
  c += uGlow * (pow(s, 700.0) * 8.0 + pow(s, 30.0) * 0.55 + pow(s, 5.0) * 0.20);
  return c;
}`;
const skyU = { uSun: { value: new THREE.Vector3() }, uHor: { value: new THREE.Vector3() }, uZen: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Vector3() } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 48, 24), new THREE.ShaderMaterial({
  uniforms: skyU,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: SKY_GLSL + `varying vec3 vD; void main(){ gl_FragColor = vec4(pow(skyColor(normalize(vD)), vec3(2.2)), 1.0); }`,
  side: THREE.BackSide, depthWrite: false,
}));
sky.renderOrder = -1; scene.add(sky);
const skyStarsGeo = new THREE.BufferGeometry();
{
  const a = [];
  for (let i = 0; i < 700; i++) { const t = Math.random() * 6.283, p = Math.random() * 1.35; a.push(Math.cos(t) * Math.cos(p) * 110, Math.sin(p) * 110 + 4, Math.sin(t) * Math.cos(p) * 110); }
  skyStarsGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
}
const skyStars = new THREE.Points(skyStarsGeo,
  new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, transparent: true, opacity: 0.3, depthWrite: false }));
skyStars.renderOrder = -0.5; scene.add(skyStars);

const oceanGeo = new THREE.PlaneGeometry(160, 160, 240, 240);
oceanGeo.rotateX(-Math.PI / 2);
const oceanU = { uTime: { value: 0 }, uBottle: { value: new THREE.Vector3() }, uDeep: { value: new THREE.Vector3() }, uShallow: { value: new THREE.Vector3() } };
const oceanMat = new THREE.ShaderMaterial({
  uniforms: Object.assign({}, skyU, oceanU),
  vertexShader: `
    uniform float uTime; uniform vec3 uBottle;
    varying vec3 vW; varying vec3 vN; varying float vH;
    void wave(vec2 q, vec2 d, float f, float a, float sp, inout float h, inout vec2 g){
      float ph = dot(q, d) * f + uTime * sp;
      h += a * sin(ph); g += a * f * cos(ph) * d;
    }
    void main(){
      vec4 w = modelMatrix * vec4(position, 1.0);
      vec2 q = w.xz;                                  // 波浪相位锚在世界坐标：瓶子漂，海浪相对它往后走
      float h = 0.0; vec2 g = vec2(0.0);
      wave(q, vec2(1.0, 0.3), 1.1, 0.10, 0.9, h, g);
      wave(q, vec2(-0.4, 1.0), 1.7, 0.06, 1.3, h, g);
      wave(q, vec2(0.7, -0.6), 3.1, 0.03, 2.1, h, g);
      wave(q, vec2(-0.9, 0.2), 5.3, 0.015, 2.9, h, g);
      float calm = mix(0.22, 1.0, smoothstep(0.5, 2.6, length((q - uBottle.xz) * vec2(0.55, 1.4))));
      h *= calm; g *= calm;
      w.y += h; vH = h;
      vN = normalize(vec3(-g.x, 1.0, -g.y));
      vW = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: SKY_GLSL + `
    uniform float uTime; uniform vec3 uBottle, uDeep, uShallow;
    varying vec3 vW; varying vec3 vN; varying float vH;
    void main(){
      vec3 N = normalize(vN);
      vec2 fq = vW.xz * 7.0;
      N = normalize(N + vec3(sin(fq.x * 1.3 + uTime * 1.9) * 0.05, 0.0, cos(fq.y * 1.7 - uTime * 1.6) * 0.05));
      vec3 V = normalize(cameraPosition - vW);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
      vec3 R = reflect(-V, N); R.y = abs(R.y);
      vec3 base = mix(uDeep, uShallow, clamp(vH * 3.5 + 0.45, 0.0, 1.0));
      vec3 col = mix(base, skyColor(R), clamp(fres * 0.9, 0.0, 1.0));
      col += uGlow * pow(max(dot(R, uSun), 0.0), 180.0) * 1.6;
      float d = length((vW.xz - uBottle.xz) * vec2(0.52, 1.35));
      float foam = smoothstep(1.25, 0.82, d) * (0.55 + 0.45 * sin(d * 20.0 - uTime * 2.2));
      col = mix(col, vec3(0.92, 0.96, 0.96), clamp(foam, 0.0, 1.0) * 0.55);
      float dist = length(vW.xz - cameraPosition.xz);
      vec3 hd = normalize(vec3(vW.x - cameraPosition.x, 0.02, vW.z - cameraPosition.z));
      col = mix(col, skyColor(hd), smoothstep(30.0, 70.0, dist));
      gl_FragColor = vec4(pow(col, vec3(2.2)), 1.0);
    }`,
});
const ocean = new THREE.Mesh(oceanGeo, oceanMat);
ocean.frustumCulled = false; scene.add(ocean);

// 夜航关天上的月亮：不画月面，只有一团柔光——亮核 + 光晕
const MOON_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const skyMoon = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.ShaderMaterial({
  uniforms: { uColor: { value: new THREE.Color(0xdbe6ff) } },
  vertexShader: MOON_VS,
  fragmentShader: `
    uniform vec3 uColor; varying vec2 vUv;
    void main(){ vec2 c = vUv - 0.5; float r = length(c) * 2.0;
      float core = exp(-r * r * 55.0);                       // 亮核
      float halo = exp(-r * r * 2.0) * 0.20;                 // 光晕
      float a = (core * 0.95 + halo) * (1.0 - smoothstep(0.3, 1.0, r));
      gl_FragColor = vec4(pow(uColor, vec3(2.2)) * a, 1.0); }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
}));
skyMoon.renderOrder = -0.8;
const moonSky = new THREE.Group(); scene.add(moonSky);
moonSky.add(skyMoon);

// 远处的岛和灯塔
const far = new THREE.Group(); scene.add(far);
{
  const isle = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 16), std({ color: 0x2a3a2e, roughness: 1 }));
  isle.scale.set(1.7, 0.22, 1); isle.position.set(-20, -0.25, -34); far.add(isle);
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 3.8, 20), std({ color: 0xd8d2c4, roughness: 0.8 }));
  tower.position.set(-20, 1.9, -34); far.add(tower);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.8, 20), std({ color: 0xa8402e, roughness: 0.8 }));
  roof.position.set(-20, 4.2, -34); far.add(roof);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), new THREE.MeshBasicMaterial({ color: 0xfff0b0 }));
  lamp.position.set(-20, 3.7, -34); far.add(lamp); far.userData.lamp = lamp;
}
// 海鸥
const birds = [];
for (let i = 0; i < 6; i++) {
  const g = new THREE.Group();
  const wm = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, side: THREE.DoubleSide });
  const wl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), wm); wl.position.x = -0.45;
  const wr = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.22), wm); wr.position.x = 0.45;
  const l = new THREE.Group(); l.add(wl); const r = new THREE.Group(); r.add(wr);
  g.add(l, r); g.userData = { l, r, sp: 1.6 + (i % 3) * 0.5, ph: i * 1.7 };
  g.position.set(-40 + i * 13, 6 + (i % 4) * 1.8, -18 - (i % 3) * 8);
  g.scale.setScalar(2.0); scene.add(g); birds.push(g);
}

// ---------- 瓶里的世界 ----------
const world = new THREE.Group(); rig.add(world);       // 常驻景物
const tiles = new THREE.Group(); rig.add(tiles);       // 每关重建
const tileMeshes = new Map();
const key = (i, j) => i + ',' + j;
const boxGeo = roundedBox(B, B, DEPTH, B * 0.06, 3);
const groundGeo = new THREE.BoxGeometry(B, B, GROUND_DEPTH);
const coinGeo = new THREE.CylinderGeometry(B * 0.36, B * 0.36, B * 0.1, 28);
coinGeo.rotateX(Math.PI / 2);
let coins = [], enemies = [], spikes = [], springs = [], platforms = [];
let flag = null, checkpoint = null;

// 瓶底的土
{
  const half = Math.sqrt(BOTTLE_R * BOTTLE_R - Y0 * Y0);
  const sh = new THREE.Shape();
  sh.absarc(0, 0, BOTTLE_R - 0.004, Math.atan2(Y0, -half), Math.atan2(Y0, half), false);
  sh.closePath();
  const len = 3.66;
  const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 32 });
  geo.rotateY(-Math.PI / 2); geo.translate(len / 2, 0, 0);
  world.add(shadow(new THREE.Mesh(geo, matDirt), false, true));
}
// 远景：山、云、月亮、星星、灌木、花草
const hillMat = std({ color: 0x2f8a3a, roughness: 0.95 });
for (const [x, r, h] of [[-1.35, 0.26, 0.22], [-0.55, 0.34, 0.30], [0.35, 0.30, 0.26], [1.25, 0.24, 0.20]]) {
  const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 32), hillMat);
  hill.position.set(x, Y0 + B + h / 2 - 0.02, -0.46); hill.scale.z = 0.3; world.add(hill);
}
const cloudMat = std({ color: 0xffffff, roughness: 1 });
for (const [x, y, s] of [[-1.3, 0.36, 1.0], [-0.4, 0.43, 0.8], [0.5, 0.35, 1.1], [1.35, 0.41, 0.75]]) {
  const g = new THREE.Group();
  for (const [dx, dy, r] of [[0, 0, 0.09], [0.09, -0.01, 0.07], [-0.09, -0.012, 0.065], [0.04, 0.035, 0.06]]) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(r * s, 20, 14), cloudMat);
    sp.position.set(dx * s, dy * s, 0); sp.scale.z = 0.6; g.add(sp);
  }
  g.position.set(x, y, -0.22); world.add(g);
}
const inStars = [];
for (let k = 0; k < 30; k++) {
  const st = new THREE.Mesh(new THREE.CircleGeometry(0.004 + (k % 3) * 0.002, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  st.position.set(-1.7 + (k * 0.137) % 3.4, 0.30 + (k * 0.071) % 0.22, -0.52); world.add(st); inStars.push(st);
}
const moon = new THREE.Mesh(new THREE.CircleGeometry(0.075, 40), new THREE.MeshBasicMaterial({ color: 0xfff3c9 }));
moon.position.set(1.05, 0.36, -0.5); world.add(moon);
const bushMat = std({ color: 0x3c9a44, roughness: 0.95 });
for (let k = 0; k < 16; k++) {
  const x = -1.7 + (k * 0.231) % 3.4, bush = new THREE.Group();
  for (const [dx, r] of [[0, 0.045], [0.04, 0.035], [-0.04, 0.033]]) {
    const sp = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), bushMat);
    sp.position.set(dx, r * 0.8, 0); bush.add(sp);
  }
  bush.position.set(x, Y0 + B, -0.30 - (k % 3) * 0.05); world.add(bush);
}
const tuftMat = std({ color: 0x5cc04e, roughness: 0.95 });
for (let k = 0; k < 40; k++) {
  const x = -1.75 + (k * 0.0893) % 3.5, z = 0.12 + (k % 5) * 0.045;
  const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.03 + (k % 3) * 0.008, 5), tuftMat);
  tuft.position.set(x, Y0 + B + 0.015, z); world.add(tuft);
  if (k % 4 === 0) {
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.007, 8, 6), std({ color: [0xff6b8a, 0xffe066, 0xffffff][k % 3] }));
    fl.position.set(x + 0.02, Y0 + B + 0.035, z); world.add(fl);
  }
}
// 瓶里的浮尘
const dust = new THREE.Points(
  (() => {
    const a = [], s = [];
    for (let i = 0; i < 70; i++) { a.push(-1.75 + Math.random() * 3.5, -0.35 + Math.random() * 0.75, -0.3 + Math.random() * 0.6); s.push(Math.random(), Math.random(), Math.random()); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(s, 3));
    return g;
  })(),
  new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPx: { value: 400 } },
    vertexShader: `attribute vec3 aSeed; uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position;
        p.x += sin(uTime * 0.21 + aSeed.x * 6.28) * 0.10; p.y += sin(uTime * 0.17 + aSeed.y * 6.28) * 0.07; p.z += cos(uTime * 0.19 + aSeed.z * 6.28) * 0.07;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * (0.004 + aSeed.x * 0.006) / max(-mv.z, 0.1); vA = 0.35 + 0.65 * aSeed.y; }`,
    fragmentShader: `varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(1.0, 0.92, 0.75) * smoothstep(1.0, 0.0, r) * vA * 0.5, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
rig.add(dust);

// ---------- 主角 ----------
const player = {
  x: X0 + 1.5 * B, y: Y0 + B, vx: 0, vy: 0, w: B * 0.72, h: B * 0.86,
  onGround: false, coyote: 0, buffer: 0, face: 1, dead: 0, win: false, walk: 0, ride: null, jumping: false,
};
const hero = new THREE.Group();
{
  const body = shadow(new THREE.Mesh(roundedBox(B * 0.72, B * 0.62, B * 0.58, B * 0.12, 4), std({ color: 0xff8a3d, roughness: 0.5 })));
  body.position.y = B * 0.36; hero.add(body);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(B * 0.74, B * 0.08, B * 0.6), std({ color: 0x5a2f12, roughness: 0.7 }));
  belt.position.y = B * 0.2; hero.add(belt);
  const hat = shadow(new THREE.Mesh(roundedBox(B * 0.78, B * 0.2, B * 0.64, B * 0.06, 3), std({ color: 0x1f8f86, roughness: 0.55 })));
  hat.position.y = B * 0.76; hero.add(hat);
  const brim = shadow(new THREE.Mesh(roundedBox(B * 0.5, B * 0.07, B * 0.34, B * 0.03, 2), std({ color: 0x166b64, roughness: 0.55 })));
  brim.position.set(B * 0.2, B * 0.69, 0); hero.add(brim);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(B * 0.09, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    eye.position.set(sx * B * 0.16 + B * 0.12, B * 0.47, B * 0.29); hero.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(B * 0.048, 12, 10), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
    pupil.position.set(sx * B * 0.16 + B * 0.15, B * 0.47, B * 0.35); hero.add(pupil);
  }
  for (const sx of [-1, 1]) {
    const foot = shadow(new THREE.Mesh(roundedBox(B * 0.26, B * 0.13, B * 0.32, B * 0.04, 2), std({ color: 0x5a2f12, roughness: 0.8 })));
    foot.position.set(sx * B * 0.2, B * 0.065, B * 0.05); hero.add(foot);
    hero.userData[sx < 0 ? 'footL' : 'footR'] = foot;
  }
  world.add(hero);
}

// ---------- 声音 ----------
let actx = null, muted = false, musicOn = false;
function startAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
  musicOn = true; music.next = actx.currentTime + 0.1;
}
function tone(freq, t, dur, type, gain, slide) {
  if (!actx || muted) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(gain || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
}
const beep = (freq, dur, type, gain, slide) => { if (actx) tone(freq, actx.currentTime, dur, type, gain, slide); };
const sfx = {
  jump: () => beep(330, 0.14, 'square', 0.045, 2.1),
  coin: () => { beep(988, 0.07, 'square', 0.05); setTimeout(() => beep(1319, 0.22, 'square', 0.05), 70); },
  brick: () => beep(140, 0.09, 'square', 0.06, 0.6),
  bump: () => beep(200, 0.06, 'square', 0.05, 0.7),
  stomp: () => beep(260, 0.12, 'square', 0.05, 0.45),
  spring: () => beep(220, 0.25, 'triangle', 0.07, 3.2),
  die: () => beep(420, 0.55, 'triangle', 0.07, 0.2),
  check: () => { beep(660, 0.09, 'square', 0.05); setTimeout(() => beep(880, 0.16, 'square', 0.05), 90); },
  win: () => [523, 659, 784, 1047, 1319].forEach((f, k) => setTimeout(() => beep(f, 0.24, 'square', 0.05), k * 110)),
};

// 配乐：三关各一条。八小节循环，每小节 8 个八分音符；和弦是相对 C 的半音
const music = { step: 0, next: 0, song: null };
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]];      // C  G  Am  F
const SONGS = [
  { key: 0, bpm: 118, prog: [0, 1, 2, 3, 0, 1, 3, 1],                    // 黄昏：C 大调 I–V–vi–IV
    mel: [[76, 79, 84, 79, 76, 79, 84, 0], [74, 79, 83, 79, 74, 79, 83, 0],
          [72, 76, 81, 76, 72, 76, 81, 0], [72, 77, 81, 77, 72, 77, 81, 79],
          [76, 79, 84, 79, 76, 79, 84, 0], [74, 79, 83, 79, 74, 79, 83, 0],
          [81, 77, 72, 77, 81, 84, 81, 77], [79, 83, 86, 83, 79, 0, 0, 0]] },
  { key: -3, bpm: 126, prog: [2, 3, 0, 1, 2, 3, 0, 1],                   // 夜航：a 小调 vi–IV–I–V
    mel: [[69, 72, 76, 72, 69, 72, 76, 0], [69, 72, 77, 72, 69, 72, 77, 0],
          [67, 72, 76, 72, 67, 72, 76, 0], [67, 71, 74, 71, 67, 71, 74, 71],
          [76, 72, 69, 72, 76, 72, 69, 0], [77, 72, 69, 72, 77, 72, 69, 0],
          [76, 72, 67, 72, 76, 79, 76, 72], [74, 71, 67, 71, 74, 0, 0, 0]] },
  { key: 2, bpm: 134, prog: [0, 3, 1, 3, 0, 3, 1, 1],                    // 晨曦：D 大调 I–IV–V–IV
    mel: [[74, 78, 81, 78, 74, 78, 81, 0], [74, 79, 83, 79, 74, 79, 83, 0],
          [73, 76, 81, 76, 73, 76, 81, 0], [74, 79, 83, 79, 74, 79, 83, 86],
          [86, 81, 78, 81, 86, 81, 78, 0], [86, 83, 79, 83, 86, 83, 79, 0],
          [85, 81, 76, 81, 85, 81, 76, 81], [83, 79, 74, 79, 83, 0, 0, 0]] },
];
let noiseBuf = null;
function hat(t) {
  if (!actx || muted) return;
  if (!noiseBuf) {
    noiseBuf = actx.createBuffer(1, 4000, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  const f = actx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000;
  const g = actx.createGain(); g.gain.setValueAtTime(0.045, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
  s.connect(f); f.connect(g); g.connect(actx.destination); s.start(t); s.stop(t + 0.06);
}
function musicTick() {
  if (!actx || !musicOn || muted || actx.state !== 'running' || !music.song) return;
  const sg = music.song, sd = 60 / sg.bpm / 2;
  if (music.next < actx.currentTime) music.next = actx.currentTime + 0.05;
  while (music.next < actx.currentTime + 0.25) {
    const s = music.step, bar = Math.floor(s / 8) % 8, i = s % 8, t = music.next, ch = CHORDS[sg.prog[bar]];
    const m = sg.mel[bar][i];
    if (m) tone(midi(m + sg.key), t, sd * 0.95, 'triangle', 0.062);
    if (i === 0 || i === 4) tone(midi(48 + ch[0] + sg.key), t, sd * 1.8, 'sine', 0.105);
    tone(midi(60 + ch[i % 3] + sg.key), t, sd * 0.6, 'square', 0.017);
    if (i === 0 || i === 4) tone(120, t, 0.14, 'sine', 0.15, 0.4);
    if (i % 2 === 1) hat(t);
    music.next += sd; music.step = (music.step + 1) % 64;
  }
}
setInterval(musicTick, 60);

// ---------- 游戏状态 ----------
const state = { coins: 0, lives: 3, time: 120, spawn: [X0 + 1.5 * B, Y0 + B], over: false, started: false };
const $ = (id) => document.getElementById(id);
function hud() {
  $('coins').textContent = state.coins; $('total').textContent = coins.length;
  $('lives').textContent = '♥'.repeat(Math.max(0, state.lives));
  $('time').textContent = Math.max(0, Math.ceil(state.time));
}
function say(big, small) {
  $('msg').innerHTML = big ? big + (small ? '<small>' + small + '</small>' : '') : '';
  $('msg').style.display = big ? 'flex' : 'none';
}
function addCoin() { state.coins++; hud(); }

// ---------- 输入 ----------
const keys = {};
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  startAudio();
  keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyR') reset();
  if (e.code === 'KeyM') muted = !muted;
  if (e.code === 'KeyN') loadLevel((L + 1) % LEVELS.length);
  if (['Space', 'KeyW', 'ArrowUp'].includes(e.code)) player.buffer = 0.12;
});
addEventListener('keyup', (e) => { keys[e.code] = false; });
const left = () => keys.KeyA || keys.ArrowLeft, right = () => keys.KeyD || keys.ArrowRight;
const jumpHeld = () => keys.Space || keys.KeyW || keys.ArrowUp;

// 触屏：左下方向键 + 右下跳；画布上单指拖动转视角，双指捏合缩放
const pad = $('pad');
if (matchMedia('(pointer: coarse)').matches) pad.classList.add('show');
addEventListener('touchstart', () => { pad.classList.add('show'); startAudio(); }, { once: true, passive: true });
addEventListener('pointerdown', startAudio);
function bindBtn(id, code) {
  const el = $(id);
  const down = (e) => { e.preventDefault(); startAudio(); keys[code] = true; el.classList.add('hit'); if (code === 'Space') player.buffer = 0.12; };
  const up = (e) => { e.preventDefault(); keys[code] = false; el.classList.remove('hit'); };
  for (const ev of ['pointerdown']) el.addEventListener(ev, down);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(ev, up);
}
bindBtn('bL', 'KeyA'); bindBtn('bR', 'KeyD'); bindBtn('bJ', 'Space');

const cam = { yaw: 0.32, pitch: 0.16, dist: innerWidth / innerHeight > 1.8 ? 4.4 : innerWidth / innerHeight < 0.8 ? 5.8 : 3.8, tx: 0, ty: 0, tz: 0 };
const pts = new Map(); let pinch = 0;
canvas.addEventListener('pointerdown', (e) => { startAudio(); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  const p = pts.get(e.pointerId); if (!p) return;
  if (pts.size === 1) {
    cam.yaw -= (e.clientX - p.x) * 0.005;
    cam.pitch = Math.max(0.02, Math.min(1.2, cam.pitch + (e.clientY - p.y) * 0.005));
  }
  p.x = e.clientX; p.y = e.clientY;
  if (pts.size === 2) {
    const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinch > 0) cam.dist = Math.max(1.2, Math.min(9, cam.dist * pinch / d));
    pinch = d;
  }
});
const endPt = (e) => { pts.delete(e.pointerId); pinch = 0; };
canvas.addEventListener('pointerup', endPt); canvas.addEventListener('pointercancel', endPt);
canvas.addEventListener('wheel', (e) => { cam.dist = Math.max(1.2, Math.min(9, cam.dist + e.deltaY * 0.003)); e.preventDefault(); }, { passive: false });

// 关卡按钮
const lvBox = $('lv');
LEVELS.forEach((lv, n) => {
  const b = document.createElement('button');
  b.textContent = (n + 1) + ' ' + lv.name;
  b.onclick = () => { startAudio(); loadLevel(n); };
  lvBox.appendChild(b);
});

// ---------- 建关 ----------
function applyTheme(th) {
  for (const m of TINTED) m.color.setRGB(th.tint[0], th.tint[1], th.tint[2]);
  skyU.uSun.value.set(th.sun[0], th.sun[1], th.sun[2]).normalize();
  skyU.uHor.value.set(th.hor[0], th.hor[1], th.hor[2]);
  skyU.uZen.value.set(th.zen[0], th.zen[1], th.zen[2]);
  skyU.uGlow.value.set(th.glow[0], th.glow[1], th.glow[2]);
  oceanU.uDeep.value.set(th.deep[0], th.deep[1], th.deep[2]);
  oceanU.uShallow.value.set(th.shallow[0], th.shallow[1], th.shallow[2]);
  sun.color.setHex(th.keyCol); sun.intensity = th.keyInt;
  hemi.color.setHex(th.hemiSky); hemi.groundColor.setHex(th.hemiGround); hemi.intensity = th.hemiInt;
  skyStars.material.opacity = th.stars * 0.9;
  for (const s of inStars) s.visible = th.stars > 0.05;
  moon.visible = th.stars > 0.5;
  for (const m of [bottleBack, bottleFront]) m.material.uniforms.uTint.value.setHex(th.glass);
  moonSky.visible = !!th.moon;
  music.song = SONGS[L];
}

function buildLevel() {
  const lv = LEVELS[L];
  grid = [];
  for (let j = 0; j < ROWS; j++) grid.push(lv.rows[ROWS - 1 - j].split(''));
  while (tiles.children.length) tiles.remove(tiles.children[0]);
  tileMeshes.clear();
  coins = []; enemies = []; spikes = []; springs = []; platforms = [];

  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const c = cell(i, j);
    if (c === 'G') {
      const m = shadow(new THREE.Mesh(groundGeo, [matGroundSide, matGroundSide, matGrass, matDirt, matGroundSide, matGroundSide]));
      m.position.set(cx(i), cy(j), 0); tiles.add(m);
    } else if (c === 'B' || c === '?' || c === 'X') {
      const m = shadow(new THREE.Mesh(boxGeo, c === 'B' ? matBrick : (c === '?' ? matQ : matQUsed)));
      m.position.set(cx(i), cy(j), 0); tiles.add(m);
      tileMeshes.set(key(i, j), m);
    }
  }
  // 水管
  for (let i = 0; i < COLS - 1; i++) {
    if (cell(i, 1) !== 'P' || cell(i - 1, 1) === 'P') continue;
    let h = 0; while (cell(i, 1 + h) === 'P') h++;
    const x = X0 + (i + 1) * B;
    const body = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B, B, h * B, 40), matPipe));
    body.position.set(x, Y0 + B + h * B / 2, 0); tiles.add(body);
    const lip = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B * 1.13, B * 1.13, B * 0.55, 40), matPipe));
    lip.position.set(x, Y0 + B + h * B - B * 0.28, 0); tiles.add(lip);
  }
  // 坑里的水
  for (let i = 0; i < COLS; i++) {
    if (cell(i, 0) !== '.') continue;
    let n = 1; while (cell(i + n, 0) === '.') n++;
    const w = new THREE.Mesh(new THREE.BoxGeometry(n * B, B * 0.5, GROUND_DEPTH),
      std({ color: 0x2a6fd0, roughness: 0.15, transparent: true, opacity: 0.88 }));
    w.position.set(X0 + (i + n / 2) * B, Y0 + B * 0.25, 0); tiles.add(w);
  }
  // 尖刺、弹簧、金币、敌人、旗杆、存档点
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const c = cell(i, j);
    if (c === 'S') {
      const g = new THREE.Group();
      for (let k = 0; k < 3; k++) for (const dz of [0, B * 0.2]) {
        const sp = shadow(new THREE.Mesh(new THREE.ConeGeometry(B * 0.13, B * 0.5, 10), matSpike));
        sp.position.set((k - 1) * B * 0.3 + (dz ? B * 0.15 : 0), B * 0.25, dz); g.add(sp);
      }
      g.position.set(cx(i), Y0 + B, 0); tiles.add(g);
      spikes.push({ x: cx(i), y: Y0 + B, w: B * 0.7, h: B * 0.38 });
    }
    if (c === 'J') {
      const g = new THREE.Group();
      const base = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B * 0.4, B * 0.44, B * 0.14, 20), matSpring));
      base.position.y = B * 0.07; g.add(base);
      const coil = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B * 0.3, B * 0.3, B * 0.22, 20), std({ color: 0xd8dde2, metalness: 0.8, roughness: 0.3 })));
      coil.position.y = B * 0.25; g.add(coil);
      const top = shadow(new THREE.Mesh(new THREE.CylinderGeometry(B * 0.42, B * 0.42, B * 0.1, 20), matSpring));
      top.position.y = B * 0.41; g.add(top);
      g.position.set(cx(i), Y0 + B, 0); tiles.add(g);
      springs.push({ x: cx(i), y: Y0 + B, w: B * 0.8, h: B * 0.5, g, kick: 0 });
    }
    if (c === 'o') {
      const m = shadow(new THREE.Mesh(coinGeo, matCoin));
      m.position.set(cx(i), cy(j), 0); tiles.add(m);
      coins.push({ m, i, j, taken: false, ph: i * 0.7 });
    }
    if (c === 'e') {
      const g = new THREE.Group();
      const body = shadow(new THREE.Mesh(roundedBox(B * 0.7, B * 0.56, B * 0.6, B * 0.12, 4), std({ color: 0x7b4bc9, roughness: 0.55 })));
      body.position.y = B * 0.3; g.add(body);
      for (const [dx, dy] of [[-0.2, 0.62], [0, 0.68], [0.2, 0.62]]) {
        const sp = shadow(new THREE.Mesh(new THREE.ConeGeometry(B * 0.09, B * 0.22, 10), std({ color: 0xf2e04a, roughness: 0.5 })));
        sp.position.set(dx * B, dy * B, 0); g.add(sp);
      }
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(B * 0.085, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        eye.position.set(sx * B * 0.17, B * 0.36, B * 0.3); g.add(eye);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(B * 0.042, 10, 8), new THREE.MeshBasicMaterial({ color: 0x1a1a1a }));
        pupil.position.set(sx * B * 0.17 + B * 0.03, B * 0.34, B * 0.36); g.add(pupil);
      }
      tiles.add(g);
      enemies.push({ g, x: cx(i), y: Y0 + B, vx: -B * 2.1, home: cx(i), alive: true, squash: 0, range: (lv.patrol[i] || 2.4) * B });
    }
    if (c === 'F') {
      flag = new THREE.Group();
      const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, B * 6, 16), std({ color: 0xdcdcdc, roughness: 0.35, metalness: 0.6 })));
      pole.position.y = B * 3; flag.add(pole);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.016, 16, 12), std({ color: 0xffcf33, metalness: 0.6, roughness: 0.3 }));
      ball.position.y = B * 6; flag.add(ball);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.12, 10, 4), std({ color: 0xe23b2e, roughness: 0.8, side: THREE.DoubleSide }));
      cloth.position.set(0.1, B * 5.4, 0); flag.add(cloth);
      flag.userData = { cloth, base: cloth.geometry.attributes.position.array.slice(), y0: B * 5.4 };
      flag.position.set(cx(i), Y0 + B, 0); tiles.add(flag);
    }
    if (c === 'K') {
      checkpoint = new THREE.Group();
      const pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, B * 2.4, 12), std({ color: 0xcfd6dc, metalness: 0.5, roughness: 0.4 })));
      pole.position.y = B * 1.2; checkpoint.add(pole);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.11, 0.07), std({ color: 0x8a8f96, roughness: 0.8, side: THREE.DoubleSide }));
      cloth.position.set(0.055, B * 2.1, 0); checkpoint.add(cloth);
      checkpoint.userData.cloth = cloth;
      checkpoint.position.set(cx(i), Y0 + B, 0); tiles.add(checkpoint);
    }
  }
  // 移动平台
  for (const [c0, c1] of lv.plats) {
    const m = shadow(new THREE.Mesh(roundedBox(2 * B, B * 0.5, DEPTH, B * 0.08, 3), matPlat));
    tiles.add(m);
    platforms.push({ m, x: X0 + c0 * B, y: Y0 + B * 0.75, w: 2 * B, h: B * 0.5, x0: X0 + c0 * B, x1: X0 + c1 * B, dx: 0, t: 0 });
  }
  applyTheme(lv.theme);
  [...lvBox.children].forEach((b, n) => b.classList.toggle('on', n === L));
}

// ---------- 物理 ----------
function overlapTiles(x, y, w, h) {
  return {
    i0: Math.floor((x - w / 2 - X0) / B), i1: Math.floor((x + w / 2 - X0 - 1e-6) / B),
    j0: Math.floor((y - Y0) / B), j1: Math.floor((y + h - Y0 - 1e-6) / B),
  };
}
const debris = [];
function breakBrick(i, j) {
  grid[j][i] = '.';
  const m = tileMeshes.get(key(i, j));
  if (m) { tiles.remove(m); tileMeshes.delete(key(i, j)); }
  for (let k = 0; k < 8; k++) {
    const d = shadow(new THREE.Mesh(new THREE.BoxGeometry(B * 0.28, B * 0.28, B * 0.28), matBrick), true, false);
    d.position.set(cx(i) + (Math.random() - 0.5) * B * 0.5, cy(j), (Math.random() - 0.5) * B * 0.4);
    tiles.add(d);
    debris.push({ m: d, vx: (Math.random() - 0.5) * B * 7, vy: B * (4 + Math.random() * 6), vz: (Math.random() - 0.5) * B * 4, life: 1.2 });
  }
  sfx.brick();
}
function bumpBlock(i, j) {
  const c = cell(i, j);
  if (c === 'B') { breakBrick(i, j); return; }
  if (c === '?') {
    grid[j][i] = 'X';
    const m = tileMeshes.get(key(i, j));
    if (m) m.material = matQUsed;
    const pop = shadow(new THREE.Mesh(coinGeo, matCoin), true, false);
    pop.position.set(cx(i), cy(j) + B * 0.6, 0); tiles.add(pop);
    debris.push({ m: pop, vx: 0, vy: B * 7, vz: 0, life: 0.7, spin: 14 });
    addCoin(); sfx.coin();
    return;
  }
  sfx.bump();
}
function kill() {
  if (player.dead > 0 || player.win || state.over) return;
  player.dead = 1.1; sfx.die(); state.lives--;
}
function reset() {
  Object.assign(state, { coins: 0, lives: 3, time: 120, spawn: [X0 + 1.5 * B, Y0 + B], over: false, started: false });
  Object.assign(player, { x: state.spawn[0], y: state.spawn[1], vx: 0, vy: 0, dead: 0, win: false, buffer: 0, coyote: 0, ride: null, jumping: false });
  cam.tx = player.x; cam.ty = 0;
  for (const e of enemies) { e.alive = true; e.squash = 0; e.x = e.home; e.vx = -Math.abs(e.vx); e.g.visible = true; e.g.scale.set(1, 1, 1); }
  for (const c of coins) { c.taken = false; c.m.visible = true; }
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const orig = LEVELS[L].rows[ROWS - 1 - j][i];
    if (grid[j][i] !== orig && (orig === 'B' || orig === '?')) {
      grid[j][i] = orig;
      const m = tileMeshes.get(key(i, j));
      if (m) m.material = orig === 'B' ? matBrick : matQ;
    }
  }
  if (flag) flag.userData.cloth.position.y = flag.userData.y0;
  if (checkpoint) { checkpoint.userData.cloth.material.color.set(0x8a8f96); checkpoint.userData.cloth.position.y = B * 2.1; }
  say(''); hud();
}
function loadLevel(n) {
  L = n; buildLevel(); reset();
  say('第 ' + (n + 1) + ' 关 · ' + LEVELS[n].name, '动一下就开始计时');
  clearTimeout(loadLevel.t); loadLevel.t = setTimeout(() => say(''), 2200);
}

function update(dt) {
  const p = player;
  if (state.over) return;
  // 主角动起来之前，什么都不跑：计时不走，敌人和平台也不动
  if (!state.started) {
    if (!(left() || right() || jumpHeld())) return;
    state.started = true;
  }
  if (p.dead > 0) {
    p.dead -= dt; p.vy -= GRAV * dt; p.y += p.vy * dt;
    if (p.dead <= 0) {
      if (state.lives <= 0) { state.over = true; say('游戏结束', '按 R 重来'); return; }
      Object.assign(p, { x: state.spawn[0], y: state.spawn[1], vx: 0, vy: 0 });
    }
    return;
  }
  state.time -= dt;
  if (state.time <= 0) { state.time = 0; kill(); hud(); return; }
  for (const pl of platforms) {
    const nx = (pl.x0 + pl.x1) / 2 + Math.sin(pl.t * 1.5) * (pl.x1 - pl.x0) / 2;
    pl.dx = nx - pl.x; pl.x = nx; pl.t += dt;
    pl.m.position.set(pl.x, pl.y, 0);
    if (p.ride === pl) p.x += pl.dx;
  }
  const dir = p.win ? 0 : (right() ? 1 : 0) - (left() ? 1 : 0);
  const acc = (p.onGround ? 40 : 24) * B * dt;
  p.vx += Math.max(-acc, Math.min(acc, dir * SPEED - p.vx));
  if (dir) p.face = dir;
  p.coyote = p.onGround ? 0.08 : Math.max(0, p.coyote - dt);
  p.buffer = Math.max(0, p.buffer - dt);
  if (p.buffer > 0 && p.coyote > 0 && !p.win) { p.vy = JUMP; p.jumping = true; p.buffer = 0; p.coyote = 0; p.onGround = false; sfx.jump(); }
  if (p.jumping && !jumpHeld() && p.vy > 0) { p.vy *= 0.45; p.jumping = false; }
  if (p.vy <= 0) p.jumping = false;
  p.vy -= GRAV * dt;
  if (p.vy < -22 * B) p.vy = -22 * B;

  let dx = p.vx * dt; p.x += dx;
  let t = overlapTiles(p.x, p.y, p.w, p.h);
  for (let j = t.j0; j <= t.j1; j++) for (let i = t.i0; i <= t.i1; i++) if (isSolid(i, j)) {
    if (dx > 0) p.x = X0 + i * B - p.w / 2 - 1e-5; else if (dx < 0) p.x = X0 + (i + 1) * B + p.w / 2 + 1e-5;
    p.vx = 0;
  }
  for (const pl of platforms) {
    if (p.x + p.w / 2 > pl.x - pl.w / 2 && p.x - p.w / 2 < pl.x + pl.w / 2 && p.y + p.h > pl.y - pl.h / 2 && p.y < pl.y + pl.h / 2) {
      if (dx > 0) p.x = pl.x - pl.w / 2 - p.w / 2 - 1e-5; else if (dx < 0) p.x = pl.x + pl.w / 2 + p.w / 2 + 1e-5;
      p.vx = 0;
    }
  }
  p.x = Math.max(X0 + p.w / 2, Math.min(X0 + COLS * B - p.w / 2, p.x));
  const dy = p.vy * dt; p.y += dy; p.onGround = false; p.ride = null;
  t = overlapTiles(p.x, p.y, p.w, p.h);
  for (let j = t.j0; j <= t.j1; j++) for (let i = t.i0; i <= t.i1; i++) if (isSolid(i, j)) {
    if (dy < 0) { p.y = Y0 + (j + 1) * B + 1e-5; p.vy = 0; p.onGround = true; }
    else if (dy > 0) { p.y = Y0 + j * B - p.h - 1e-5; p.vy = 0; bumpBlock(Math.floor((p.x - X0) / B), j); }
  }
  for (const pl of platforms) {
    if (p.x + p.w / 2 > pl.x - pl.w / 2 && p.x - p.w / 2 < pl.x + pl.w / 2 && p.y + p.h > pl.y - pl.h / 2 && p.y < pl.y + pl.h / 2) {
      if (dy < 0) { p.y = pl.y + pl.h / 2 + 1e-5; p.vy = 0; p.onGround = true; p.ride = pl; }
      else if (dy > 0) { p.y = pl.y - pl.h / 2 - p.h - 1e-5; p.vy = 0; }
    }
  }
  for (const s of spikes) if (Math.abs(p.x - s.x) < (s.w + p.w) / 2 && p.y < s.y + s.h) kill();
  for (const s of springs) {
    if (Math.abs(p.x - s.x) < (s.w + p.w) / 2 && p.y < s.y + s.h && p.y + p.h > s.y && p.vy <= 0) {
      p.vy = SPRING; p.onGround = false; p.jumping = false; s.kick = 0.25; sfx.spring();
    }
    s.g.scale.y = s.kick > 0 ? 1 + Math.max(0, (s.kick -= dt)) * 2.2 : 1;
  }
  if (p.y < Y0 - B * 0.2) kill();
  for (const c of coins) {
    if (c.taken) continue;
    if (Math.abs(p.x - cx(c.i)) < B * 0.75 && Math.abs(p.y + p.h / 2 - cy(c.j)) < B * 0.8) { c.taken = true; c.m.visible = false; addCoin(); sfx.coin(); }
  }
  for (const e of enemies) {
    if (!e.alive) { if (e.squash > 0) { e.squash -= dt; e.g.scale.y = Math.max(0.05, e.squash / 0.35); if (e.squash <= 0) e.g.visible = false; } continue; }
    const nx = e.x + e.vx * dt, ni = Math.floor((nx + Math.sign(e.vx) * B * 0.36 - X0) / B);
    if (isSolid(ni, 1) || !isSolid(ni, 0) || Math.abs(nx - e.home) > e.range) e.vx = -e.vx; else e.x = nx;
    e.g.position.set(e.x, e.y, 0);
    if (Math.abs(p.x - e.x) < B * 0.7 && p.y < e.y + B * 0.5 && p.y + p.h > e.y) {
      if (p.vy < 0 && p.y > e.y + B * 0.2) { e.alive = false; e.squash = 0.35; p.vy = 9 * B; p.jumping = false; sfx.stomp(); }
      else kill();
    }
  }
  if (checkpoint && Math.abs(p.x - checkpoint.position.x) < B * 0.6 && state.spawn[0] !== checkpoint.position.x) {
    state.spawn = [checkpoint.position.x, Y0 + B];
    checkpoint.userData.cloth.material.color.set(0x35c46a); sfx.check();
  }
  if (flag && !p.win && Math.abs(p.x - flag.position.x) < B * 0.6) {
    p.win = true; sfx.win();
    say('通关！', L < LEVELS.length - 1 ? '按 N 进入下一关 · 按 R 重来' : '三关全通！按 R 再来一次');
  }
  for (let k = debris.length - 1; k >= 0; k--) {
    const d = debris[k];
    d.vy -= GRAV * dt; d.m.position.x += d.vx * dt; d.m.position.y += d.vy * dt; d.m.position.z += d.vz * dt;
    if (d.spin) d.m.rotation.y += d.spin * dt;
    d.life -= dt;
    if (d.life <= 0) { tiles.remove(d.m); debris.splice(k, 1); }
  }
  hud();
}

// ---------- 表现 ----------
function present(dt, time) {
  const p = player;
  hero.position.set(p.x, p.y, 0);
  hero.rotation.y += ((p.face > 0 ? 0.5 : -0.5) - hero.rotation.y) * Math.min(1, dt * 12);
  hero.visible = !(p.dead > 0 && Math.floor(time * 20) % 2 === 0);
  const sp = Math.abs(p.vx) / SPEED;
  if (p.onGround && sp > 0.1) p.walk += dt * 16 * sp;
  const sw = Math.sin(p.walk) * B * 0.12 * Math.min(1, sp * 2);
  hero.userData.footL.position.z = B * 0.05 + sw;
  hero.userData.footR.position.z = B * 0.05 - sw;
  const sq = p.onGround ? 1 : 1 + Math.max(-0.12, Math.min(0.18, p.vy / JUMP * 0.18));
  hero.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
  for (const c of coins) if (!c.taken) { c.m.rotation.y = time * 3 + c.ph; c.m.position.y = cy(c.j) + Math.sin(time * 2.2 + c.ph) * B * 0.08; }
  if (flag) {
    const u = flag.userData, pos = u.cloth.geometry.attributes.position, b = u.base;
    if (p.win) u.cloth.position.y = Math.min(B * 5.9, u.cloth.position.y + dt * B * 1.5);
    for (let i = 0; i < pos.count; i++) {
      const x = b[i * 3];
      pos.setZ(i, Math.sin(x * 34 - time * 6) * 0.018 * (x + 0.1) * 5);
    }
    pos.needsUpdate = true;
  }
  if (checkpoint && state.spawn[0] === checkpoint.position.x) checkpoint.userData.cloth.position.y = Math.min(B * 2.5, checkpoint.userData.cloth.position.y + dt * B);
  for (const b of birds) {
    const u = b.userData;
    b.position.x += u.sp * dt; if (b.position.x > 46) b.position.x = -46;
    const f = Math.sin(time * 7 + u.ph) * 0.55;
    u.l.rotation.z = f; u.r.rotation.z = -f;
  }
  far.userData.lamp.material.color.setScalar(0.55 + 0.45 * Math.sin(time * 2.2));
  dust.material.uniforms.uTime.value = time;
}

// ---------- 后期：辉光 + 暗角 + 颗粒 + 轻微色散 ----------
const fsGeo = new THREE.BufferGeometry();
fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsCam = new THREE.Camera();
const FS_VS = `varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
function fsPass(frag, uniforms) {
  const m = new THREE.ShaderMaterial({ vertexShader: FS_VS, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
  const mesh = new THREE.Mesh(fsGeo, m); mesh.frustumCulled = false; return mesh;
}
const postRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const bloomA = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
const bloomB = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
const brightPass = fsPass(`uniform sampler2D uTex; uniform float uThresh; varying vec2 vUv;
  void main(){ vec3 c = texture2D(uTex, vUv).rgb; float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * smoothstep(uThresh, uThresh * 2.4, l), 1.0); }`, { uTex: { value: postRT.texture }, uThresh: { value: 0.78 } });
const blurPass = fsPass(`uniform sampler2D uTex; uniform vec2 uDir; varying vec2 vUv;
  void main(){ vec3 s = texture2D(uTex, vUv).rgb * 0.227027;
    s += (texture2D(uTex, vUv + uDir * 1.3846).rgb + texture2D(uTex, vUv - uDir * 1.3846).rgb) * 0.316216;
    s += (texture2D(uTex, vUv + uDir * 3.2308).rgb + texture2D(uTex, vUv - uDir * 3.2308).rgb) * 0.070270;
    gl_FragColor = vec4(s, 1.0); }`, { uTex: { value: null }, uDir: { value: new THREE.Vector2() } });
const finalPass = fsPass(`uniform sampler2D uScene, uBloom; uniform float uTime, uBloomAmt; varying vec2 vUv;
  float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
  void main(){
    vec2 c = vUv - 0.5; float r2 = dot(c, c);
    vec2 off = c * r2 * 0.006;
    vec3 col = vec3(texture2D(uScene, vUv + off).r, texture2D(uScene, vUv).g, texture2D(uScene, vUv - off).b);
    col += texture2D(uBloom, vUv).rgb * uBloomAmt;
    col = pow(max(col, 0.0), vec3(1.0 / 2.2));
    col *= 1.0 - 0.85 * r2;
    col += (hash(gl_FragCoord.xy + uTime * 61.0) - 0.5) * 0.018;
    gl_FragColor = vec4(col, 1.0);
  }`, { uScene: { value: postRT.texture }, uBloom: { value: bloomA.texture }, uTime: { value: 0 }, uBloomAmt: { value: 0.6 } });

const camTarget = new THREE.Vector3(), wp = new THREE.Vector3();
function updateCamera(dt) {
  const k = Math.min(1, dt * 5);
  // 宽屏：完全跟着主角。竖屏：少跟一点，让瓶子留在画面中间（否则只看到瓶子一头）
  const aspect = innerWidth / innerHeight;
  const follow = aspect >= 1.2 ? 1 : Math.max(0.35, aspect / 1.2);
  const lx = 0.4 + (player.x + player.face * 0.18 - 0.4) * follow;
  wp.set(lx, (player.y + player.h / 2) * 0.35, 0);
  rig.localToWorld(wp);
  cam.tx += (wp.x - cam.tx) * k; cam.ty += (wp.y - cam.ty) * k; cam.tz += (wp.z - cam.tz) * k;
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  camera.position.set(cam.tx + cam.dist * cp * Math.sin(cam.yaw), cam.ty + 0.02 + cam.dist * sp, cam.tz + cam.dist * cp * Math.cos(cam.yaw));
  camTarget.set(cam.tx, cam.ty, cam.tz);
  camera.lookAt(camTarget);
  sky.position.copy(camera.position); skyStars.position.copy(camera.position);
  far.position.set(camera.position.x, 0, camera.position.z);
  if (moonSky.visible) {
    const d = skyU.uSun.value;
    moonSky.position.copy(camera.position);
    skyMoon.position.set(d.x * 95, d.y * 95, d.z * 95);
    skyMoon.lookAt(camera.position);
  }
}

let drift = 0;
function floatBottle(dt, time) {
  drift += dt;
  rig.position.set(drift * 0.035, BOTTLE_R * 0.86 + Math.sin(time * 0.9) * 0.035, drift * 0.012);
  rig.rotation.x = Math.sin(time * 0.7) * 0.055;
  rig.rotation.z = Math.sin(time * 0.5 + 1.0) * 0.028;
  rig.updateMatrixWorld();
  sun.position.set(rig.position.x - 2.4, 4.2, rig.position.z + 3.2);
  sun.target.position.copy(rig.position); sun.target.updateMatrixWorld();
  oceanU.uTime.value = time; oceanU.uBottle.value.copy(rig.position);
  ocean.position.set(rig.position.x, 0, rig.position.z);
  dust.material.uniforms.uPx.value = renderer.domElement.height * 1.6;
}

function resize() {
  const w = innerWidth, h = innerHeight, pr = renderer.getPixelRatio();
  renderer.setSize(w, h);   // 必须更新 CSS 尺寸：手机像素比是 2~3，不更新的话只会显示左上角 1/4
  const aspect = w / h;
  camera.aspect = aspect;
  // 竖屏时横向视野太窄：加大视角，保证横向至少能看到 42° 宽（上限 60°，免得太畸变）
  const minH = 42 * Math.PI / 180;
  const v = 2 * Math.atan(Math.tan(minH / 2) / aspect) * 180 / Math.PI;
  camera.fov = Math.min(60, Math.max(32, v));
  camera.updateProjectionMatrix();
  postRT.setSize(Math.round(w * pr), Math.round(h * pr));
  const bw = Math.max(2, Math.round(w * pr / 4)), bh = Math.max(2, Math.round(h * pr / 4));
  bloomA.setSize(bw, bh); bloomB.setSize(bw, bh);
  blurPass.material.uniforms.uDir.value.set(1 / bw, 0);
}
addEventListener('resize', resize);
resize();
loadLevel(0);

let last = performance.now(), time = 0;
function frame(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000); last = now; time += dt;
  update(dt); floatBottle(dt, time); present(dt, time); updateCamera(dt);
  renderer.setRenderTarget(postRT); renderer.render(scene, camera);
  renderer.setRenderTarget(bloomA); renderer.render(brightPass, fsCam);
  blurPass.material.uniforms.uTex.value = bloomA.texture;
  blurPass.material.uniforms.uDir.value.set(1 / bloomA.width, 0);
  renderer.setRenderTarget(bloomB); renderer.render(blurPass, fsCam);
  blurPass.material.uniforms.uTex.value = bloomB.texture;
  blurPass.material.uniforms.uDir.value.set(0, 1 / bloomA.height);
  renderer.setRenderTarget(bloomA); renderer.render(blurPass, fsCam);
  finalPass.material.uniforms.uTime.value = time;
  renderer.setRenderTarget(null); renderer.render(finalPass, fsCam);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
