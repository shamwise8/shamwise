{
const A = Astronomy, $ = id => document.getElementById(id), D = Math.PI / 180;
const { stars: S, names, cons, places, milky } = SKY, NS = S.length / 4;
const still = matchMedia('(prefers-reduced-motion:reduce)');
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { x = cl((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const vec = (ra, dec) => [Math.cos(dec * D) * Math.cos(ra * D), Math.cos(dec * D) * Math.sin(ra * D), Math.sin(dec * D)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);

/* ---------- saved settings ---------- */
const st = { place: null, dark: 'dark', lines: true, labels: true, grid: false, voice: false, red: false };
const load = o => { if (o) for (const k in st) if (o[k] !== undefined && o[k] !== null) st[k] = o[k]; };
try { load(JSON.parse(localStorage.planetarium)); } catch { /* storage may be unavailable */ }
const save = () => { try { localStorage.planetarium = JSON.stringify(st); } catch { /* same */ } };

/* ---------- place and clock ---------- */
const myTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const alias = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Saigon': 'Asia/Ho_Chi_Minh', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon', 'Europe/Kiev': 'Europe/Kyiv', 'America/Buenos_Aires': 'America/Argentina/Buenos_Aires', 'Atlantic/Faeroe': 'Atlantic/Faroe', 'America/Godthab': 'America/Nuuk' };
const asPlace = p => ({ name: p[0], country: p[1], lat: p[2], lon: p[3], tz: p[4] });
const guess = () => asPlace(places.find(p => p[4] === (alias[myTz] || myTz) && p[4].endsWith(p[0].replace(/ /g, '_'))) || places.find(p => p[0] === 'Bangkok'));
const h12 = Intl.DateTimeFormat(navigator.language, { hour: 'numeric' }).resolvedOptions().hour12;
const fmts = {}, fmt = (t, o) => (fmts[place.tz + JSON.stringify(o)] ||= new Intl.DateTimeFormat(h12 ? 'en-US' : 'en-GB', { timeZone: place.tz, ...o })).format(t);
const clock = t => fmt(t, { hour: h12 ? 'numeric' : '2-digit', minute: '2-digit' });
const day = t => new Intl.DateTimeFormat('en-GB', { timeZone: place.tz, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(t);
const wall = t => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: place.tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(t).map(p => [p.type, +p.value]));
const noon = (y, m, d) => { const g = Date.UTC(y, m - 1, d, 12), w = wall(g); return g - (Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) - g); };
let place, obs, night, stops = [], at = 0, picked = null;

const alt = (body, t) => { const T = A.MakeTime(new Date(t)), e = A.Equator(body, T, obs, true, true); return A.Horizon(T, obs, e.ra, e.dec).altitude; };
const ms = e => e ? e.date.getTime() : null;
function makeNight(n) {
  const T = new Date(n), set = ms(A.SearchRiseSet('Sun', obs, -1, T, 1)), rise = ms(A.SearchRiseSet('Sun', obs, 1, new Date(set || n), 1));
  let d0, d1, lim;
  for (lim of [-12, -6, -1]) {
    d0 = ms(A.SearchAltitude('Sun', obs, -1, T, 1, lim)); d1 = d0 && ms(A.SearchAltitude('Sun', obs, 1, new Date(d0), 1, lim));
    if (d0 && d1) break;
  }
  const mid = n + 432e5;
  if (!d0 || !d1) { const up = alt('Sun', mid) > -1; d0 = up ? mid - 6e5 : n + 5 * 36e5; d1 = up ? mid + 6e5 : n + 18 * 36e5; if (up) lim = 0; }
  return { n, set, rise, d0, d1, lim, a: (set || d0) - 24e5, b: (rise || d1) + 24e5 };
}
function tonight() {
  const w = wall(Date.now()); let n = noon(w.year, w.month, w.day);
  if (n > Date.now()) { const y = makeNight(n - 864e5); if (y.d1 - 18e5 > Date.now()) return y; }
  return makeNight(n);
}

/* ---------- sky state at one instant ---------- */
let now = 0, rate = 0, M, bodies = [], bodyT = -1, sun, moon, sunAlt = -30, lim = 6;
const BODY = { Moon: '#f4efe0', Mercury: '#d9cfc4', Venus: '#fffbe6', Mars: '#ff9d6b', Jupiter: '#fbe6c4', Saturn: '#f0d9a0' };
const rotAt = t => { const r = A.Rotation_EQJ_HOR(A.MakeTime(new Date(t)), obs).rot; return [0, 1, 2].map(o => [r[0][o], r[1][o], r[2][o]]); };
const app = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const eqj = (body, t) => { const e = A.Equator(body, A.MakeTime(new Date(t)), obs, false, true), v = e.vec; return { ra: e.ra * 15, dec: e.dec, dist: e.dist, v: norm([v.x, v.y, v.z]) }; };
const deg = h => Math.asin(cl(h[2], -1, 1)) / D, azOf = h => (Math.atan2(-h[1], h[0]) / D + 360) % 360;
const baseLim = { city: 3.6, suburb: 5, dark: 6.4 };
function setTime(t) {
  now = t; M = rotAt(t);
  if (Math.abs(t - bodyT) > 2000) {
    bodyT = t; const T = A.MakeTime(new Date(t));
    sun = eqj('Sun', t).v;
    bodies = Object.keys(BODY).map(name => { const il = A.Illumination(name, T); return { name, body: true, mag: il.mag, frac: il.phase_fraction, col: BODY[name], ...eqj(name, t) }; });
    moon = bodies[0];
  }
  sunAlt = deg(app(M, sun));
  const ma = app(M, moon.v)[2];
  lim = baseLim[st.dark] - (ma > 0 ? moon.frac ** 2 * Math.min(1, ma * 2) * 1.3 : 0) - (sunAlt > -18 ? ((sunAlt + 18) / 18) ** 2 * 8 : 0);
}

/* ---------- camera: stereographic, like a dome ---------- */
const cam = { az: 180, alt: 35, fov: 110 }; let F, R, U, W, H, dpr, cx, cy, K, fly = null;
const dirOf = (az, al) => [Math.cos(al * D) * Math.cos(az * D), -Math.cos(al * D) * Math.sin(az * D), Math.sin(al * D)];
function basis() {
  F = dirOf(cam.az, cam.alt); R = [-Math.sin(cam.az * D), -Math.cos(cam.az * D), 0]; U = cross(R, F);
  K = Math.min(W, H, 900) / 2 / Math.tan(cam.fov * D / 4) / 2;
}
const proj = h => { const d = 1 + dot(h, F); if (d < .25) return null; const k = 2 * K / d; return [cx + k * dot(h, R), cy - k * dot(h, U)]; };
function layout() {
  W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
  for (const c of [$('gl'), $('ov')]) { c.width = W * dpr; c.height = H * dpr; }
  const r = $('card').getBoundingClientRect(); keep = ['card', 'title', 'when', 'find', 'optsBtn', 'bar'].map(i => { const q = $(i).getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; });
  if (W > 760) { cx = (r.right + W) / 2; cy = H * .47; } else { cx = W / 2; cy = (110 + r.top) / 2; }
}

/* ---------- WebGL: sky, Milky Way, stars, tree line ---------- */
const HEAD = 'precision highp float;';
const QUAD = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const COMMON = HEAD + `uniform vec2 c;uniform float K,dpr,H;uniform vec3 R,U,F;uniform float sa;
vec3 look(){vec2 p=vec2(gl_FragCoord.x/dpr-c.x,gl_FragCoord.y/dpr-(H-c.y))/(2.*K);float s=dot(p,p);return (2.*p.x*R+2.*p.y*U+(1.-s)*F)/(1.+s);}
float h1(float n){return fract(sin(mod(n,6151.)*12.9898)*4375.85);}`;
const SKY_FS = COMMON + `uniform vec3 sun,moon;uniform float mf,glow,mw;uniform mat3 G;uniform sampler2D tex;
vec3 pal(vec3 n,vec3 d,vec3 e,vec3 day){vec3 a=mix(n,d,smoothstep(-17.,-8.,sa));a=mix(a,e,smoothstep(-9.,-2.,sa));return mix(a,day,smoothstep(-3.,7.,sa));}
void main(){vec3 v=look();float z=max(v.z,0.),low=pow(1.-z,3.2);
float to=.5+.5*dot(normalize(v.xy+1e-5),normalize(sun.xy+1e-5));to*=to;
vec3 top=pal(vec3(.014,.052,.074),vec3(.020,.085,.130),vec3(.075,.215,.330),vec3(.16,.42,.66));
vec3 hor=pal(vec3(.060,.185,.200),mix(vec3(.07,.20,.24),vec3(.66,.33,.27),to*to*to),mix(vec3(.36,.36,.44),vec3(.98,.55,.36),to),vec3(.66,.82,.88));
vec3 col=mix(top,hor,low);
float night=1.-smoothstep(-14.,-4.,sa);
col+=glow*night*(vec3(.36,.24,.15)*pow(1.-z,5.)+vec3(.075,.07,.06));
float md=max(dot(v,moon),0.),mu=smoothstep(-.02,.25,moon.z);
col+=mf*mu*night*(vec3(.030,.055,.065)+vec3(.16,.19,.18)*pow(md,40.)+vec3(.05,.07,.07)*pow(md,4.));
vec3 g=G*v;float l=atan(g.y,g.x),b=asin(clamp(g.z,-1.,1.));
float m=texture2D(tex,vec2(l/6.2831853+.5,.5-b/3.14159265)).r;
col+=mw*pow(m,1.15)*mix(vec3(.50,.66,.70),vec3(.86,.72,.60),smoothstep(.25,.85,m))*(.25+.75*smoothstep(0.,.35,v.z));
float sd=dot(v,sun);col+=smoothstep(-10.,0.,sa)*(vec3(1.,.95,.8)*smoothstep(.99985,.99993,sd)+vec3(.5,.4,.25)*pow(max(sd,0.),180.));
col+=(h1(gl_FragCoord.x+gl_FragCoord.y*71.)-.5)/200.;
gl_FragColor=vec4(col,1.);}`;
const GROUND_FS = COMMON + `
float n1(float x,float w){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(mod(i,w)),h1(mod(i+1.,w)),f);}
float tree(float a,float w){float x=a*w,i=floor(x),f=fract(x)-.5,t=h1(mod(i,w)+w);return (.35+.65*t)*max(0.,1.-abs(f+.3*(t-.5))*2.2);}
void main(){vec3 v=look();float a=atan(-v.y,v.x)/6.2831853+.5,e=degrees(asin(clamp(v.z,-1.,1.)));
float far=1.1+.9*sin(a*18.85+1.)+.7*sin(a*43.98+2.)+.8*n1(a*90.,90.);
float near=-.6+1.1*sin(a*12.566+4.)+.6*sin(a*31.416)+.5*n1(a*60.,60.);
near+=max(tree(a,340.)*2.1,tree(a+.0011,520.)*1.6)*smoothstep(.2,.6,n1(a*24.,24.)+.18)+.25*n1(a*1400.,1400.);
float w=degrees(1./K)/dpr*1.2;float day=smoothstep(-12.,6.,sa);
float f1=smoothstep(far+w,far-w,e),f2=smoothstep(near+w,near-w,e);
vec3 c1=mix(vec3(.022,.066,.076),vec3(.27,.38,.40),day),c2=mix(vec3(.006,.020,.025),vec3(.07,.13,.12),day);
c2=mix(c2,c2*.55,smoothstep(0.,-30.,e));
gl_FragColor=vec4(mix(c1,c2,f2),max(f1,f2));}`;
const STAR_VS = `attribute vec3 p;attribute vec2 q;uniform mat3 M;uniform vec3 R,U,F;uniform vec2 c,V;uniform float K,dpr,lim,zoom;varying vec3 col;varying float a;
void main(){vec3 h=M*p;float d=1.+dot(h,F);float ext=.35/max(h.z+.04,.05);float x=lim-q.x-min(ext*.35,3.);
if(d<.25||h.z<-.03||x<0.){gl_Position=vec4(9.,9.,9.,1.);gl_PointSize=1.;col=vec3(0.);a=0.;return;}
vec2 s=c+2.*K/d*vec2(dot(h,R),-dot(h,U));gl_Position=vec4(s.x/V.x*2.-1.,1.-s.y/V.y*2.,0.,1.);
a=clamp(.34+x*.3,0.,1.);gl_PointSize=(2.7+1.75*pow(x,1.24))*zoom*dpr;
float b=clamp(q.y,-.3,1.8);col=b<.5?mix(vec3(.66,.80,1.),vec3(1.,.98,.94),(b+.3)/.8):mix(vec3(1.,.98,.94),vec3(1.,.66,.40),(b-.5)/1.3);}`;
const STAR_FS = HEAD + `varying vec3 col;varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;float core=smoothstep(.44,.2,r),halo=pow(max(0.,1.-r),2.4)*.6;gl_FragColor=vec4(mix(col,vec3(1.),core*.45)*(core+halo)*a,1.);}`;
let gl = null, P = {}, buf = {}, tex;
function initGL() {
  gl = $('gl').getContext('webgl', { alpha: false, antialias: false }); if (!gl) return;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const u = {}; return { p, u: n => u[n] ??= gl.getUniformLocation(p, n), a: n => gl.getAttribLocation(p, n) }; };
  P = { sky: prog(QUAD, SKY_FS), star: prog(STAR_VS, STAR_FS), ground: prog(QUAD, GROUND_FS) };
  const mk = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); return b; };
  buf.quad = mk([-1, -1, 1, -1, -1, 1, 1, 1]);
  const d = []; for (let i = 0; i < NS; i++) d.push(...starV[i], S[i * 4 + 2] / 100, S[i * 4 + 3] / 100); buf.star = mk(d);
  tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array(4));
  const im = new Image(); im.onload = () => { if (!gl) return; gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }; im.src = milky;
}
const starV = []; for (let i = 0; i < NS; i++) starV.push(vec(S[i * 4] / 1000, S[i * 4 + 1] / 1000));
const GAL = [[-.0548755604, -.8734370902, -.4838350155], [.4941094279, -.4448296300, .7469822445], [-.8676661490, -.1980763734, .4559837762]];
function drawGL() {
  const common = p => { gl.useProgram(p.p); gl.uniform2f(p.u('c'), cx, cy); gl.uniform1f(p.u('K'), K); gl.uniform1f(p.u('dpr'), dpr); gl.uniform1f(p.u('H'), H); gl.uniform3fv(p.u('R'), R); gl.uniform3fv(p.u('U'), U); gl.uniform3fv(p.u('F'), F); gl.uniform1f(p.u('sa'), sunAlt); };
  const quad = p => { gl.bindBuffer(gl.ARRAY_BUFFER, buf.quad); const a = p.a('p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  gl.viewport(0, 0, W * dpr, H * dpr); gl.disable(gl.BLEND);
  let p = P.sky; common(p); gl.uniform3fv(p.u('sun'), app(M, sun)); gl.uniform3fv(p.u('moon'), app(M, moon.v)); gl.uniform1f(p.u('mf'), moon.frac ** 2);
  gl.uniform1f(p.u('glow'), { city: 1, suburb: .4, dark: 0 }[st.dark]); gl.uniform1f(p.u('mw'), sm(4.6, 6.4, lim) * .95);
  const g = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) g.push(GAL[r][0] * M[c][0] + GAL[r][1] * M[c][1] + GAL[r][2] * M[c][2]);
  gl.uniformMatrix3fv(p.u('G'), false, g); gl.bindTexture(gl.TEXTURE_2D, tex); quad(p);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); p = P.star; common(p);
  gl.uniform2f(p.u('V'), W, H); gl.uniform1f(p.u('lim'), lim); gl.uniform1f(p.u('zoom'), cl((75 / cam.fov) ** .35, .8, 1.7) * (W < 500 ? .88 : 1));
  const m = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) m.push(M[r][c]); gl.uniformMatrix3fv(p.u('M'), false, m);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf.star); const a = p.a('p'), q = p.a('q'); gl.enableVertexAttribArray(a); gl.enableVertexAttribArray(q); gl.vertexAttribPointer(a, 3, gl.FLOAT, false, 20, 0); gl.vertexAttribPointer(q, 2, gl.FLOAT, false, 20, 12); gl.drawArrays(gl.POINTS, 0, NS); gl.disableVertexAttribArray(q);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); p = P.ground; common(p); quad(p);
}

/* ---------- 2D overlay: lines, names, planets ---------- */
const ctx = $('ov').getContext('2d');
const conV = Object.entries(cons).map(([id, c]) => ({ id: id.slice(0, 3), name: c[0], mean: c[1], rank: c[2], v: vec(...c[3]), ra: (c[3][0] + 360) % 360, dec: c[3][1], strips: c[4].map(s => { const o = []; for (let i = 0; i < s.length; i += 2) o.push(vec(s[i], s[i + 1])); return o; }) }));
const deep = DEEP.map(d => ({ name: d[0], ra: d[1], dec: d[2], mag: d[3], type: d[4], v: vec(d[1], d[2]) }));
const starO = i => ({ star: i, name: names[i]?.[0] || '', des: names[i]?.[1] || '', ra: S[i * 4] / 1000, dec: S[i * 4 + 1] / 1000, mag: S[i * 4 + 2] / 100, bv: S[i * 4 + 3] / 100, v: starV[i] });
const named = Object.keys(names).filter(i => names[i][0]).map(i => starO(+i));
let boxes = [], keep = []; // keep: screen areas under the title and panels
function label(t, x, y, font, col, al = 'left') {
  ctx.font = font; const w = ctx.measureText(t).width, l = al === 'center' ? x - w / 2 : x, b = [l - 3, y - 11, l + w + 3, y + 9];
  if (boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1])) return;
  boxes.push(b); ctx.textAlign = al; ctx.textBaseline = 'middle'; ctx.fillStyle = col; ctx.fillText(t, x, y);
}
const MARIA = [[-18, 34, 19, 15], [18, 27, 11, 10], [31, 8, 13, 11], [58, 17, 7, 6], [52, -6, 11, 11], [34, -15, 6, 6], [-48, 18, 17, 25], [-38, -24, 7, 7], [-16, -20, 13, 9], [-23, 8, 9, 7]]; // lon, lat, half-widths
// Draws a lit globe. toSun and north are angles on screen (radians, y down).
function globe(c, x, y, r, frac, toSun, north, kind) {
  c.save(); c.translate(x, y); c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = kind === 'Moon' ? '#1d3138' : '#0c1a1e'; c.fill();
  c.rotate(toSun); c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2); const k = 2 * frac - 1; c.ellipse(0, 0, Math.abs(k) * r, r, 0, Math.PI / 2, -Math.PI / 2, k < 0); c.closePath(); c.clip(); c.rotate(-toSun);
  const g = c.createRadialGradient(Math.cos(toSun) * r * .4, Math.sin(toSun) * r * .4, 0, 0, 0, r * 1.15), T = { Moon: ['#fffaf0', '#d8d2c2'], Venus: ['#fffdf0', '#e2d3a4'], Mars: ['#ffb07c', '#b85a35'], Jupiter: ['#fff0d8', '#c9a67e'], Saturn: ['#fff0c4', '#c7a566'], Mercury: ['#e6ddd2', '#8f867c'] }[kind];
  g.addColorStop(0, T[0]); g.addColorStop(1, T[1]); c.fillStyle = g; c.fillRect(-r, -r, 2 * r, 2 * r); c.rotate(north + Math.PI / 2);
  if (kind === 'Moon') { c.fillStyle = 'rgba(112,118,118,.5)'; for (const [lo, la, a, b] of MARIA) { const X = Math.cos(la * D) * Math.sin(lo * D), Y = Math.sin(la * D); c.beginPath(); c.ellipse(X * r, -Y * r, a * D * r * Math.cos(lo * D), b * D * r * Math.cos(la * D), 0, 0, 7); c.fill(); }
    if (r > 40) { c.fillStyle = 'rgba(255,255,250,.8)'; for (const [lo, la, s] of [[-11, -43, .05], [-20, 10, .035], [-47, 24, .025], [-38, 8, .02]]) { c.beginPath(); c.arc(Math.cos(la * D) * Math.sin(lo * D) * r, -Math.sin(la * D) * r, s * r, 0, 7); c.fill(); } } }
  if (kind === 'Jupiter') for (const [o, h, q] of [[-.36, .17, .5], [.16, .19, .55], [-.68, .1, .25], [.55, .08, .3]]) { c.fillStyle = `rgba(150,92,58,${q})`; c.fillRect(-r, o * r, 2 * r, h * r); }
  if (kind === 'Mars') { c.fillStyle = 'rgba(110,52,34,.45)'; c.beginPath(); c.ellipse(-.1 * r, .12 * r, .6 * r, .17 * r, -.25, 0, 7); c.fill(); c.fillStyle = 'rgba(255,248,240,.85)'; c.beginPath(); c.ellipse(0, -.95 * r, .33 * r, .12 * r, 0, 0, 7); c.fill(); }
  c.restore();
}
const toward = (h, h2) => { const a = proj(h), b = proj(norm(h.map((x, i) => x + .02 * h2[i]))); return a && b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0; };
function drawOverlay() {
  const c = ctx, hot = picked ? picked.con || [] : stops[at]?.con || [], target = picked || stops[at];
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H); boxes = keep.slice();
  if (!gl) { c.fillStyle = '#06161c'; c.fillRect(0, 0, W, H); for (let i = 0; i < NS && S[i * 4 + 2] / 100 < lim; i++) { const h = app(M, starV[i]), p = h[2] > 0 && proj(h); if (p) { c.fillStyle = '#efe9da'; c.beginPath(); c.arc(...p, .5 + .5 * (lim - S[i * 4 + 2] / 100) ** .8, 0, 7); c.fill(); } } }
  const fade = 1 - sm(-7, 0, sunAlt), path = (pts, up = 0) => { let on = false; for (const h of pts) { const p = h[2] > up && proj(h); if (p) on ? c.lineTo(...p) : c.moveTo(...p); on = !!p; } };
  if (st.grid) {
    c.strokeStyle = 'rgba(169,189,187,.25)'; c.lineWidth = 1; c.beginPath();
    for (let e = 0; e < 90; e += 15) path(Array.from({ length: 121 }, (_, i) => dirOf(i * 3, e)), -.01);
    for (let a = 0; a < 360; a += 15) path(Array.from({ length: 31 }, (_, i) => dirOf(a, i * (a % 90 ? 2.5 : 3))), -.01); c.stroke();
    for (let e = 15; e < 90; e += 15) { const p = proj(dirOf(Math.round(cam.az / 15) * 15, e)); if (p) label(e + '°', p[0] + 5, p[1] - 8, '14px "Alegreya Sans",sans-serif', '#a9bdbb'); }
  }
  for (const o of conV) {
    const on = hot.includes(o.id); if (!on && !st.lines) continue;
    c.strokeStyle = on ? 'rgba(255,143,125,.95)' : 'rgba(176,205,205,.27)'; c.globalAlpha = on ? 1 : fade; c.lineWidth = on ? 1.6 : 1; c.beginPath(); for (const s of o.strips) path(s.map(v => app(M, v))); c.stroke();
  }
  c.globalAlpha = 1;
  // Solar system
  for (const b of bodies) {
    const h = app(M, b.v), p = h[2] > .025 && proj(h); if (!p) continue;
    if (b.name !== 'Moon' && b.mag > lim + 1.5) continue;
    if (b.name === 'Moon') {
      const r = Math.max(W < 760 ? 11 : 14, Math.asin(1737.4 / (b.dist * A.KM_PER_AU)) * K * 1); globe(c, ...p, r, b.frac, toward(h, app(M, sun)), toward(h, app(M, [0, 0, 1])), 'Moon'); b.r = r;
    } else {
      const r = b.r = cl(4.2 - b.mag * .8, 2.6, 7.4), g = c.createRadialGradient(...p, 0, ...p, r * 3.4); g.addColorStop(0, b.col + '88'); g.addColorStop(1, b.col + '00'); c.fillStyle = g; c.beginPath(); c.arc(...p, r * 3.4, 0, 7); c.fill(); c.fillStyle = b.col; c.beginPath(); c.arc(...p, r * .85, 0, 7); c.fill();
    }
    label(b.name, p[0] + b.r + (target?.name === b.name ? 20 : 7), p[1], '700 17px "Alegreya Sans",sans-serif', b.name === 'Moon' ? '#efe9da' : b.col);
  }
  // Compass
  ['North', 'NE', 'East', 'SE', 'South', 'SW', 'West', 'NW'].forEach((t, i) => { const p = proj(dirOf(i * 45, -3.2)); if (p && p[1] < H + 60) label(t, p[0], Math.min(p[1] + 6, (W > 760 ? $('bar') : $('card')).offsetTop - 12), `${i % 2 ? 500 : 700} ${i % 2 ? 15 : 18}px "Alegreya Sans",sans-serif`, i % 2 ? '#a9bdbb' : '#efe9da', 'center'); });
  // Target ring
  if (target?.v) { const h = app(M, target.v), p = h[2] > -.03 && proj(h); if (p && !(target.con && !target.point)) { const b = target.body && bodies.find(x => x.name === target.name), r = (b ? b.r : 5) + 13; c.strokeStyle = '#ff8f7d'; c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .3; c.moveTo(p[0] + r * Math.cos(a), p[1] + r * Math.sin(a)); c.arc(...p, r, a, a + .97); } c.stroke(); if (target.star !== undefined && !target.name.includes(' ')) label(target.name || target.title, p[0] + r + 6, p[1], '700 17px "Alegreya Sans",sans-serif', '#ff8f7d'); } }
  if (st.labels) {
    for (const o of conV) if (hot.includes(o.id)) conLabel(o, '#ff8f7d', 1.12);
    c.globalAlpha = fade; const ml = cam.fov > 90 ? 1.3 : cam.fov > 50 ? 2.1 : cam.fov > 25 ? 3 : 4.6;
    for (const s of named) { if (s.mag > ml || s.mag > lim - .4) continue; const h = app(M, s.v), p = h[2] > .03 && proj(h); if (p) label(s.name, p[0] + 9, p[1] + 1, '15px "Alegreya Sans",sans-serif', '#d5dcd4'); }
    for (const d of deep) { if (d.mag > lim - .6 || cam.fov > 75) continue; const h = app(M, d.v), p = h[2] > .03 && proj(h); if (!p) continue; c.strokeStyle = 'rgba(213,220,212,.6)'; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); c.arc(...p, 9, 0, 7); c.stroke(); c.setLineDash([]); label(d.name, p[0] + 14, p[1], '15px "Alegreya Sans",sans-serif', '#a9bdbb'); }
    if (st.lines) for (const o of conV) if (!hot.includes(o.id) && (o.rank === 1 || cam.fov < 80)) conLabel(o, 'rgba(176,205,205,.75)', 1);
    c.globalAlpha = 1;
  }
}
function conLabel(o, col, k) { const h = app(M, o.v), p = h[2] > .05 && proj(h); if (p) label(o.name, ...p, `italic ${Math.round((W < 760 ? 17 : 20) * k)}px Alegreya,Georgia,serif`, col, 'center'); }

/* ---------- telescope view for the card ---------- */
function eyepiece(name) {
  const cv = $('eye'), c = cv.getContext('2d'), b = bodies.find(x => x.name === name); cv.hidden = !b; if (!b) return;
  const T = A.MakeTime(new Date(now)), z = 168, N = norm([0, 0, 1].map((x, i) => x - b.v[2] * b.v[i])), E = cross([0, 0, 1], b.v), e = norm(E), ang = v => Math.atan2(-dot(v, N), -dot(v, e)); // north up, east left
  c.clearRect(0, 0, 336, 336); const sunA = ang(sun);
  let pole = -Math.PI / 2; if (['Jupiter', 'Saturn', 'Mars'].includes(name)) { const n = A.RotationAxis(name, T).north; pole = ang([n.x, n.y, n.z]); }
  if (name === 'Jupiter') {
    const r = 46, m = A.JupiterMoons(T), u = r / 4.779e-4;
    for (const k of ['io', 'europa', 'ganymede', 'callisto']) { const o = [m[k].x, m[k].y, m[k].z], x = -dot(o, e) * u, y = -dot(o, N) * u, d = Math.hypot(x, y); if (d < r) continue; const f = (r + 8 + (z - r - 20) * Math.sqrt((d / r - 1) / 27)) / d; c.fillStyle = '#fff6e0'; c.beginPath(); c.arc(z + x * f, z + y * f, 4, 0, 7); c.fill(); }
    globe(c, z, z, r, b.frac, sunA, pole, name);
  } else if (name === 'Saturn') {
    const r = 48, B = Math.abs(Math.sin(A.Illumination('Saturn', T).ring_tilt * D)), tilt = A.Illumination('Saturn', T).ring_tilt;
    const ring = front => { c.save(); c.translate(z, z); c.rotate(pole + Math.PI / 2); for (const [q, w, col] of [[1.38, .22, '#8d7a54'], [1.74, .4, '#eed9a5'], [2.14, .22, '#c9b27c']]) { c.strokeStyle = col; c.lineWidth = Math.max(2, w * r * B); const lower = (tilt > 0) === front; c.beginPath(); c.ellipse(0, 0, q * r, q * r * B, 0, lower ? 0 : Math.PI, lower ? Math.PI : 2 * Math.PI); c.stroke(); } c.restore(); };
    ring(false); globe(c, z, z, r, b.frac, sunA, pole, name); ring(true);
  } else globe(c, z, z, { Moon: 138, Venus: 74, Mars: 66, Mercury: 50 }[name], b.frac, sunA, pole, name);
  cv.setAttribute('aria-label', `${name} as drawn for a small telescope, ${Math.round(b.frac * 100)}% lit`);
}

/* ---------- words ---------- */
const WIND = ['north', 'north-northeast', 'northeast', 'east-northeast', 'east', 'east-southeast', 'southeast', 'south-southeast', 'south', 'south-southwest', 'southwest', 'west-southwest', 'west', 'west-northwest', 'northwest', 'north-northwest'];
const wind = az => WIND[Math.round(az / 22.5) % 16], num = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const where = h => { const a = deg(h); return a > 75 ? 'almost overhead' : `${wind(azOf(h))}, ${a < 7 ? 'just above the horizon' : `${num[Math.max(1, Math.round(a / 10))]} fist${Math.round(a / 10) > 1 ? 's' : ''} up`}`; };
const cap = s => s[0].toUpperCase() + s.slice(1);
const phase = () => { const p = A.MoonPhase(A.MakeTime(new Date(now))); return p < 6 || p > 354 ? 'new Moon' : p < 84 ? 'waxing crescent' : p < 96 ? 'first quarter' : p < 174 ? 'waxing gibbous' : p < 186 ? 'full Moon' : p < 264 ? 'waning gibbous' : p < 276 ? 'last quarter' : 'waning crescent'; };
const conName = o => A.Constellation(o.ra / 15, o.dec).name;
const far = au => { const m = au * 8.3168; return m < 60 ? `${Math.round(m)} light minutes` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min at light speed`; };
const size = (km, au) => (2 * Math.asin(km / (au * A.KM_PER_AU)) / D * 3600);
function bodyText(b) {
  const x = b.name;
  if (x === 'Moon') { const ph = phase(), next = A.SearchMoonPhase(ph.startsWith('wax') || ph.startsWith('first') ? 180 : 0, A.MakeTime(new Date(now)), 30); return [`A ${ph}, ${Math.round(b.frac * 100)}% lit and ${Math.round(b.dist * A.KM_PER_AU / 1000) * 1000 >= 1e5 ? (Math.round(b.dist * A.KM_PER_AU / 1000) * 1000).toLocaleString('en') : ''} km away. The dark patches are plains of old lava, and the bright spot with rays near the southern edge is Tycho, a crater about 100 million years old.`.replace('A full', 'The full').replace('A new', 'The new'), `Craters show best along the line between light and dark, where shadows are long. Next ${ph.startsWith('wax') || ph.startsWith('first') ? 'full' : 'new'} Moon: ${next ? fmt(next.date, { day: 'numeric', month: 'long' }) : 'within a month'}.`]; }
  return {
    Mercury: ['The planet most people never knowingly see. It circles so close to the Sun that it only ever shows low in twilight, and only for a week or two at a time.', 'You need a clear, flat horizon. Binoculars help, but only when the Sun is well below it.'],
    Venus: [`Brighter than every star. Unbroken cloud reflects most of the sunlight that hits it, over a surface hot enough to melt lead. It shows phases like the Moon, and right now it is ${Math.round(b.frac * 100)}% lit.`, 'If something brilliant and steady near the horizon looks like an aircraft that never arrives, it is Venus.'],
    Mars: [`The orange tint is rust in the dust. Mars swings hugely in brightness, by a factor of more than fifty, as we lap it every 26 months. Its light tonight took ${Math.round(b.dist * 8.3168)} minutes to arrive.`, 'Planets shine steadily while stars twinkle. Compare it with any orange star nearby.'],
    Jupiter: [`Eleven Earths wide, and among the brightest things in the night sky. Hold binoculars steady and you can see up to four of the moons Galileo found in 1610. They shift position from night to night, and even hour to hour.`, 'The small view shows which side the moons are on tonight, with north up. The gaps are shortened to fit.'],
    Saturn: ['A calm, creamy light to the eye. Any small telescope shows the rings, which are nearly 300,000 km across and in most places only tens of metres thick.', `The rings are tilted ${Math.abs(A.Illumination('Saturn', A.MakeTime(new Date(now))).ring_tilt).toFixed(0)} degrees towards us just now. They were edge-on in 2025 and are opening again.`.replace(' They were edge-on in 2025 and are opening again.', wall(now).year < 2031 && wall(now).year > 2025 ? ' They were edge-on in 2025 and are opening again.' : '')]
  }[x];
}
function riseSet(o) { // for the current night
  const body = o.body ? o.name : 'Star1'; if (!o.body) A.DefineStar('Star1', o.ra / 15, o.dec, 1000);
  const T = new Date(now), up = deg(app(M, o.v)) > -.5, s = A.SearchRiseSet(body, obs, up ? -1 : 1, T, 1.1);
  return s ? [up ? 'Sets' : 'Rises', clock(s.date) + (s.date - now > 6e7 ? ' tomorrow' : '')] : [up ? 'Sets' : 'Rises', 'never from here'];
}
const MAGW = m => m < -2 ? 'dazzling' : m < 0.5 ? 'very bright' : m < 2 ? 'bright' : m < 3.6 ? 'easy' : m < 5 ? 'faint' : 'very faint';
function factRows(o) {
  const h = app(M, o.v), f = [['Look', cap(where(h))], ['Height', `${Math.round(deg(h))}° at ${clock(now)}`], riseSet(o)];
  if (o.mag !== undefined && o.name !== 'Moon') f.push(['Brightness', `${o.mag.toFixed(1)}, ${MAGW(o.mag)}`]);
  if (o.body && o.name !== 'Moon') { const km = { Mercury: 2439.7, Venus: 6051.8, Mars: 3389.5, Jupiter: 71492, Saturn: 60268 }[o.name]; f.push(['In', conName(o)], ['Distance', far(o.dist)], ['Apparent size', `${size(km, o.dist).toFixed(0)} arcseconds`]); }
  return f;
}
const facts = f => { $('facts').innerHTML = f.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join(''); };

/* ---------- planning the tour ---------- */
function plan() {
  const { d0, d1 } = night, live = Date.now(), t0 = live > d0 && live < d1 - 18e5 ? live : d0, steps = [];
  for (let t = t0; t <= d1 + 1; t += 6e5) steps.push({ t, m: rotAt(t) }); if (!steps.length) steps.push({ t: t0, m: rotAt(t0) });
  setTime(t0); const list = [], sky0 = baseLim[st.dark] - (night.lim > -12 ? 1.5 : 0);
  for (const b of bodies.map(x => ({ ...x }))) {
    if (b.name === 'Moon' ? b.frac < .02 : b.mag > (night.lim ? 1.9 : -3)) continue;
    const min = b.name === 'Mercury' ? 7 : b.name === 'Venus' ? 9 : 14;
    const s = steps.find((x, i) => { if (i % 2) return false; const h = app(x.m, eqj(b.name, x.t).v); return h[2] > Math.sin(min * D); });
    if (s) { const e = eqj(b.name, s.t); list.push({ ...b, ...e, t: s.t, m: s.m, kind: b.name === 'Moon' ? 'Our Moon' : 'Planet', fov: 48, title: b.name === 'Moon' ? 'The Moon' : b.name }); }
  }
  const cand = [];
  for (const o of TOUR) {
    if (!night.lim || o.need && sky0 < o.need) continue;
    const v = vec(...o.at), s = steps.find(x => x.t <= t0 + 9e6 && deg(app(x.m, v)) >= 24); if (!s) continue;
    const a = deg(app(s.m, v)); cand.push({ ...o, title: o.name, v, ra: o.at[0], dec: o.at[1], t: s.t, m: s.m, kind: o.id === 'andromeda' || o.id === 'lmc' ? 'Galaxy' : o.id === 'pleiades' ? 'Star cluster' : ['spica', 'canopus', 'achernar', 'fomalhaut', 'polaris'].includes(o.id) ? 'Star' : 'Constellation', score: o.w + Math.min(a, 60) / 30 - (s.t - t0) / 45e5 });
  }
  cand.sort((a, b) => b.score - a.score); const chosen = [];
  for (const o of cand) if (chosen.length < (list.length > 4 ? 5 : 6) && chosen.every(x => dot(x.v, o.v) < Math.cos(17 * D))) chosen.push(o);
  for (const [n, mo, d, ra, dec, zhr, from] of SHOWERS) {
    const w = wall(night.n), near = [w.year - 1, w.year, w.year + 1].map(y => Math.round((Date.UTC(y, mo - 1, d) - Date.UTC(w.year, w.month - 1, w.day)) / 864e5)).find(x => Math.abs(x) <= 1);
    const v = vec(ra, dec), s = near !== undefined && steps.find(x => deg(app(x.m, v)) > 25);
    if (s) list.push({ title: `The ${n} meteors`, kind: 'Meteor shower', ra, dec, v, t: s.t, m: s.m, fov: 95, point: true, text: `${near === 0 ? 'Tonight is the usual peak' : near > 0 ? 'The usual peak is tomorrow night' : 'The peak was last night, with stragglers still coming'}. These are grains shed by ${from}, burning up about 100 km above you. The textbook rate is ${zhr} an hour at best. Expect a good deal fewer, and hardly any under city light.`, hint: 'Lie back and take in as much sky as you can. Meteors appear anywhere, but trace back to the ringed spot.' });
  }
  // Earliest first; at the same hour, walk across the sky starting with whatever sets soonest.
  const all = [...list, ...chosen].sort((a, b) => a.t - b.t), out = [];
  while (all.length) {
    const g = all.filter(o => o.t - all[0].t < 12e5), last = out.at(-1);
    g.sort((a, b) => last ? dot(b.v, last.v) - dot(a.v, last.v) : azScore(a) - azScore(b)); out.push(g[0]); all.splice(all.indexOf(g[0]), 1);
  }
  let t = t0; for (const o of out) { t = Math.max(t, o.t); o.t = t; }
  stops = [intro(t0, out), ...out];
  $('stops').innerHTML = stops.map((s, i) => `<li><button data-i="${i}"><span>${esc(clock(s.t))}</span><b>${esc(s.title)}</b></button></li>`).join('');
  $('marks').innerHTML = [...new Set(stops.map(s => pct(s.t).toFixed(1)))].map(p => `<i style="left:${p}%"></i>`).join('');
}
const azScore = o => { const h = app(o.m, o.v); return h[1] > 0 ? h[2] : 2 - h[2]; }; // western and low first
function intro(t0, out) {
  const pl = out.filter(o => o.body && o.name !== 'Moon'), early = pl.filter(o => o.t < t0 + 36e5).map(o => o.name), late = pl.filter(o => o.t >= t0 + 36e5), and = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
  const m = out.find(o => o.name === 'Moon'), now0 = Math.abs(t0 - Date.now()) < 6e4, first = out[0];
  const text = [!night.lim ? 'The Sun does not set here tonight, so there are no stars to see. Choose another date or a place nearer the equator under Place and view.' : night.lim > -12 ? `It never gets properly dark here tonight. By ${clock(t0)} the brightest stars are out.` : now0 ? `It is ${clock(t0)} and dark over ${place.name}.` : `By ${clock(t0)} the sky over ${place.name} is dark enough for the stars.`,
    !night.lim ? '' : m ? m.t < t0 + 12e5 ? `The Moon is already up, ${Math.round(m.frac * 100)}% lit, and will hide the faintest stars.` : `The Moon, ${Math.round(m.frac * 100)}% lit, does not climb into view until about ${clock(m.t)}, so start early for the faint things.` : moon.frac < .02 ? 'The Moon is new, so it is no bother at all.' : 'The Moon stays low or out of sight during the dark hours.',
    early.length ? night.lim ? `${and(early)} ${early.length > 1 ? 'are' : 'is'} up at the start.` : `${and(early)} may just show in a clear daylight sky.` : '', late.length ? `${and(late.map(o => `${o.name} at about ${clock(o.t)}`))} ${late.length > 1 ? 'follow' : 'follows'}.` : '', !pl.length && night.lim ? 'No bright planets are well placed tonight.' : ''].filter(Boolean).join(' ');
  const h = first ? app(first.m, first.v) : dirOf(180, 35);
  return { title: !night.lim ? 'No night tonight' : now0 ? 'The sky right now' : 'The sky at nightfall', kind: out.length ? `${out.length} ${out.length > 1 ? 'stops' : 'stop'} tonight` : 'Midnight sun', text, hint: 'A fist at arm\'s length covers about 10 degrees of sky. The guide measures in fists.', t: t0, view: [azOf(h), 36], fov: 118, intro: true };
}
const pct = t => cl((t - night.a) / (night.b - night.a), 0, 1) * 100;

/* ---------- moving around ---------- */
function flyTo(to, t, dur = 2600) {
  basis(); const from = { ...cam }, f = { from, to, t0: now, t1: t ?? now, s: performance.now(), dur: still.matches ? 1 : dur };
  f.daz = ((to.az - from.az + 540) % 360) - 180; fly = f;
}
function aim(o, fov, t) { const h = app(rotAt(t ?? now), o.body ? eqj(o.name, t ?? now).v : o.v); return { az: azOf(h), alt: cl(deg(h), 8, 88), fov }; }
let playing = false, dwell = 0, dwellStart = 0;
function show(i, quick) {
  at = cl(i, 0, stops.length - 1); picked = null; setRate(0); const s = stops[at];
  flyTo(s.intro ? { az: s.view[0], alt: s.view[1], fov: s.fov } : aim(s, s.fov, s.t), s.t, quick ? 1 : 2600);
  const keep = now; setTime(s.t); if (s.body) Object.assign(s, bodies.find(b => b.name === s.name), { title: s.title });
  const [text, hint] = s.body ? bodyText(s) : [s.text, s.hint];
  $('kind').textContent = s.kind; $('name').textContent = s.title; $('text').textContent = text;
  const ma = app(M, moon.v)[2]; $('hint').textContent = hint + (s.need && ma > .1 && moon.frac > .5 ? ' The Moon is up, so expect it to look washed out.' : '');
  facts(s.intro ? [['Sunset', night.set ? clock(night.set) : 'none today'], ['Dark from', night.lim > -12 ? 'not fully' : clock(night.d0)], ['Dark until', night.lim > -12 ? 'not fully' : clock(night.d1)], ['Moon', `${cap(phase())}, ${Math.round(moon.frac * 100)}%`]] : factRows(s));
  eyepiece(s.body ? s.name : ''); setTime(keep); $('body').scrollTop = 0;
  document.querySelectorAll('#stops button').forEach((b, k) => k === at ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  $('prev').textContent = 'Back'; $('prev').disabled = at === 0; $('next').disabled = at === stops.length - 1;
  dwell = 5000 + (text + hint).split(' ').length * 290; dwellStart = performance.now(); speak(`${s.title}. ${text} ${hint}`);
}
let talk = 0;
function speak(t) {
  if (!('speechSynthesis' in window)) return; const id = ++talk; speechSynthesis.cancel(); if (!st.voice || !playing) return;
  const u = new SpeechSynthesisUtterance(t); u.lang = 'en'; u.rate = .95; dwell = Math.max(dwell, t.split(' ').length * 700 + 8000);
  u.onend = () => { if (id === talk && playing) dwell = performance.now() - dwellStart + 1500; }; speechSynthesis.speak(u);
}
function setPlay(p) { playing = p; $('playT').textContent = p ? 'Pause' : at === stops.length - 1 ? 'Play again' : at ? 'Carry on' : 'Play the tour'; if (!p) { $('prog').style.transform = 'scaleX(0)'; talk++; window.speechSynthesis?.cancel(); } }
function setRate(r) { rate = r; $('run').setAttribute('aria-pressed', r > 1); $('run').textContent = r > 1 ? 'Stop' : 'Run the night'; }
function pick(o, move) {
  setPlay(false); picked = o; $('playT').textContent = 'Back to the tour'; $('prev').disabled = $('next').disabled = true;
  const c = conV.find(x => x.id === o.id && o.con), title = o.title = o.name || (o.des ? `${o.des} in ${conName(o)}` : `Star in ${conName(o)}`);
  $('name').textContent = o.name === 'Moon' ? 'The Moon' : title; $('hint').textContent = '';
  const story = !o.body && TOUR.find(t => t.name === o.name || t.name.split(/[ ,]/)[0] === o.name || (o.con && t.con[0] === o.id && !['pleiades', 'canopus', 'andromeda', 'polaris', 'spica', 'centaurus', 'lmc', 'achernar', 'fomalhaut'].includes(t.id)) || t.name === 'The ' + o.name);
  if (o.body) { const [a, b] = bodyText(o); $('kind').textContent = o.name === 'Moon' ? 'Our Moon' : 'Planet'; $('text').textContent = a; $('hint').textContent = b; }
  else if (story) { $('kind').textContent = o.con ? 'Constellation' : o.type || 'Star'; $('text').textContent = story.text; $('hint').textContent = story.hint; }
  else if (o.con) { $('kind').textContent = 'Constellation'; $('text').textContent = c.mean && c.mean !== c.name ? `Known in English as the ${c.mean}.` : 'One of the 88 official constellations.'; }
  else if (o.type) { $('kind').textContent = o.type; $('text').textContent = `In ${conName(o)}. ${o.mag < 4 ? 'Visible to the eye from a dark place, and lovely in binoculars.' : 'A target for binoculars or a small telescope.'}`; }
  else { $('kind').textContent = 'Star'; const b = o.bv, k = Math.round(4600 * (1 / (.92 * b + 1.7) + 1 / (.92 * b + .62)) / 100) * 100; $('text').textContent = `${o.des && o.name ? `Also called ${o.des} in ${conName(o)}. ` : ''}Its ${b < 0 ? 'blue-white' : b < .3 ? 'white' : b < .7 ? 'yellow-white' : b < 1.1 ? 'golden' : 'orange'} colour points to a surface near ${k.toLocaleString('en')} °C${b < .5 ? ', hotter than the Sun' : b < .8 ? ', much like the Sun' : ', cooler than the Sun'}.`; }
  eyepiece(o.body ? o.name : ''); facts(factRows(o)); $('body').scrollTop = 0; if (move) flyTo(aim(o, Math.min(cam.fov, 60)), now, 1600);
}
function backToTour() { picked = null; show(at); setPlay(false); }
let sayT; const say = t => { const e = $('say'); e.textContent = t; e.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { e.hidden = true; }, 5000); };

/* ---------- search ---------- */
const index = new Map(); const add = (k, o) => { if (k && !index.has(k.toLowerCase())) index.set(k.toLowerCase(), o); };
for (const b of Object.keys(BODY)) add(b, () => bodies.find(x => x.name === b));
for (const c of conV) add(c.name, () => ({ ...c, con: [c.id] })); for (const d of deep) add(d.name, () => ({ ...d })); for (const s of named) add(s.name, () => ({ ...s }));
for (const c of conV) add(c.mean, () => ({ ...c, con: [c.id] }));
for (const [k, v] of [['big dipper', 'ursa major'], ['north star', 'polaris'], ['southern cross', 'crux'], ['m31', 'andromeda galaxy'], ['m42', 'orion nebula'], ['m45', 'pleiades'], ['m13', 'hercules cluster'], ['alpha centauri', 'rigil kentaurus'], ['the moon', 'moon'], ['seven sisters', 'pleiades']]) index.set(k, index.get(v));
function find(q, typing) {
  q = q.trim().toLowerCase(); if (!q) return; const k = index.has(q) ? q : typing ? null : [...index.keys()].find(x => x.startsWith(q)) || [...index.keys()].find(x => x.includes(q));
  if (!k) { if (!typing) say(`Nothing called "${q}" on this map.`); return; }
  const o = index.get(k)(); $('find').value = ''; $('find').blur();
  if (deg(app(M, o.v)) < 3) {
    let t = null; for (const back of [now, night.d0]) { for (let x = back; x <= night.d1 && t === null; x += 6e5) if (deg(app(rotAt(x), o.body ? eqj(o.name, x).v : o.v)) > 10) t = x; if (t !== null) break; }
    if (t === null) { say(`${o.name} does not get above the horizon in the dark hours of this night.`); return; }
    say(`${o.name} is down at ${clock(now)}. Moving to ${clock(t)}.`); setRate(0); const v = aim(o, Math.min(cam.fov, 60), t); setTime(t); pick(index.get(k)()); flyTo(v, t, 1600);
  } else pick(o, true);
}

/* ---------- controls ---------- */
function setNight(n) {
  night = n; $('date').value = (w => `${w.year}-${String(w.month).padStart(2, 0)}-${String(w.day).padStart(2, 0)}`)(wall(n.n));
  const q = []; for (let i = 0; i <= 24; i++) { const a = alt('Sun', n.a + (n.b - n.a) * i / 24); q.push(a > -1 ? '#e79a72' : a > -6 ? '#6b6f80' : a > -12 ? '#2b5566' : a > -18 ? '#173c48' : '#0f2c35'); } $('grad').style.background = `linear-gradient(90deg,${q})`;
  const [a, b] = $('ends').children; a.textContent = clock(n.a); b.textContent = clock(n.b);
  $('title').textContent = `${Math.abs(tonight().n - n.n) < 36e5 ? 'Tonight' : 'The sky'} over ${place.name}`;
  layout(); plan(); setPlay(false); show(0, true); setPlay(false);
}
function setPlace(p, keepNight) { const w = night && keepNight ? wall(night.n) : null; place = st.place = p; save(); obs = new A.Observer(p.lat, p.lon, 0); $('place').value = p.country ? `${p.name}, ${p.country}` : p.name; bodyT = -1; setNight(w ? makeNight(noon(w.year, w.month, w.day)) : tonight()); }
function readPlace() {
  const v = $('place').value.trim(), m = v.match(/^(-?\d+(?:\.\d+)?)[°\s]*,?\s*(-?\d+(?:\.\d+)?)°?$/);
  if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) return setPlace({ name: `${(+m[1]).toFixed(1)}°, ${(+m[2]).toFixed(1)}°`, country: '', lat: +m[1], lon: +m[2], tz: myTz }, true);
  const l = v.toLowerCase(), p = places.find(x => `${x[0]}, ${x[1]}`.toLowerCase() === l) || places.find(x => x[0].toLowerCase() === l) || places.find(x => l && x[0].toLowerCase().startsWith(l));
  if (p) setPlace(asPlace(p), true); else say('Not in the list. Try a big city nearby, or type latitude, longitude.');
}
const goNow = () => { const t = tonight(); if (t.n !== night.n) setNight(t); if (Date.now() < night.a || Date.now() > night.b) say('It is daytime there now, so most of this is hidden by the Sun.'); picked = null; fly = null; setTime(Date.now()); setPlay(false); setRate(1); };
const release = () => { if (playing) setPlay(false); };
function wire() {
  $('things').innerHTML = [...Object.keys(BODY), ...conV.map(c => c.name), ...deep.map(d => d.name), ...named.map(s => s.name)].map(x => `<option value="${esc(x)}">`).join('');
  $('cities').innerHTML = places.map(p => `<option value="${esc(`${p[0]}, ${p[1]}`)}">`).join('');
  $('play').onclick = () => { if (picked) return backToTour(); if (playing) return setPlay(false); setPlay(true); show(at === stops.length - 1 ? 0 : at || 0); if (at === 0) dwell = Math.min(dwell, 14000); };
  $('prev').onclick = () => show(at - 1); $('next').onclick = () => show(at + 1);
  $('stops').onclick = e => { const b = e.target.closest('button'); if (b) { const p = playing; show(+b.dataset.i); setPlay(p); } };
  $('optsBtn').onclick = () => { const h = $('opts').hidden = !$('opts').hidden; $('optsBtn').setAttribute('aria-expanded', !h); $('optsBtn').textContent = h ? 'Place and view' : 'Close'; };
  $('find').oninput = e => { if (e.inputType === 'insertReplacementText' || !e.inputType) find(e.target.value, true); }; $('find').onkeydown = e => { if (e.key === 'Enter') find(e.target.value); };
  $('place').onfocus = e => e.target.select(); $('place').onchange = readPlace;
  $('date').onchange = e => { const [y, m, d] = e.target.value.split('-').map(Number); if (y >= 1800 && y <= 2200 && d) setNight(makeNight(noon(y, m, d))); };
  for (const r of document.querySelectorAll('[name=dark]')) { r.checked = r.value === st.dark; r.onchange = () => { st.dark = r.value; save(); const t = now, v = { ...cam }; plan(); show(0, true); setPlay(false); fly = null; Object.assign(cam, v); setTime(t); flyTo({ az: stops[0].view[0], alt: 36, fov: 118 }, stops[0].t, 1200); }; }
  for (const k of ['lines', 'labels', 'grid', 'voice', 'red']) { $(k).checked = st[k]; $(k).onchange = e => { st[k] = e.target.checked; save(); document.body.classList.toggle('red', st.red); if (k === 'voice' && !st.voice) window.speechSynthesis?.cancel(); }; } document.body.classList.toggle('red', st.red);
  if (!('speechSynthesis' in window)) $('voiceL').hidden = true;
  const pol = document.permissionsPolicy || document.featurePolicy;
  if (navigator.geolocation && (pol ? pol.allowsFeature('geolocation') : window.top === window)) { $('geo').hidden = false; $('geo').onclick = () => navigator.geolocation.getCurrentPosition(p => setPlace({ name: 'your location', country: '', lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2), tz: myTz }), () => say('Your browser did not share a location. Pick a city instead.')); }
  $('now').onclick = goNow; $('run').onclick = () => { release(); fly = null; if (now >= night.b - 6e4) setTime(night.a); setRate(rate > 1 ? 0 : 1200); };
  $('time').oninput = e => { release(); fly = null; setRate(0); setTime(night.a + (night.b - night.a) * e.target.value / 1000); };
  // looking around
  const ov = $('ov'), pts = new Map(); let moved = 0, pinch;
  ov.onpointerdown = e => { ov.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; pinch = pts.size === 2 ? [Math.hypot(...[0, 1].map(i => [...pts.values()][0][i] - [...pts.values()][1][i])), cam.fov] : null; if (pts.size > 1) moved = 99; ov.classList.add('drag'); };
  ov.onpointermove = e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return; stopFly();
    if (pinch) { const q = [...pts.values()]; if (q.length < 2) return; cam.fov = cl(pinch[1] * pinch[0] / Math.max(20, Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1])), 12, 190); return; }
    const k = 1 / K / D; cam.az = (cam.az - dx * k / Math.max(.25, Math.cos(cam.alt * D)) + 360) % 360; cam.alt = cl(cam.alt + dy * k, -10, 90);
  };
  ov.onpointerup = ov.onpointercancel = e => { pts.delete(e.pointerId); if (!pts.size) { ov.classList.remove('drag'); if (moved < 6 && e.type === 'pointerup') tap(e.clientX, e.clientY); } };
  ov.onwheel = e => { e.preventDefault(); stopFly(); cam.fov = cl(cam.fov * Math.exp(e.deltaY * (e.deltaMode ? .03 : .0012)), 12, 190); }; ov.addEventListener('wheel', () => {}, { passive: false });
  ov.onkeydown = e => { const s = cam.fov / 14, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (k) { stopFly(); cam.az = (cam.az + k[0] + 360) % 360; cam.alt = cl(cam.alt + k[1], -10, 90); e.preventDefault(); } else if (e.key === '+' || e.key === '=') { stopFly(); cam.fov = cl(cam.fov / 1.15, 12, 190); } else if (e.key === '-') { stopFly(); cam.fov = cl(cam.fov * 1.15, 12, 190); } };
  addEventListener('keydown', e => { if (e.key === 'Escape' && !$('opts').hidden) { $('optsBtn').click(); $('optsBtn').focus(); } });
  addEventListener('resize', layout);
  $('gl').addEventListener('webglcontextlost', e => { e.preventDefault(); gl = null; }); $('gl').addEventListener('webglcontextrestored', initGL);
  $('list').open = W > 760;
}
function stopFly() { release(); if (fly) { const t = fly.t1; fly = null; setTime(t); } }
function tap(x, y) {
  if (!$('opts').hidden) $('optsBtn').click();
  let best = null, bs = 26; const test = (o, bonus) => { const h = app(M, o.v), p = h[2] > 0 && proj(h); if (!p) return; const d = Math.hypot(p[0] - x, p[1] - y) - bonus; if (d < bs && d < 26 - bonus) { bs = d; best = o; } };
  for (const b of bodies) if (b.name === 'Moon' || b.mag < lim + 1.5) test(b, 12); for (const d of deep) if (d.mag < lim - .6 && cam.fov < 75) test(d, 6);
  for (let i = 0; i < NS && S[i * 4 + 2] / 100 < lim - .3; i++) test({ v: starV[i], i }, Math.max(0, 8 - S[i * 4 + 2] / 100 * 2.2));
  if (!best) return; stopFly(); setRate(rate > 1 ? 0 : rate); pick(best.i !== undefined ? starO(best.i) : { ...best });
}

/* ---------- frame loop ---------- */
let last = 0, shown = '';
function frame(ts) {
  requestAnimationFrame(frame); const dt = Math.min(ts - last, 100); last = ts;
  if (fly) { const u = cl((performance.now() - fly.s) / fly.dur, 0, 1), k = u * u * u * (u * (6 * u - 15) + 10); cam.az = (fly.from.az + fly.daz * k + 360) % 360; cam.alt = fly.from.alt + (fly.to.alt - fly.from.alt) * k; cam.fov = fly.from.fov + (fly.to.fov - fly.from.fov) * k; if (fly.t1 !== fly.t0 || u === 1) setTime(fly.t0 + (fly.t1 - fly.t0) * k); if (u === 1) fly = null; }
  else if (rate) { let t = rate === 1 ? Date.now() : now + dt * rate; if (rate > 1 && t >= night.b) { t = night.b; setRate(0); } setTime(t); }
  if (playing && !picked) { const u = (performance.now() - dwellStart) / dwell; $('prog').style.transform = `scaleX(${cl(u, 0, 1)})`; if (u >= 1) { if (at < stops.length - 1) show(at + 1); else setPlay(false); } }
  basis(); if (gl) drawGL(); drawOverlay();
  const w = `${day(now)}, ${clock(now)}`; if (w !== shown) { $('when').textContent = shown = w; $('time').setAttribute('aria-valuetext', clock(now)); } if (document.activeElement !== $('time') || rate || fly) $('time').value = pct(now) * 10;
}
function start(d) {
  load(d?.st); layout(); wire(); try { initGL(); } catch (e) { gl = null; console.error(e); }
  setPlace(st.place || guess()); if (!st.place) save();
  if (d?.at) { show(d.at, true); setPlay(false); }
  window.claude?.hot?.snapshot?.(() => ({ st, at })); requestAnimationFrame(frame);
}
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? {});
}
