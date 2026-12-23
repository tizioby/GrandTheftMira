// Gioca una missione dall'inizio alla fine col pilota automatico e scrive cosa succede.
// node tools/prova/missione.mjs s01 [scelte=1,2] [vel=12] [x=3] [lim=60] [da=passo flag=foto] [soldi=5000] [immune] [riprova] [foto] [vero]
// vel = metri al secondo; x = tempo accelerato; lim = secondi veri (il limite del comando dev'essere almeno 15 s in piu'); immune = niente danni; vero = la polizia non sparisce da sola
import {start,opzioni,FOTO} from './base.mjs';
const [id,...a]=process.argv.slice(2),A=opzioni(a);const X=+(A.x||3),pick=(A.scelte||'').split(',').filter(Boolean);
const {br,pg}=await start({w:640,h:360});const T0=Date.now();const err=[];pg.on('pageerror',e=>err.push(e.message));pg.on('console',m=>{if(m.text().startsWith('REATO'))console.log(id,m.text());if(m.type()==='error')err.push(m.text())});
const log=(...q)=>console.log(id,((Date.now()-T0)/1000).toFixed(0)+'s',...q);
await pg.waitForFunction(()=>__gtm.three.missions.list.length);
await pg.evaluate(async([id,X,vel,soldi,fermo,immune])=>{
 const real=performance.now.bind(performance),raf=requestAnimationFrame.bind(window);const b=real();performance.now=()=>b+(real()-b)*X;window.requestAnimationFrame=f=>raf(()=>f(performance.now()));
 const R=await import('/src/vehicle/racer.ts'),W=await import('/src/world/route.ts');const t=__gtm.three,M=t.missions;let cur=-1,racer=null,busy=false;window.__min=999;window.__far=0;
 if(soldi)t.santiago.money=soldi;
 t.pilot=(dt,c)=>{const s=M.m?.steps[M.i];if(!s||M.locked||M.cine){c.update(dt,{throttle:0,steer:0,handbrake:true},t.world);return}
  if(immune)M.meter=100;if(fermo&&M.chaseOn){c.update(dt,{throttle:0,steer:0,handbrake:true},t.world);return}
  const key=M.run+':'+M.i;if(key!==cur){cur=key;racer=null;busy=true;
   if(s.t==='race')busy='race';else{const d=s.t==='drive'?M.m.stops[s.to]:s.t==='lose'?{x:-1500,z:150}:null;if(!d)busy=false;else W.findDrive({x:c.pos.x,z:c.pos.z},d).then(r=>{const p=r.p.map(([x,z])=>({x,z}));if(s.t==='drive')p.push({x:d.x,z:d.z});racer=new R.Racer(c,new R.Line(R.smooth([{x:c.pos.x,z:c.pos.z},...p.slice(1)])),2);racer.end=s.t==='drive'?d:null;busy=false})}}
  if(busy==='race'&&M.line){racer=new R.Racer(c,M.line,1.4);busy=false}
  if(!racer||busy){c.update(dt,{throttle:0,steer:0,handbrake:true},t.world);return}
  let max=vel;if(s.t==='race'||s.t==='lose')max=60;if(window.__m0!==M.meter){if(M.meter<(window.__m0??100)-3)console.log('REATO botta '+Math.round(window.__m0??100)+'→'+Math.round(M.meter)+' '+[c.pos.x,c.pos.z,c.heading,c.speed].map(n=>n.toFixed(1))+' lim '+racer.line.project(c.pos.x,c.pos.z,racer.s).d.toFixed(1)+' vicine '+t.vehicles.cars.filter(o=>o!==c&&Math.hypot(o.pos.x-c.pos.x,o.pos.z-c.pos.z)<9).map(o=>o.model.id+(o.controlled?'C':'')));window.__m0=M.meter}if(racer.end){const l=Math.hypot(racer.end.x-c.pos.x,racer.end.z-c.pos.z);max=Math.min(max,l<7?0:Math.sqrt(8*Math.max(0,l-5))+.6)}
  window.__w=Math.abs(c.speed)<1?(window.__w||0)+dt:Math.max(0,(window.__w||0)-dt*.8);if(window.__w>4)window.__go=5;window.__go=(window.__go||0)-dt;if(s.t==='drive'&&window.__go<=0){const fx=Math.sin(c.heading),fz=Math.cos(c.heading);for(const [L,w] of [[t.vehicles.cars,2],[t.people.street,1.5]])for(const o of L){if(o===c||o.actor||(o.controlled&&M.chasers.length))continue;const dx=o.pos.x-c.pos.x,dz=o.pos.z-c.pos.z,f=dx*fx+dz*fz,r=Math.abs(-dx*fz+dz*fx);if(f>1&&f<7+c.speed*1.3&&r<w)max=Math.min(max,Math.max(0,(o.vel?.x??0)*fx+(o.vel?.y??0)*fz)+(f<8?0:(f-7)*.6))}}
  window.__r=racer;window.__R=R;racer.step(dt,t.vehicles,max,false);if(racer.end&&racer.done&&Math.hypot(racer.end.x-c.pos.x,racer.end.z-c.pos.z)>9)c.place(racer.end.x,racer.end.z,racer.end.h)};
 const pc=t.police.crime.bind(t.police);t.police.crime=(k,...q)=>{console.log('REATO '+k);return pc(k,...q)};
 void M.start(id)},[id,X,+(A.vel||12),+(A.soldi||0),+(A.fermo||0),+(A.immune||0)]);
if(A.da){await pg.waitForFunction(()=>{const M=__gtm.three.missions;return M.sc&&!M.hold});await pg.evaluate(async([k,f])=>{const M=__gtm.three.missions,m=M.m;for(const q of f)M.flags.add(q);let cp=null;for(let j=k;j>=0;j--)if(m.steps[j].cp){cp=m.steps[j].cp;break}M.endScene();await M.restore(k,cp)},[+A.da,(A.flag||'').split(',').filter(Boolean)])}
let slow=0,last='',fin=false,shot=0;const LIM=+(A.lim||60);
while((Date.now()-T0)/1000<LIM){await pg.waitForTimeout(120);
 const s=await pg.evaluate(()=>{const t=__gtm.three,M=t.missions,u=M.ui,c=t.driving,s=M.m?.steps[M.i];if(s&&s.t==='enter'&&!M.hold&&!c&&M.car)t.input&&M.h.drive(M.car);
  return {st:M.stepT,p:c?[c.pos.x,c.pos.z,c.heading].map(n=>+n.toFixed(1)).join(','):'',i:M.i,t:s?.t,on:!!M.m,modal:u.modal,fail:document.querySelector('.mi-card.fail.on')?.textContent,sc:!!M.sc&&!M.hold,obj:u.top.querySelector('b').textContent,clock:M.clock&&Math.round(M.clock),meter:Math.round(M.meter),v:c?Math.round(c.speed*3.6):-1,pos:u.top.querySelector('.mi-pos').textContent,ch:M.chasers.map(q=>Math.round(Math.hypot(q.car.pos.x-c?.pos.x,q.car.pos.z-c?.pos.z))+'m'),riv:M.rivals.map(r=>Math.round(r.s-M.myS)),card:document.querySelector('.mi-card.done.on')?.innerText,stars:t.police?.stars,money:t.santiago.money,mem:Math.round(performance.memory.usedJSHeapSize/1e6),geo:t.renderer.info.memory.geometries,tex:t.renderer.info.memory.textures,trail:M.trail.length,tri:__gtm.triangles}});
 const k=[s.i,s.t,s.obj,s.on].join('|');if(k!==last||Date.now()-shot>+(A.ogni||9000)){last=k;shot=Date.now();log(`#${s.i} ${s.t} «${s.obj}» t=${s.clock} m=${s.meter} ${s.v}km/h ${s.pos} ins=${s.ch} riv=${s.riv} pos=${s.p} st=${s.stars} mem=${s.mem} geo=${s.geo} tex=${s.tex} trail=${s.trail}`);if(A.foto)await pg.screenshot({path:`${FOTO}/${id}_play_${Math.round((Date.now()-T0)/1000)}.png`})}
 if((s.t==='race'||s.t==='lose')&&s.on&&s.v>=0&&s.v<22&&s.st>8&&!s.modal&&(slow=(slow||0)+1)>12&&slow<800){slow=900;log('LENTO',await pg.evaluate(()=>{const r=__r,c=r.car,t=__gtm.three,L=r.line;const f=n=>Math.round(n*10)/10;return JSON.stringify({s:f(r.s),len:f(L.length),pr:L.project(c.pos.x,c.pos.z,r.s),lim:f(__R.Racer.limit(L,r.s,c.model.grip,60)),pos:[f(c.pos.x),f(c.pos.z),f(c.heading)],pt:L.point(r.s+8),near:t.vehicles.cars.filter(o=>o!==c&&Math.hypot(o.pos.x-c.pos.x,o.pos.z-c.pos.z)<18).map(o=>[o.model.id,o.controlled?'C':'',f(o.pos.x-c.pos.x),f(o.pos.z-c.pos.z),f(o.speed)].join(' ')),obst:t.world.obstaclesNear(c.pos.x,c.pos.z,4).length})}));await pg.screenshot({path:`${FOTO}/${id}_lento.png`});if(A.stop)break}
 if(s.fail){log('FALLITA',s.fail);await pg.screenshot({path:`${FOTO}/${id}_fail.png`});await pg.keyboard.press(A.riprova?'Digit1':'Digit2');if(!A.riprova)break;A.riprova='';await pg.waitForTimeout(1500);continue}
 if(s.modal){const p=pick.shift()||'1';log('scelta',p);await pg.keyboard.press('Digit'+p);await pg.waitForTimeout(300);continue}
 if(s.sc)await pg.keyboard.press('KeyX');
 if(s.t==='cops'&&s.stars&&!A.vero)await pg.evaluate(()=>{if(__gtm.three.missions.stepT>6)__gtm.three.police.clear()});
 if(!s.on&&s.card){log('FINE',s.card.replace(/\n+/g,' | '),'soldi',s.money);await pg.screenshot({path:`${FOTO}/${id}_fine.png`});fin=true;break}}
log(fin?'OK':'NON FINITA','errori:',err.length,err.slice(0,3));await br.close();
