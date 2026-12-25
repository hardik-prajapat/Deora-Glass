import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// Small offline renderer for the original studio illustrations in this catalog.
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'assets');
const scratch = join(dirname(fileURLToPath(import.meta.url)), 'generated');
const encoder = await import('sharp').then(module => module.default).catch(() => null);
mkdirSync(out, { recursive: true });
const add = (a,b) => [a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul = (a,s) => [a[0]*s,a[1]*s,a[2]*s];
const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm = a => mul(a,1/Math.sqrt(dot(a,a)));
const clamp = (v,a=0,b=1) => Math.max(a,Math.min(b,v));
const mix = (a,b,t) => add(mul(a,1-t),mul(b,t));
const reflect = (d,n) => sub(d,mul(n,2*dot(d,n)));
function refract(d,n,eta) {
  const c = -dot(n,d), k = 1-eta*eta*(1-c*c);
  return k < 0 ? null : add(mul(d,eta),mul(n,eta*c-Math.sqrt(k)));
}
function box(pos,size,angle,material,color) {
  return { pos, half:mul(size,.5), c:Math.cos(angle), s:Math.sin(angle), material, color };
}
function local(v,b) { return [b.c*v[0]-b.s*v[2],v[1],b.s*v[0]+b.c*v[2]]; }
function world(v,b) { return [b.c*v[0]+b.s*v[2],v[1],-b.s*v[0]+b.c*v[2]]; }
function intersect(o,d,b) {
  const p=local(sub(o,b.pos),b), v=local(d,b);
  let near=-1e9, far=1e9, ni=0, fi=0, ns=0, fs=0;
  for(let i=0;i<3;i++) {
    if(Math.abs(v[i])<1e-9) { if(Math.abs(p[i])>b.half[i]) return null; continue; }
    let t1=(-b.half[i]-p[i])/v[i], t2=(b.half[i]-p[i])/v[i];
    let s1=-1,s2=1;
    if(t1>t2) { [t1,t2]=[t2,t1]; [s1,s2]=[s2,s1]; }
    if(t1>near) { near=t1; ni=i; ns=s1; }
    if(t2<far) { far=t2; fi=i; fs=s2; }
    if(near>far || far<.0001) return null;
  }
  const inside=near<.0001, t=inside?far:near, axis=inside?fi:ni, sign=inside?fs:ns;
  if(t<.0001) return null;
  const n=[0,0,0]; n[axis]=sign;
  const hp=add(p,mul(v,t));
  let edge=1e3;
  for(let i=0;i<3;i++) if(i!==axis) edge=Math.min(edge,b.half[i]-Math.abs(hp[i]));
  return { t, n:world(n,b), axis, edge, hp, inside, b };
}
function studio(d, dark) {
  const u=Math.atan2(d[0],d[2]), v=Math.asin(clamp(d[1],-1,1));
  let c=dark?[.025,.085,.095]:[.31,.32,.30];
  const glow=(x,y,w,h,power,col)=>{
    const a=clamp(1-Math.abs(u-x)/w), b=clamp(1-Math.abs(v-y)/h);
    c=add(c,mul(col,power*Math.min(1,a*12)*Math.min(1,b*12)));
  };
  glow(-.86,.34,.25,.78,2.3,dark?[.52,.94,1]:[1,.95,.84]);
  glow(.66,.45,.10,.75,2.6,[.85,.96,1]);
  glow(2.2,.22,.47,.54,1.5,[1,.91,.76]);
  glow(-2.4,.6,.7,.11,1.8,[.7,.92,1]);
  glow(.03,.9,.75,.16,2,[1,1,1]);
  return c;
}
function hash(x,z) { return ((Math.sin(x*127.1+z*311.7)*43758.5453)%1+1)%1; }
async function renderScene(scene, width, height, filename) {
  const {boxes,dark,cam,target,fov}=scene;
  const forward=norm(sub(target,cam)), right=norm(cross(forward,[0,1,0])), up=cross(right,forward);
  const scale=Math.tan(fov*Math.PI/360), light=norm([-3,7,4]);
  function shadeRoom(o,d,depth) {
    let t=1e6, plane='sky';
    if(d[1]<-.00001) { const q=-o[1]/d[1]; if(q>.0001 && q<t) { t=q; plane='floor'; } }
    if(d[2]<-.00001) { const q=(-8-o[2])/d[2]; if(q>.0001 && q<t) { t=q; plane='wall'; } }
    if(plane==='sky') return studio(d,dark);
    const p=add(o,mul(d,t));
    if(plane==='wall') {
      const spot=Math.exp(-((p[0]-1.2)**2/33+(p[1]-3.8)**2/25));
      const band=Math.exp(-((p[0]+p[1]*1.65-5.1)**2)/.8)*.12;
      const broad=Math.exp(-((p[0]+p[1]*1.65-5.1)**2)/14)*.12;
      return dark ? add([.007,.027,.033],mul([.10,.32,.35],spot*.72+band+broad))
        : add(scene.room?.wall || [.47,.45,.40],mul([.23,.22,.18],spot*.45+band*.4));
    }
    const spot=Math.exp(-((p[0]+.8)**2/25+(p[2]-.4)**2/28));
    let c=dark?add([.014,.041,.047],mul([.055,.15,.16],spot)):add(scene.room?.floor || [.46,.435,.39],mul([.24,.23,.20],spot));
    let shadow=0;
    for(const b of boxes) {
      const dx=p[0]-b.pos[0], dz=p[2]-b.pos[2];
      const lx=b.c*dx-b.s*dz, lz=b.s*dx+b.c*dz;
      const ax=Math.max(0,Math.abs(lx)-b.half[0]), az=Math.max(0,Math.abs(lz)-b.half[2]);
      const distance=Math.sqrt(ax*ax+az*az);
      shadow=Math.max(shadow,Math.exp(-distance*4.5)*(b.material==='stone'?.55:.19));
    }
    let cast=0;
    if(depth===0) {
      for(const offset of [-.14,0,.14]) {
        const ray=norm([-3+offset*5,7,4+offset*4]);
        let shade=0;
        for(const b of boxes) if(intersect(add(p,[0,.002,0]),ray,b)) shade=Math.max(shade,b.material==='stone'?.52:b.material==='frame'?.4:.12);
        cast+=shade/3;
      }
    }
    c=mul(c,1-Math.max(shadow,cast));
    c=mul(c,.987+hash(p[0]*39,p[2]*39)*.026);
    if(depth<2) {
      const rd=reflect(d,[0,1,0]);
      const reflected=trace(add(p,[0,.002,0]),rd,depth+1);
      const fres=.04+.10*Math.pow(1-clamp(-d[1]),3);
      c=mix(c,reflected,fres);
    }
    return c;
  }
  function trace(o,d,depth) {
    let hit=null;
    for(const b of boxes) { const h=intersect(o,d,b); if(h && (!hit||h.t<hit.t)) hit=h; }
    // The floor and back wall can occlude objects from secondary rays.
    if(d[1]<-.00001 && -o[1]/d[1]>.0001 && (!hit||-o[1]/d[1]<hit.t)) return shadeRoom(o,d,depth);
    if(d[2]<-.00001 && (-8-o[2])/d[2]>.0001 && (!hit||(-8-o[2])/d[2]<hit.t)) return shadeRoom(o,d,depth);
    if(!hit) return shadeRoom(o,d,depth);
    const {b,t,axis,hp,edge,inside}=hit, p=add(o,mul(d,t));
    let n=hit.n;
    if(b.material==='stone' || b.material==='frame') {
      const l=.28+.72*clamp(dot(n,light));
      let c=mul(b.color,l);
      c=mul(c,.97+.06*hash(p[0]*45+p[1]*9,p[2]*45));
      const rim=Math.exp(-Math.max(0,edge)*85)*.11;
      return add(c,mul([.7,.85,.86],rim));
    }
    if(b.material==='mirror' && !inside) {
      const r=reflect(d,n);
      let c=depth<5?trace(add(p,mul(n,.002)),r,depth+1):studio(r,dark);
      if(axis===2) {
        const u=hp[0]/b.half[0], v=hp[1]/b.half[1];
        const window=clamp((u+v*.38+.75)*12)*clamp((.20-u-v*.38)*12);
        const line=Math.exp(-Math.pow((u+v*.38-.28)/.025,2));
        const base=b.color===bronze?[.27,.16,.095]:[.22,.29,.29];
        c=mix(c,add(base,mul([.75,.78,.75],window*.7+line*.35)),.72);
      }
      return add(mul(c,.94),mul([.1,.13,.13],.10));
    }
    const front=dot(d,n)<0;
    if(!front) n=mul(n,-1);
    if(b.material==='fluted' && axis===2) {
      const slope=Math.cos(hp[0]*74)*.34;
      n=norm(add(n,world([slope,0,0],b)));
    }
    const cos=clamp(-dot(d,n)), f0=.042;
    const fres=f0+(1-f0)*Math.pow(1-cos,5);
    const rd=reflect(d,n);
    const reflection=depth<5?trace(add(p,mul(n,.002)),rd,depth+1):studio(rd,dark);
    if(b.material==='frost') {
      const l=.52+.38*clamp(dot(n,light));
      const v=hp[1]/b.half[1], u=hp[0]/b.half[0];
      const sheen=Math.exp(-Math.pow((u+v*.45+.2)/.55,2));
      return mix(add(mul(b.color,l),mul([.20,.24,.22],sheen)),reflection,.15);
    }
    const td=refract(d,n,front?1/1.51:1.51);
    if(!td || depth>=8) return reflection;
    const transmitted=trace(add(p,mul(td,.0025)),td,depth+1);
    const distance=inside?t:Math.max(.04,b.half[2]*2);
    const tint=b.color.map(v=>Math.exp(-v*distance));
    const through=[transmitted[0]*tint[0],transmitted[1]*tint[1],transmitted[2]*tint[2]];
    let c=mix(through,reflection,fres);
    if(axis===2 && front && !dark) {
      c=c.map((v,i)=>v*Math.exp(-b.color[i]*1.9));
      const u=hp[0]/b.half[0], v=hp[1]/b.half[1];
      const stripe=Math.exp(-Math.pow((u+v*.30+.35)/.24,2));
      const wide=clamp((u+v*.30+.76)*12)*clamp((.32-u-v*.30)*12);
      const thin=Math.exp(-Math.pow((u+v*.30-.36)/.018,2));
      c=mix(c,[.20,.39,.36],.16);
      c=add(c,mul([.74,.87,.82],stripe*.11+wide*.07+thin*.12));
      if(b.material==='fluted') {
        const rib=.5+.5*Math.cos(hp[0]*95);
        c=mul(c,.68+.42*rib);
        c=add(c,mul([.20,.27,.25],Math.pow(rib,8)*.25));
      }
    }
    const rim=Math.exp(-Math.max(0,edge)*110);
    if(axis!==2) c=mix(c, dark?[.12,.64,.59]:[.12,.36,.31],.20);
    c=add(c,mul(dark?[.27,.75,.75]:[.42,.65,.57],rim*(axis===2?.42:.25)));
    return c;
  }
  const pixels=Buffer.alloc((width*4+1)*height);
  const toByte=v=>Math.round(255*Math.pow(clamp(1-Math.exp(-Math.max(0,v)*1.38)),1/2.2));
  for(let y=0;y<height;y++) {
    const row=y*(width*4+1); pixels[row]=0;
    for(let x=0;x<width;x++) {
      const sx=((x+.5)/width*2-1)*scale*width/height, sy=(1-(y+.5)/height*2)*scale;
      const d=norm(add(forward,add(mul(right,sx),mul(up,sy))));
      const c=trace(cam,d,0), i=row+1+x*4;
      pixels[i]=toByte(c[0]); pixels[i+1]=toByte(c[1]); pixels[i+2]=toByte(c[2]); pixels[i+3]=255;
    }
  }
  const image=png(width,height,pixels);
  if(encoder) {
    const name=filename.replace(/\.png$/,'.webp');
    await encoder(image).webp({quality:90}).toFile(join(out,name));
    process.stdout.write(`Rendered ${name}\n`);
  } else {
    mkdirSync(scratch,{recursive:true});
    writeFileSync(join(scratch,filename),image);
    process.stdout.write(`Rendered ${join(scratch,filename)}\n`);
  }
}
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc(buf) { let c=0xffffffff;for(const v of buf)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0; }
function chunk(type,data) { const t=Buffer.from(type), b=Buffer.alloc(data.length+12);b.writeUInt32BE(data.length,0);t.copy(b,4);data.copy(b,8);b.writeUInt32BE(crc(Buffer.concat([t,data])),8+data.length);return b; }
function png(w,h,pixels) {const hbuf=Buffer.alloc(13);hbuf.writeUInt32BE(w,0);hbuf.writeUInt32BE(h,4);hbuf[8]=8;hbuf[9]=6;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hbuf),chunk('IDAT',deflateSync(pixels,{level:8})),chunk('IEND',Buffer.alloc(0))]);}
const glass=[.21,.035,.055], clear=[.075,.035,.04], smoke=[1.15,.62,.24], bronze=[.15,.58,1.15];
const slab=(x,y,z,w,h,angle,mat='glass',color=glass,th=.075)=>box([x,y,z],[w,h,th],angle,mat,color);
const base=(w,d,dark=false)=>box([0,.12,0],[w,.24,d],0,'stone',dark?[.035,.095,.105]:[.38,.35,.30]);
function card(kind) {
  const cfg={
    clear:[['glass',clear],['glass',glass],['glass',clear]],
    solar:[['glass',smoke],['glass',[.48,.31,.18]],['glass',smoke]],
    toughened:[['glass',clear],['glass',glass],['glass',glass]],
    laminated:[['glass',glass],['glass',[.19,.055,.07]],['glass',clear]],
    fluted:[['fluted',glass],['fluted',clear],['fluted',glass]],
    frosted:[['frost',[.45,.52,.49]],['frost',[.49,.56,.53]],['frost',[.42,.49,.46]]],
    silver:[['mirror',clear],['mirror',clear],['mirror',clear]],
    bronze:[['mirror',bronze],['glass',bronze],['glass',bronze]]
  }[kind];
  const rooms={
    clear:{wall:[.53,.51,.45],floor:[.49,.46,.39]},
    solar:{wall:[.24,.34,.36],floor:[.29,.38,.38]},
    toughened:{wall:[.43,.48,.47],floor:[.40,.45,.43]},
    laminated:{wall:[.49,.43,.35],floor:[.46,.40,.32]},
    fluted:{wall:[.48,.39,.29],floor:[.45,.36,.26]},
    frosted:{wall:[.54,.54,.48],floor:[.49,.50,.43]},
    silver:{wall:[.32,.39,.38],floor:[.34,.41,.39]},
    bronze:{wall:[.43,.32,.23],floor:[.42,.31,.21]}
  };
  const bs=[box([0,.10,0],[3.45,.20,1.65],0,'stone',[.35,.32,.26])];
  if(kind==='laminated'||kind==='toughened') {
    for(let i=0;i<3;i++)bs.push(box([-.10+i*.05,.27+i*.13,.07-i*.04],[2.55,.09,1.42],-.19,'glass',glass));
    bs.push(slab(.38,1.58,-.22,1.45,2.3,-.22,'glass',cfg[2][1],kind==='laminated'?.17:.13));
  } else {
    for(let i=0;i<2;i++) {
      const [mat,col]=cfg[i];
      bs.push(slab(-.46+i*.86,1.45+i*.10,.20-i*.37,1.54,2.50+i*.18,-.23,mat,col,.095));
    }
  }
  return {dark:false,room:rooms[kind],cam:[3.65,2.75,6.35],target:[0,1.28,0],fov:35,boxes:bs};
}
const categoryScenes={
  'category-architectural':{dark:false,room:{wall:[.49,.52,.46],floor:[.45,.48,.40]},cam:[4.2,2.8,6.9],target:[0,1.35,0],fov:35,boxes:[base(3.7,1.9),
    slab(-.78,1.46,.20,1.40,2.44,-.20,'glass',glass,.11),slab(.32,1.62,-.13,1.48,2.76,-.20,'glass',clear,.11),slab(1.10,1.43,-.40,1.25,2.38,-.20,'glass',glass,.11)]},
  'category-safety':{dark:false,room:{wall:[.40,.48,.48],floor:[.39,.45,.43]},cam:[4.8,3.5,6.5],target:[0,.63,0],fov:32,boxes:[box([0,.10,0],[3.9,.2,2.3],0,'stone',[.37,.34,.29]),
    ...Array.from({length:6},(_,i)=>box([-.26+i*.09,.25+i*.145,.18-i*.065],[2.7,.105,1.56],-.17,'glass',glass))]},
  'category-decorative':{dark:false,room:{wall:[.51,.42,.31],floor:[.47,.38,.28]},cam:[3.4,2.6,6.1],target:[0,1.28,0],fov:35,boxes:[base(3.55,1.7),
    slab(-.65,1.46,.15,1.70,2.40,-.21,'fluted',bronze,.13),slab(.75,1.52,-.23,1.52,2.52,-.21,'fluted',bronze,.13)]},
  'category-mirrors':{dark:false,room:{wall:[.34,.40,.40],floor:[.35,.40,.37]},cam:[3.8,2.7,6.4],target:[0,1.28,0],fov:35,boxes:[base(3.55,1.7),
    slab(-.60,1.42,.17,1.48,2.32,-.23,'mirror',clear,.09),slab(.65,1.52,-.18,1.52,2.52,-.23,'mirror',bronze,.09)]}
};
const selected=process.argv.slice(2);
const jobs=[...Object.entries(categoryScenes).map(([name,scene])=>[name,scene,720,520]),
  ...['clear','solar','toughened','laminated','fluted','frosted','silver','bronze'].map(k=>[k,card(k),600,450])];
for(const [name,scene,w,h] of jobs) if(!selected.length||selected.includes(name)) await renderScene(scene,w,h,`${name}.png`);
