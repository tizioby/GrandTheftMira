// Foto di Santiago con ogni capo o costume: node tools/prova/vestiti.mjs <nome> <filtro> [0/2] (0/2 e 1/2 insieme fanno prima)
import { start } from './base.mjs';
import sharp from '../../node_modules/sharp/dist/index.mjs';
const [name,filt,part='0/1',view='']=process.argv.slice(2);const [pi,pm]=part.split('/').map(Number);
const {br,pg,go,errori}=await start({w:300,h:560,ora:11});
await go(-664,496,0);
await pg.evaluate(()=>{const t=__gtm.three;t.missions.h&&0;document.querySelector('#hud').style.display='none';});
const set=async(ch)=>{await pg.evaluate(async(c)=>{const w=__gtm.three.santiago.wardrobe;w.set(c);await w.whenReady();},ch);await pg.waitForTimeout(90);};
const cam=(a,y,d,ty)=>pg.evaluate(([a,y,d,ty])=>{const t=__gtm.three,p=t.santiago.pos;t.santiago.heading=0;t.follow.update=()=>{t.camera.position.set(p.x+Math.sin(a)*d,p.y+y,p.z+Math.cos(a)*d);t.camera.fov=30;t.camera.updateProjectionMatrix();t.camera.lookAt(p.x,p.y+ty,p.z);};},[a,y,d,ty]);
const list=(await pg.evaluate(async(f)=>{const C=await import('/src/player/catalog.ts');if(f.startsWith('costumi'))return C.COSTUMES.filter(c=>new RegExp(f.slice(8)||'.').test(c.id)).flatMap(c=>[[c.name,c.look,0],[c.name+' (dietro)',c.look,1]]);const sl=f.split(':');return C.GARMENTS.filter(g=>!g.costume&&g.slot===sl[0]&&(!sl[1]||new RegExp(sl[1]).test(g.id))).map(g=>[g.name,{[g.slot]:[g.id,g.colors[0]]},/dietro/.test(sl[2]||'')||g.back||g.slot==='back'?1:0,g.slot]);},filt)).filter((_,i)=>i%pm===pi);
const base={hair:'Hair_SimpleParted',beard:false,top:'tshirt',topColor:'#7d8794',legs:'jeans',legsColor:'#2d4766',shoes:'sneakers',shoesColor:'#f4f4f4',hat:undefined,face:undefined,back:undefined};
const V={top:[0.45,1.45,2.35,1.17],legs:[0.45,1.0,2.7,.62],shoes:[0.7,.75,1.35,.16],hat:[0.4,1.85,1.05,1.7],face:[0.4,1.75,.95,1.68],back:[Math.PI-.5,1.5,2.5,1.15]};
const tiles=[];for(const [n,look,back,slot] of list){const c={...base};for(const k in look){c[k]=look[k][0];c[k+'Color']=look[k][1];}if(slot==='shoes')c.legs='shorts';await set(c);
 const v=slot?V[slot]:[0.42,1.35,3.75,.95];await cam(back&&slot!=='back'?Math.PI-.4:v[0],v[1],v[2],v[3]);await pg.waitForTimeout(130);
 const b=await pg.screenshot();const w=200,h=Math.round(w*560/300);const svg=Buffer.from(`<svg width="${w}" height="24"><rect width="${w}" height="24" fill="#141519"/><text x="6" y="16" font-family="Arial" font-size="12" font-weight="700" fill="#fff">${n.replace(/&/g,'e')}</text></svg>`);
 tiles.push(await sharp(b).resize(w,h).composite([{input:svg,top:h-24,left:0}]).png().toBuffer());}
const col=Math.min(9,tiles.length),w=200,h=373,rows=Math.ceil(tiles.length/col);
await sharp({create:{width:col*w,height:rows*h,channels:3,background:'#141519'}}).composite(tiles.map((input,i)=>({input,left:(i%col)*w,top:Math.floor(i/col)*h}))).jpeg({quality:86}).toFile(`.prof/v_${name}.jpg`);
console.log(name,tiles.length,errori);await br.close();
