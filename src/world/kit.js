// Shared pieces for the 3D scenes: sky, materials and Islamic building parts. Everything is made in code, no image files.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const seeded = (q) => () => (q = (q * 16807) % 2147483647) / 2147483647;
const NOISE = `
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hash3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}`;

// ---- sky: gradient, sun or crescent, stars, Milky Way and drifting clouds ----
export function makeSky(o = {}) {
  const u = { top: { value: new T.Color() }, low: { value: new T.Color() }, glow: { value: new T.Color() }, sun: { value: new T.Vector3(0, 1, 0) }, day: { value: 1 }, dark: { value: 0 }, time: { value: 0 }, cloud: { value: o.cloud ?? 0.5 }, milky: { value: o.milky ?? 0.6 }, orb: { value: o.orb ?? 1 } };
  const m = new T.ShaderMaterial({ uniforms: u, side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: `varying vec3 d;uniform vec3 top,low,glow,sun;uniform float day,dark,time,cloud,milky,orb;${NOISE}
void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(low,top,pow(h,.5));float s=max(dot(v,sun),0.);
c+=glow*(pow(s,8.)*.13+pow(s,70.)*.35)*mix(.35,1.,day);
if(dark>.02){vec3 g=v*230.;vec3 id=floor(g);vec3 f=fract(g)-.5;float r=hash3(id);float st=step(.985,r)*(1.-smoothstep(.05,.4,length(f)))*(.6+.4*sin(time*(1.+r*3.)+r*90.));c+=dark*st*vec3(.85,.92,1.)*(.5+1.6*fract(r*57.))*smoothstep(.0,.12,v.y);
vec3 n=normalize(vec3(.72,.66,.2));float b=dot(v,n);vec2 q=vec2(atan(v.x,-v.z)*2.2,b*4.);float band=exp(-b*b*22.);float dust=fbm(q*2.3+3.);float mw=band*(.35+.9*fbm(q*1.7))*(1.-smoothstep(.3,.62,dust));c+=dark*milky*1.25*mw*mix(vec3(.23,.28,.5),vec3(.62,.46,.44),exp(-b*b*70.)*.7)*smoothstep(0.,.25,v.y);
vec3 g2=v*300.;float r2=hash3(floor(g2));c+=dark*milky*band*step(.975,r2)*(1.-smoothstep(.0,.45,length(fract(g2)-.5)))*.55*smoothstep(0.,.2,v.y);}
float disc=0.;if(orb>0.){vec3 r=normalize(cross(sun,vec3(0,1,0)));vec3 w=cross(r,sun);vec2 p=vec2(dot(v,r),dot(v,w));float R=.042*orb;if(dot(v,sun)>0.){if(day>.5)disc=(1.-smoothstep(R*.93,R,length(p)));else disc=(1.-smoothstep(R*.94,R,length(p)))*smoothstep(R*.8,R*.88,length(p-vec2(.40,.22)*R));}
c=mix(c,day>.5?glow*2.6+.5:vec3(1.5,1.47,1.35),disc);}
if(cloud>0.&&v.y>.0){vec2 p=v.xz/(v.y+.16)*1.15+vec2(time*.006,time*.002);float n=fbm(p*1.1+fbm(p*.8+7.)*.8);float a=smoothstep(.62-cloud*.3,.95,n)*smoothstep(.0,.2,v.y);float lit=fbm(p*1.1+vec2(.12,.1))-n;vec3 cc=mix(low,vec3(1.),day*.5)+glow*(.25*pow(s,3.)+max(-lit,0.)*.9)*mix(.25,1.,day);c=mix(c,cc,a*mix(.32,.85,day)*(1.-disc*.4));}
c+=(hash(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);}` });
  const mesh = new T.Mesh(new T.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.scale.setScalar(900);
  return { mesh, u };
}

// ---- textures ----
export function canvasTex(w, h, draw, repeat, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; if (repeat) t.repeat.set(...repeat); t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; }
export const starPath = (c, x, y, r, turn = 0) => { c.beginPath(); for (let i = 0; i < 16; i++) { const a = turn + (i * Math.PI) / 8, k = i % 2 ? r * 0.7654 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); };
export const speckle = (c, w, h, n, a, seed = 3) => { const r = seeded(seed); for (let i = 0; i < n; i++) { c.fillStyle = r() > 0.5 ? `rgba(255,255,255,${a * r()})` : `rgba(0,0,0,${a * r()})`; const s = 1 + r() * r() * w * 0.05; c.fillRect(r() * w, r() * h, s, s * (0.3 + r())); } };
export const ashlar = (color, rows = 8, repeat) => canvasTex(512, 512, (c, w, h) => { const r = seeded(9), k = new T.Color(color); for (let y = 0; y < rows; y++) for (let x = -1; x < 5; x++) { const v = 0.93 + r() * 0.1, q = k.clone().multiplyScalar(v); c.fillStyle = `#${q.getHexString()}`; const bw = w / 4, bh = h / rows; c.fillRect(x * bw + (y % 2 ? bw / 2 : 0), y * bh, bw, bh); c.strokeStyle = 'rgba(0,0,0,.13)'; c.lineWidth = 1.5; c.strokeRect(x * bw + (y % 2 ? bw / 2 : 0), y * bh, bw, bh); } speckle(c, w, h, 900, 0.05); }, repeat);
// Star-and-cross tiling, the classic eight-fold pattern.
export const girih = (colors, repeat, n = 2) => canvasTex(1024, 1024, (c, w) => { const s = w / n; c.fillStyle = colors[0]; c.fillRect(0, 0, w, w); for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i * s, y = j * s; starPath(c, x, y, s * 0.485); c.fillStyle = colors[1]; c.fill(); c.lineWidth = s * 0.02; c.strokeStyle = colors[3]; c.stroke(); starPath(c, x, y, s * 0.3); c.fillStyle = colors[2]; c.fill(); c.stroke(); starPath(c, x, y, s * 0.13); c.fillStyle = colors[3]; c.fill(); starPath(c, x + s / 2, y + s / 2, s * 0.13, Math.PI / 8); c.fillStyle = colors[2]; c.fill(); c.stroke(); } speckle(c, w, w, 1200, 0.035); }, repeat);

// ---- geometry ----
export const put = (g, x = 0, y = 0, z = 0, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); return g; };
export const box = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => put(new T.BoxGeometry(w, h, d).translate(0, h / 2, 0), x, y, z, ry);
export const cyl = (r0, r1, h, x = 0, y = 0, z = 0, n = 24) => put(new T.CylinderGeometry(r1, r0, h, n).translate(0, h / 2, 0), x, y, z);
export const merge = (list) => mergeGeometries(list.map((g) => { const k = g.index ? g.toNonIndexed() : g; for (const a of Object.keys(k.attributes)) if (!['position', 'normal', 'uv'].includes(a)) k.deleteAttribute(a); return k; }));
export function mesh(list, mat, parent, shadow = true) { const m = new T.Mesh(Array.isArray(list) ? merge(list) : list, mat); m.castShadow = m.receiveShadow = shadow; parent?.add(m); return m; }
export function dome(r, h, x = 0, y = 0, z = 0, point = 0.12, n = 48) { const pts = []; for (let i = 0; i <= 28; i++) { const a = (i / 28) * Math.PI / 2, k = Math.sin(a); pts.push(new T.Vector2(Math.max(0.0001, Math.cos(a) * r), k * h + point * h * k ** 9)); } return put(new T.LatheGeometry(pts, n), x, y, z); }
export function finial(s, x, y, z) { // spheres on a spike, then a crescent
  const c = new T.TorusGeometry(s * 0.34, s * 0.075, 8, 28, Math.PI * 1.55).rotateZ(Math.PI * 0.725); return merge([cyl(s * 0.06, s * 0.03, s * 1.1, 0, 0, 0, 8), new T.SphereGeometry(s * 0.17, 14, 10).translate(0, s * 0.2, 0), new T.SphereGeometry(s * 0.11, 12, 8).translate(0, s * 0.55, 0), c.translate(0, s * 1.42, 0)]).translate(x, y, z);
}
export function archShape(p, x, y0, w, spring, top) { const a = x - w / 2, b = x + w / 2, m = top - spring; p.moveTo(a, y0); p.lineTo(a, spring); p.bezierCurveTo(a, spring + m * 0.55, x - w * 0.24, top - m * 0.16, x, top); p.bezierCurveTo(x + w * 0.24, top - m * 0.16, b, spring + m * 0.55, b, spring); p.lineTo(b, y0); p.closePath(); }
// A wall of n pointed arches along x, starting at 0.
export function arcade(n, span, height, depth, { open = 0.74, spring = 0.55, top = 0.86, y0 = 0 } = {}) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(n * span, 0); s.lineTo(n * span, height); s.lineTo(0, height); s.closePath(); for (let i = 0; i < n; i++) { const h = new T.Path(); archShape(h, (i + 0.5) * span, y0 + 0.001, span * open, height * spring, height * top); s.holes.push(h); } return new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -depth / 2); }
export function windowGeo(w, h) { const s = new T.Shape(); archShape(s, 0, 0, w, h * 0.62, h); return new T.ShapeGeometry(s, 6); }
export function minaret(h, r, mats, parent, x, z, { balconies = 2, green = false } = {}) {
  const g = new T.Group(); g.position.set(x, 0, z); const st = [box(r * 3, h * 0.16, r * 3), cyl(r * 1.5, r, h * 0.05, 0, h * 0.16, 0, 16), cyl(r, r * 0.86, h * 0.62, 0, h * 0.2, 0, 16)];
  const lamps = []; for (let i = 0; i < balconies; i++) { const y = h * (0.82 - i * 0.2); st.push(cyl(r * 0.9, r * 1.6, r * 1.3, 0, y - r * 1.3, 0, 16), cyl(r * 1.65, r * 1.65, r * 0.7, 0, y, 0, 16)); lamps.push(cyl(r * 1.67, r * 1.67, r * 0.16, 0, y + r * 0.72, 0, 16)); }
  mesh(st, mats.stone, g); mesh([cyl(r * 1.02, 0.001, h * 0.2, 0, h * 0.82 + r * 0.9, 0, 16)], mats.lead, g); mesh(finial(r * 1.4, 0, h * 1.01 + r * 0.9, 0), mats.gold, g, false); mesh(lamps, green ? mats.greenLamp || mats.lamp : mats.lamp, g, false); parent.add(g); return g; }

// ---- water: mirrors the scene with moving ripples ----
export const waterShader = { name: 'Water', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, time: { value: 0 }, deep: { value: new T.Color('#0b2a38') }, rough: { value: 1 }, scale: { value: 1 }, eye: { value: new T.Vector3() }, sun: { value: new T.Vector3(0, 1, 0) }, glow: { value: new T.Color() }, haze: { value: new T.Color() }, far: { value: 900 } },
  vertexShader: 'uniform mat4 textureMatrix;varying vec4 uvp;varying vec3 w;void main(){uvp=textureMatrix*vec4(position,1.);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform vec3 deep,eye,sun,glow,haze;uniform float time,rough,scale,far;varying vec4 uvp;varying vec3 w;${NOISE}
float hgt(vec2 p){return fbm(p*.55+vec2(time*.16,time*.07))+.5*fbm(p*1.7-vec2(time*.12,-time*.19));}
void main(){vec2 p=w.xz*scale;float dist=length(eye-w);float e=.08+dist*.0012;float h=hgt(p);vec2 g=vec2(hgt(p+vec2(e,0.))-h,hgt(p+vec2(0.,e))-h)/e;float fade=1./(1.+dist*.006);vec3 n=normalize(vec3(-g.x*.32*rough,1.,-g.y*.32*rough));vec3 v=normalize(eye-w);
float fr=.05+.95*pow(1.-max(dot(vec3(0,1,0),v),0.),4.);vec2 uv=uvp.xy/uvp.w+n.xz*vec2(.055,.15)*rough*(.25+fade);vec3 r=texture2D(tDiffuse,clamp(uv,.001,.999)).rgb;r=.6*r+.2*texture2D(tDiffuse,clamp(uv+vec2(0.,.012*rough),.001,.999)).rgb+.2*texture2D(tDiffuse,clamp(uv-vec2(0.,.012*rough),.001,.999)).rgb;
vec3 c=mix(deep,r,clamp(fr+.12,0.,1.));vec3 hv=normalize(v+sun);c+=glow*pow(max(dot(n,hv),0.),260.)*2.2;c=mix(c,haze,smoothstep(far*.35,far,dist)*.85);gl_FragColor=vec4(c,1.);}` };
