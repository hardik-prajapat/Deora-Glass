// Perspective projection of a glass slab and its display base.
export function createGlassViewer(canvas) {
  const ctx = canvas.getContext('2d');
  let appearance = 'clear', yaw = -.48, pitch = -.06, zoom = 1, drag = null;
  const palette = {
    clear:['#80b9a9','#d6efe2','#376f65'], solar:['#669ca7','#c3e1df','#315d6c'],
    toughened:['#85b9a8','#d6eadd','#3f7569'], laminated:['#75a69b','#d2e7da','#38695d'],
    fluted:['#8cb4a3','#e2eee0','#466f60'], frosted:['#b8c8b6','#edf0df','#718b78'],
    silver:['#97a9a8','#e2e8dc','#536865'], bronze:['#ad8b6c','#e2c4a0','#74543c']
  };
  const rotate = (p, a, b) => {
    const [x,y,z] = p, ca=Math.cos(a), sa=Math.sin(a), cb=Math.cos(b), sb=Math.sin(b);
    const xx=x*ca+z*sa, zz=-x*sa+z*ca;
    return [xx,y*cb-zz*sb,y*sb+zz*cb];
  };
  function makeBox(x,y,z,w,h,d,kind) {
    const a=w/2,b=h/2,c=d/2;
    const points=[[-a,-b,-c],[a,-b,-c],[a,b,-c],[-a,b,-c],[-a,-b,c],[a,-b,c],[a,b,c],[-a,b,c]];
    return { center:[x,y,z], points, kind, faces:[
      { ids:[1,0,3,2], side:'back' },{ ids:[4,5,6,7], side:'front' },
      { ids:[0,4,7,3], side:'left' },{ ids:[1,2,6,5], side:'right' },
      { ids:[3,7,6,2], side:'top' },{ ids:[0,1,5,4], side:'bottom' }
    ] };
  }
  function draw() {
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1 || rect.height<1) return;
    const dpr=Math.min(window.devicePixelRatio||1,2), w=rect.width, h=rect.height;
    if(canvas.width!==Math.round(w*dpr) || canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const bg=ctx.createLinearGradient(0,0,w,h);
    bg.addColorStop(0,'#eef0e5'); bg.addColorStop(.56,'#dce3d6'); bg.addColorStop(1,'#c8d3c6');
    ctx.fillStyle=bg; ctx.fillRect(0,0,w,h);
    const halo=ctx.createRadialGradient(w*.3,h*.18,0,w*.3,h*.18,w*.85);
    halo.addColorStop(0,'rgba(255,255,245,.7)'); halo.addColorStop(1,'rgba(255,255,245,0)');
    ctx.fillStyle=halo; ctx.fillRect(0,0,w,h);
    const shadow=ctx.createRadialGradient(w*.5,h*.80,0,w*.5,h*.80,w*.43);
    shadow.addColorStop(0,'rgba(48,70,54,.30)'); shadow.addColorStop(1,'rgba(48,70,54,0)');
    ctx.save(); ctx.translate(0,h*.80);ctx.scale(1,.25);ctx.translate(0,-h*.80);
    ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h*2);ctx.restore();
    const scale=Math.min(w,h)*.25*zoom, cx=w*.5, cy=h*.46;
    const project=p=>{const f=7/(7-p[2]);return [cx+p[0]*scale*f,cy-p[1]*scale*f];};
    function camera(p) { return rotate(p,0,.17); }
    function transform(p, box) {
      const q=box.kind==='base'?p:rotate(p,yaw,pitch);
      return camera([q[0]+box.center[0],q[1]+box.center[1],q[2]+box.center[2]]);
    }
    function path(points) {
      ctx.beginPath();ctx.moveTo(...points[0]);
      for(const p of points.slice(1)) ctx.lineTo(...p);
      ctx.closePath();
    }
    const thick=appearance==='toughened'?.15:appearance==='laminated'?.18:.095;
    const boxes=[makeBox(0,-1.34,0,2.75,.19,1.6,'base'),makeBox(0,-.11,0,1.68,2.26,thick,'glass')];
    const faces=[];
    for(const box of boxes) {
      const p=box.points.map(v=>transform(v,box));
      for(const face of box.faces) {
        const world=face.ids.map(i=>p[i]);
        const a=world[1].map((v,i)=>v-world[0][i]), b=world[2].map((v,i)=>v-world[0][i]);
        const normal=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
        const center=world[0].map((_,i)=>world.reduce((n,v)=>n+v[i],0)/4);
        if(normal[0]*-center[0]+normal[1]*-center[1]+normal[2]*(7-center[2])<=0)continue;
        faces.push({box,side:face.side,points:world.map(project),depth:world.reduce((n,v)=>n+v[2],0)/4});
      }
    }
    faces.sort((a,b)=>a.depth-b.depth);
    const colors=palette[appearance]||palette.clear;
    for(const face of faces) {
      const {box,side,points}=face;
      const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
      const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys);
      path(points);
      const grad=ctx.createLinearGradient(left,top,right||left+1,bottom||top+1);
      if(box.kind==='base') {
        const c=side==='top'?['#d9d3c0','#bcb7a5']:side==='left'?['#aaa894','#96927f']:['#aaa793','#908c7a'];
        grad.addColorStop(0,c[0]);grad.addColorStop(1,c[1]);ctx.fillStyle=grad;ctx.fill();
        ctx.strokeStyle='rgba(87,95,76,.35)';ctx.lineWidth=.7;ctx.stroke();continue;
      }
      const broad=side==='front'||side==='back';
      if(broad) {
        const mirror=appearance==='silver'||appearance==='bronze';
        const frost=appearance==='frosted';
        const solar=appearance==='solar';
        grad.addColorStop(0,mirror?colors[1]:frost?'rgba(224,234,215,.93)':solar?'rgba(198,230,237,.65)':'rgba(225,243,228,.42)');
        grad.addColorStop(.32,mirror?colors[0]:frost?'rgba(171,195,176,.94)':solar?'rgba(59,119,145,.64)':'rgba(108,164,145,.42)');
        grad.addColorStop(.55,mirror?colors[2]:frost?'rgba(218,228,207,.95)':solar?'rgba(178,216,223,.55)':'rgba(232,245,225,.28)');
        grad.addColorStop(1,mirror?colors[0]:frost?'rgba(154,184,160,.92)':solar?'rgba(45,100,125,.65)':'rgba(94,151,134,.48)');
        ctx.fillStyle=grad;ctx.fill();
        ctx.save();path(points);ctx.clip();
        const shine=ctx.createLinearGradient(left,top,right,bottom);
        shine.addColorStop(0,'rgba(255,255,248,0)');shine.addColorStop(.32,'rgba(255,255,248,0)');
        shine.addColorStop(.34,'rgba(255,255,248,.54)');shine.addColorStop(.49,'rgba(255,255,248,.04)');
        shine.addColorStop(.52,'rgba(255,255,248,.19)');shine.addColorStop(.55,'rgba(255,255,248,0)');shine.addColorStop(1,'rgba(255,255,248,0)');
        ctx.fillStyle=shine;ctx.fillRect(left,top,right-left,bottom-top);
        if(appearance==='fluted') {
          const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
          for(let i=0;i<47;i++) {
            const t=i/47, a=lerp(points[0],points[1],t), b=lerp(points[3],points[2],t);
            ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle='rgba(40,85,68,.38)';ctx.lineWidth=1.1;ctx.stroke();
          }
        }
        if(mirror) {
          ctx.strokeStyle='rgba(243,247,232,.36)';ctx.lineWidth=1.6;
          for(let i=1;i<5;i++) {const t=i/5;ctx.beginPath();ctx.moveTo(points[0][0]*(1-t)+points[1][0]*t,points[0][1]*(1-t)+points[1][1]*t);ctx.lineTo(points[3][0]*(1-t)+points[2][0]*t,points[3][1]*(1-t)+points[2][1]*t);ctx.stroke();}
        }
        ctx.restore();
      } else {
        grad.addColorStop(0,colors[1]);grad.addColorStop(.45,colors[0]);grad.addColorStop(1,colors[2]);
        ctx.fillStyle=grad;ctx.fill();
      }
      path(points);ctx.lineWidth=broad?1.25:.7;ctx.strokeStyle=broad?'rgba(63,112,91,.65)':'rgba(55,103,80,.8)';ctx.stroke();
      if(appearance==='laminated' && !broad) {
        ctx.strokeStyle='rgba(240,252,233,.85)';ctx.lineWidth=1;ctx.beginPath();
        ctx.moveTo((points[0][0]+points[3][0])/2,(points[0][1]+points[3][1])/2);
        ctx.lineTo((points[1][0]+points[2][0])/2,(points[1][1]+points[2][1])/2);ctx.stroke();
      }
    }
  }
  const reset=()=>{yaw=-.48;pitch=-.06;zoom=1;draw();};
  const changeZoom=amount=>{zoom=Math.max(.65,Math.min(1.55,zoom+amount));draw();};
  canvas.addEventListener('pointerdown',e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    yaw+=(e.clientX-drag[0])*.012;pitch=Math.max(-.5,Math.min(.5,pitch+(e.clientY-drag[1])*.008));
    drag=[e.clientX,e.clientY];draw();
  });
  const stop=()=>{drag=null;};
  canvas.addEventListener('pointerup',stop);canvas.addEventListener('pointercancel',stop);canvas.addEventListener('lostpointercapture',stop);
  canvas.addEventListener('wheel',e=>{e.preventDefault();changeZoom(-Math.sign(e.deltaY)*.08);},{passive:false});
  canvas.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','-'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='ArrowLeft')yaw-=.15;if(e.key==='ArrowRight')yaw+=.15;
    if(e.key==='ArrowUp')pitch=Math.max(-.5,pitch-.1);if(e.key==='ArrowDown')pitch=Math.min(.5,pitch+.1);
    if(e.key==='+')changeZoom(.1);if(e.key==='-')changeZoom(-.1);draw();
  });
  const observer=new ResizeObserver(draw);observer.observe(canvas);
  return { setProduct(value){appearance=value;reset();}, reset, zoomIn:()=>changeZoom(.12), zoomOut:()=>changeZoom(-.12), draw };
}
