// Light, sky, haze and the final picture. One value, U.dawn, carries the whole game from black night to sunrise.
import * as THREE from 'three';
import { brushTexture, clamp, lerp, smooth } from './brush.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), C3 = a => ({ value: V(...a) });
export const EAST = V(.35, .1, -.93).normalize();
// [sky top, sky low, sky toward the sun, shade light, key light, cloud]
const DAY = [
  [[.006, .012, .045], [.030, .060, .125], [.05, .10, .19], [.040, .075, .135], [.16, .26, .46], [.035, .06, .12]],
  [[.008, .026, .070], [.030, .125, .175], [.08, .24, .27], [.045, .115, .150], [.20, .40, .50], [.05, .12, .17]],
  [[.035, .028, .130], [.170, .100, .270], [.62, .21, .34], [.120, .095, .220], [.62, .34, .50], [.20, .11, .27]],
  [[.035, .060, .220], [.250, .125, .215], [.95, .30, .12], [.130, .110, .230], [1.02, .46, .25], [.34, .15, .20]],
  [[.060, .170, .460], [.420, .330, .350], [1.30, .60, .22], [.190, .220, .340], [1.65, 1.02, .56], [.66, .44, .38]]];
export const U = { time: { value: 0 }, brush: { value: null }, hm: { value: null }, nm: { value: null }, rnd: { value: null }, dr: { value: new THREE.Vector4(0, 1, 0, 1) }, glow: C3([1, .5, .15]), lr: { value: 7 }, dawn: { value: 0 }, key: { value: V(-.4, .7, .5).normalize() }, hol: { value: new THREE.Vector4(0, -9999, 0, 1) }, ctr: { value: new THREE.Vector2() }, D: { value: DAY[0].map(a => V(...a)) }, wave: { value: new THREE.Vector4(0, 0, 0, 0) }, vh: { value: 700 } };
export function initLook() { U.brush.value = brushTexture(); }
const a = V(0, 0, 0), MOON = V(-.45, .62, .45).normalize();
export function setDawn(d) { U.dawn.value = d; const q = clamp(d) * 4, i = Math.min(3, q | 0), f = q - i; for (let k = 0; k < 6; k++) U.D.value[k].set(...DAY[i][k]).lerp(a.set(...DAY[i + 1][k]), f); U.key.value.copy(MOON).lerp(a.copy(EAST).setY(.26 + d * .12), smooth(.3, .6, d)).normalize(); }

export const PAINT = `precision highp float;precision highp sampler2D;
uniform sampler2D brush;uniform vec3 key,glow,D[6];uniform vec4 dr,hol,wave;uniform float time,lr,dawn;
const vec3 EAST=vec3(${EAST.toArray().map(v => v.toFixed(4))});
vec3 skyCol(vec3 v){float y=max(v.y,0.),s=max(dot(normalize(v.xz+1e-5),normalize(EAST.xz)),0.);vec3 c=mix(D[1],D[0],pow(smoothstep(0.,.75,y),.62));return mix(c,D[2],pow(s,2.2)*exp(-y*5.5)*.9);}
float fogK(float d,float y){return 1.-exp(-pow(d/(5200.+1800.*dawn),1.15)*exp(-max(y,0.)/2600.));}
vec3 haze(vec3 c,vec3 P){vec3 v=P-cameraPosition;float d=length(v);v/=d;float hd=length(P-hol.xyz)/hol.w;c*=mix(.12,1.,smoothstep(.35,1.7,hd));return mix(c,skyCol(vec3(v.x,max(v.y,.015),v.z)),fogK(d,P.y));}
float SELF=1.; // the dragon does not blind itself with its own light
// life: how much of the true colour has come back here. The dragon carries it, dawn spreads it everywhere
float life(vec3 P){float r=length(P-dr.xyz)/(dr.w*lr);float w=wave.w>0.?smoothstep(1.,.93,length(P-wave.xyz)/wave.w):0.;return max(max(smoothstep(1.25,.35,r),dawn*.9),w*(1.-smoothstep(.0,1.,wave.w/14000.))*.9);}
vec3 lit(vec3 A,vec3 N,vec3 P,float b,float ao,out float lf){lf=life(P);A=mix(vec3(dot(A,vec3(.3,.6,.1)))*vec3(.62,.82,1.15),A,lf);if(SELF<.5)A*=1.25;
 float k=smoothstep(-.12,.55,dot(N,key)+(b-.5)*.45);vec3 L=D[3]*(.55+.45*N.y)*mix(.45,1.,ao)+D[4]*k*mix(.6,1.,ao);
 vec3 d=dr.xyz-P;float l=length(d),r=l/(dr.w*lr);float g=exp(-r*r*3.2)*1.15+.10/(1.+r*r*9.);L+=SELF*glow*g*(.38+.75*max(dot(N,d/l),0.))*mix(1.5,.35,dawn);
 if(wave.w>0.){float q=length(P-wave.xyz)/wave.w;L+=glow*smoothstep(.86,.97,q)*smoothstep(1.,.97,q)*3.*(1.-wave.w/14000.);}
 return A*L;}
float h2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}`;
// ground height for vertex shaders; world.js holds the same sums in JavaScript
export const LAND = `uniform highp sampler2D hm;uniform sampler2D rnd;uniform vec2 ctr;const float HC=15.,HN=1024.;
float micro(vec2 p){return .16*sin(p.x*.83+1.7*sin(p.y*.31))*sin(p.y*.71)+.05*sin(p.x*2.9)*sin(p.y*2.3+p.x);}
vec4 hgt(vec2 p){vec2 u=p/HC+HN*.5,i=floor(u+.5),f=u-i;vec3 wx=vec3(.5*(.5-f.x)*(.5-f.x),.75-f.x*f.x,.5*(.5+f.x)*(.5+f.x)),wy=vec3(.5*(.5-f.y)*(.5-f.y),.75-f.y*f.y,.5*(.5+f.y)*(.5+f.y));vec4 s=vec4(0.);for(int a=0;a<3;a++)for(int b=0;b<3;b++)s+=texelFetch(hm,ivec2(clamp(i+vec2(float(b)-1.,float(a)-1.),0.,HN-1.)),0)*wx[b]*wy[a];s.x+=micro(p)*smoothstep(.2,1.5,s.x);return s;}
vec4 R1(vec2 c){return texelFetch(rnd,ivec2(mod(c,256.)),0);}vec4 R2(vec2 c){return texelFetch(rnd,ivec2(mod(c.yx+vec2(37.,91.),256.)),0);}`;
export const mat = ({ land, ...o }) => new THREE.ShaderMaterial({ ...o, uniforms: { ...U, ...o.uniforms }, vertexShader: (land ? 'precision highp float;' + LAND : '') + o.vertexShader, fragmentShader: PAINT + o.fragmentShader });

export function makeSky() {
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), mat({ side: THREE.BackSide, depthWrite: false, depthTest: false, vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', fragmentShader: `varying vec3 d;void main(){vec3 v=normalize(d);vec3 c=skyCol(v);float y=max(v.y,0.),s=max(dot(v,EAST),0.);
   vec2 p=v.xz/(y+.16);vec4 b=texture2D(brush,p*.11+time*.0016),e=texture2D(brush,p*.31-time*.002);
   vec3 g=floor(v*210.);float st=step(.9955,h2(g.xy+g.z*7.3))*smoothstep(.5,.1,length(fract(v*210.)-.5))*(.6+.4*sin(time*2.+g.x));c+=st*vec3(.7,.85,1.2)*smoothstep(.05,.4,y)*(1.-smoothstep(.35,.7,dawn))*1.3;
   float band=texture2D(brush,vec2(v.x*.5+v.z*.8,v.y*.6)*.4).g;c+=vec3(.10,.13,.26)*smoothstep(.45,.8,band)*exp(-pow(dot(v,normalize(vec3(.6,.5,.55)))*3.2,2.))*(1.-dawn)*.9;
   float az=atan(v.x,-v.z);float cur=.34+.10*sin(az*2.3+time*.05)+.07*(texture2D(brush,vec2(az*.13,time*.004)).g-.5);float au=smoothstep(cur-.03,cur+.02,y)*exp(-(y-cur)*6.5)*(.35+.65*texture2D(brush,vec2(az*1.3+time*.006,.3)).r);c+=mix(vec3(.05,.65,.42),vec3(.35,.16,.75),smoothstep(0.,.3,y-cur))*au*(1.-smoothstep(.12,.55,dawn))*.75;
   float n=b.g*.62+e.g*.3+(e.r-.5)*.22,n2=texture2D(brush,p*.11+time*.0016+EAST.xz*.03).g*.62+texture2D(brush,p*.31-time*.002+EAST.xz*.03).g*.3;float cv=smoothstep(.47,.60,n)*smoothstep(.02,.16,y);float rim=smoothstep(-.02,.06,n-n2+.01);vec3 cl=mix(D[5]*.7,D[5]+D[2]*(.12+.55*pow(s,3.)),rim)*(.8+.4*b.r);c=mix(c,cl,cv*(.55+.35*dawn));
   vec3 mo=normalize(vec3(-.45,.42,.45));float md=dot(v,mo);c+=vec3(.75,.88,1.1)*(smoothstep(.99905,.9992,md)*(1.3-.6*texture2D(brush,v.xy*4.).g)*1.6+pow(max(md,0.),90.)*.13)*(1.-smoothstep(.45,.8,dawn))*(1.-cv*.7);
   c+=vec3(1.5,.6,.2)*(pow(s,40.)*.45+pow(s,6.)*.08)*smoothstep(.45,1.,dawn);c+=vec3(9.,5.5,2.6)*smoothstep(.9975,.998,s)*smoothstep(.8,.97,dawn);
   c*=.93+.14*texture2D(brush,p*.6).r;float hd=length(cross(v,hol.xyz-cameraPosition))/hol.w;if(dot(v,hol.xyz-cameraPosition)>0.)c*=mix(.4,1.,smoothstep(.2,2.2,hd));gl_FragColor=vec4(c,1.);}` }));
  m.renderOrder = -10; m.frustumCulled = false; return m;
}
const FS = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r) {
    this.r = r; this.sc = new THREE.Scene(); this.cam = new THREE.Camera(); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc.add(this.q); const T = () => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); this.lv = Array.from({ length: 5 }, T); this.up = Array.from({ length: 4 }, T);
    const m = (f, u) => new THREE.ShaderMaterial({ vertexShader: FS, fragmentShader: 'precision highp float;varying vec2 u;uniform sampler2D t,t2;uniform vec2 px;uniform float k;' + f, uniforms: { t: { value: null }, t2: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 0 }, ...u }, depthTest: false, depthWrite: false });
    this.dn = m('void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=min(texture2D(t,u+o*px).rgb,vec3(14.));}c*=.25;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.45,1.5,l);}gl_FragColor=vec4(c,1.);}');
    this.us = m('void main(){vec3 c=texture2D(t,u).rgb*.36;for(int i=0;i<4;i++){vec2 o=vec2(i%2==0?-1.:1.,i<2?-1.:1.);c+=texture2D(t,u+o*px).rgb*.16;}gl_FragColor=vec4(c*1.0+texture2D(t2,u).rgb,1.);}');
    this.fin = m(`uniform sampler2D brush;uniform float spd,fear,hurt,fade,time,flash,ar;uniform vec3 gl;void main(){vec2 q=u-.5;float r=length(q*vec2(1.,.8));vec3 c=vec3(0.);float bl=spd*.05*smoothstep(.12,.7,r);if(bl>.0005){float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5);for(int i=0;i<6;i++){vec2 o=q*bl*(float(i)+j)/6.;c+=texture2D(t,u-o).rgb;}c/=6.;}else c=texture2D(t,u).rgb;
      vec3 e=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*.25;if(bl<.004)c=max(c+(c-e)*.45,0.);
      c+=texture2D(t2,u).rgb*.50;c+=gl*flash;c*=1.-smoothstep(.3,.95,r)*(.42+fear*.5);c=mix(c,vec3(dot(c,vec3(.33)))*vec3(.62,.58,.95),fear*.45*smoothstep(.1,.7,r));c+=vec3(.5,.02,.10)*hurt*smoothstep(.15,.7,r);
      c*=1.12;c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c*=.965+.07*texture2D(brush,u*vec2(ar,1.)*1.7).b;c=pow(clamp(c,0.,1.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);c+=(fract(sin(dot(gl_FragCoord.xy,vec2(91.7,23.3)))*4375.5)-.5)/170.;gl_FragColor=vec4(c*(1.-fade),1.);}`, { brush: U.brush, spd: { value: 0 }, fear: { value: 0 }, hurt: { value: 0 }, fade: { value: 0 }, time: U.time, flash: { value: 0 }, ar: { value: 1 }, gl: U.glow });
  }
  size(w, h) { this.rt.setSize(w, h); this.fin.uniforms.ar.value = w / h; this.w = w; this.h = h; for (let i = 0; i < 5; i++) this.lv[i].setSize(Math.max(2, w >> i + 1), Math.max(2, h >> i + 1)); for (let i = 0; i < 4; i++) this.up[i].setSize(this.lv[i].width, this.lv[i].height); }
  pass(m, a, b, to, w, h, k = 0) { const u = m.uniforms; u.t.value = a; u.t2.value = b; u.px.value.set(w, h); u.k.value = k; this.q.material = m; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); }
  render(scene, cam) { const { r, lv, up } = this; r.setRenderTarget(this.rt); r.render(scene, cam); let s = this.rt; for (let i = 0; i < 5; i++) { this.pass(this.dn, s.texture, null, lv[i], .5 / s.width * 1.4, .5 / s.height * 1.4, i ? 0 : 1); s = lv[i]; } for (let i = 3; i >= 0; i--) { this.pass(this.us, s.texture, lv[i].texture, up[i], 1 / s.width, 1 / s.height); s = up[i]; } this.pass(this.fin, this.rt.texture, s.texture, null, 1 / this.w, 1 / this.h); }
}
