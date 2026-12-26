/* Local feedback visualizer. Geometry and materials come from PumpStudio 3.0.
   A 'run' value denotes simulated feedback, never a control line. */
(() => {
  'use strict';
  const host = document.getElementById('plant'), overlay = document.getElementById('labels');
  let selected = 1, states = new Map(), redraw = () => {}, fit = () => {}, disposed = false;
  // Mesh line numbers are physical slots in one three-pump viewport.
  // Messages use the original project line number, including in 2D mode.
  const lines = [1,2,3];
  let groupStart = 0;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  function notify(data) {
    if (window.parent !== window) window.parent.postMessage(data,'*');
  }
  function pick(line) {
    if (!states.has(line)) return;
    selected = line;
    redraw();
    notify({kind:'pump-select', line:groupStart+line});
  }
  function signal(line) {
    const s=states.get(line);
    if (!s) return ['#91a1af','预留'];
    if (s.fault) return ['#ff777a','故障'];
    if (s.run) return ['#48f0b3','运行'];
    return ['#b6c9dc','停机'];
  }
  function markReady(mode) {
    document.getElementById('message').hidden = true;
    notify({kind:'pump-ready',ok:true,mode});
  }
  window.addEventListener('message',event=>{
    if(event.source !== window.parent) return;
    const d=event.data;
    if(d?.kind==='pump-fit'){fit();return}
    if(d?.kind!=='pump-state' || !Array.isArray(d.units)) return;
    const next=new Map(), focus=Number(d.selected);
    if(!Number.isInteger(focus)||focus<1||focus>32)return;
    const base=Math.floor((focus-1)/3)*3;
    for(const u of d.units.slice(0,32)) {
      const line=Number(u?.line)-base;
      if (!lines.includes(line)) continue;
      const bool = v => v===true || v===1;
      const value = v=>typeof v==='number' && Number.isFinite(v) ? v : null;
      next.set(line, {
        id:String(u.id||'P'+String(base+line).padStart(2,'0')).slice(0,16),run:bool(u.run),fault:bool(u.fault),
        current:value(u.current),flow:value(u.flow),pressure:value(u.pressure),lo:value(u.lo),hi:value(u.hi),valve:value(u.valve)
      });
    }
    if(!next.has(focus-base))return;
    groupStart=base;
    selected=focus-base;
    states=next;
    redraw();
  });
  function fallback() {
    disposed = true;
    host.querySelector('canvas')?.remove();
    overlay.replaceChildren();
    fit = () => {};
    // Local schematic for mobile devices with GPU acceleration disabled.
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.id='diagram';
    svg.setAttribute('viewBox','0 0 600 322');
    svg.setAttribute('role','img');
    svg.setAttribute('aria-label','二维水泵状态示意');
    svg.innerHTML=`
      <defs>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 24V0H24" stroke="#24415c" fill="none" stroke-width="1"/></pattern>
        <linearGradient id="rotor" x2="1" y2=".8"><stop stop-color="#244c6f"/><stop offset="1" stop-color="#12283f"/></linearGradient>
      </defs>
      <rect x="-2000" y="-1600" width="4000" height="3200" fill="url(#grid)" opacity=".45"/>
      <text x="300" y="30" text-anchor="middle" style="font-size:20px">二维示意 · 本机仿真</text>
      <g fill="none" stroke-linejoin="round" stroke-linecap="round">
        <path d="M117 66H555M45 217H483" stroke="#537697" stroke-width="15"/>
        <path d="M117 66H555M45 217H483" stroke="#264661" stroke-width="9"/>
        <path d="M542 56l14 10-14 10M42 207l14 10-14 10" stroke="#94c6e6" stroke-width="3.5"/>
      </g>
      ${lines.map(line=>`<g class="machine" data-line="${line}" transform="translate(${117+(line-1)*183} 0)">
        <rect x="-84" y="63" width="168" height="247" rx="14" fill="transparent"/>
        <path d="M0 217V66" stroke="#537697" stroke-width="15"/>
        <path d="M0 217V66" stroke="#264661" stroke-width="9"/>
        <path d="M0 217V66" class="water" stroke="currentColor" stroke-width="4" stroke-dasharray="14 18"/>
        <path d="M-13 89H13L-13 113H13Z" stroke="#a1bdd6" stroke-width="2.5" fill="#132d45"/>
        <circle cy="164" r="39" fill="url(#rotor)" stroke="currentColor" stroke-width="3"/>
        <g transform="translate(0 164)">
          <g class="rotor">${[0,90,180,270].map(a=>`<path fill="currentColor" d="M2 -9Q15 -8 18 -22Q-5 -32 -8 -12L-5 -6Z" transform="rotate(${a})"/>`).join('')}</g>
          <circle r="6.3" fill="currentColor"/>
        </g>
        <circle cy="217" r="6" fill="#90b0ca"/><circle cy="66" r="6" fill="#90b0ca"/>
      </g>`).join('')}`;
    host.append(svg);
    const groups=[...svg.querySelectorAll('.machine')];
    const tags=buildTags();
    groups.forEach((g,i)=>g.addEventListener('click',()=>pick(i+1)));
    redraw=()=>{
      const width=host.clientWidth, height=host.clientHeight, scale=Math.min(width/600,height/322);
      for(const line of lines){
        const s=states.get(line), g=groups[line-1];
        g.style.color=signal(line)[0];g.style.opacity=s?'1':'.47';
        g.setAttribute('aria-disabled',String(!s));
        g.classList.toggle('running',!!s?.run);
        tagAt(tags.get(line),line,width/2+(line-2)*183*scale,height/2+93*scale,width,height);
      }
    };
    if (window.ResizeObserver) new ResizeObserver(redraw).observe(host);
    window.addEventListener('resize',redraw);
    redraw();markReady('2d');
  }
  function buildTags() {
    const tags = new Map();
    for(const line of lines){
      const b=document.createElement('button');
      b.className='tag';b.type='button';
      b.innerHTML='<span class="name"></span><span class="note"></span>';
      b.addEventListener('click',()=>pick(line));
      overlay.append(b);tags.set(line,b);
    }
    return tags;
  }
  function tagAt(b,line,x,y,w,h) {
    const s=states.get(line), [color,caption]=signal(line);
    const name=s ? s.id : '预留';
    const cur=name+(s?' '+caption:'');
    if(b.title!==cur){
      b.style.setProperty('--signal',color);
      b.disabled=!s; b.title=cur;b.setAttribute('aria-label',cur);
      b.children[1].textContent=s?caption:'';
    }
    const limit=Math.max(4,Math.min(16,Math.floor((w/3-40)/8.5)));
    const display=name.length>limit?name.slice(0,limit-3)+'…'+name.slice(-2):name;
    if(b.children[0].textContent!==display)b.children[0].textContent=display;
    b.children[1].hidden = w < 530 || h < 395 || name.length > 5;
    const active=String(!!s && line===selected);
    if(b.getAttribute('aria-pressed')!==active)b.setAttribute('aria-pressed',active);
    b.hidden=x<11||x>w-11||y<-10||y>h;
    if(!b.hidden){
      const half=Math.min(w/2,b.offsetWidth/2+3);
      b.style.left=Math.round(Math.max(half,Math.min(w-half,x)))+'px';
      b.style.top=Math.round(Math.min(h-30,Math.max(2,y)))+'px';
    }
  }
  function modelView(){
    const C=window.PumpCore, model=window.PumpMesh;
    const canvas=document.createElement('canvas');
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:true,powerPreference:'default'});
    if(!gl||!C||!model)throw new Error('3D unavailable');
    const render=new C.Renderer({canvas,context:gl,antialias:false,alpha:true});
    canvas.setAttribute('aria-label','拖动旋转，滚轮或双指缩放，点选泵组');
    host.prepend(canvas);
    const bin=atob(model.bytes), bytes=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
    C.setModel(bytes.buffer);model.bytes='';
    const scene=new C.Scene(), cam=new C.Camera(-1,1,1,-1,.025,2000), ray=new C.Ray();
    const tags=buildTags(), vec=(...v)=>new C.Vector(...v);
    cam.up.set(0,0,1);cam.position.set(10,-20,14);
    const orbit=new C.Controls(cam,canvas);
    orbit.maxPolarAngle=1.5;orbit.minZoom=.5;orbit.maxZoom=6;orbit.enablePan=true;
    orbit.rotateSpeed=.72;orbit.zoomSpeed=.8;
    const lowEnd=gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096 || (navigator.hardwareConcurrency||6)<=3;
    render.setPixelRatio(Math.min(lowEnd?1:1.25,devicePixelRatio||1));
    render.shadowMap.enabled=false;render.shadowMap.type=C.Shadow;
    render.shadowMap.autoUpdate=false;render.shadowMap.needsUpdate=true;
    const lights=C.Light(scene,render);
    lights.update(model.items);render.shadowMap.enabled=false;
    const gray=new C.Matte({color:0x506379,metalness:.4,roughness:.76,side:C.Gray});
    const groups=[], pumps=new Map(), pickable=[];
    for(const it of model.items) {
      const obj=new C.Group();
      obj.name=it.id;obj.userData.line=it.line;obj.userData.kind=it.k;
      obj.position.fromArray(it.p);obj.quaternion.fromArray(it.q).normalize();obj.scale.fromArray(it.s);
      for(const part of model.parts[it.k]) {
        const mesh=new C.Mesh(C.geometry(part,it.k),C.surface);
        mesh.position.fromArray(part.pos);mesh.name=part.action;
        mesh.receiveShadow=mesh.castShadow=true;mesh.userData.surface=true;
        obj.add(mesh);if(it.line)pickable.push(mesh);
      }
      if(it.k==='pump')pumps.set(it.line,obj);
      if(it.k==='mag'){
        const readout=document.createElement('canvas');readout.width=192;readout.height=68;
        const texture=new C.Texture(readout);texture.colorSpace=C.SRGB;
        const panel=new C.Mesh(C.MeterPlane,new C.Material({map:texture}));
        panel.position.set(0,-.134,.51);panel.rotation.x=Math.PI/2;panel.name='readout';
        obj.add(panel);
      }
      C.Effects(obj,it);C.Indicators(obj,it);
      obj.updateMatrixWorld(true);
      scene.add(obj);groups.push(obj);
    }
    let dirty=true, moving=false, last=0, width=1, height=1, first=true, slow=0, fps=20, startedAt=0;
    function meters(obj,s){
      for(const mesh of obj.children){
        if(mesh.userData.surface)mesh.material=s?C.surface:gray;
        if(mesh.name==='run'||mesh.name==='stop')mesh.visible=!!s&&s.run===(mesh.name==='run');
        if(mesh.name==='needle'){
          mesh.visible=s?.pressure!=null;
          mesh.rotation.y=Math.PI*(-.75+1.5*Math.min(1,Math.max(0,((s?.pressure||0)-(s?.lo||0))/((s?.hi||1.6)-(s?.lo||0)))));
        }
        if(mesh.name==='ind'){
          mesh.visible=s?.valve!=null;
          mesh.rotation.z=Math.min(100,Math.max(0,s?.valve||0))*.005*Math.PI;
        }
        if(mesh.name==='readout'){
          const txt=s?.flow==null?'---':s.flow.toFixed(1);
          if(mesh.userData.value===txt)continue;
          mesh.userData.value=txt;
          const tex=mesh.material.map, g=tex.image.getContext('2d');
          g.fillStyle='#051a29';g.fillRect(0,0,192,68);g.font='bold 54px monospace';
          g.fillStyle='#89ffdc';g.textAlign='center';g.fillText(txt,96,52);tex.needsUpdate=true;
        }
      }
    }
    redraw=()=>{
      if(disposed)return;
      moving=false;
      for(const obj of groups){
        if(!obj.userData.line)continue;
        const s=states.get(obj.userData.line);
        moving=moving||!!s?.run;
        obj.userData.reflect?.(s);
        meters(obj,s);
      }
      dirty=true;
    };
    function draw(t) {
      if(disposed||document.hidden||!width||!height)return;
      if(!dirty || t-last<60)return;
      dirty=false;
      const delta=Math.min((t-last)/1000,.15);
      if(startedAt && moving && t-last>185 && t-last<1000 && ++slow===4) {
        render.setPixelRatio(.94);
        render.shadowMap.enabled=false;fps=9;
      }
      startedAt=t; last=t;
      for(const obj of groups){
        const s=states.get(obj.userData.line);
        obj.userData.flow?.(!!s?.run && (s.flow==null || s.flow>0),t);
        if(s?.run&&!reducedMotion&&obj.userData.kind==='pump'){
          const part=obj.getObjectByName('Y');if(part)part.rotation.y+=delta*7.5;
        }
      }
      cam.updateMatrixWorld();
      render.render(scene,cam);
      for(const line of lines){
        const anchor=pumps.get(line).localToWorld(vec(0,-2.45,.04)).project(cam);
        tagAt(tags.get(line),line,width*(1+anchor.x)/2,height*(1-anchor.y)/2+6,width,height);
      }
      if(first){first=false;markReady('3d')}
    }
    function tick(t){
      if(disposed)return;
      try{draw(t)}catch{fallback();return}
      requestAnimationFrame(tick);
    }
    function size(){
      if(disposed)return;
      width=host.clientWidth;height=host.clientHeight;
      if(!width||!height)return;
      const span=Math.max(16.8,12.65*width/height);
      const tall=span*height/width;
      Object.assign(cam,{left:-span/2,right:span/2,top:tall/2,bottom:-tall/2});
      cam.updateProjectionMatrix();render.setSize(width,height,false);dirty=true;
    }
    fit=()=>{
      if(disposed)return;
      cam.zoom=1;
      orbit.target.set(0,.15,2.24);
      cam.position.copy(orbit.target).addScaledVector(vec(.42,-1,.70).normalize(),110);
      cam.lookAt(orbit.target);orbit.update();size();
    };
    orbit.addEventListener('change',()=>{dirty=true});
    if(window.ResizeObserver)new ResizeObserver(size).observe(host);
    window.addEventListener('resize',size);
    let press=null;
    canvas.addEventListener('pointerdown',ev=>{
      press=ev.isPrimary&&ev.button===0?[ev.clientX,ev.clientY]:null;
    });
    canvas.addEventListener('pointercancel',()=>{press=null});
    canvas.addEventListener('pointerup',ev=>{
      if(!press||!ev.isPrimary||Math.hypot(ev.clientX-press[0],ev.clientY-press[1])>5)return;
      press=null;
      const b=canvas.getBoundingClientRect();
      ray.setFromCamera({x:(ev.clientX-b.left)/b.width*2-1,y:1-(ev.clientY-b.top)/b.height*2},cam);
      const hit=ray.intersectObjects(pickable,false).find(h=>h.object.visible);
      if(hit)pick(hit.object.parent.userData.line);
    });
    canvas.addEventListener('dblclick',fit);
    canvas.addEventListener('webglcontextlost',()=>{if(!disposed)fallback()});
    fit();redraw();tick(performance.now());
  }
  if(location.hash==='#flat') fallback(); else try{modelView()}catch{fallback()}
})();
