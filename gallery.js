// Galería en primera persona · tramo de prueba: entrada → Hobbies.
// La sala es geometría 3D real (Three.js). Las obras, los muros y el suelo se
// pintan en lienzos a alta resolución para que el resultado aguante 4K.
import * as THREE from './vendor/three/three.module.js';
import { crearCuadros, pintarAtlas } from './cuadros.js';

const $ = (s) => document.querySelector(s);
const lienzo = $('#sala');
const reducido = matchMedia('(prefers-reduced-motion: reduce)');
const tactil = matchMedia('(pointer: coarse)');
const movil = Math.min(screen.width, screen.height) < 700;
const Q = movil ? 0.5 : 1; // escala de texturas

/* ───────── Medidas de la sala (metros) ───────── */
const RI = 10, RO = 16, ALTO = 5.4;         // radio interior, exterior y altura
const TH0 = -0.5, TH1 = 2.15;               // extensión angular del pasillo: termina poco después de Hobbies
const LUZ = { th: 0.4, r: 12.5, a: 0.27, b: 2.1, fondo: 1.9 }; // tragaluz
const TH_INICIO = -0.08, TH_FIN = 1.3;        // el paseo recorre todo el pasillo
const OJOS = 1.62;
const ARRIBA = new THREE.Vector3(0, 1, 0);

const punto = (th, r, y = 0, v = new THREE.Vector3()) => v.set(-r * Math.cos(th), y, -r * Math.sin(th));
const suave = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const limitar = (x, a, b) => Math.min(b, Math.max(a, x));

function azar(semilla) {
  let s = semilla >>> 0;
  return () => { s += 0x6D2B79F5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* ───────── Render ───────── */
const render = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
render.outputColorSpace = THREE.SRGBColorSpace;
render.setClearColor(0x8d837c);
const ANISO = render.capabilities.getMaxAnisotropy();
const escena = new THREE.Scene();
const camara = new THREE.PerspectiveCamera(50, 1, 0.1, 120);
const sala = new THREE.Group();   // todo lo que se refleja en el suelo
escena.add(sala);
escena.add(new THREE.AmbientLight(0xfff4e8, 2.1));
const sol = new THREE.DirectionalLight(0xffffff, 1.5); sol.position.set(4, 10, 3); escena.add(sol);

function lienzoDe(w, h) { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; }
function textura(c, repetir = false) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  if (repetir) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* Grano fino repetible: da textura de yeso y piedra de cerca. */
const granoLienzo = (() => {
  const n = 256, c = lienzoDe(n, n), x = c.getContext('2d'), d = x.createImageData(n, n), r = azar(7);
  for (let i = 0; i < n * n; i++) { const v = 128 + (r() - 0.5) * 150; d.data.set([v, v, v, 255], i * 4); }
  x.putImageData(d, 0, 0);
  x.globalAlpha = 0.45; x.imageSmoothingEnabled = true; x.drawImage(c, 0, 0, n / 4, n / 4, 0, 0, n, n);
  x.globalAlpha = 0.3; x.drawImage(c, 0, 0, n / 16, n / 16, 0, 0, n, n);
  return c;
})();
const grano = new THREE.CanvasTexture(granoLienzo);
grano.wrapS = grano.wrapT = THREE.RepeatWrapping; grano.anisotropy = ANISO;

function materialPintado(mapa, { granoFuerza = 0.07, alfa = 1, fresnel = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { mapa: { value: mapa }, grano: { value: grano }, fuerza: { value: granoFuerza }, alfa: { value: alfa }, fresnel: { value: fresnel } },
    vertexShader: `attribute vec2 duv; varying vec2 vUv; varying vec2 vD; varying vec3 vW;
      void main(){ vUv=uv; vD=duv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `uniform sampler2D mapa; uniform sampler2D grano; uniform float fuerza; uniform float alfa; uniform float fresnel;
      varying vec2 vUv; varying vec2 vD; varying vec3 vW;
      void main(){ vec3 c=texture2D(mapa,vUv).rgb; float g=texture2D(grano,vD).r; c*=1.0+(g-0.5)*fuerza;
        float a=alfa; if(fresnel>0.0){ vec3 v=normalize(cameraPosition-vW); a=alfa-fresnel*pow(1.0-abs(v.y),3.0); }
        gl_FragColor=vec4(c,a);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, transparent: alfa < 1, depthWrite: alfa >= 1,
  });
}

/* Superficie paramétrica (u,v) → posición, con uv y uv de grano. */
function superficie(nu, nv, f) {
  const pos = [], uv = [], duv = [], idx = [], o = { p: new THREE.Vector3(), d: [0, 0] };
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv; f(u, v, o);
    pos.push(o.p.x, o.p.y, o.p.z); uv.push(u, v); duv.push(o.d[0], o.d[1]);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('duv', new THREE.Float32BufferAttribute(duv, 2));
  g.setIndex(idx);
  return g;
}

/* ───────── Obras: se dibujan como vectores, sin depender de las fotos ───────── */
const CREMA = '#ebe2d3';
function texturizar(x, w, h, semilla, fuerza = 0.5) {
  const r = azar(semilla);
  x.save(); x.globalCompositeOperation = 'soft-light';
  x.globalAlpha = fuerza; x.fillStyle = x.createPattern(granoLienzo, 'repeat');
  x.save(); x.scale(w / 700, w / 700); x.fillRect(0, 0, 700, 700 * h / w + 1); x.restore();
  x.globalAlpha = fuerza * 0.7; x.save(); x.scale(w / 180, w / 260); x.fillRect(0, 0, 180, 260 * h / w + 1); x.restore();
  x.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 90; i++) { // manchas amplias de pigmento
    const cx = r() * w, cy = r() * h, rad = (0.05 + r() * 0.16) * w, g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    const t = r() > 0.5 ? '255,255,255' : '0,0,0'; g.addColorStop(0, `rgba(${t},0.035)`); g.addColorStop(1, `rgba(${t},0)`);
    x.globalAlpha = 1; x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  x.restore();
}
function obra(tipo, w, h) {
  w = Math.round(w * Q); h = Math.round(h * Q);
  const c = lienzoDe(w, h), x = c.getContext('2d');
  x.fillStyle = CREMA; x.fillRect(0, 0, w, h);
  const m = w * 0.06, iw = w - 2 * m, ih = h - 2 * m - w * 0.035;
  x.save(); x.translate(m, m); x.beginPath(); x.rect(0, 0, iw, ih); x.clip();
  const X = (v) => v * iw, Y = (v) => v * ih;
  const curva = (pts) => { x.beginPath(); x.moveTo(X(pts[0][0]), Y(pts[0][1])); for (let i = 1; i < pts.length; i++) { const p = pts[i]; if (p.length === 6) x.bezierCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3]), X(p[4]), Y(p[5])); else x.lineTo(X(p[0]), Y(p[1])); } x.closePath(); x.fill(); };
  if (tipo === 'vela') {
    const g = x.createLinearGradient(0, 0, 0, ih); g.addColorStop(0, '#1c3782'); g.addColorStop(0.7, '#274a9d'); x.fillStyle = g; x.fillRect(0, 0, iw, ih);
    x.fillStyle = '#1a3276'; x.fillRect(0, Y(0.705), iw, ih);
    x.fillStyle = '#9db2dc'; x.fillRect(0, Y(0.7025), iw, Math.max(2, Y(0.0045)));
    x.fillStyle = '#f0e8d9';
    curva([[0.607, 0.515], [0.607, 0.686], [0.672, 0.686]]);                 // mayor
    curva([[0.596, 0.558], [0.596, 0.686], [0.548, 0.686]]);                 // foque
    curva([[0.538, 0.693], [0.682, 0.693], [0.66, 0.712], [0.556, 0.712]]);  // casco
    x.fillStyle = 'rgba(240,232,217,0.16)';                                   // reflejo en el agua
    curva([[0.556, 0.716], [0.66, 0.716], [0.64, 0.74], [0.575, 0.74]]);
  } else {
    x.fillStyle = '#e6dccb'; x.fillRect(0, 0, iw, ih);
    if (tipo === 'colina-sol') {
      x.fillStyle = '#c9902f'; x.beginPath(); x.arc(X(0.66), Y(0.27), X(0.2), 0, 7); x.fill();
      x.fillStyle = '#3d6549';
      curva([[0, 0.37], [0.2, 0.36, 0.3, 0.55, 0.42, 0.72], [0.52, 0.86, 0.6, 0.82, 0.72, 0.74], [0.82, 0.68, 0.93, 0.7, 1, 0.76], [1, 1], [0, 1]]);
    } else if (tipo === 'arco') {
      x.fillStyle = '#eee5d6'; x.beginPath(); x.ellipse(X(0), Y(1), X(1.25), Y(0.92), 0, 0, 7); x.fill();
      x.fillStyle = '#dfd2bf'; x.beginPath(); x.ellipse(X(0), Y(1), X(0.62), Y(0.5), 0, 0, 7); x.fill();
      x.strokeStyle = '#24489a'; x.lineWidth = X(0.2);
      x.beginPath(); x.ellipse(X(0), Y(1.02), X(0.82), Y(0.68), 0, -Math.PI / 2, 0); x.stroke();
      x.fillStyle = '#d9dcdd'; x.fillRect(0, Y(0.9), iw, ih);
    } else if (tipo === 'colina') {
      x.fillStyle = '#efe4d5'; x.beginPath(); x.arc(X(0.7), Y(0.25), X(0.2), 0, 7); x.fill();
      x.fillStyle = '#3c634a';
      curva([[0, 0.33], [0.22, 0.28, 0.34, 0.36, 0.48, 0.48], [0.62, 0.6, 0.8, 0.72, 1, 0.8], [1, 1], [0, 1]]);
      x.fillStyle = '#ded3c3'; x.fillRect(0, Y(0.9), iw, ih);
    } else {
      x.fillStyle = '#f1e7da'; x.beginPath(); x.arc(X(0.62), Y(0.22), X(0.16), 0, 7); x.fill();
      x.fillStyle = '#c9912f';
      curva([[0, 0.66], [0.2, 0.62, 0.42, 0.56, 0.62, 0.46], [0.78, 0.38, 0.92, 0.42, 1, 0.5], [1, 1], [0, 1]]);
      x.fillStyle = '#ded3c3'; x.fillRect(0, Y(0.9), iw, ih);
    }
  }
  texturizar(x, iw, ih, tipo.length * 31, 0.55);
  x.restore();
  x.strokeStyle = 'rgba(60,45,35,0.10)'; x.lineWidth = Math.max(1, w * 0.0012); x.strokeRect(m, m, iw, ih);
  return textura(c);
}


/* Cuadro vivo de Proyectos: un inventor termina un traje de vuelo (diseño propio). `uDis` lo completa y lo hace despegar. */
const taller = new THREE.ShaderMaterial({
  uniforms: { uT: { value: 0 }, uDis: { value: 0 }, uAsp: { value: 1.45 / 2.5 }, grano: { value: grano } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `uniform float uT; uniform float uDis; uniform float uAsp; uniform sampler2D grano; varying vec2 vUv;
    vec3 S(float r,float g,float b){ return pow(vec3(r,g,b)/255.0, vec3(2.2)); }
    float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h); }
    vec3 pieza(vec3 col, float f, vec3 c, float k, float e){ // k=1 pieza montada; k=0 solo su trazo de plano
      col=mix(col,c,smoothstep(e,-e,f)*k);
      return mix(col,S(150.0,175.0,225.0),smoothstep(e,-e,abs(f)-0.007)*(1.0-k)*0.9);
    }
    void main(){
      float t=uT, d=uDis, inunda=1.0-smoothstep(0.5,0.9,uDis), m=0.06*inunda;
      float ix=(vUv.x-m)/(1.0-2.0*m), iy=(vUv.y-0.095*uAsp*inunda)/(1.0-0.155*uAsp*inunda);
      float A=0.88*uAsp/(1.0-0.155*uAsp);
      float aa=fwidth(iy)*1.2+0.0004;
      vec3 crema=S(235.0,226.0,211.0), ocre=S(206.0,148.0,48.0), coral=S(233.0,112.0,58.0), linea=S(150.0,175.0,225.0);
      vec3 col;
      if(ix<0.0||ix>1.0||iy<0.0||iy>1.0){ col=crema; }
      else {
        vec2 q=vec2(ix*A,iy); float fl=0.17;
        col=mix(S(18.0,27.0,66.0),S(34.0,58.0,122.0),iy);
        vec2 gq=abs(fract(q/0.07)-0.5);
        col=mix(col,linea,0.15*smoothstep(0.5-1.6*aa/0.07,0.5,max(gq.x,gq.y)));
        col=mix(col,S(13.0,20.0,50.0),smoothstep(aa,-aa,iy-fl));
        col=mix(col,linea,0.55*smoothstep(aa,-aa,abs(iy-fl)-0.0013));
        vec2 sc=vec2(0.64*A,fl); float sube=pow(max(d-0.38,0.0),2.0)*3.6;
        // anotaciones de plano alrededor del traje
        vec2 rc=q-sc-vec2(0.0,0.31); float r=length(rc), ang=atan(rc.y,rc.x);
        col=mix(col,linea,0.5*(1.0-d)*step(0.5,fract(ang/6.2832*28.0+t*0.04))*smoothstep(aa,-aa,abs(r-0.215)-0.0013));
        col=mix(col,linea,0.22*(1.0-d)*smoothstep(aa,-aa,abs(r-0.25)-0.001));
        // estela y llamas
        float empuje=smoothstep(0.3,0.42,d);
        float ancho=0.03+0.012*sin(q.y*45.0-t*9.0);
        col=mix(col,S(248.0,232.0,200.0),0.85*step(fl,q.y)*step(q.y,fl+sube)*smoothstep(aa,-aa,abs(q.x-sc.x)-ancho));
        vec2 l=(q-sc-vec2(0.0,sube))/0.5; float e=aa/0.5;
        for(int k=0;k<2;k++){
          float bx=k==0?-0.08:0.08, largo=(0.24+0.06*sin(t*31.0+bx*40.0))*empuje*(1.0+1.5*min(sube,1.0)), fy=-l.y;
          if(largo>0.001 && fy>0.0 && fy<largo){
            col=mix(col,coral,smoothstep(e,-e,abs(l.x-bx)-0.055*(1.0-fy/largo)));
            col=mix(col,S(250.0,236.0,205.0),smoothstep(e,-e,abs(l.x-bx)-0.028*(1.0-fy/(largo*0.6))));
          }
        }
        // traje: piernas y torso ya montados; brazos y casco esperan en trazo
        float kb=smoothstep(0.02,0.26,d);
        col=pieza(col,min(seg(l,vec2(-0.08,0.05),vec2(-0.07,0.42)),seg(l,vec2(0.08,0.05),vec2(0.07,0.42)))-0.047,ocre,1.0,e);
        col=pieza(col,min(seg(l,vec2(-0.10,0.02),vec2(-0.05,0.02)),seg(l,vec2(0.05,0.02),vec2(0.10,0.02)))-0.05,coral,1.0,e);
        col=pieza(col,seg(l,vec2(0.0,0.49),vec2(0.0,0.69))-0.115,ocre,1.0,e);
        col=pieza(col,seg(l,vec2(-0.20,0.70),vec2(-0.225,0.43))-0.042,ocre,kb,e);
        col=pieza(col,seg(l,vec2(0.20,0.70),vec2(0.225,0.43))-0.042,ocre,kb,e);
        col=pieza(col,seg(l,vec2(-0.16,0.735),vec2(0.16,0.735))-0.052,coral,1.0,e);
        col=pieza(col,length(l-vec2(0.0,0.90))-0.082,ocre,kb,e);
        col=mix(col,crema,kb*smoothstep(e,-e,seg(l,vec2(-0.035,0.905),vec2(0.035,0.905))-0.016));
        vec2 nu=l-vec2(0.0,0.60); float pulso=0.6+0.4*sin(t*2.0);
        col=mix(col,crema,smoothstep(e,-e,abs(nu.x)+abs(nu.y)-0.042));
        col+=coral*exp(-dot(nu,nu)/0.006)*(0.22*pulso+0.9*d);
        // inventor con soplete
        vec2 ic=vec2(0.2*A,fl); vec2 n=(q-ic)/0.40; float e2=aa/0.40;
        float h=min(seg(n,vec2(-0.07,0.03),vec2(-0.04,0.45)),seg(n,vec2(0.09,0.03),vec2(0.04,0.45)))-0.04;
        h=min(h,seg(n,vec2(0.0,0.47),vec2(0.03,0.74))-0.078);
        h=min(h,length(n-vec2(0.05,0.905))-0.078);
        h=min(h,min(seg(n,vec2(0.05,0.70),vec2(0.20,0.60)),seg(n,vec2(0.20,0.60),vec2(0.31,0.68)))-0.03);
        col=mix(col,crema,smoothstep(e2,-e2,h));
        col=mix(col,S(20.0,30.0,72.0),smoothstep(e2,-e2,seg(n,vec2(0.02,0.92),vec2(0.115,0.92))-0.02));
        col=mix(col,ocre,smoothstep(e2,-e2,seg(n,vec2(0.31,0.68),vec2(0.36,0.69))-0.016));
        vec2 tip=ic+vec2(0.37,0.69)*0.40; float quieto=1.0-smoothstep(0.0,0.15,d); vec2 dv=q-tip;
        col+=S(255.0,220.0,150.0)*exp(-dot(dv,dv)/0.00022)*(0.7+0.3*sin(t*37.0)*sin(t*23.0))*quieto;
        for(int k=0;k<8;k++){
          float fk=float(k), ph=fract(t*1.1+fk*0.125), an=fk*0.9+floor(t*1.1+fk*0.125)*2.4;
          vec2 pp=tip+vec2(cos(an),abs(sin(an)))*ph*0.075+vec2(0.0,-ph*ph*0.08);
          col=mix(col,S(255.0,214.0,140.0),quieto*(1.0-ph)*smoothstep(aa,-aa,length(q-pp)-0.0042));
        }
        float fz=smoothstep(0.8,1.0,d);
        col=mix(col,coral,fz*smoothstep(1.0,0.0,abs(q.x-sc.x)/(0.04+fz*1.3)));
        float g=texture2D(grano,vec2(vUv.x,vUv.y/uAsp)*2.6).r; col*=1.0+(g-0.5)*0.11;
      }
      gl_FragColor=vec4(col,1.0);
      #include <colorspace_fragment>
    }`,
});
const MAT_VIVO = { taller, ...crearCuadros(THREE, grano) };

/* Cuadros pintados: cada imagen cuelga en un material que le da vida (luces que laten, nubes o mar que se mecen) y que se acerca a su foco con `uDis`. */
const cargador = new THREE.TextureLoader();
function imagen(nombre) { const t = cargador.load(`assets/cuadros/${nombre}.webp`, () => { sucio = true; }); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t; }
function cuadroVivo(tex, asp, { foco = [0.5, 0.5], acerca = 0.3, luces = [], flujo = [0, 0, 0, 0] } = {}) {
  const L = [0, 1, 2].map((i) => luces[i] || { en: [0, 0], r: 1, fuerza: 0, color: [0, 0, 0], vel: 1 });
  return new THREE.ShaderMaterial({
    uniforms: { mapa: { value: tex }, uT: { value: 0 }, uDis: { value: 0 }, uAsp: { value: asp }, uFoco: { value: new THREE.Vector2(...foco) }, uAcerca: { value: acerca }, uFlujo: { value: new THREE.Vector4(...flujo) },
      uLuz: { value: L.map((l) => new THREE.Vector4(l.en[0], l.en[1], l.r, l.fuerza)) }, uColor: { value: L.map((l) => new THREE.Vector4(...l.color, l.vel)) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D mapa; uniform float uT, uDis, uAsp, uAcerca; uniform vec2 uFoco; uniform vec4 uFlujo; uniform vec4 uLuz[3]; uniform vec4 uColor[3]; varying vec2 vUv;
      void main(){
        float d=uDis*uDis*(3.0-2.0*uDis);
        vec2 uv=uFoco+(vUv-uFoco)*(1.0-uAcerca*d);
        float banda=smoothstep(uFlujo.x,uFlujo.x+0.1,uv.y)*(1.0-smoothstep(uFlujo.y-0.1,uFlujo.y,uv.y)), w=uT*uFlujo.w;
        uv+=banda*uFlujo.z*vec2(sin(uv.y*23.0+w)+0.5*sin(uv.x*11.0-w*0.7), 0.5*cos(uv.x*17.0+w*0.8));
        vec3 c=texture2D(mapa,uv).rgb;
        for(int i=0;i<3;i++){ vec2 q=(uv-uLuz[i].xy)*vec2(uAsp,1.0); float v=uColor[i].w, fi=float(i);
          float late=0.55+0.45*sin(uT*v+fi*1.7)*sin(uT*v*0.63+fi*2.9);
          c+=uColor[i].rgb*uLuz[i].w*late*exp(-dot(q,q)/(uLuz[i].z*uLuz[i].z)); }
        gl_FragColor=vec4(c,1.0);
        #include <colorspace_fragment>
      }`,
  });
}
const mapaTex = imagen('lenguajes'); // el mismo mapa viste después el globo de la transición
const FUEGO = [1, 0.42, 0.1], CALIDO = [1, 0.74, 0.4];
Object.assign(MAT_VIVO, { // focos y luces en coordenadas uv (y desde abajo) medidas sobre cada obra
  experiencias: cuadroVivo(imagen('experiencias'), 4 / 3, { foco: [0.755, 0.78], acerca: 0.45, flujo: [-0.2, 0.2, 0.0018, 0.5],
    luces: [{ en: [0.755, 0.78], r: 0.018, fuerza: 0.35, color: [1, 0.95, 0.85], vel: 3.5 }] }),
  proyectos: cuadroVivo(imagen('proyectos'), 3 / 2, { foco: [0.6, 0.75], acerca: 0.45,
    luces: [{ en: [0.255, 0.58], r: 0.05, fuerza: 0.3, color: CALIDO, vel: 2.2 }, { en: [0.13, 0.83], r: 0.025, fuerza: 0.18, color: [0.85, 0.9, 1], vel: 1.2 }] }),
  habilidades: cuadroVivo(imagen('habilidades'), 16 / 9, { foco: [0.645, 0.47], acerca: 0.25,
    luces: [{ en: [0.645, 0.45], r: 0.05, fuerza: 0.22, color: CALIDO, vel: 1.4 }, { en: [0.78, 0.75], r: 0.12, fuerza: 0.1, color: [0.5, 0.75, 1], vel: 0.9 }] }),
  lenguajes: cuadroVivo(mapaTex, 2, { acerca: 0 }),
  formacion: cuadroVivo(imagen('formacion'), 3 / 2, { foco: [0.78, 0.62], acerca: 0.35,
    luces: [{ en: [0.8, 0.6], r: 0.2, fuerza: 0.08, color: [1, 0.93, 0.75], vel: 0.8 }] }),
  filosofia: cuadroVivo(imagen('filosofia'), 4 / 3, { foco: [0.503, 0.5], acerca: 0.45, flujo: [0.3, 0.5, 0.0012, 0.7],
    luces: [{ en: [0.078, 0.505], r: 0.018, fuerza: 0.5, color: CALIDO, vel: 13 }] }),
  hobbies: cuadroVivo(imagen('hobbies'), 3 / 2, { foco: [0.587, 0.13], acerca: 0.45 }),
});

/* Catálogo del tramo. `capitulo` vuelve interactiva la obra. */
const OBRAS = [ // alternan muro exterior e interior en el orden de los capítulos, a intervalos regulares del paseo
  { id: 'experiencias', tipo: 'experiencias', muro: 'ext', th: 0.3, w: 2.6, h: 1.95, y: 1.95, capitulo: 'Experience', titulo: 'Experience', numero: 'Chapter I', frente: 4.3, pagina: true, vivo: true, pausa: 1250 },
  { id: 'proyectos', tipo: 'proyectos', muro: 'int', th: 0.49, w: 2.7, h: 1.8, y: 1.95, capitulo: 'Projects', titulo: 'Projects', numero: 'Chapter II', frente: 3.7, pagina: true, vivo: true, pausa: 1250 },
  { id: 'habilidades', tipo: 'habilidades', muro: 'ext', th: 0.78, w: 2.9, h: 1.63, y: 1.95, capitulo: 'Skills', titulo: 'Skills', numero: 'Chapter III', frente: 3.6, pagina: true, vivo: true, pausa: 1250 },
  { id: 'lenguajes', tipo: 'lenguajes', muro: 'int', th: 0.93, w: 2.7, h: 1.35, y: 1.9, capitulo: 'Languages', titulo: 'Languages', numero: 'Chapter IV', frente: 3.4, pagina: true, vivo: true, pausa: 1150 },
  { id: 'formacion', tipo: 'formacion', muro: 'ext', th: 1.22, w: 2.6, h: 1.733, y: 1.95, capitulo: 'Education', titulo: 'Education', numero: 'Chapter V', frente: 3.6, pagina: true, vivo: true, pausa: 1250 },
  { id: 'filosofia', tipo: 'filosofia', muro: 'int', th: 1.375, w: 2.5, h: 1.875, y: 1.95, capitulo: 'Philosophy', titulo: 'Philosophy', numero: 'Chapter VI', frente: 3.6, pagina: true, vivo: true, pausa: 1250 },
  { id: 'hobbies', tipo: 'hobbies', muro: 'ext', th: 1.665, w: 2.6, h: 1.733, y: 1.95, capitulo: 'Hobbies', titulo: 'Hobbies', numero: 'Chapter VII', frente: 3.7, pagina: true, vivo: true, pausa: 1250 },
];
for (const o of OBRAS) o.pObra = Math.min(1, Math.max(0, (o.th - (o.muro === 'ext' ? 0.42 : 0.35) - TH_INICIO) / (TH_FIN - TH_INICIO))); // punto del paseo desde el que la obra se ve de cerca
const enMuro = (o, extra = 0) => (o.muro === 'int' ? RI + extra : RO - extra);
const TRAMO_A = [], TRAMO_B = []; // luminarias lineales del techo
for (let t = -0.34; t < TH1 - 0.05; t += 0.085) TRAMO_A.push(t);
for (let t = 0.74; t < TH1 - 0.05; t += 0.11) TRAMO_B.push(t);
const R_A = 14.6, R_B = 11.4;

/* ───────── Texturas pintadas de muros, suelo y techo ───────── */
function pintarMuro(lado) {
  const W = 4096 * Q, H = 1024 * Q, c = lienzoDe(W, H), x = c.getContext('2d');
  const R = lado === 'int' ? RI : RO, sx = W / ((TH1 - TH0) * R), sy = H / ALTO; // px por metro
  const g = x.createLinearGradient(0, 0, 0, H);
  if (lado === 'ext') { g.addColorStop(0, '#978c85'); g.addColorStop(0.22, '#b3a9a1'); g.addColorStop(0.7, '#ada299'); g.addColorStop(1, '#978c84'); }
  else { g.addColorStop(0, '#8d827b'); g.addColorStop(0.3, '#a99e96'); g.addColorStop(0.75, '#a59a92'); g.addColorStop(1, '#91867e'); }
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const halo = (th, y, rx, ry, color, a) => { // metros
    x.save(); x.translate((th - TH0) * R * sx, (ALTO - y) * sy); x.scale(rx * sx, ry * sy);
    const r = x.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(${color},${a})`); r.addColorStop(0.55, `rgba(${color},${a * 0.45})`); r.addColorStop(1, `rgba(${color},0)`);
    x.fillStyle = r; x.fillRect(-1, -1, 2, 2); x.restore();
  };
  halo(LUZ.th, lado === 'int' ? 3.6 : 3.0, lado === 'int' ? 5.5 : 6.5, 4.2, '226,234,246', lado === 'int' ? 0.34 : 0.2); // luz del tragaluz
  if (lado === 'ext') for (const t of TRAMO_A) halo(t, 4.1, 1.5, 2.6, '255,243,226', 0.13);
  else for (const t of TRAMO_B) halo(t, 4.1, 1.6, 2.6, '255,243,226', 0.13);
  for (const o of OBRAS) if (o.muro === lado) {
    halo(o.th, o.y + 0.3, o.w * 1.25, o.h * 0.95, '255,246,232', 0.42);
    const px = (o.th - TH0) * R * sx, py = (ALTO - o.y) * sy, w = o.w * sx, h = o.h * sy; // sombra de contacto
    x.save(); x.shadowColor = 'rgba(35,26,22,0.55)'; x.shadowBlur = 0.16 * sy; x.shadowOffsetY = 0.07 * sy; x.shadowOffsetX = 0.02 * sx;
    x.fillStyle = '#6d625c'; x.fillRect(px - w / 2 + 2, py - h / 2 + 2, w - 4, h - 4); x.restore();
  }
  const ao = x.createLinearGradient(0, H * 0.9, 0, H); ao.addColorStop(0, 'rgba(40,30,26,0)'); ao.addColorStop(1, 'rgba(40,30,26,0.28)');
  x.fillStyle = ao; x.fillRect(0, H * 0.9, W, H * 0.1);
  const at = x.createLinearGradient(0, 0, 0, H * 0.07); at.addColorStop(0, 'rgba(40,30,26,0.22)'); at.addColorStop(1, 'rgba(40,30,26,0)');
  x.fillStyle = at; x.fillRect(0, 0, W, H * 0.07);
  return textura(c);
}
function pintarPlano(tipo) { // suelo o techo: u = ángulo, v = radio
  const W = (tipo === 'suelo' ? 4096 : 2048) * Q, H = (tipo === 'suelo' ? 1024 : 512) * Q, c = lienzoDe(W, H), x = c.getContext('2d'), r = azar(tipo.length);
  const ux = (th) => (th - TH0) / (TH1 - TH0) * W, vy = (rad) => (1 - (rad - RI) / (RO - RI)) * H, my = H / (RO - RI), mx = W / ((TH1 - TH0) * 13);
  const halo = (th, rad, rx, ry, color, a) => { x.save(); x.translate(ux(th), vy(rad)); x.scale(rx * mx, ry * my); const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${color},${a})`); g.addColorStop(0.5, `rgba(${color},${a * 0.5})`); g.addColorStop(1, `rgba(${color},0)`); x.fillStyle = g; x.fillRect(-1, -1, 2, 2); x.restore(); };
  if (tipo === 'suelo') {
    x.fillStyle = '#8a8078'; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 520; i++) halo(TH0 + r() * (TH1 - TH0), RI + r() * (RO - RI), 0.5 + r() * 1.8, 0.4 + r() * 1.2, r() > 0.5 ? '255,248,238' : '40,32,28', 0.05);
    halo(LUZ.th + 0.03, LUZ.r, 4.6, 2.6, '222,232,246', 0.5);
    for (const t of TRAMO_A) halo(t, R_A + 0.3, 1.1, 1.3, '255,240,220', 0.16);
    for (const t of TRAMO_B) halo(t, R_B - 0.3, 1.1, 1.3, '255,240,220', 0.16);
    for (const [a, b] of [[0, 0.1], [1, 0.9]]) { const g = x.createLinearGradient(0, a * H, 0, b * H); g.addColorStop(0, 'rgba(38,29,25,0.4)'); g.addColorStop(1, 'rgba(38,29,25,0)'); x.fillStyle = g; x.fillRect(0, Math.min(a, b) * H, W, H * 0.1); }
  } else {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8f847d'); g.addColorStop(0.5, '#83786f'); g.addColorStop(1, '#7c7169'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    halo(LUZ.th, LUZ.r, 6.5, 3.6, '226,234,246', 0.5);
    for (const t of TRAMO_A) halo(t, R_A, 0.7, 0.45, '255,244,228', 0.3);
    for (const t of TRAMO_B) halo(t, R_B, 0.7, 0.45, '255,244,228', 0.3);
  }
  return textura(c);
}

/* ───────── Arquitectura ───────── */
const NU = 220;
const muro = (R) => superficie(NU, 1, (u, v, o) => { const th = TH0 + u * (TH1 - TH0); punto(th, R, v * ALTO, o.p); o.d[0] = th * R / 1.1; o.d[1] = v * ALTO / 1.1; });
sala.add(new THREE.Mesh(muro(RI), materialPintado(pintarMuro('int'))));
sala.add(new THREE.Mesh(muro(RO), materialPintado(pintarMuro('ext'))));

// Techo en dos bandas que rodean el hueco elíptico del tragaluz.
const hueco = (th) => { const k = (th - LUZ.th) / LUZ.a; return Math.abs(k) >= 1 ? 0 : LUZ.b * Math.sqrt(1 - k * k); };
const NT = 520;
const banda = (interior) => superficie(NT, 6, (u, v, o) => {
  const th = TH0 + u * (TH1 - TH0), d = hueco(th);
  const r = interior ? RI + v * (LUZ.r - d - RI) : LUZ.r + d + v * (RO - LUZ.r - d);
  punto(th, r, ALTO, o.p); o.d[0] = o.p.x / 1.3; o.d[1] = o.p.z / 1.3;
});
const techoTex = pintarPlano('techo');
for (const interior of [true, false]) {
  const g = banda(interior), uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setY(i, (Math.hypot(p.getX(i), p.getZ(i)) - RI) / (RO - RI)); // v real = radio
  sala.add(new THREE.Mesh(g, materialPintado(techoTex, { granoFuerza: 0.05 })));
}
// Brocal del tragaluz y cielo.
{
  const c = lienzoDe(512, 64), x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 512, 0);
  g.addColorStop(0, '#e9eef5'); g.addColorStop(0.3, '#f6f8fb'); g.addColorStop(0.55, '#c9cdd4'); g.addColorStop(0.8, '#aeb0b6'); g.addColorStop(1, '#e9eef5');
  x.fillStyle = g; x.fillRect(0, 0, 512, 64);
  const v = x.createLinearGradient(0, 0, 0, 64); v.addColorStop(0, 'rgba(255,255,255,0.25)'); v.addColorStop(1, 'rgba(70,60,55,0.25)'); x.fillStyle = v; x.fillRect(0, 0, 512, 64);
  const brocal = superficie(160, 1, (u, v2, o) => { const t = u * Math.PI * 2; punto(LUZ.th + LUZ.a * Math.cos(t), LUZ.r + LUZ.b * Math.sin(t), ALTO + v2 * LUZ.fondo, o.p); o.d[0] = u * 12; o.d[1] = v2 * 2; });
  sala.add(new THREE.Mesh(brocal, materialPintado(textura(c), { granoFuerza: 0.03 })));
  const cc = lienzoDe(64, 256), y = cc.getContext('2d'), s = y.createLinearGradient(0, 0, 0, 256);
  s.addColorStop(0, '#bcd3ee'); s.addColorStop(1, '#e6eff9'); y.fillStyle = s; y.fillRect(0, 0, 64, 256);
  const cielo = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ map: textura(cc), side: THREE.DoubleSide }));
  cielo.rotation.x = Math.PI / 2; punto(LUZ.th, LUZ.r, ALTO + LUZ.fondo, cielo.position); sala.add(cielo);
}
// Testeros que cierran los extremos.
for (const th of [TH0, TH1]) {
  const g = superficie(1, 1, (u, v, o) => { punto(th, RI + u * (RO - RI), v * ALTO, o.p); o.d[0] = u * 5; o.d[1] = v * 5; });
  const c = lienzoDe(8, 64), x = c.getContext('2d'), l = x.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, '#8c817a'); l.addColorStop(0.4, '#a1968e'); l.addColorStop(1, '#8b8079'); x.fillStyle = l; x.fillRect(0, 0, 8, 64);
  sala.add(new THREE.Mesh(g, materialPintado(textura(c))));
}
// Luminarias lineales y su carril.
{
  const pos = [], carril = [], a = new THREE.Vector3(), b = new THREE.Vector3();
  const tira = (dest, th0, th1, r, ancho, y) => { for (const [t, rr] of [[th0, r - ancho], [th0, r + ancho], [th1, r - ancho], [th1, r - ancho], [th0, r + ancho], [th1, r + ancho]]) { punto(t, rr, y, a); dest.push(a.x, a.y, a.z); } };
  for (const t of TRAMO_A) tira(pos, t - 0.019, t + 0.019, R_A, 0.035, ALTO - 0.012);
  for (const t of TRAMO_B) tira(pos, t - 0.024, t + 0.024, R_B, 0.035, ALTO - 0.012);
  for (let t = TH0; t < TH1; t += 0.02) { tira(carril, t, t + 0.0205, R_A, 0.012, ALTO - 0.006); if (t > 0.68) tira(carril, t, t + 0.0205, R_B, 0.012, ALTO - 0.006); }
  const geo = (v) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); return g; };
  sala.add(new THREE.Mesh(geo(carril), new THREE.MeshBasicMaterial({ color: 0x5b524d, side: THREE.DoubleSide })));
  sala.add(new THREE.Mesh(geo(pos), new THREE.MeshBasicMaterial({ color: 0xfffaf0, side: THREE.DoubleSide })));
  void b;
}

/* ───────── Obras enmarcadas y cartelas ───────── */
const roble = new THREE.MeshLambertMaterial({ color: 0xc7a37a });
const interactivas = [];
function colgar(obj, o, th, y, separacion) {
  punto(th, enMuro(o, separacion), y, obj.position);
  const n = punto(th, 1, 0).multiplyScalar(o.muro === 'int' ? 1 : -1); // normal hacia el pasillo
  obj.lookAt(obj.position.clone().add(n));
}
function cartela(o) {
  const c = lienzoDe(720, 400), x = c.getContext('2d');
  x.fillStyle = '#f3eee5'; x.fillRect(0, 0, 720, 400);
  x.fillStyle = '#2d2a27'; x.font = '500 30px ui-sans-serif, system-ui, sans-serif'; x.fillText(o.numero.toUpperCase(), 54, 96);
  x.font = 'italic 82px "Instrument Serif", Georgia, serif'; x.fillText(o.titulo, 52, 214);
  x.fillStyle = '#6b635b'; x.font = '30px ui-sans-serif, system-ui, sans-serif'; x.fillText('Andrés Martínez Almazán', 54, 306);
  return new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.222), new THREE.MeshBasicMaterial({ map: textura(c) }));
}
for (const o of OBRAS) {
  const grupo = new THREE.Group(), fondo = 0.07, cara = 0.035;
  const tela = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), MAT_VIVO[o.tipo] || new THREE.MeshBasicMaterial({ map: obra(o.tipo, o.px[0], o.px[1]) }));
  tela.position.z = 0.03; grupo.add(tela);
  for (const [w, h, px, py] of [[o.w + 2 * cara, cara, 0, o.h / 2 + cara / 2], [o.w + 2 * cara, cara, 0, -o.h / 2 - cara / 2], [cara, o.h, -o.w / 2 - cara / 2, 0], [cara, o.h, o.w / 2 + cara / 2, 0]]) {
    const liston = new THREE.Mesh(new THREE.BoxGeometry(w, h, fondo), roble); liston.position.set(px, py, fondo / 2); grupo.add(liston);
  }
  colgar(grupo, o, o.th, o.y, o.muro === 'int' ? 0.05 : 0.02 + o.w * o.w / (8 * RO)); // en el muro cóncavo, un cuadro ancho se separa lo justo para no hundir los bordes
  sala.add(grupo);
  o.centro = punto(o.th, enMuro(o, 0.1), o.y);
  o.pie = punto(o.th, enMuro(o, 0.15), o.y - o.h / 2 - 0.2);
  o.normal = punto(o.th, o.muro === 'int' ? 1 : -1, 0); // hacia el pasillo
  { const R = enMuro(o, 0.1), y = o.y - o.h / 2; o.bordes = [punto(o.th - o.w / 2 / R, R, y), punto(o.th + o.w / 2 / R, R, y)]; } // esquinas inferiores, para medir el ancho aparente
  if (o.frente) o.frentePos = punto(o.th, enMuro(o, 0.1 + o.frente), 1.74);
  if (o.capitulo) {
    const R = enMuro(o), lado = o.muro === 'int' ? -1 : 1, placa = cartela(o);
    colgar(placa, o, o.th + lado * (o.w / 2 + 0.42) / R, 1.38, 0.012); sala.add(placa);
    tela.userData.obra = o; interactivas.push(tela);
  }
}

/* ───────── Suelo pulido: refleja una copia especular de la sala ───────── */
const reflejo = sala.clone(); reflejo.scale.y = -1; escena.add(reflejo);

/* ───────── Avatar anfitrión dentro de la sala ───────── */
const ANFITRION = punto(0.244, 14.42, 0);
const CABEZA = ANFITRION.clone().setY(1.62), BOCA = ANFITRION.clone().setY(1.6);
const figuras = []; let anfitrionMalla = null, sombraAnfitrion = null;
new THREE.TextureLoader().load('assets/recorrido/avatar-sala.webp', (t) => {
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
  const alto = 1.9, g = new THREE.PlaneGeometry(alto * t.image.width / t.image.height, alto); g.translate(0, alto / 2 - 0.03, 0);
  const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.03, color: 0xf2ece6 });
  const figura = new THREE.Mesh(g, m); figura.position.copy(ANFITRION); figura.renderOrder = 3; escena.add(figura);
  const espejo = new THREE.Mesh(g, m); espejo.position.copy(ANFITRION); espejo.scale.y = -1; espejo.renderOrder = -1; escena.add(espejo);
  figuras.push(figura, espejo); anfitrionMalla = figura;
  const c = lienzoDe(256, 256), x = c.getContext('2d'), r = x.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(30,22,18,0.5)'); r.addColorStop(0.5, 'rgba(30,22,18,0.2)'); r.addColorStop(1, 'rgba(30,22,18,0)'); x.fillStyle = r; x.fillRect(0, 0, 256, 256);
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), new THREE.MeshBasicMaterial({ map: textura(c), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2; sombra.position.copy(ANFITRION).setY(0.004); sombra.renderOrder = 2; escena.add(sombra); sombraAnfitrion = sombra;
  sucio = true;
});

/* ───────── Estado del recorrido ───────── */
const VIVOS = OBRAS.filter((o) => o.vivo);
const estado = {
  p: 0, objetivo: 0,            // avance 0 (entrada) → 1 (frente a Hobbies)
  dentro: 0, entro: false,      // 0 = bienvenida, 1 = paseando
  yaw: 0, pitch: 0, vaivenX: 0, vaivenY: 0, cursorX: 0, cursorY: 0, ultimoGesto: 0,
  zoom: 0, zoomObjetivo: 0, foco: null, pendiente: null, dis: 0,
};
let sucio = true;
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3();

function pose(p) { // la cámara es función pura del avance: volver a p devuelve el mismo lugar
  const th = TH_INICIO + (TH_FIN - TH_INICIO) * p;
  punto(th, 13.4, OJOS, tmpA); punto(th + 0.5, 12.4, 1.8, tmpB);
  return { pos: tmpA, mira: tmpB };
}
function colocarCamara() {
  const { pos, mira } = pose(estado.p), vertical = camara.aspect < 1;
  const saludo = (1 - estado.dentro) * (vertical ? 0.8 : 0.3) * (1 - suave(0, 0.25, estado.p));
  if (saludo > 0) mira.lerp(tmpC.copy(CABEZA).setY(vertical ? 3.3 : 2.0), saludo);
  const z = estado.zoom, foco = estado.foco;
  if (z > 0 && foco) { // caminar hasta quedar de frente a la obra elegida
    if (foco.frentePos) pos.lerp(foco.frentePos, z);
    mira.lerp(foco.centro, z);
  }
  camara.position.copy(pos); camara.lookAt(mira);
  const libre = 1 - z;
  camara.rotateOnWorldAxis(ARRIBA, (estado.yaw + estado.vaivenX) * libre);
  camara.rotateX((estado.pitch + estado.vaivenY) * libre);
  if (z > 0.001 && foco && !foco.pagina) { // desplaza el encuadre para dejar sitio al panel de la historia
    const w = innerWidth, h = innerHeight, lateral = w >= 900 && w > h;
    camara.setViewOffset(w, h, lateral ? 0.2 * w * z : 0, lateral ? 0 : 0.23 * h * z, w, h);
  } else if (camara.view) camara.clearViewOffset();
}

function ajustar() {
  const w = innerWidth, h = innerHeight, dpr = devicePixelRatio || 1;
  const tope = Math.sqrt(3840 * 2160 / (w * h)); // nunca más píxeles que un 4K nativo
  render.setPixelRatio(Math.min(dpr, tope, movil ? 2 : 3) * calidad);
  render.setSize(w, h, false);
  camara.aspect = w / h; camara.fov = 50 + 20 * suave(1.25, 0.6, w / h) ; camara.updateProjectionMatrix();
  sucio = true;
}
let calidad = 1;
addEventListener('resize', ajustar);

/* ───────── Interfaz ───────── */
const guia = $('#guia'), guiaTexto = $('#guia-texto'), bienvenida = $('#bienvenida'), controles = $('#controles');
const nube = $('#nube'), deslizador = $('#avance'), puntos = $('#puntos'), panel = $('#historia');
const botones = new Map();
const SOBRE = { id: 'sobre-mi', capitulo: 'A bit about me', titulo: 'A bit about me', numero: '', centro: ANFITRION.clone().setY(1.35), pie: ANFITRION.clone().setY(2.03), y: 2.03, h: 0 };
function crearBoton(o) {
  const b = document.createElement('button');
  b.className = 'punto'; b.type = 'button'; b.dataset.obra = o.id;
  b.innerHTML = (o.numero ? `<small>${o.numero.replace(/^\S+\s/, '')}</small>` : '') + `<span class="tit">${o.capitulo}</span>`;
  b.onclick = () => { if (performance.now() - arrastrado > 350) elegir(o); };
  puntos.append(b); botones.set(o, b);
}
crearBoton(SOBRE);
for (const tela of interactivas) crearBoton(tela.userData.obra);
const pagina = $('#pagina'), hoja = $('#hoja'), marea = $('#marea');
let transito = false;
const ocupado = () => panel.open || pagina.open || transito;
const TEXTO_INICIO = tactil.matches ? 'Swipe up to walk forward and down to go back. Swipe sideways to look around.'
  : 'Scroll the wheel or use ↑ ↓ to walk forward and back. Drag to look around.';
let textoActual = '';
function decir(texto) { if (textoActual !== texto) { textoActual = texto; guiaTexto.textContent = texto; } }
const CAPITULOS = OBRAS.filter((o) => o.capitulo);
function textoGuia(p) {
  if (p < 0.02) return TEXTO_INICIO;
  let cerca = null; for (const o of CAPITULOS) if (Math.abs(o.pObra - p) < 0.06 && (!cerca || Math.abs(o.pObra - p) < Math.abs(cerca.pObra - p))) cerca = o;
  if (cerca) return `You're next to “${cerca.capitulo}”, on the ${cerca.muro === 'ext' ? 'left' : 'right'} wall. Tap the painting to go in.`;
  const sig = CAPITULOS.find((o) => o.pObra > p);
  return sig ? `Keep walking: the next painting is “${sig.capitulo}”.` : "You've reached the end of the corridor. You can walk back whenever you like.";
}

/* Portada: nube blanca con el nombre en cada carga; se despeja sola o al primer toque o tecla */
let portada = $('#portada');
function despejar() {
  if (!portada) return;
  const p = portada; portada = null; p.classList.add('fuera'); document.body.classList.replace('portada', 'llegando'); sucio = true;
  const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => document.body.classList.remove('llegando'), calma ? 300 : 1500);
  setTimeout(() => p.remove(), calma ? 700 : 3200);
}
portada.addEventListener('click', despejar);
(document.fonts?.ready ?? Promise.resolve()).then(() => setTimeout(despejar, Math.max(1200, 3300 - performance.now())));
new Image().src = 'assets/recorrido/yo.webp';

function entrar() {
  if (estado.entro || portada) return;
  estado.entro = true; document.body.classList.add('dentro');
  bienvenida.hidden = true; guia.hidden = false; controles.hidden = false; decir(TEXTO_INICIO); sucio = true;
}
$('#entrar').onclick = () => { entrar(); lienzo.focus({ preventScroll: true }); };
function caminar(delta) { if (ocupado()) return; entrar(); estado.pendiente = null; estado.objetivo = limitar(estado.objetivo + delta, 0, 1); sucio = true; }
function elegir(o) { // camina hasta la obra y, al llegar, la abre
  entrar(); if (ocupado()) return;
  if (o.pObra !== undefined && Math.abs(estado.p - o.pObra) > 0.006) {
    estado.objetivo = o.pObra; estado.pendiente = o; sucio = true;
    if (!reducido.matches) return;
    estado.p = o.pObra; estado.pendiente = null;
  }
  if (o.pagina) abrirPagina(o); else abrir(o);
}

// Rueda y trackpad.
lienzo.addEventListener('wheel', (e) => { e.preventDefault(); const paso = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY; caminar(limitar(paso, -160, 160) * 0.0002); }, { passive: false });

// Ratón y dedo.
let gesto = null;
const alPulsar = (e) => { if (ocupado()) return; gesto = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), eje: e.pointerType === 'mouse' ? 'mirar' : null, movido: false }; e.currentTarget.setPointerCapture(e.pointerId); };
const alMover = (e) => {
  if (!gesto) { if (e.currentTarget !== lienzo) return; if (e.pointerType === 'mouse') { estado.cursorX = e.clientX / innerWidth * 2 - 1; estado.cursorY = e.clientY / innerHeight * 2 - 1; lienzo.style.cursor = obraBajo(e) ? 'pointer' : 'grab'; sucio = true; } return; }
  const dx = e.clientX - gesto.x, dy = e.clientY - gesto.y; gesto.x = e.clientX; gesto.y = e.clientY;
  const tx = e.clientX - gesto.x0, ty = e.clientY - gesto.y0;
  if (!gesto.movido && Math.hypot(tx, ty) < 7) return;
  gesto.movido = true;
  if (!gesto.eje) gesto.eje = Math.abs(ty) > Math.abs(tx) ? 'andar' : 'mirar';
  if (gesto.eje === 'andar') caminar(-dy / (innerHeight * 3.2));
  else { entrar(); estado.yaw = limitar(estado.yaw + dx * 0.0032, -0.95, 0.95); if (e.pointerType === 'mouse') estado.pitch = limitar(estado.pitch + dy * 0.002, -0.3, 0.3); estado.ultimoGesto = performance.now(); sucio = true; }
};
const soltar = (e) => { if (!gesto) return; const g = gesto; gesto = null; if (g.movido) arrastrado = performance.now(); else if (e.currentTarget === lienzo && performance.now() - g.t < 600 && e.type === 'pointerup') { const o = obraBajo(e); if (o) elegir(o); } estado.ultimoGesto = performance.now(); };
let arrastrado = 0; // un arrastre que empieza sobre una etiqueta camina o mira, no la activa
function gestos(el) { el.addEventListener('pointerdown', alPulsar); el.addEventListener('pointermove', alMover); el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar); }
gestos(lienzo); for (const b of botones.values()) gestos(b);
const rayo = new THREE.Raycaster(), ndc = new THREE.Vector2();
function obraBajo(e) { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); rayo.setFromCamera(ndc, camara); const hit = rayo.intersectObjects(interactivas, false)[0]; if (hit) return hit.object.userData.obra;
  const yo = anfitrionMalla && estado.entro ? rayo.intersectObject(anfitrionMalla, false)[0] : null; return yo && yo.uv.x > 0.26 && yo.uv.x < 0.73 ? SOBRE : null; }

// Teclado y botones de avance (mantener pulsado = caminar de forma continua).
const pulsadas = new Set();
addEventListener('keydown', (e) => {
  if (portada) { despejar(); return; }
  if (ocupado() || e.target.closest?.('input, a, dialog')) return;
  const k = e.key;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'w', 's', 'a', 'd', 'W', 'S', 'A', 'D'].includes(k)) { if (e.target.closest?.('button') && k.startsWith('Arrow') === false) return; e.preventDefault(); pulsadas.add(k.toLowerCase()); entrar(); sucio = true; }
  else if (k === 'Home') { estado.objetivo = 0; sucio = true; } else if (k === 'End') { estado.objetivo = 1; sucio = true; }
});
addEventListener('keyup', (e) => pulsadas.delete(e.key.toLowerCase()));
addEventListener('blur', () => pulsadas.clear());
for (const [id, dir] of [['#atras', -1], ['#adelante', 1]]) {
  const b = $(id); let dentroBoton = false;
  b.addEventListener('pointerdown', () => { dentroBoton = true; pulsadas.add('boton' + dir); sucio = true; });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { dentroBoton = false; pulsadas.delete('boton' + dir); });
  b.addEventListener('click', (e) => { if (e.detail === 0) caminar(dir * 0.03); }); // activación por teclado
  void dentroBoton;
}
deslizador.addEventListener('input', () => { if (ocupado()) return; entrar(); estado.pendiente = null; estado.objetivo = deslizador.value / 1000; sucio = true; });

/* ───────── Historias ───────── */
const HISTORIAS = {
  formacion: [['Tecnológico de Monterrey', 'I study Data Science and Mathematics.']],
};
let regreso = null;
function abrir(o) {
  if (ocupado()) return;
  const cont = $('#historia-contenido'); cont.replaceChildren();
  $('#historia-capitulo').textContent = o.numero ? `${o.numero} · ${o.capitulo}` : '';
  $('#historia-titulo').textContent = o.titulo;
  if (o === SOBRE) cont.innerHTML = '<figure class="yo"><img src="assets/recorrido/yo.webp" alt="Portrait of Andrés" width="900" height="930"></figure><p>I&#39;m Mexican, I study Data Science and Mathematics, and I&#39;m in Italy for an internship at Abinsula.</p>';
  else for (const [t, c] of HISTORIAS[o.id]) { const d = document.createElement('details'); d.open = true; d.innerHTML = `<summary>${t}</summary><p>${c}</p>`; cont.append(d); }
  recordar(o);
  document.body.classList.add('leyendo'); panel.showModal(); sucio = true;
  const yo = cont.querySelector('.yo'); if (yo) { const im = yo.firstChild, ver = () => requestAnimationFrame(() => requestAnimationFrame(() => yo.classList.add('lista'))); im.decode ? im.decode().then(ver, ver) : ver(); }
}
panel.addEventListener('close', () => {
  document.body.classList.remove('leyendo');
  if (regreso) { estado.p = regreso.p; estado.objetivo = regreso.p; estado.yaw = regreso.yaw; estado.pitch = regreso.pitch; (regreso.boton && !regreso.boton.classList.contains('oculto') ? regreso.boton : lienzo).focus({ preventScroll: true }); }
  estado.zoomObjetivo = 0; sucio = true;
});
$('#historia-cerrar').onclick = () => panel.close();
panel.addEventListener('click', (e) => { if (e.target === panel) panel.close(); });
$('#guia-retrato').onclick = () => abrir(SOBRE);


/* ───────── Páginas de capítulo: el cuadro se deshace y una marea trae la página ───────── */
function recordar(o) {
  regreso = { p: estado.p, objetivo: estado.objetivo, yaw: estado.yaw, pitch: estado.pitch, boton: botones.get(o) || $('#guia-retrato') };
  estado.pendiente = null; estado.objetivo = estado.p; // el avance no cambia: al volver, la cámara regresa al mismo punto
  estado.foco = o; estado.zoomObjetivo = 1;
}
const cab = (titulo, entrada) => `<header class="hoja-cabecera"><h2 id="pagina-titulo">${titulo}</h2><p class="hoja-entrada">${entrada}</p></header>`;
// Fotos de cada ficha: assets/fotos/web/<clave>-<n>.webp y su miniatura <clave>-<n>-mini.webp (fuera de git)
const FOTOS = {}; // fotos.py escribe cuántas fotos tiene cada carpeta de assets/fotos
fetch('assets/fotos/web/fotos.json', { cache: 'no-cache' }).then((r) => r.json()).then((j) => { Object.assign(FOTOS, j); PAGINAS = construirPaginas(); }).catch(() => {});
const galeria = (k, alt) => {
  const n = FOTOS[k]; if (!n) return '<figure class="hueco">Photo coming soon</figure>';
  const ruta = (i, mini) => `assets/fotos/web/${k}-${i}${mini ? '-mini' : ''}.webp`;
  const minis = n > 1 ? `<div class="minis">${Array.from({ length: n }, (_, j) => `<button type="button" data-src="${ruta(j + 1)}" aria-label="Photo ${j + 1} of ${n}" aria-pressed="${j === 0}"><img src="${ruta(j + 1, true)}" alt="" loading="lazy"></button>`).join('')}</div>` : '';
  return `<figure class="foto"><img src="${ruta(1)}" alt="${alt}" loading="lazy">${minis}</figure>`;
};
const ficha = (sobre, titulo, texto, nota, foto, alt = titulo) => `<article class="vivencia">${galeria(foto, alt)}<div><p class="hoja-capitulo">${sobre}</p><h3>${titulo}</h3>${texto ? `<p>${texto}</p>` : ''}${nota ? `<p class="pendiente">${nota}</p>` : ''}</div></article>`;
const seccion = (t) => `<h3 class="seccion">${t}</h3>`;
hoja.addEventListener('click', (e) => { // las miniaturas cambian la foto grande de su ficha
  const b = e.target.closest('.minis button'); if (!b) return;
  const f = b.closest('.foto'); f.querySelector(':scope > img').src = b.dataset.src;
  for (const x of f.querySelectorAll('.minis button')) x.setAttribute('aria-pressed', String(x === b));
});
const visor = $('#visor'); let visorOrigen = null;
function apriVisor(src, alt) {
  const im = visor.querySelector('img'); im.src = src; im.alt = alt || ''; visor.hidden = false;
  const marco = pagina.querySelector('.hoja-marco'); if (marco) marco.inert = true;
  $('#visor-chiudi').focus({ preventScroll: true });
}
function chiudiVisor() {
  if (visor.hidden) return;
  visor.hidden = true; visor.querySelector('img').removeAttribute('src');
  const marco = pagina.querySelector('.hoja-marco'); if (marco) marco.inert = false;
  const o = visorOrigen; visorOrigen = null; if (o && o.isConnected && pagina.open) o.focus({ preventScroll: true });
}
hoja.addEventListener('click', (e) => {
  const b = e.target.closest('.cartolina'); if (!b) return;
  visorOrigen = b; apriVisor(b.dataset.src, b.closest('.parada')?.querySelector('h3')?.textContent || '');
});
visor.addEventListener('click', (e) => { if (e.target === visor || e.target.closest('#visor-chiudi')) chiudiVisor(); });
const BANDERAS = {
  mx: '<svg viewBox="0 0 60 36"><rect width="20" height="36" fill="#006847"/><rect x="20" width="20" height="36" fill="#fff"/><rect x="40" width="20" height="36" fill="#ce1126"/><ellipse cx="30" cy="18" rx="4.6" ry="4.2" fill="#8a6a2f"/><path d="M25.5 20.5q4.5 4 9 0" fill="none" stroke="#3d6549" stroke-width="1.3"/></svg>',
  gb: (id) => `<svg viewBox="0 0 60 36" preserveAspectRatio="none"><clipPath id="${id}"><path d="M30,18 h30 v18 z v18 h-30 z h-30 v-18 z v-18 h30 z"/></clipPath><path d="M0,0 v36 h60 v-36 z" fill="#012169"/><path d="M0,0 L60,36 M60,0 L0,36" stroke="#fff" stroke-width="7"/><path d="M0,0 L60,36 M60,0 L0,36" clip-path="url(#${id})" stroke="#C8102E" stroke-width="4.6"/><path d="M30,0 v36 M0,18 h60" stroke="#fff" stroke-width="12"/><path d="M30,0 v36 M0,18 h60" stroke="#C8102E" stroke-width="7.2"/></svg>`,
  it: '<svg viewBox="0 0 60 36"><rect width="20" height="36" fill="#009246"/><rect x="20" width="20" height="36" fill="#fff"/><rect x="40" width="20" height="36" fill="#ce2b37"/></svg>',
};
const bandera = (k, id) => (typeof BANDERAS[k] === 'function' ? BANDERAS[k](id) : BANDERAS[k]);
const LENGUAS = [
  { k: 'mx', lengua: 'Spanish', nivel: 'Native', pais: 'Mexico', lon: -111.2, lat: 13.9 } /* lon y lat medidas sobre el mapa pintado, no geográficas */,
  { k: 'gb', lengua: 'English', nivel: 'C1', pais: 'United Kingdom', lon: -15.9, lat: 48.7 },
  { k: 'it', lengua: 'Italian', nivel: 'B2', pais: 'Italy', lon: -2.8, lat: 30.4 },
];
const VIAGGIO = [
  { tipo: 'Italy · university internship', fecha: 'Sep–Dec 2026', titulo: 'Abinsula', texto: 'I built a tool to manage system vulnerabilities, in line with the EU Cyber Resilience Act.', sello: 'Italy', codice: 'ITA', foto: 'abinsula' },
  { tipo: 'Agrifood · Sardinia', fecha: '2026', titulo: 'Sardinian pecorino for Mexico', texto: 'I was the representative and interpreter for Comersinergia, a Mexican distributor, in negotiations with two major Sardinian dairies: Lai Tittiri and Formaggi San Pasquale. Visiting their plants, I learned their production processes, tasted the cheeses and gathered samples to take to Mexico.', sello: 'Sardinia · Italy', codice: 'CAG', foto: 'pecorino-comersinergia' },
  { tipo: 'Hospitality · Puerto Escondido', fecha: 'Winter 2024–2025', titulo: 'Mantra Hotel Boutique', texto: 'Customer service as receptionist and bartender at a boutique hotel in Zicatela, Puerto Escondido (Mexico).', sello: 'Oaxaca · Mexico', codice: 'PXM', foto: 'mantra-hotel' },
  { tipo: 'Leadership · high school', fecha: '2023', titulo: 'Robotics: FIRST and F1 in Schools', texto: 'President and leader of my high school robotics teams in the FIRST Robotics and F1 in Schools competitions.', sello: 'Mexico', codice: 'MEX', foto: 'robotica' },
  { tipo: 'Sport · summers', fecha: 'Every summer, 2019–2024', titulo: 'Golf instructor', texto: 'During the summers I taught golf at a local club.', sello: 'Mexico', codice: 'MEX', compatta: true },
  { tipo: 'Education · STEM', fecha: 'Jun–Jul 2024', titulo: 'STEM summer course', texto: 'I designed and taught a five-week summer course for children aged 6 to 15 to bring them closer to STEM: Lego, programming, electronics, 3D design and experiments. The course also raised funds for a project.', sello: 'Mexico', codice: 'MEX', foto: 'corso-stem' },
];
const parada = (p) => {
  const n = Math.min(FOTOS[p.foto] || 0, 3);
  const cart = n ? `<div class="cartoline">${Array.from({ length: n }, (_, j) => { const r = `assets/fotos/web/${p.foto}-${j + 1}.webp`; return `<button type="button" class="cartolina" data-src="${r}" aria-label="Open photo ${j + 1} of ${n}: ${p.titulo}"><img src="${r}" alt="" loading="lazy"></button>`; }).join('')}</div>` : '';
  return `<li class="parada${p.compatta ? ' compatta' : ''}"><div class="biglietto"><p class="tipo">${p.tipo}</p><p class="fecha">${p.fecha}</p><h3>${p.titulo}</h3><p>${p.texto}</p>${p.nota ? `<p class="pendiente">${p.nota}</p>` : ''}<span class="talloncino">${p.codice}</span></div>${cart}<span class="sello">${p.sello}</span></li>`;
};
const diario = (paradas) => `<div class="diario"><header class="diario-cab"><h2 id="pagina-titulo">Experience</h2></header><ol class="rotta">${paradas.map(parada).join('')}</ol></div>`;
const TECNICHE = [
  ['Agents & automation', ['Multi-agent orchestration', 'Tool use & MCP', 'Human-in-the-loop review', 'Cost controls', 'Claude Code', 'Cursor', 'Claude Agent SDK']],
  ['Evaluating AI & data', ['Rubric & pairwise evaluation', 'LLM-as-judge', 'Annotation & labeling guidelines', 'Data QA', 'Red-teaming']],
  ['Generative AI', ['Prompt engineering', 'Structured outputs', 'AI image & video (Higgsfield)']],
  ['ML & engineering', ['Python', 'SQL', 'PyTorch', 'TensorFlow', 'YOLO', 'FastAPI', 'Docker', 'GCP', 'Git', 'Linux']],
];
const UMANE = ['Making complex things simple', 'Negotiating across languages', 'Clear one-to-one conversations', 'Speaking in public', 'Leading a team', 'Working in a team', 'Caring for customers', 'Starting things from scratch', 'Learning fast', 'Adapting to new countries', 'A critical eye on AI output'];
const indice = (tec, uma) => `<div class="indice"><header class="indice-cab"><h2 id="pagina-titulo">Skills</h2></header><div class="indice-cols">`
  + `<section aria-labelledby="ind-tec"><h3 id="ind-tec" class="indice-sez">Technical</h3><ol class="tec">${tec.map(([t, l]) => `<li><h4>${t}</h4><ul>${l.map((x) => `<li>${x}</li>`).join('')}</ul></li>`).join('')}</ol></section>`
  + `<section aria-labelledby="ind-uma"><h3 id="ind-uma" class="indice-sez">Human</h3><ul class="uma">${uma.map((x) => `<li>${x}</li>`).join('')}</ul></section></div></div>`;
const construirPaginas = () => ({
  experiencias: diario(VIAGGIO),
  proyectos: cab('Projects', 'What I have built, and what it is doing today.')
    + ficha('Agriculture · AI · Aug 2025 – present', 'AI Harvest Prediction System', 'JATA × <a href="https://home.lahuerta.com.mx/" target="_blank" rel="noopener noreferrer">La Huerta</a>. A CNN-LSTM system that forecasts, every week, the kilograms of tomato each greenhouse will yield over the next 6 weeks, fusing cluster images, 5 years of climate-sensor history and production records. <strong>In production since July 2026</strong>: La Huerta uses it to plan export logistics to the US and Canada.', '', 'jata')
    + ficha('Computer vision · JATA', 'Tomato Ripeness Classification', 'A 3-month field data collection campaign in tomato greenhouses (8,000+ images) and a dataset built from scratch: ~38,600 hand-annotated segmentation polygons and a 5-stage ripeness taxonomy defined with agronomists. YOLOv11-seg models raised test mAP50 from 46% to 62% (77% on harvest-ready fruit).', '', 'visione-pomodoro')
    + ficha('AI agents · 2026', 'The Entity · AI Intelligence Platform', 'A multi-agent platform for an industrial company that monitors news, scores sales opportunities with an LLM, finds verified contacts and drafts first outreach emails for human approval, in a web and mobile dashboard. Built with anti-hallucination guardrails.', '', 'the-entity')
    + ficha('Machine learning · health', 'Real-Time Audio Classifier for Clinical Monitoring', 'An ML system that classifies ambient sounds (scream, whisper, conversation) in real time to alert medical staff of emergencies. <a href="https://audio-amplitude-classifier.streamlit.app/" target="_blank" rel="noopener noreferrer">Try the demo ↗</a>', '', 'audio-clinico')
    + ficha('Stochastic models · 2025', 'Employee Engagement Prediction', 'University project with Globant: a Markov chain model with transition matrices, Monte Carlo validation and random-walk simulations that identified critical risk patterns in employee engagement. <a href="https://globant-engagement-markov-chains.streamlit.app/" target="_blank" rel="noopener noreferrer">Try the demo ↗</a>', '', 'markov-globant')
    + ficha('AI agents · university team · 2026', 'FLI Holdings · Multi-Agent Financial Copilot', 'With my university team, we turned 4 months of raw financials from a 5-branch restaurant group into executive memos with prioritized actions. A three-agent pipeline with typed Pydantic contracts: one agent analyzes the numbers, one extracts strengths, risks and sentiment from PDFs and scanned documents (OCR, ChromaDB embeddings, schema-constrained Claude extraction), and one merges both into a PDF memo. Every figure in the what-if scenarios is computed without the LLM and covered by 42 tests. Python, Claude API, FastAPI, React/TypeScript. <a href="https://github.com/andresmtz1821/FLI-Holding-Agents" target="_blank" rel="noopener noreferrer">See on GitHub ↗</a>', '', 'fli-holdings')
    + ficha('Award · 2025', 'UST D3code Hackathon', 'National Champion, Mexico, with the prototype for tomato harvest prediction that grew into the system now in production.', '', 'hackathon-d3code'),
  habilidades: indice(TECNICHE, UMANE),
  lenguajes: cab('Languages', 'Three languages, three countries.')
    + `<div class="banderas">${LENGUAS.map((l, i) => `<figure style="--i:${i}">${bandera(l.k, 'ujp')}<figcaption><strong>${l.lengua}</strong><span>${l.nivel}</span></figcaption></figure>`).join('')}</div>`,
  formacion: cab('Education', 'Where I study.')
    + ficha('B.S. · expected June 2027', 'Tecnológico de Monterrey', 'B.S. in Data Science and Mathematics, Guadalajara campus. GPA 92.31. Relevant coursework: Machine Learning, Deep Learning, Statistics, Advanced Probability, Uncertainty Analysis and Applied Multivariate Methods.', '', 'tec-monterrey'),
  filosofia: `<div class="pagina-libro"><h2 id="pagina-titulo">Philosophy</h2><p class="cita">A page for my own words.</p><p class="pendiente">Here I will write, concisely, my philosophy.</p><p class="folio">— VI —</p></div>`,
  hobbies: cab('Hobbies', 'What I do when I am not working.')
    + ficha('Sailing', 'ILCA 7 (Laser)', 'I sail the ILCA 7 in Mexico.', 'My sailing story and photos will go here.')
    + ficha('Travel', 'Travel', '', 'Space reserved for photos and stories.')
    + ficha('Sport', 'And much more', '', 'Space reserved for other sports and passions.'),
});
let PAGINAS = construirPaginas(); // se rehace cuando llega fotos.json
let paginaTema = '';
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const anim = (el, cuadros, opciones) => el.animate(cuadros, { fill: 'both', easing: 'ease-in-out', ...opciones }).finished;
const CINE = { // imagen a pantalla completa y punto (en % de la imagen) hacia el que ocurre la acción
  experiencias: { src: 'experiencias', foco: [75.5, 22], tinte: '#ffe2b8' },
  proyectos: { src: 'proyectos', foco: [60, 25], tinte: '#ffb95a' },
  habilidades: { src: 'habilidades', foco: [64.5, 53] },
  formacion: { src: 'formacion', foco: [78, 38], tinte: '#ffe9b0' },
  filosofia: { src: 'filosofia', foco: [50, 72] },
  hobbies: { src: 'hobbies', foco: [58.6, 86.9] },
};
const cineImg = $('#cine-img'), destello = $('#destello'), spot = $('#spot');
const limpiar = (...els) => { for (const el of els) el.getAnimations().forEach((a) => a.cancel()); };
function proyectar(tema) { // el cuadro pasa a ocupar toda la pantalla
  const c = CINE[tema], f = `${c.foco[0]}% ${c.foco[1]}%`;
  limpiar(cineImg, destello, spot, $('#cine'), ...marea.querySelectorAll('i'));
  cineImg.src = `assets/cuadros/${c.src}.webp`; cineImg.style.objectPosition = cineImg.style.transformOrigin = f;
  destello.style.setProperty('--fx', c.foco[0] + '%'); destello.style.setProperty('--fy', c.foco[1] + '%'); destello.style.setProperty('--tinte', c.tinte || '#fff'); spot.style.setProperty('--fx', c.foco[0] + '%'); spot.style.setProperty('--fy', c.foco[1] + '%');
  marea.dataset.cine = '';
  return anim($('#cine'), [{ opacity: 0 }, { opacity: 1 }], { duration: 450 });
}
function conCapas(retraso, giro) { // las capas temáticas tapan el cuadro y descubren la página
  const c = capas(retraso, giro);
  return { cubierta: c.cubierta.then(() => { delete marea.dataset.cine; }), fin: c.fin };
}
function vuelo() { // Experiencias: la mirada recorre la estela desde su curva hasta el avión y el cielo se deshace en franjas de color
  proyectar('experiencias');
  anim(cineImg, [{ transform: 'scale(1.35) translate(30vw,-3vh) rotate(-5deg)' }, { transform: 'scale(1.6) translate(11vw,0) rotate(-2deg)', offset: 0.5 }, { transform: 'scale(3.6) translate(0,0) rotate(0deg)' }], { duration: 2700, easing: 'cubic-bezier(.45,0,.55,1)' });
  return conCapas(1400);
}
function collage() { // Proyectos: entra en el plano del robot y lo tapan papeles rasgados pegados torcidos
  proyectar('proyectos');
  anim(cineImg, [{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.25) rotate(-1deg)', offset: 0.4 }, { transform: 'scale(3.6) rotate(1.5deg)' }], { duration: 2400, easing: 'cubic-bezier(.4,0,.7,.7)' });
  return conCapas(950, [-3.5, 2.5, -1.5]);
}
function ovacion() { // Habilidades: el foco se cierra sobre el orador y el público se pone en pie
  proyectar('habilidades');
  anim(cineImg, [{ transform: 'scale(1)' }, { transform: 'scale(1.6)' }], { duration: 2600, easing: 'cubic-bezier(.3,0,.3,1)' });
  anim(spot, [{ transform: 'scale(14)', opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: 'scale(1)', opacity: 1 }], { duration: 1300, delay: 150, easing: 'cubic-bezier(.5,0,.2,1)' });
  return conCapas(1350);
}
function acuarela() { // Formación: la luz de la ventana lava la escena y las aguadas cubren el papel
  proyectar('formacion');
  anim(cineImg, [{ transform: 'scale(1)', filter: 'brightness(1) saturate(1)' }, { transform: 'scale(1.18)', filter: 'brightness(1.08) saturate(.95)', offset: 0.4 }, { transform: 'scale(2.3)', filter: 'brightness(1.75) saturate(.35)' }], { duration: 2300, easing: 'ease-in' });
  return conCapas(1000);
}
function capas(retraso = 0, giro = [0, 0, 0]) { // tres filas suben y cruzan la pantalla; `cubierta` se resuelve cuando la tapan por completo
  const hojas = [...marea.querySelectorAll('i')], dur = 1700;
  const fin = Promise.all(hojas.map((c, k) => anim(c, [{ transform: `translate(${k % 2 ? -4 : 4}%,105vh) rotate(${giro[k]}deg)` }, { transform: `translate(${k % 2 ? 4 : -4}%,-165vh) rotate(${-giro[k]}deg)` }], { duration: dur, delay: retraso + k * 130 })));
  return { cubierta: espera(retraso + 2 * 130 + dur * 0.5), fin };
}
function libro() { // Filosofía: la mirada va al caminante del horizonte, baja al libro, que llena la pantalla, y se hojea hasta la página
  const pags = [...document.querySelectorAll('#libro .pag')], r = 1500;
  for (const p of pags) p.getAnimations().forEach((a) => a.cancel());
  proyectar('filosofia');
  anim(cineImg, [{ transform: 'scale(1)', transformOrigin: '50.3% 50%' }, { transform: 'scale(1.45)', transformOrigin: '50.3% 50%', offset: 0.5 }, { transform: 'scale(4.6)', transformOrigin: '50% 72%' }], { duration: 1950, easing: 'cubic-bezier(.45,0,.75,.6)' });
  const cubierta = anim($('#libro'), [{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: r }).then(() => { delete marea.dataset.cine; });
  const fin = cubierta.then(() => Promise.all(pags.map((p, k) => anim(p, [{ transform: 'rotateY(0deg)', opacity: 1 }, { transform: 'rotateY(-96deg)', opacity: 1, offset: 0.7 }, { transform: 'rotateY(-140deg)', opacity: 0 }],
    { duration: 620, delay: 250 + (pags.length - 1 - k) * 170, easing: 'cubic-bezier(.45,0,.4,1)' }))));
  return { cubierta, fin };
}
function gol() { // Hobbies: líneas de fuerza futuristas cruzan la pantalla, el balón viene hacia la cámara y entra por la escuadra
  proyectar('hobbies');
  anim(cineImg, [{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.1) rotate(-1deg)', offset: 0.35 }, { transform: 'scale(3.4) rotate(2deg)' }], { duration: 900, easing: 'cubic-bezier(.5,0,.9,.5)' });
  [...marea.querySelectorAll('i')].forEach((c, k) => anim(c, [{ transform: 'translate(-90%,45%)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.7 }, { transform: 'translate(90%,-45%)', opacity: 0 }], { duration: 850, delay: 120 + k * 90, easing: 'cubic-bezier(.5,0,.5,1)' }));
  const r = 650, cubierta = anim($('#gol'), [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: r });
  anim($('#balon'), [{ transform: 'translate(-50%,-50%) translate(0,22vh) scale(9) rotate(0deg)' }, { transform: 'translate(-50%,-50%) translate(19vmin,-17vmin) scale(1) rotate(540deg)' }], { duration: 1050, delay: r + 120, easing: 'cubic-bezier(.2,.6,.3,1)' });
  const fin = anim($('#red'), [{ transform: 'scale(1)' }, { transform: 'scale(1.09,1.12) translate(1.2%,-1.6%)', offset: 0.45 }, { transform: 'scale(.99)', offset: 0.8 }, { transform: 'scale(1)' }], { duration: 900, delay: r + 1120 })
    .then(() => anim($('#gol'), [{ opacity: 1 }, { opacity: 0 }], { duration: 480 }));
  return { cubierta: cubierta.then(() => { delete marea.dataset.cine; return espera(900); }), fin };
}
function fundido() { // salida breve para las transiciones largas
  const v = $('#velo'); const cubierta = anim(v, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  return { cubierta, fin: cubierta.then(() => anim(v, [{ opacity: 1 }, { opacity: 0 }], { duration: 420 })) };
}
const TRANSICION = { experiencias: vuelo, proyectos: collage, formacion: acuarela, habilidades: ovacion, filosofia: libro, hobbies: gol, lenguajes: viajeGlobo };
const SALIDA = {};
for (const c of Object.values(CINE)) new Image().src = `assets/cuadros/${c.src}.webp`;
function barrido(tema, saliendo) {
  marea.dataset.tema = saliendo && !SALIDA[tema] ? 'velo' : tema; delete marea.dataset.cine; marea.hidden = false;
  const t = (saliendo ? SALIDA[tema] || fundido : TRANSICION[tema])(tema);
  return { cubierta: t.cubierta, fin: t.fin.then(() => { marea.hidden = true; }) };
}

/* Lenguajes: el mapa plano se curva en un globo y gira de un país a otro, siempre a la misma distancia (sin acercarse a cada país). */
const globo = (() => {
  const escena3 = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const u = { mapa: { value: mapaTex }, uMorph: { value: 0 }, uLon: { value: 0 }, uLat: { value: 0 }, uAlfa: { value: 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true,
    vertexShader: `uniform float uMorph, uLon, uLat; varying vec2 vUv; varying float vLuz;
      void main(){ vUv=uv; float lon=(uv.x-0.5)*6.28318, lat=(uv.y-0.5)*3.14159, l2=lon-uLon;
        vec3 e=vec3(cos(lat)*sin(l2), sin(lat), cos(lat)*cos(l2)); float c=cos(uLat), s=sin(uLat);
        e=vec3(e.x, e.y*c-e.z*s, e.y*s+e.z*c);
        vec3 plano=vec3(lon*0.62, lat*0.62, 0.0);
        vLuz=mix(1.0, 0.42+0.58*clamp(e.z,0.0,1.0), uMorph);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(mix(plano,e,uMorph),1.0); }`,
    fragmentShader: `uniform sampler2D mapa; uniform float uAlfa; varying vec2 vUv; varying float vLuz;
      void main(){ gl_FragColor=vec4(texture2D(mapa,vUv).rgb*vLuz,uAlfa);
        #include <colorspace_fragment>
      }` });
  escena3.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 180, 90), mat));
  const fondo = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x141e48, transparent: true, opacity: 0, depthWrite: false }));
  fondo.position.z = -6; fondo.renderOrder = -1; escena3.add(fondo);
  return { escena: escena3, cam, u, fondo, activo: false, t0: 0, fin: null, saltar: false };
})();
const pista = (t, k) => { // interpolación suave entre claves [tiempo, valor]
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) if (t <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * suave(k[i - 1][0], k[i][0], t);
  return k[k.length - 1][1];
};
const RAD = Math.PI / 180, V = 4 * Math.PI, [MX, GB, IT] = LENGUAS;
const PISTAS = {
  morph: [[0.5, 0], [1.9, 1]],
  lon: [[0.9, 0], [3.2, MX.lon * RAD + V], [4.4, MX.lon * RAD + V], [5.3, GB.lon * RAD + V], [6.3, GB.lon * RAD + V], [7.1, IT.lon * RAD + V]],
  lat: [[1.9, 0], [3.2, MX.lat * RAD], [4.4, MX.lat * RAD], [5.3, GB.lat * RAD], [6.3, GB.lat * RAD], [7.1, IT.lat * RAD]],
};
const ROTULOS = [[3.0, 4.7, MX], [5.1, 6.6, GB], [6.9, 8.4, IT]], GLOBO_DUR = 8.6;
let rotuloActual = null;
function viajeGlobo() {
  globo.activo = true; globo.t0 = performance.now(); globo.saltar = false; sucio = true;
  const cubierta = new Promise((ok) => { globo.fin = ok; });
  return { cubierta, fin: cubierta.then(() => espera(60)) };
}
function actualizarGlobo(ahora) {
  const g = globo, t = g.saltar ? GLOBO_DUR : (ahora - g.t0) / 1000, asp = innerWidth / innerHeight, tan = Math.tan(16 * RAD);
  const zPlano = Math.max(3.9 / (2 * tan * asp), 1.95 / (2 * tan)) * 1.1, zGlobo = Math.max(2.5 / (2 * tan * asp), 2.5 / (2 * tan)) * 1.02;
  const m = pista(t, PISTAS.morph);
  g.u.uMorph.value = m; g.u.uLon.value = pista(t, PISTAS.lon) * m; g.u.uLat.value = pista(t, PISTAS.lat);
  g.u.uAlfa.value = suave(0, 0.5, t); g.fondo.material.opacity = g.u.uAlfa.value;
  g.cam.aspect = asp; g.cam.position.z = zPlano + (zGlobo - zPlano) * m; g.cam.updateProjectionMatrix();
  const r = ROTULOS.find(([a, b]) => t >= a && t <= b), rot = $('#rotulo');
  if ((r ? r[2] : null) !== rotuloActual) { rotuloActual = r ? r[2] : null; if (rotuloActual) rot.innerHTML = `${bandera(rotuloActual.k, 'ujr')}<span><strong>${rotuloActual.lengua}</strong>${rotuloActual.pais}</span>`; rot.classList.toggle('visible', !!rotuloActual); }
  if (t >= GLOBO_DUR && g.fin) { const f = g.fin; g.fin = null; f(); }
}
function apagarGlobo() { globo.activo = false; globo.u.uAlfa.value = 0; rotuloActual = null; $('#rotulo').classList.remove('visible'); sucio = true; }
$('#saltar').onclick = () => { globo.saltar = true; };

async function abrirPagina(o) {
  if (ocupado()) return;
  transito = true; recordar(o); document.body.classList.add('leyendo'); sucio = true;
  hoja.innerHTML = PAGINAS[o.id]; hoja.scrollTop = 0; hoja.hidden = true; marea.hidden = true;
  pagina.showModal(); // desde ya: atrapa el foco y Escape; su fondo es transparente hasta que llega la marea
  paginaTema = o.id;
  if (reducido.matches) { hoja.hidden = false; estado.zoom = 1; }
  else { await espera(o.pausa || 1750); const b = barrido(o.id); await b.cubierta; hoja.hidden = false; if (globo.activo) apagarGlobo(); await b.fin; }
  $('#pagina-cerrar').focus({ preventScroll: true });
  transito = false;
}
async function cerrarPagina() {
  if (transito || !pagina.open) return;
  transito = true;
  if (!reducido.matches) { const b = barrido(paginaTema, true); await b.cubierta; hoja.hidden = true; estado.zoomObjetivo = 0; sucio = true; await b.fin; }
  pagina.close();
}
pagina.addEventListener('cancel', (e) => { e.preventDefault(); if (!visor.hidden) { chiudiVisor(); return; } if (globo.activo) globo.saltar = true; else cerrarPagina(); });
pagina.addEventListener('close', () => {
  chiudiVisor();
  document.body.classList.remove('leyendo'); transito = false; hoja.hidden = true; marea.hidden = true; if (globo.activo) apagarGlobo();
  if (regreso) { estado.p = regreso.p; estado.objetivo = regreso.p; estado.yaw = regreso.yaw; estado.pitch = regreso.pitch; (regreso.boton && !regreso.boton.classList.contains('oculto') ? regreso.boton : lienzo).focus({ preventScroll: true }); }
  estado.zoomObjetivo = 0; if (reducido.matches) { estado.zoom = 0; estado.dis = 0; } sucio = true;
});
$('#pagina-cerrar').onclick = cerrarPagina;

/* Paletas de la interfaz. */
const paletas = document.querySelectorAll('.paletas button');
for (const b of paletas) b.onclick = () => { document.body.dataset.palette = b.textContent; for (const o of paletas) o.setAttribute('aria-pressed', String(o === b)); };

/* ───────── Bucle ───────── */
const proy = new THREE.Vector3(), tmpE = new THREE.Vector3();
function aPantalla(v) { proy.copy(v).project(camara); return { x: (proy.x + 1) / 2 * innerWidth, y: (1 - proy.y) / 2 * innerHeight, delante: proy.z < 1 && proy.z > -1 }; }
function situarInterfaz() {
  const puestos = []; // las etiquetas de las obras más cercanas mandan: una lejana que se solaparía con ellas se oculta
  const minimo = camara.aspect < 1 ? 45 : 85; // ancho aparente mínimo del cuadro, en px, para merecer etiqueta
  if (estado.zoom < 0.02) for (const [o, b] of [...botones].sort((x, y) => camara.position.distanceTo(x[0].centro) - camara.position.distanceTo(y[0].centro))) {
    const s = aPantalla(o.pie), d = camara.position.distanceTo(o.centro);
    const cerca = o !== SOBRE && Math.abs(estado.p - o.pObra) < 0.05;
    let legible = s.x > 64 && s.x < innerWidth - 64; // un cuadro visto de canto o diminuto no lleva etiqueta: así no se amontonan al fondo del pasillo
    if (o.bordes) {
      const a = aPantalla(o.bordes[0]), z = aPantalla(o.bordes[1]), izq = Math.max(Math.min(a.x, z.x), 12), der = Math.min(Math.max(a.x, z.x), innerWidth - 12);
      legible = a.delante && z.delante && der - izq > (cerca ? 0 : 40) && (cerca || (Math.abs(z.x - a.x) > minimo && o.normal.dot(tmpE.subVectors(camara.position, o.centro).normalize()) > 0.3));
      s.x = (izq + der) / 2; // bajo la parte visible del cuadro: en pantallas estrechas el centro suele quedar fuera
    }
    const libre = !puestos.some((q) => Math.abs(q.x - s.x) < (q.w + b.offsetWidth) / 2 + 10 && Math.abs(q.y - s.y) < (q.h + b.offsetHeight) / 2 + 6);
    const visible = estado.entro && legible && s.delante && s.y > 60 && s.y < innerHeight - 70 && d < 17 && libre;
    if (visible) puestos.push({ x: s.x, y: s.y, w: b.offsetWidth, h: b.offsetHeight });
    b.classList.toggle('oculto', !visible);
    b.tabIndex = visible ? 0 : -1;
    if (visible) { const m = b.offsetWidth / 2 + 12, x = Math.min(Math.max(s.x, m), innerWidth - m); b.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${s.y.toFixed(1)}px)`; } // nunca se corta por el borde
    if (b.dataset.cerca !== String(cerca)) { b.dataset.cerca = String(cerca); b.querySelector('.tit').textContent = cerca ? `Enter ${o.capitulo}` : o.capitulo; b.setAttribute('aria-label', cerca ? `Open the story of ${o.capitulo}` : `Walk to ${o.capitulo}`); }
  }
  if (!estado.entro) {
    const s = aPantalla(BOCA), rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    const w = nube.offsetWidth, h = nube.offsetHeight;
    bienvenida.style.setProperty('--bx', s.x.toFixed(1) + 'px'); bienvenida.style.setProperty('--by', s.y.toFixed(1) + 'px');
    const x = limitar(s.x + 2.6 * rem, rem, innerWidth - w - rem), y = limitar(s.y - 5.6 * rem - h, 4.4 * rem, innerHeight - h - rem);
    nube.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`;
  }
}
let antes = performance.now(), msMedio = 16, lentos = 0, cuadros = 0;
function cuadro(ahora) {
  requestAnimationFrame(cuadro);
  const dt = Math.min(0.05, (ahora - antes) / 1000); antes = ahora;
  const sinAnim = reducido.matches, e = estado;
  let avance = 0;
  if (pulsadas.has('arrowup') || pulsadas.has('w') || pulsadas.has('boton1')) avance += 1;
  if (pulsadas.has('arrowdown') || pulsadas.has('s') || pulsadas.has('boton-1')) avance -= 1;
  if (avance && !ocupado()) { e.pendiente = null; e.objetivo = limitar(e.objetivo + avance * dt * 0.09, 0, 1); }
  let girar = 0;
  if (pulsadas.has('arrowleft') || pulsadas.has('a')) girar += 1;
  if (pulsadas.has('arrowright') || pulsadas.has('d')) girar -= 1;
  if (girar && !ocupado()) { e.yaw = limitar(e.yaw + girar * dt * 0.9, -0.95, 0.95); e.ultimoGesto = ahora; }

  const hacia = (v, o, k) => (sinAnim ? o : (Math.abs(o - v) < 4e-4 ? o : v + (o - v) * (1 - Math.exp(-dt * k))));
  const p0 = e.p, z0 = e.zoom, d0 = e.dentro, y0 = e.yaw + e.vaivenX + e.pitch + e.vaivenY;
  e.p = hacia(e.p, e.objetivo, 5.5); if (!sinAnim) e.p = p0 + limitar(e.p - p0, -0.4 * dt, 0.4 * dt); // paso tranquilo también en trayectos largos
  e.zoom = hacia(e.zoom, e.zoomObjetivo, e.foco && e.foco.pagina ? 2.3 : 4.5);
  e.dentro = hacia(e.dentro, e.entro ? 1 : 0, 2.6);
  if (!gesto && !girar && ahora - e.ultimoGesto > 1400) { e.yaw = hacia(e.yaw, 0, 1.1); e.pitch = hacia(e.pitch, 0, 1.1); }
  const vaiven = sinAnim || tactil.matches ? 0 : 1;
  e.vaivenX = hacia(e.vaivenX, -e.cursorX * 0.07 * vaiven, 3); e.vaivenY = hacia(e.vaivenY, -e.cursorY * 0.035 * vaiven, 3);
  if (e.pendiente && Math.abs(e.p - e.pendiente.pObra) < 0.003) { const o = e.pendiente; e.pendiente = null; e.p = e.objetivo = o.pObra; if (o.pagina) abrirPagina(o); else abrir(o); }
  const movio = p0 !== e.p || z0 !== e.zoom || d0 !== e.dentro || y0 !== e.yaw + e.vaivenX + e.pitch + e.vaivenY;
  const enPagina = e.foco && e.foco.pagina, disMeta = enPagina && e.zoomObjetivo === 1 && e.zoom > 0.55 ? 1 : 0, dis0 = e.dis;
  e.dis = sinAnim ? disMeta : limitar(e.dis + Math.sign(disMeta - e.dis) * dt / 1.25, 0, 1);
  for (const o of VIVOS) MAT_VIVO[o.tipo].uniforms.uDis.value = e.foco === o ? e.dis * e.dis * (3 - 2 * e.dis) : 0;
  if (figuras.length) { const op = enPagina ? 1 - suave(0.05, 0.5, e.zoom) : 1; figuras[0].material.opacity = op; figuras[0].material.alphaTest = 0.03 * op; if (sombraAnfitrion) sombraAnfitrion.material.opacity = op; }
  let vivo = false; // el cuadro animado obliga a redibujar solo mientras está en pantalla
  if (!sinAnim && !(pagina.open && !hoja.hidden && !transito)) for (const o of VIVOS) { proy.copy(o.centro).project(camara); if (proy.z < 1 && Math.abs(proy.x) < 1.5 && Math.abs(proy.y) < 1.6) { vivo = true; MAT_VIVO[o.tipo].uniforms.uT.value = (ahora / 1000) % 600; } }
  if (globo.activo) actualizarGlobo(ahora);
  if (!movio && !sucio && !vivo && dis0 === e.dis && !globo.activo) return;
  sucio = false;

  colocarCamara();
  for (const f of figuras) f.rotation.y = Math.atan2(camara.position.x - f.position.x, camara.position.z - f.position.z);
  if (!(globo.activo && globo.u.uAlfa.value >= 1)) render.render(escena, camara);
  if (globo.activo) { render.autoClear = false; render.clearDepth(); render.render(globo.escena, globo.cam); render.autoClear = true; }
  situarInterfaz();
  if (document.activeElement !== deslizador) deslizador.value = Math.round(e.objetivo * 1000);
  deslizador.style.setProperty('--p', (e.objetivo * 100).toFixed(1) + '%');
  deslizador.setAttribute('aria-valuetext', e.p < 0.03 ? 'Entrance' : e.p > 0.97 ? 'End of the corridor' : `${Math.round(e.p * 100)}% of the corridor`);
  if (e.entro) decir(textoGuia(e.p));

  // Si el equipo no llega a un ritmo fluido en movimiento, baja la resolución interna poco a poco.
  if (movio && dt < 0.05) { msMedio += (dt * 1000 - msMedio) * 0.1; cuadros++; if (msMedio > 30 && cuadros > 30) { if (++lentos > 20 && calidad > 0.55) { calidad *= 0.85; lentos = 0; cuadros = 0; msMedio = 16; ajustar(); } } else lentos = 0; }
}

ajustar();
requestAnimationFrame(cuadro);

// Lectura para pruebas: posición exacta de la cámara y resolución real de render.
window.galeria = {
  estado: () => {
    const gl = render.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    return { p: estado.p, objetivo: estado.objetivo, zoom: estado.zoom, entro: estado.entro, portada: !!portada, historia: panel.open, pagina: pagina.open && !hoja.hidden, transito, disuelto: +estado.dis.toFixed(3), globo: globo.activo,
      camara: camara.position.toArray().map((n) => +n.toFixed(5)), giro: [camara.rotation.x, camara.rotation.y, camara.rotation.z].map((n) => +n.toFixed(5)),
      buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight], pixelRatio: render.getPixelRatio(), calidad, ms: +msMedio.toFixed(1),
      gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'desconocida', dibujos: render.info.render.calls, triangulos: render.info.render.triangles };
  },
  medir: (n = 60) => new Promise((ok) => { // tiempo medio por cuadro forzando render completo
    const t = []; let a = performance.now(), i = 0, p = 0;
    const paso = () => { p = (i / n); estado.p = estado.objetivo = 0.5 - 0.5 * Math.cos(p * Math.PI * 2); colocarCamara(); render.render(escena, camara); render.getContext().finish(); const b = performance.now(); t.push(b - a); a = b; if (++i < n) requestAnimationFrame(paso); else { estado.p = estado.objetivo = 0; sucio = true; t.sort((x, y) => x - y); ok({ mediana: +t[n >> 1].toFixed(1), p90: +t[Math.floor(n * 0.9)].toFixed(1) }); } };
    requestAnimationFrame(paso);
  }),
};
