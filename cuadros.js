// Cuadros vivos: cada obra es un shader, nítido a cualquier resolución.
// uT = tiempo; uDis (0→1) = la obra «se deshace» antes de abrir su página.
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
const PRE = `uniform float uT; uniform float uDis; uniform float uAsp; uniform sampler2D grano; varying vec2 vUv;
  vec3 S(float r,float g,float b){ return pow(vec3(r,g,b)/255.0, vec3(2.2)); }
  float seg(vec2 p, vec2 a, vec2 b){ vec2 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0); return length(pa-ba*h); }
  float caja(vec2 p, vec2 c, vec2 h){ vec2 d=abs(p-c)-h; return max(d.x,d.y); }
  float azar(float n){ return fract(sin(n*12.9898)*43758.5453); }`;

function vivo(THREE, grano, asp, cuerpo, extra = '') {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uDis: { value: 0 }, uAsp: { value: asp }, grano: { value: grano } },
    vertexShader: VS,
    fragmentShader: `${PRE}
    ${extra}
    void main(){
      float t=uT, d=uDis, inunda=1.0-smoothstep(0.5,0.9,uDis), m=0.06*inunda;
      float ix=(vUv.x-m)/(1.0-2.0*m), iy=(vUv.y-0.095*uAsp*inunda)/(1.0-0.155*uAsp*inunda);
      float A=0.88*uAsp/(1.0-0.155*uAsp);
      float aa=fwidth(iy)*1.2+0.0004;
      vec3 crema=S(235.0,226.0,211.0), hondo=S(24.0,50.0,112.0), coral=S(233.0,112.0,58.0), ocre=S(206.0,148.0,48.0);
      vec3 col;
      if(ix<0.0||ix>1.0||iy<0.0||iy>1.0){ col=crema; }
      else { vec2 q=vec2(ix*A,iy);
        ${cuerpo}
      }
      float g=texture2D(grano,vec2(vUv.x,vUv.y/uAsp)*2.6).r; col*=1.0+(g-0.5)*0.11;
      gl_FragColor=vec4(col,1.0);
      #include <colorspace_fragment>
    }`,
  });
}

/* Experiencias: un caza bimotor de doble deriva maniobra en el cielo. */
const JET_EXTRA = 'vec2 ruta(float u,float A){ return vec2(A*(0.5+0.30*sin(u*0.9)), 0.60+0.20*sin(u*1.8+0.6)); }';
const JET = `
  col=mix(S(250.0,214.0,170.0),S(60.0,120.0,198.0),smoothstep(0.0,0.85,iy));
  col=mix(col,S(26.0,58.0,134.0),smoothstep(0.55,1.0,iy)*0.7);
  col=mix(col,S(246.0,150.0,92.0),smoothstep(aa,-aa,length(q-vec2(0.24*A,0.17))-0.07));
  for(int k=0;k<3;k++){ float fk=float(k), cy=0.10+fk*0.15;
    float lomo=0.03*sin(ix*9.0+t*0.10*(fk+1.0)+fk*2.0)+0.018*sin(ix*23.0-t*0.07+fk);
    col=mix(col,S(251.0,242.0,228.0),0.78*smoothstep(aa,-aa,abs(iy-cy-lomo)-0.034*(0.6+0.4*sin(ix*5.0+fk*3.0)))); }
  float sale=smoothstep(0.0,0.5,d);
  vec2 pos=mix(ruta(t,A),vec2(0.5*A,0.52),sale);
  vec2 dir=normalize(mix(normalize(ruta(t+0.02,A)-ruta(t-0.02,A)),vec2(0.25,1.0),sale));
  float esc=0.14*(1.0+d*d*9.0), alabeo=sin(t*0.9+1.0)*1.05+d*6.2832, env=abs(cos(alabeo))*0.85+0.15;
  for(int k=1;k<26;k++){ float fk=float(k); vec2 pk=ruta(t-fk*0.05,A)-dir*0.0;
    col=mix(col,S(252.0,246.0,236.0),(1.0-sale)*0.62*(1.0-fk/26.0)*smoothstep(aa,-aa,length(q-pk)-(0.005+fk*0.0007))); }
  vec2 rel=q-pos; vec2 l=vec2(dot(rel,dir),dot(rel,vec2(-dir.y,dir.x)))/esc; float e=aa/esc, ay=abs(l.y);
  float f=seg(l,vec2(-0.50,0.0),vec2(0.46,0.0))-mix(0.078,0.026,smoothstep(0.0,0.5,l.x));
  f=min(f,max(ay-0.50*env*clamp((0.22-l.x)/0.50,0.0,1.0),max(-0.28-l.x,l.x-0.22)));
  f=min(f,max(ay-0.27*env*clamp((-0.33-l.x)/0.10,0.0,1.0),max(-0.57-l.x,l.x+0.33)));
  f=min(f,seg(vec2(l.x,ay),vec2(-0.52,0.10*env+0.02),vec2(-0.32,0.085*env+0.02))-0.022);
  col+=coral*exp(-dot(l-vec2(-0.60,0.0),l-vec2(-0.60,0.0))/0.012)*(0.55+0.3*sin(t*40.0)+d);
  col=mix(col,S(44.0,56.0,92.0),smoothstep(e,-e,f));
  col=mix(col,S(92.0,110.0,150.0),smoothstep(e,-e,seg(l,vec2(-0.40,0.0),vec2(0.30,0.0))-0.022));
  col=mix(col,S(250.0,214.0,150.0),smoothstep(e,-e,seg(l,vec2(0.14,0.0),vec2(0.27,0.0))-0.03));
  col=mix(col,hondo,smoothstep(0.8,1.0,d));`;

/* Habilidades: presentación de un producto ante un auditorio enorme; el público se levanta a aplaudir. */
const AUDITORIO = `
  col=mix(S(12.0,16.0,40.0),S(30.0,40.0,94.0),iy);
  vec2 pc=vec2(0.5*A,0.71); float pan=caja(q,pc,vec2(0.37*A,0.17));
  col+=S(70.0,110.0,220.0)*exp(-max(pan,0.0)*13.0)*0.4;
  vec3 luz=mix(S(36.0,74.0,170.0),S(86.0,140.0,235.0),0.5+0.5*sin(t*0.8)+0.0);
  vec2 rp=q-pc; float ang=atan(rp.y,rp.x);
  luz=mix(luz,S(120.0,170.0,245.0),0.25*step(0.5,fract(ang/6.2832*18.0+t*0.03)));
  col=mix(col,luz,smoothstep(aa,-aa,pan));
  float prod=length(max(abs(rp)-vec2(0.045,0.045),0.0))-0.018;
  col=mix(col,crema,smoothstep(aa,-aa,prod)*step(pan,0.0));
  col=mix(col,coral,smoothstep(aa,-aa,length(rp)-0.02*(0.8+0.2*sin(t*3.0))));
  col=mix(col,crema,0.8*smoothstep(aa,-aa,abs(length(rp)-0.105-0.01*sin(t*1.5))-0.0022)*step(pan,0.0));
  float esc_=0.45; col=mix(col,S(52.0,62.0,116.0),smoothstep(aa,-aa,iy-esc_)*smoothstep(-aa,aa,iy-esc_+0.05));
  vec2 base=vec2((0.30+0.012*sin(t*0.5))*A,esc_);
  float cono=abs(q.x-base.x-(q.y-esc_)*0.10)-(0.022+(q.y-esc_)*0.12);
  col+=crema*0.09*smoothstep(aa,-aa,cono)*step(esc_,iy);
  vec2 n=(q-base)/0.16; float e2=aa/0.16, br=0.35*sin(t*1.7);
  float h=min(seg(n,vec2(-0.07,0.02),vec2(-0.04,0.45)),seg(n,vec2(0.09,0.02),vec2(0.04,0.45)))-0.045;
  h=min(h,seg(n,vec2(0.0,0.47),vec2(0.02,0.74))-0.085);
  h=min(h,length(n-vec2(0.03,0.915))-0.085);
  h=min(h,seg(n,vec2(0.06,0.72),vec2(0.34,0.86+0.10*br))-0.032);
  h=min(h,seg(n,vec2(0.34,0.86+0.10*br),vec2(0.52,1.06+0.14*br))-0.028);
  h=min(h,seg(n,vec2(-0.03,0.70),vec2(-0.16,0.52))-0.03);
  col=mix(col,crema,smoothstep(e2,-e2,h));
  float ovacion=smoothstep(0.0,0.35,d);
  for(int k=0;k<6;k++){ float fk=float(k), r=0.015+fk*0.0085, paso=r*2.7;
    float cel=floor(q.x/paso+0.5*mod(fk,2.0)), cx=(cel+0.5-0.5*mod(fk,2.0))*paso, az=azar(cel+fk*17.0);
    float cy=0.36-fk*0.068+d*(0.22+fk*0.155)+ovacion*r*0.9*abs(sin(t*9.0+az*6.28))+r*0.25*az;
    vec3 tono=mix(S(44.0,54.0,108.0),S(12.0,16.0,40.0),fk/5.0);
    float cuerpo=min(length(q-vec2(cx,cy))-r, seg(q,vec2(cx-r*0.9,cy-r*2.0),vec2(cx+r*0.9,cy-r*2.0))-r*0.95);
    cuerpo=min(cuerpo,q.y-(cy-r*2.0));
    col=mix(col,tono,smoothstep(aa,-aa,cuerpo));
    float ab=r*(0.22+0.6*abs(sin(t*11.0+az*6.28)));
    float manos=min(length(q-vec2(cx-ab,cy+r*1.75))-r*0.4,length(q-vec2(cx+ab,cy+r*1.75))-r*0.4);
    col=mix(col,mix(tono,crema,0.75),ovacion*smoothstep(aa,-aa,manos)); }
  col=mix(col,S(12.0,16.0,40.0),smoothstep(0.85,1.0,d));`;

/* Filosofía: un filósofo escribe su libro a la luz de una vela; al entrar, la cámara se mete en la página. */
const FILOSOFO = `
  vec2 lc=vec2(0.60*A,0.372); float zf=1.0+d*d*d*11.0; q=lc+(q-lc)/zf; aa/=zf;
  col=mix(S(26.0,60.0,54.0),S(40.0,86.0,76.0),q.y);
  vec2 vc=vec2(0.76*A,0.76); float ven=caja(q,vc,vec2(0.115,0.15));
  col=mix(col,S(20.0,40.0,96.0),smoothstep(aa,-aa,ven));
  col=mix(col,S(246.0,238.0,214.0),smoothstep(aa,-aa,length(q-vc-vec2(0.03,0.05))-0.04)*step(ven,0.0));
  col=mix(col,crema,smoothstep(aa,-aa,abs(ven)-0.006));
  col=mix(col,crema,smoothstep(aa,-aa,min(abs(q.x-vc.x),abs(q.y-vc.y))-0.004)*step(ven,0.0));
  float llama=0.5+0.5*sin(t*13.0)*sin(t*7.3);
  vec2 ve=vec2(0.90*A,0.34);
  col+=S(255.0,190.0,110.0)*exp(-dot(q-ve-vec2(0.0,0.12),q-ve-vec2(0.0,0.12))/0.05)*(0.20+0.05*llama);
  col=mix(col,S(118.0,74.0,46.0),smoothstep(aa,-aa,q.y-0.30));
  col=mix(col,S(160.0,104.0,62.0),smoothstep(aa,-aa,caja(q,vec2(0.56*A,0.32),vec2(0.46*A,0.022))));
  // filósofo sentado
  col=mix(col,S(196.0,125.0,78.0),smoothstep(aa,-aa,seg(q,vec2(0.27*A,0.53),vec2(0.24*A,0.30))-0.095));
  float mano=0.5*A+0.018*sin(t*3.1)+0.007*sin(t*11.0), my=0.395+0.004*sin(t*9.0);
  col=mix(col,S(176.0,108.0,66.0),smoothstep(aa,-aa,min(seg(q,vec2(0.31*A,0.52),vec2(0.42*A,0.43)),seg(q,vec2(0.42*A,0.43),vec2(mano,my)))-0.03));
  vec2 cab=vec2(0.31*A,0.635);
  col=mix(col,S(226.0,190.0,156.0),smoothstep(aa,-aa,length(q-cab)-0.058));
  col=mix(col,S(244.0,240.0,230.0),smoothstep(aa,-aa,seg(q,cab+vec2(0.022,-0.045),cab+vec2(0.04,-0.125))-0.034));
  col=mix(col,S(244.0,240.0,230.0),smoothstep(aa,-aa,length(q-cab-vec2(-0.02,0.022))-0.052)*step(cab.y+0.012,q.y+ (q.x-cab.x)*0.5));
  // libro abierto, pluma y vela
  float lib=caja(q,lc,vec2(0.135,0.03));
  col=mix(col,S(244.0,236.0,220.0),smoothstep(aa,-aa,lib));
  float ren=step(0.5,fract((q.y-lc.y)/0.0075))*step(abs(abs(q.x-lc.x)-0.066),0.052)*step(abs(q.y-lc.y),0.022);
  float escrito=step(q.x-lc.x, -0.012+0.0)+step(q.y,lc.y+0.022-mod(t*0.004,0.044))*0.0;
  col=mix(col,S(96.0,84.0,72.0),0.55*ren*step(lib,0.0)*max(escrito,step(q.x,mano)));
  col=mix(col,S(150.0,128.0,104.0),smoothstep(aa,-aa,abs(q.x-lc.x)-0.0025)*step(lib,0.0));
  vec2 pm=vec2(mano,my);
  col=mix(col,crema,smoothstep(aa,-aa,seg(q,pm,pm+vec2(0.035,0.085))-0.004));
  col=mix(col,S(244.0,240.0,230.0),smoothstep(aa,-aa,seg(q,pm+vec2(0.02,0.05),pm+vec2(0.04,0.10))-0.013));
  col=mix(col,S(226.0,190.0,156.0),smoothstep(aa,-aa,length(q-pm)-0.02));
  col=mix(col,crema,smoothstep(aa,-aa,caja(q,ve+vec2(0.0,0.035),vec2(0.012,0.035))));
  vec2 fl=q-ve-vec2(0.003*sin(t*6.0),0.095);
  col=mix(col,S(255.0,196.0,96.0),smoothstep(aa,-aa,length(fl*vec2(1.0,0.55))-0.014*(0.85+0.15*llama)));
  col=mix(col,S(244.0,236.0,220.0),smoothstep(0.86,1.0,d));`;

/* Hobbies: una figura que practica todos los deportes a la vez; el balón sale hacia el espectador. */
const DEPORTES_EXTRA = `float miembro(vec2 q, vec2 o, float an, float lar, float gr){ return seg(q,o,o+vec2(cos(an),sin(an))*lar)-gr; }
  vec2 punta(vec2 o, float an, float lar){ return o+vec2(cos(an),sin(an))*lar; }`;
const DEPORTES = `
  col=S(240.0,231.0,215.0);
  vec2 c=vec2(0.5*A,0.53); float R=0.31;
  col=mix(col,S(31.0,72.0,140.0),0.7*smoothstep(aa,-aa,abs(length(q-c)-R)-0.0022));
  col=mix(col,ocre,0.7*smoothstep(aa,-aa,abs(caja(q,c-vec2(0.0,0.03),vec2(0.25,0.25)))-0.0018));
  vec3 azul=S(31.0,72.0,140.0), eco=S(132.0,164.0,208.0);
  vec2 hom=c+vec2(0.0,0.125), cad=c+vec2(0.0,-0.045); float v=0.06*sin(t*1.3);
  float a1=0.30+v, a2=1.05-v, a3=3.1416-0.30+v, a4=3.1416-1.05-v, p1=-0.62+0.25*sin(t*2.0), p2=-1.36, p3=-1.78, p4=-2.45-v;
  float ecoF=min(min(miembro(q,hom,a2,0.20,0.022),miembro(q,hom,a4,0.20,0.022)),min(miembro(q,cad,p1,0.24,0.026),miembro(q,cad,p4,0.24,0.026)));
  col=mix(col,eco,smoothstep(aa,-aa,ecoF));
  float cu=min(min(miembro(q,hom,a1,0.20,0.022),miembro(q,hom,a3,0.20,0.022)),min(miembro(q,cad,p2,0.25,0.026),miembro(q,cad,p3,0.25,0.026)));
  cu=min(cu,seg(q,hom+vec2(0.0,0.02),cad)-0.046); cu=min(cu,length(q-c-vec2(0.0,0.215))-0.042);
  col=mix(col,azul,smoothstep(aa,-aa,cu));
  // raqueta, vela, pesa, aro, rueda
  vec2 h1=punta(hom,a1,0.20), rq=h1+vec2(0.055,0.03);
  col=mix(col,coral,smoothstep(aa,-aa,seg(q,h1,rq)-0.006));
  col=mix(col,coral,smoothstep(aa,-aa,abs(length((q-rq-vec2(0.03,0.016))*vec2(1.0,0.8))-0.034)-0.005));
  vec2 h2=punta(hom,a2,0.20), sv=q-h2-vec2(-0.005,0.01);
  col=mix(col,hondo,smoothstep(aa,-aa,max(max(-sv.x,-sv.y),sv.x-0.075*(1.0-sv.y/0.13))));
  col=mix(col,S(60.0,60.0,70.0),smoothstep(aa,-aa,seg(q,h2+vec2(-0.008,0.0),h2+vec2(-0.008,0.145))-0.003));
  vec2 h3=punta(hom,a3,0.20);
  float pesa=min(seg(q,h3+vec2(-0.045,0.0),h3+vec2(0.045,0.0))-0.006,min(length(q-h3-vec2(-0.05,0.0))-0.022,length(q-h3-vec2(0.05,0.0))-0.022));
  col=mix(col,S(61.0,101.0,73.0),smoothstep(aa,-aa,pesa));
  vec2 h4=punta(hom,a4,0.20)+vec2(-0.015,0.03+0.012*abs(sin(t*3.0)));
  col=mix(col,ocre,smoothstep(aa,-aa,length(q-h4)-0.03));
  col=mix(col,S(120.0,80.0,30.0),smoothstep(aa,-aa,min(abs(q.x-h4.x),abs(q.y-h4.y))-0.002)*step(length(q-h4),0.03));
  vec2 f4=punta(cad,p4,0.24)+vec2(-0.02,-0.03); float rueda=length(q-f4);
  col=mix(col,coral,smoothstep(aa,-aa,abs(rueda-0.045)-0.005));
  col=mix(col,coral,0.8*smoothstep(aa,-aa,abs(fract(atan(q.y-f4.y,q.x-f4.x)/6.2832*8.0+t*0.2)-0.5)*rueda*0.78-0.0016)*step(rueda,0.045));
  // balón: bota, y con uDis viene hacia quien mira
  vec2 f1=punta(cad,p1,0.24)+vec2(0.04,0.0+0.02*abs(sin(t*2.0)));
  vec2 bc=mix(f1,vec2(0.5*A,0.5),smoothstep(0.0,0.7,d)); float br=0.03*(1.0+d*d*34.0);
  vec2 bl=(q-bc)/br; float giro=t*1.2+d*5.0; bl=vec2(cos(giro)*bl.x-sin(giro)*bl.y,sin(giro)*bl.x+cos(giro)*bl.y);
  float eb=aa/br, enb=smoothstep(eb,-eb,length(bl)-1.0);
  col=mix(col,S(246.0,240.0,228.0),enb);
  float an5=atan(bl.y,bl.x), sec=cos(floor(0.5+an5/1.2566)*1.2566-an5)*length(bl);
  col=mix(col,S(28.0,34.0,60.0),enb*smoothstep(eb,-eb,sec-0.33));
  col=mix(col,S(28.0,34.0,60.0),enb*smoothstep(eb,-eb,abs(sec-0.66)-0.035)*step(0.25,abs(fract(an5/1.2566)-0.5)));
  col=mix(col,S(28.0,34.0,60.0),smoothstep(eb,-eb,abs(length(bl)-1.0)-0.04));
  col=mix(col,S(246.0,240.0,228.0),smoothstep(0.86,1.0,d));`;

export function crearCuadros(THREE, grano) {
  return {
    jet: vivo(THREE, grano, 1.45 / 3.0, JET, JET_EXTRA),
    auditorio: vivo(THREE, grano, 1.5 / 2.1, AUDITORIO),
    filosofo: vivo(THREE, grano, 1.5 / 2.1, FILOSOFO),
    deportes: vivo(THREE, grano, 1.6 / 2.3, DEPORTES, DEPORTES_EXTRA),
  };
}

/* Atlas para Lenguajes: mapa equirectangular dibujado desde datos vectoriales (Natural Earth). */
export function pintarAtlas(x, w, h, datos) {
  x.fillStyle = '#d6e1dc'; x.fillRect(0, 0, w, h);
  const X = (lon) => (lon + 180) / 360 * w, Y = (lat) => (90 - lat) / 180 * h;
  x.strokeStyle = 'rgba(110,130,128,0.35)'; x.lineWidth = Math.max(1, w / 2400);
  for (let lon = -180; lon <= 180; lon += 30) { x.beginPath(); x.moveTo(X(lon), 0); x.lineTo(X(lon), h); x.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) { x.beginPath(); x.moveTo(0, Y(lat)); x.lineTo(w, Y(lat)); x.stroke(); }
  if (!datos) return;
  const trazar = (anillos) => { x.beginPath(); for (const a of anillos) { a.forEach(([lon, lat], i) => (i && Math.abs(lon - a[i - 1][0]) < 180 ? x.lineTo(X(lon), Y(lat)) : x.moveTo(X(lon), Y(lat)))); } };
  trazar(datos.tierra); x.fillStyle = '#dcc99b'; x.fill(); x.strokeStyle = '#8c7a52'; x.lineWidth = Math.max(1, w / 1800); x.stroke();
  for (const [k, color] of [['mx', '#3d6549'], ['gb', '#173597'], ['it', '#e9703a']]) { trazar(datos.paises[k]); x.fillStyle = color; x.fill(); x.strokeStyle = '#5a4a30'; x.stroke(); }
}
