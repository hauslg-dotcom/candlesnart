// The ocean. The same sums run twice: in GLSL to draw the water, and in JS so the board rides exactly what you see. Change both together.
import * as THREE from 'three';
import { V, sin, cos, exp, sqrt, floor, min, max, abs, hypot, PI, clamp, lerp, smooth, hash } from './kit.js';
// direction (0 = the way you travel), wavelength, share of the height
const SW = [[.05, 310, .52], [-.36, 172, .23], [.52, 236, .21], [.95, 77, .055], [-.8, 47, .03]].map(([d, l, a]) => { const k = 2 * PI / l; return [sin(d) * k, -cos(d) * k, sqrt(9.8 * k), a]; });
export const LF = 88, LB = 430, BL = 31, BC = 44; // the giant's front and back, and a raised wave's length and width
const v3 = () => ({ value: V() });
export const U = { uT: { value: 0 }, uAmp: { value: 8 }, uB: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) }, uW: { value: V(99999, 0, 0) }, uU: { value: 0 }, uFog: { value: .0004 }, uCov: { value: .4 }, uGlow: { value: 0 }, uFlash: { value: 0 }, uCl: { value: 0 }, uTop: v3(), uHor: v3(), uSunC: v3(), uSunD: { value: V(0, .2, -1).normalize() }, uDeep: v3(), uShal: v3(), uS: { value: new THREE.Vector4(0, 0, 1, 0) }, uN: { value: null }, uO: { value: V() } };

export const g2 = [0, 0]; // slope at the last height asked for
export function sea(x, z) {
  const t = U.uT.value, A = U.uAmp.value; let h = 0, gx = 0, gz = 0;
  for (const [kx, kz, w, a] of SW) { const p = kx * x + kz * z - w * t, q = (sin(p) + 1) * .5, d = 2 * q * cos(p) * a * A; h += (2 * q * q - 1) * a * A; gx += d * kx; gz += d * kz; }
  for (const b of U.uB.value) if (b.z > .01) { const dx = x - b.x, dz = z - b.y, s = sin(b.w), c = cos(b.w), al = -dx * s - dz * c, ac = dx * c - dz * s, g = b.z * exp(-al * al / (BL * BL) - ac * ac / (BC * BC)), ga = -2 * al / (BL * BL) * g, gc = -2 * ac / (BC * BC) * g; h += g; gx += -s * ga + c * gc; gz += -c * ga - s * gc; }
  const W = U.uW.value; if (W.y > .1) { const u = z - W.x, l = u < 0 ? LF : LB, k = 1 + u * u / (l * l), H = W.y * (.92 + .08 * sin(x * .006 + t * .25)); h += H / k; gz += -2 * u / (l * l) / (k * k) * H; gx += W.y * .08 * .006 * cos(x * .006 + t * .25) / k; }
  g2[0] = gx; g2[1] = gz; return h;
}
const f = n => n.toFixed(6);
export const HEAD = `uniform float uT,uAmp,uU,uFog,uCov,uGlow,uFlash,uCl;uniform vec3 uTop,uHor,uSunC,uSunD,uDeep,uShal,uW,uO;uniform vec4 uB[4];uniform vec4 uS;uniform sampler2D uN;
float sea(vec2 p,out vec2 g,out float cr){float h=0.;g=vec2(0.);cr=0.;float a,q;vec2 k;${SW.map(([x, z, w, a]) => `k=vec2(${f(x)},${f(z)});a=dot(k,p)-${f(w)}*uT;q=(sin(a)+1.)*.5;h+=(2.*q*q-1.)*${f(a)}*uAmp;g+=2.*q*cos(a)*${f(a)}*uAmp*k;cr+=q*q*${f(a)};`).join('')}
for(int i=0;i<4;i++){vec4 b=uB[i];if(b.z>.01){vec2 d=p-b.xy;float s=sin(b.w),c=cos(b.w),al=-d.x*s-d.y*c,ac=d.x*c-d.y*s,e=b.z*exp(-al*al/${f(BL * BL)}-ac*ac/${f(BC * BC)}),ga=-2.*al/${f(BL * BL)}*e,gc=-2.*ac/${f(BC * BC)}*e;h+=e;g+=vec2(-s*ga+c*gc,-c*ga-s*gc);cr+=e/b.z*smoothstep(4.,16.,b.z)*.55;}}
if(uW.y>.1){float u=p.y-uW.x,l=u<0.?${f(LF)}:${f(LB)},k2=1.+u*u/(l*l),H=uW.y*(.92+.08*sin(p.x*.006+uT*.25));h+=H/k2;g.y+=-2.*u/(l*l)/(k2*k2)*H;}return h;}
vec3 sky(vec3 d,bool full){float y=max(d.y,0.),s=max(dot(d,uSunD),0.);vec3 c=mix(uHor,uTop,pow(y,.5));c+=uSunC*(pow(s,7.)*.13+pow(s,48.)*.36+exp(-y*8.)*pow(s,2.)*.10);if(full){
if(uGlow>.05&&y>.01){vec3 q=d*190.;vec3 i=floor(q);float r=fract(sin(dot(i,vec3(127.1,311.7,74.7)))*43758.5);c+=uGlow*step(.988,r)*smoothstep(.34,.0,length(fract(q)-.5))*(.5+.5*sin(uT*2.+r*900.))*vec3(1.3,1.4,1.7);vec2 a=d.xz/(y+.22);float w=0.;for(int j=0;j<3;j++){float fj=float(j),l=a.y*.8+.8*sin(a.x*1.1+fj*2.1+uT*.06)+(texture2D(uN,a*.05+fj*.3+uT*.002).a-.5)*1.6+fj*.7+.6;w+=exp(-l*l*16.)*(.3+texture2D(uN,vec2(a.x*.35+fj*.4,uT*.01)).a);}c+=uGlow*w*smoothstep(.02,.25,y)*mix(vec3(.02,.55,.42),vec3(.30,.12,.75),smoothstep(.2,.7,y))*.8;}
c+=uSunC*9.*smoothstep(.99935,.99965,s)*(1.-smoothstep(.75,.95,uCov));if(y>.004){vec2 p=d.xz/(y+.10)*.055+uT*.0006;float n=texture2D(uN,p).a*.65+texture2D(uN,p*2.7+.3).a*.35,e=smoothstep(1.02-uCov,1.36-uCov,n+.28);float l=texture2D(uN,p+normalize(uSunD.xz+.001)*.035).a;vec3 cc=mix(uTop*.55+uHor*.5,uHor*.55+uSunC*(.20+.45*pow(s,3.)),clamp(1.25-l*1.5+(.5-n),0.,1.));c=mix(c,cc,e*smoothstep(.004,.14,y)*.92);}}
return c+uFlash*vec3(.55,.62,.8)*(.35+y);}
vec3 deepw(vec3 d){float y=d.y*.5+.5;vec3 c=mix(uDeep*.9+uShal*.10,uShal*.85+uHor*.14,y*y);float r=texture2D(uN,vec2(atan(d.x,d.z)*.9,.2+uT*.006)).a;return c+uSunC*.05*smoothstep(.35,.95,y)*smoothstep(.45,.75,r);}
vec3 haze(vec3 c,vec3 w){vec3 d=w-cameraPosition;float l=length(d);d/=l;if(uU>.5)return mix(deepw(d),c,exp(-l*.0095));return mix(sky(normalize(vec3(d.x,max(d.y,.015),d.z)),false),c,exp(-pow(l*uFog,1.35)));}
`;
function tile() { // r,g: ripple slope. b: foam lace. a: cloud
  const n = 256, D = new Uint8Array(n * n * 4), P = (x, y, p, s) => { const i = floor(x), j = floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j), h = (a, b) => hash(((a % p) + p) % p, ((b % p) + p) % p, s); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); }, F = (x, y, p, o, s) => { let r = 0, a = .5, m = 0; for (let k = 0; k < o; k++) { r += a * P(x * p, y * p, p, s + k); m += a; p *= 2; a *= .55; } return r / m; }, H = new Float32Array(n * n);
  const cell = (x, y, p, s) => { x *= p; y *= p; const i = floor(x), j = floor(y); let a = 9, b = 9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const I = i + u, J = j + v, m = (I + p) % p, q = (J + p) % p, d = hypot(I + hash(m, q, s) - x, J + hash(m, q, s + 1) - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = 1 - abs(F(x / n, y / n, 7, 5, 1) * 2 - 1);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = (a, b) => H[((b + n) % n) * n + (a + n) % n], u = x / n, v = y / n, w = (F(u, v, 8, 3, 40) - .5) * .06, l = max(1 - cell((u + w + 1) % 1, (v - w + 1) % 1, 9, 60) * 3.4, (1 - cell((u - w + 1) % 1, (v + w + 1) % 1, 21, 70) * 3.2) * .75), i = (y * n + x) * 4; D[i] = clamp(.5 + (h(x - 1, y) - h(x + 1, y)) * 3.2) * 255; D[i + 1] = clamp(.5 + (h(x, y - 1) - h(x, y + 1)) * 3.2) * 255; D[i + 2] = clamp(l * (.55 + .8 * F(u, v, 5, 3, 90))) * 255; D[i + 3] = clamp((F(u, v, 4, 6, 20) - .5) * 1.7 + .5) * 255; }
  const t = new THREE.DataTexture(D, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export function makeSea(scene) {
  U.uN.value = tile(); // a disc of water, fine near you and coarse far off, that travels with the camera
  const R = 190, A = 224, P = new Float32Array(((R + 1) * A) * 3), I = []; for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) { const k = r / R, d = r ? .8 * r ** 1.05 + 5200 * k ** 5.2 : 0, i = (r * A + a) * 3, w = (a + (r & 1) * .5) / A * 2 * PI; P[i] = cos(w) * d; P[i + 2] = sin(w) * d; if (r < R) { const b = (a + 1) % A, p = r * A + a, q = r * A + b, s = p + A, t = q + A; I.push(p, q, s, q, t, s); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I);
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: HEAD + `varying vec3 w;varying vec4 q;varying vec2 s;void main(){vec2 p=position.xz+uO.xz,g;float c;float h=sea(p,g,c);q=vec4(p,g);s=vec2(c,h);w=vec3(p.x,h,p.y);if(uW.y>.1){float u=p.y-uW.x,l=u<0.?${f(LF)}:${f(LB)};float k=1./(1.+u*u/(l*l));w.z-=smoothstep(.76,1.,k)*uW.y*.30;}gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, fragmentShader: HEAD + `varying vec3 w;varying vec4 q;varying vec2 s;
    void main(){vec2 g=q.zw,p0=q.xy;float cr=s.x,h=s.y;vec3 V=cameraPosition-w;float d=length(V);V/=d;float near=1./(1.+d*.0045),far=1./(1.+d*.0007);
    vec4 t1=texture2D(uN,p0*.031+vec2(.013,-.021)*uT),t2=texture2D(uN,p0.yx*.0093+vec2(-.007,.004)*uT);vec2 r=(t1.rg-.5)*near*1.1+(t2.rg-.5)*far*.9;
    float wall=0.,ws=0.;if(uW.y>.1){float u=p0.y-uW.x,l=u<0.?${f(LF)}:${f(LB)};wall=1./(1.+u*u/(l*l));wall*=smoothstep(12.,60.,uW.y);vec4 s1=texture2D(uN,vec2(p0.x*.012,p0.y*.0035-uW.x*.0035+uT*.11)),s2=texture2D(uN,vec2(p0.x*.031+.3,(p0.y-uW.x)*.009+uT*.2));ws=s1.b*.6+s2.b*.5;r+=(s1.rg-.5)*wall*.9;}
    vec3 N=normalize(vec3(-g.x-r.x,1.,-g.y-r.y));
    if(uU>.5){float up=clamp(dot(-V,vec3(0.,1.,0.))+r.x*.9,0.,1.);vec3 c=mix(deepw(-V)*1.25,uHor*.9+uSunC*.22+uShal*.4,smoothstep(.45,.78,up));c+=uSunC*.35*pow(max(dot(normalize(-V+vec3(r.x,0.,r.y)*1.4),uSunD),0.),20.);c+=t1.b*t2.b*uShal*.5;gl_FragColor=vec4(haze(c,w),1.);return;}
    float nv=max(dot(N,V),0.),F=.02+.98*pow(1.-nv,5.);F*=mix(.60,.88,near);vec3 Rf=reflect(-V,N);Rf.y=abs(Rf.y)*.94+.03;
    float a=max(uAmp,4.),ht=clamp((h-wall*uW.y)/a*.5+.5,0.,1.),thin=pow(clamp(ht,0.,1.),2.)*.8+wall*wall*.9+smoothstep(.2,.55,cr-.45)*.5;
    float sl=dot(normalize(vec3(-g.x,0.,-g.y)+.0001),normalize(vec3(uSunD.x,0.,uSunD.z)));float bk=pow(max(dot(normalize(-uSunD+N*.55),V),0.),3.);
    vec3 body=mix(uDeep,uShal,clamp(.12+.5*thin+.25*nv*near,0.,1.));body*=.55+.45*max(dot(N,normalize(uSunD+vec3(0.,.8,0.))),0.);body+=uShal*uSunC*thin*(bk*.85+.10);
    vec3 c=mix(body,sky(Rf,false),F);float sp=max(dot(Rf,uSunD),0.);c+=uSunC*(pow(sp,mix(90.,420.,near))*2.6*mix(.5,1.,near)+pow(sp,24.)*.10);
    float lace=t1.b*.6+texture2D(uN,p0*.011+uT*.002).b*.55;float fm=smoothstep(.80,1.18,cr*1.02+lace*mix(.30,.40,near)+uAmp*.0035-.05)*(.35+.65*smoothstep(8.,28.,uAmp));fm=max(fm,smoothstep(.70,1.02,wall+ws*.24)*.96);fm=max(fm,wall*wall*smoothstep(.62,.95,ws)*.55);
    fm*=.55+.45*lace*1.6;vec3 fc=(uHor*.42+uTop*.35+uSunC*.30*max(dot(N,uSunD),0.)+uSunC*.05);c=mix(c,fc,clamp(fm,0.,.95));
    c+=uGlow*vec3(.02,.62,.95)*(fm*1.0+smoothstep(.55,.95,lace)*smoothstep(.35,.8,cr)*.7+pow(t1.b,3.)*near*.18);
    vec2 sd=p0-uS.xy;c*=1.-uS.w*exp(-dot(sd,sd)/uS.z)*.55;
    if(uCl>0.){float n=texture2D(uN,p0*.0011).a*.6+texture2D(uN,p0*.0043).a*.4;vec3 cl=mix(uTop*.5+uHor*.35,uHor*.7+uSunC*.38,smoothstep(.25,.8,n));c=mix(c,cl,uCl);}
    gl_FragColor=vec4(haze(c,w),1.);}` })); water.frustumCulled = false; water.renderOrder = -5; scene.add(water);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 40, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: U, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=(projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.)).xyww;}', fragmentShader: HEAD + 'varying vec3 d;void main(){vec3 D=normalize(d);gl_FragColor=vec4(uU>.5?deepw(D):sky(D,true),1.);}' })); dome.frustumCulled = false; dome.renderOrder = 10 /* last, so only the sky you can see is drawn */; scene.add(dome); return water;
}
// everything solid: painted, sunlit, wet, and lost in the same haze as the sea
export const solid = (o = {}) => new THREE.ShaderMaterial({ vertexColors: true, side: o.side ?? THREE.FrontSide, uniforms: { ...U, gl: { value: o.glow ?? 1 }, wet: { value: o.wet ?? .4 }, tint: { value: V(1, 1, 1) }, dtl: { value: o.dtl ?? 0 } }, vertexShader: HEAD + `attribute float glow;varying vec3 w,n,c;varying float e;void main(){vec4 p=vec4(position,1.);vec3 m=normal;c=color;e=glow;
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;{mat3 I=mat3(instanceMatrix);m=I*(m/vec3(max(dot(I[0],I[0]),1e-6),max(dot(I[1],I[1]),1e-6),max(dot(I[2],I[2]),1e-6)));}
  #ifdef USE_INSTANCING_COLOR
  c*=instanceColor;
  #endif
  #endif
  p=modelMatrix*p;w=p.xyz;n=mat3(modelMatrix)*m;gl_Position=projectionMatrix*viewMatrix*p;}`, fragmentShader: HEAD + `uniform float gl,wet,dtl;uniform vec3 tint;varying vec3 w,n,c;varying float e;void main(){vec3 N=normalize(n),V=normalize(cameraPosition-w);if(!gl_FrontFacing)N=-N;vec3 k=c*tint;if(dtl>0.){vec2 q=abs(N.y)>.7?w.xz*.03:vec2(w.x+w.z,w.y*1.4)*.021;vec4 t=texture2D(uN,q),t2=texture2D(uN,q*3.7+.2);k*=mix(1.,.62+t.a*.9+t2.a*.5,dtl);N=normalize(N+vec3(t.r-.5,t2.g-.5,t.g-.5)*1.5*dtl);k*=1.-.5*dtl*smoothstep(9.,0.,w.y);}float l=dot(N,uSunD),h=N.y*.5+.5;vec3 o=k*(mix(uDeep*.6+uShal*.18,uTop*.55+uHor*.45,h)*.95+uSunC*max(l*.85+.15,0.)*.62+uFlash*.5);float r=pow(1.-max(dot(N,V),0.),3.);o+=r*(uHor*.35+uSunC*.12)*(.35+wet)+uSunC*wet*pow(max(dot(reflect(-V,N),uSunD),0.),28.)*.7;o+=k*e*gl;if(uU>.5)o=o*vec3(.45,.8,.95)+uSunC*.12*k*pow(texture2D(uN,w.xz*.04+uT*.02).b,2.)*max(N.y,0.);gl_FragColor=vec4(haze(o,w),1.);}` });
