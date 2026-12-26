// The painted look: brush texture, sunset light, haze and sky shared by every material, plus the final image pass.
import * as THREE from 'three';
export const SUN = new THREE.Vector3(.2, .31, -.92).normalize();
export const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647) ^ 0x5bf03635; h = Math.imul(h ^ h >>> 13, 1274126177); h = Math.imul(h ^ h >>> 16, 2246822519); return ((h ^ h >>> 15) >>> 0) / 4294967296; };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };

// Tiling brushwork. R: broad strokes, G: soft clouds of tone, B: fine dry bristles
function brushTexture() {
  const N = 512, layer = (n, len, wid, al, ang, seed) => {
    const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const r = k => hash(i, k, seed), x = r(1) * N, y = r(2) * N, L = len * (.4 + r(3)), a = ang + (r(4) - .5) * 1.1, v = r(5) * 255 | 0, w = wid * (.35 + r(6)), dx = Math.cos(a) * L, dy = Math.sin(a) * L, bend = (r(7) - .5) * L * .4;
      g.strokeStyle = `rgba(${v},${v},${v},${al * (.5 + r(8))})`;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -L * 1.5 || x + ox > N + L * 1.5 || y + oy < -L * 1.5 || y + oy > N + L * 1.5) continue; for (let k = 0; k < 4; k++) { g.lineWidth = w * (.34 - k * .05); const o = (k - 1.5) * w * .24; g.beginPath(); g.moveTo(x + ox - dy / L * o, y + oy + dx / L * o); g.quadraticCurveTo(x + ox + dx / 2 - bend * dy / L, y + oy + dy / 2 + bend * dx / L + o, x + ox + dx * (1 - k * .05), y + oy + dy + o); g.stroke(); } }
    } return g.getImageData(0, 0, N, N).data;
  };
  const a = layer(2600, 78, 20, .3, .15, 1), c = layer(5200, 34, 5, .3, 1.35, 3), out = new Uint8Array(N * N * 4);
  const vn = (x, y, p, s) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), q = (a, b) => hash(((a % p) + p) % p, ((b % p) + p) % p, s); return lerp(lerp(q(i, j), q(i + 1, j), u), lerp(q(i, j + 1), q(i + 1, j + 1), u), v); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; let v = 0, am = .5, p = 5; for (let o = 0; o < 5; o++) { v += am * vn(x / N * p, y / N * p, p, 40 + o); am *= .5; p *= 2; } out[i] = clamp((a[i] - 128) * 1.35 + 128, 0, 255); out[i + 1] = clamp((v / .97 - .5) * 1.5 + .5) * 255; out[i + 2] = c[i]; out[i + 3] = 255; }
  const t = new THREE.DataTexture(out, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export const U = { time: { value: 0 }, sun: { value: SUN }, brush: { value: null }, smap: { value: null }, mapR: { value: new THREE.Vector4(-1024, -1152, 2048, 2304) }, flow: { value: 0 } };
export function initLook() { U.brush.value = brushTexture(); }

export const PAINT = `
uniform sampler2D brush,smap;uniform vec3 sun;uniform vec4 mapR;uniform float time;
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec3 skyBase(vec3 d){float s=dot(normalize(d.xz+1e-4),normalize(sun.xz))*.5+.5,y=max(d.y,0.);
 vec3 hor=mix(vec3(.16,.08,.30),vec3(1.7,.43,.08),s*s*s),mid=mix(vec3(.05,.07,.32),vec3(.52,.10,.24),s*s),top=mix(vec3(.015,.055,.27),vec3(.02,.12,.46),s);
 return mix(mix(hor,mid,smoothstep(0.,.2,y)),top,smoothstep(.12,.62,y));}
vec3 haze(vec3 c,vec3 P){vec3 V=P-cameraPosition;float d=length(V);vec3 r=V/d;float s=pow(max(dot(normalize(r.xz+1e-4),normalize(sun.xz)),0.),3.);
 vec3 hc=mix(vec3(.075,.06,.215),vec3(.60,.16,.16),s);float f=1.-exp(-pow(d/1750.,1.4));f+=(1.-f)*.22*exp(-max(P.y,0.)/38.)*smoothstep(80.,800.,d);
 return mix(c,hc,min(f,.93));}
// Light arrives in brushed steps, not smooth gradients: warm where the baked sun reaches, violet where it does not
vec3 lit(vec3 alb,vec3 N,vec3 P,float b,out float L){
 vec3 m=texture2D(smap,(P.xz+N.xz*2.6-mapR.xy)/mapR.zw).rgb;
 float sh=smoothstep(-1.5,3.5,P.y-m.g+(b-.5)*5.+.8),nd=dot(N,sun)+(b-.5)*.34;
 L=(smoothstep(.02,.16,nd)*.55+smoothstep(.3,.5,nd)*.45)*sh;
 float deep=clamp((m.b-P.y)/70.,0.,1.),up=N.y*.5+.5;
 vec3 amb=mix(vec3(.10,.05,.17),vec3(.095,.10,.33),up)*mix(1.,.5,deep);amb+=vec3(.17,.035,.07)*max(-N.z*.6+.2,0.)*(1.-deep);amb+=vec3(.0,.035,.12)*max(N.z,0.);
 return alb*(amb*1.25+vec3(3.5,1.12,.42)*L);}
`;
export const mat = (o) => new THREE.ShaderMaterial({ ...o, uniforms: { ...U, ...(o.uniforms || {}) }, fragmentShader: PAINT + o.fragmentShader });

export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), mat({ side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;
  void main(){vec3 v=normalize(d);vec3 c=skyBase(v);float sd=max(dot(v,sun),0.),s=dot(normalize(v.xz),normalize(sun.xz))*.5+.5;float y=max(v.y,.0);
   vec2 p=v.xz/(y+.20);p=mat2(.94,.34,-.34,.94)*p;float t=time*.0012;
   vec2 q=vec2(p.x*.105,p.y*.23);vec4 b=texture2D(brush,q*2.3+t),fb=texture2D(brush,q*6.1-t);vec2 wv=(b.rg-.5)*.10;
   float n=texture2D(brush,q+wv+vec2(.37+t,.11)).g*.66+texture2D(brush,q*2.6+wv+.4).g*.26+(b.r-.5)*.16+(fb.r-.5)*.07;
   float m=texture2D(brush,q+wv+vec2(.37+t,.11)+vec2(.012,-.035)).g*.66+texture2D(brush,q*2.6+wv+vec2(.412,.365)).g*.26+(b.b-.5)*.10;
   float cov=smoothstep(.01,.1,y),a=smoothstep(.40,.45,n)*cov,core=smoothstep(.50,.56,n+(fb.b-.5)*.06),rimL=smoothstep(.0,.045,n-m+.012)*(1.-core*.65);float lo=1.-smoothstep(.10,.62,y);
   vec3 body=mix(vec3(.085,.06,.24),vec3(.24,.075,.24),s*s),dark=mix(vec3(.05,.045,.19),vec3(.15,.055,.21),s*s),fire=mix(vec3(.30,.10,.34),mix(vec3(.80,.10,.16),vec3(1.7,.27,.09),lo*s),s*s);
   vec3 cl=mix(body,dark,core)*(.75+.5*b.r);cl=mix(cl,fire*(.7+.6*fb.r),rimL*(.35+.65*lo)*(.45+.55*s));c=mix(c,cl,a*.95);
   float st=smoothstep(.56,.62,texture2D(brush,vec2(atan(v.x,v.z)*.55,y*3.1+b.r*.05)).r)*smoothstep(.03,.07,y)*smoothstep(.34,.16,y);c=mix(c,fire*1.05,st*.6*s);
   c*=.9+.2*texture2D(brush,p*.55).r;
   c+=vec3(1.9,.66,.22)*(pow(sd,14.)*.12+pow(sd,120.)*.75);c=mix(c,vec3(7.,4.6,2.5),smoothstep(.99915,.99945,sd+(b.r-.5)*.00012));
   vec3 g=floor(v*170.);float star=step(.9972,h2(g.xy+g.z*7.3))*smoothstep(.45,.1,length(fract(v*170.)-.5));c+=star*(1.-a)*smoothstep(.35,.8,y)*.5;
   gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}

// ---------- final image ----------
const FS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.quad);
    const m = (f, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false });
    this.down = m('varying vec2 u;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u-vec2(px.x,-px.y)).rgb;c/=8.;c=min(c,vec3(9.));if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th,th*2.4,l);}gl_FragColor=vec4(c,1.);}', { t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } });
    this.up = m('varying vec2 u;uniform sampler2D t,s;uniform vec2 px;void main(){vec3 c=vec3(0.);c+=texture2D(t,u+vec2(-2.*px.x,0.)).rgb+texture2D(t,u+vec2(2.*px.x,0.)).rgb+texture2D(t,u+vec2(0.,2.*px.y)).rgb+texture2D(t,u-vec2(0.,2.*px.y)).rgb+2.*(texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u-vec2(px.x,-px.y)).rgb);gl_FragColor=vec4(c/12.+texture2D(s,u).rgb*.6,1.);}', { t: { value: null }, s: { value: null }, px: { value: new THREE.Vector2() } });
    this.fin = m(`varying vec2 u;uniform sampler2D t,bl,dep,brush;uniform vec2 px;uniform float near,far,spd,time,pop,q,fade;
     float D(vec2 p){float z=texture2D(dep,p).r*2.-1.;return 2.*near*far/(far+near-z*(far-near));}
     // Smallest-variance quarter of the neighbourhood: flattens detail into dabs of paint while keeping edges crisp
     vec3 dab(vec2 p){vec3 best=vec3(0.);float bv=1e9;for(int k=0;k<4;k++){vec2 s=vec2(k<2?1.:-1.,(k==0||k==2)?1.:-1.)*px;vec3 a=texture2D(t,p).rgb,b=texture2D(t,p+s*vec2(1.5,.3)).rgb,c=texture2D(t,p+s*vec2(.3,1.5)).rgb,d=texture2D(t,p+s*1.7).rgb;a=min(a,8.);b=min(b,8.);c=min(c,8.);d=min(d,8.);vec3 m=(a+b+c+d)*.25;vec3 v=(a*a+b*b+c*c+d*d)*.25-m*m;float e=(v.r+v.g+v.b)/(dot(m,m)+.02);if(e<bv){bv=e;best=m;}}return best;}
     void main(){vec2 c=u-.5;float r=length(c*vec2(1.25,1.));vec2 p=u+(texture2D(brush,gl_FragCoord.xy/420.).rb-.5)*px*1.6*q;
      vec3 col=q>.5?mix(dab(p),texture2D(t,p).rgb,.3):texture2D(t,p).rgb;
      float ab=(.0006+.0075*spd+.004*pop)*smoothstep(.16,.75,r);if(ab>.0007){col.r=mix(col.r,texture2D(t,p-c*ab*1.6).r,.85);col.b=mix(col.b,texture2D(t,p+c*ab*1.6).b,.85);}
      if(spd>.02&&r>.2){vec3 a=vec3(0.);float k=spd*.05*smoothstep(.2,.8,r);for(int i=1;i<6;i++)a+=min(texture2D(t,p-c*k*float(i)*.4).rgb,6.);col=mix(col,a/5.,.75*smoothstep(.2,.5,r));}
      float d0=D(u);vec2 o=px*1.1;float e=abs(D(u+vec2(o.x,0.))+D(u-vec2(o.x,0.))-2.*d0)+abs(D(u+vec2(0.,o.y))+D(u-vec2(0.,o.y))-2.*d0);float ink=smoothstep(.025,.1,e/d0)*smoothstep(240.,30.,d0);col*=mix(vec3(1.),vec3(.34,.24,.44),ink*.8);
      col+=texture2D(bl,u).rgb*vec3(.26,.20,.25);
      col*=1.;float l=dot(col,vec3(.3,.55,.15));
      vec3 x=max(col,0.);x*=.92;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);x=mix(vec3(dot(x,vec3(.3,.55,.15))),x,1.1);
      x=mix(x,x*vec3(.93,.9,1.1)+vec3(.012,.004,.032),1.-smoothstep(0.,.35,l));
      vec2 g=mat2(.7071,-.7071,.7071,.7071)*gl_FragCoord.xy/4.2;float dt=length(fract(g)-.5);float zone=smoothstep(.02,.12,l)*(1.-smoothstep(.12,.34,l));x+=vec3(.03,.012,.05)*smoothstep(.36,.2,dt)*zone;
      x*=1.-.34*smoothstep(.42,1.05,r);x+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5)-.5)*.018;
      x=mix(x,vec3(.09,.07,.18),fade);
      gl_FragColor=vec4(pow(clamp(x,0.,1.),vec3(1./2.2)),1.);}`, { t: { value: null }, bl: { value: null }, dep: { value: null }, brush: U.brush, px: { value: new THREE.Vector2() }, near: { value: .1 }, far: { value: 1 }, spd: { value: 0 }, time: U.time, pop: { value: 0 }, q: { value: 1 }, fade: { value: 0 } });
    this.lv = [];
  }
  size(w, h, samples) {
    this.rt?.depthTexture.dispose(); this.rt?.dispose(); for (const l of this.lv) { l[0].dispose(); l[1].dispose(); }
    const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }); this.lv = []; for (let i = 1; i < 6; i++) { const a = Math.max(2, w >> i), b = Math.max(2, h >> i); this.lv.push([new THREE.WebGLRenderTarget(a, b, o), new THREE.WebGLRenderTarget(a, b, o)]); }
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam) {
    const { r, rt, lv, down: d, up, fin } = this; r.setRenderTarget(rt); r.render(scene, cam);
    let src = rt; lv.forEach(([a], i) => { d.uniforms.t.value = src.texture; d.uniforms.px.value.set(1 / src.width, 1 / src.height); d.uniforms.th.value = i ? 0 : 1.15; this.pass(d, a); src = a; });
    for (let i = lv.length - 2; i >= 0; i--) { up.uniforms.t.value = src.texture; up.uniforms.s.value = lv[i][0].texture; up.uniforms.px.value.set(.5 / src.width, .5 / src.height); this.pass(up, lv[i][1]); src = lv[i][1]; }
    const f = fin.uniforms; f.t.value = rt.texture; f.bl.value = src.texture; f.dep.value = rt.depthTexture; f.px.value.set(1 / rt.width, 1 / rt.height); f.near.value = cam.near; f.far.value = cam.far; this.pass(fin, null);
  }
}
