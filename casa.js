// Proyecto de casa compartido entre Pared y Espacio: un archivo «.casa.json».
// Lleva la casa de Espacio (espacios, paredes, muebles, texturas), los proyectos de Pared que
// cuelgan de ella (composiciones) y las fotos que usan. Al abrirlo, de cada parte gana la versión
// más reciente (campo upd) y no se borra nada que el archivo no traiga.
// Lo cargan las dos apps: Pared desde la raíz y Espacio desde «../casa.js».
(function(){
'use strict';
const V=1;
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}};
const lsJson=k=>{try{return JSON.parse(lsGet(k)||'null')}catch(e){return null}};
const lsPut=(k,v)=>localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v));

// IndexedDB de cada app (mismos nombres y versiones que usan ellas)
const DBS={fotos:{name:'wallplanner',store:'photos',opts:{keyPath:'id'}},espacio:{name:'espacio',store:'escaneos',opts:undefined}};
function open(k){const d=DBS[k];return new Promise((res,rej)=>{const r=indexedDB.open(d.name,1);r.onupgradeneeded=()=>r.result.createObjectStore(d.store,d.opts);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function tx(k,mode,fn){const d=await open(k),st=DBS[k].store;return new Promise((res,rej)=>{const t=d.transaction(st,mode),q=fn(t.objectStore(st));t.oncomplete=()=>{d.close();res(q&&q.result)};t.onerror=t.onabort=()=>{d.close();rej(t.error)}})}

const toData=(v,type)=>new Promise((res,rej)=>{const b=v instanceof Blob?v:new Blob([v],{type:type||'image/jpeg'}),r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b)});
function fromData(u){const i=u.indexOf(','),type=(u.slice(0,i).match(/:(.*?);/)||[])[1]||'image/jpeg',bin=atob(u.slice(i+1)),a=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)a[k]=bin.charCodeAt(k);return{buf:a.buffer,type}}
const safeName=n=>String(n||'casa').replace(/[\\/:*?"<>|]/g,'').trim()||'casa';

// ---------- guardar ----------
// casaId: la casa de Espacio (por defecto la abierta). piActual: el proyecto de Pared abierto, que va siempre.
async function reunir(casaId,piActual){
  const id=casaId||lsGet('esp.casa'),casa=id?lsJson('esp.c.'+id):null,espIds=new Set((casa?.espacios||[]).map(e=>e.id));
  const metas=lsJson('wp.projects')||[],cur=piActual||lsGet('wp.pi'),proyectos=[];
  for(const m of metas){const d=lsJson('wp.p.'+m.id);if(!d||!Array.isArray(d.comps))continue;
    const ligado=d.comps.some(c=>c.esp&&espIds.has(c.esp.espacio));if(ligado||m.id===cur)proyectos.push({id:m.id,name:m.name,upd:m.upd||0,comps:d.comps,ci:d.ci||0})}
  // fotos y fotos de pared que usan esas composiciones
  const ids=new Set();for(const p of proyectos)for(const c of p.comps){(c.frames||[]).forEach(f=>f.photo&&ids.add(f.photo));if(c.wall?.photo)ids.add(c.wall.photo)}
  const fotos=[];for(const fid of ids){let r=null;try{r=await tx('fotos','readonly',s=>s.get(fid))}catch(e){}if(!r||!r.full)continue;
    const{full,thumb,fullT,thumbT,url,turl,...meta}=r;const o={...meta,full:await toData(full,fullT)};if(thumb)o.thumb=await toData(thumb,thumbT);fotos.push(o)}
  // texturas de los muebles de Espacio (los escaneos 3D no viajan: pesan demasiado)
  const texturas={};if(casa)for(const e of casa.espacios||[])for(const i of e.items||[])if(i.tex&&!texturas[i.tex]){try{const b=await tx('espacio','readonly',s=>s.get('tex:'+i.tex));if(b)texturas[i.tex]=await toData(b)}catch(e){}}
  const nombre=casa?.nombre||proyectos[0]?.name||'Casa';
  return{formato:'casa',v:V,nombre,actualizado:Date.now(),espacio:casa?{casa,texturas}:null,pared:{proyectos},fotos}}

async function guardar(casaId,piActual){const d=await reunir(casaId,piActual),fn=safeName(d.nombre)+'.casa.json',blob=new Blob([JSON.stringify(d)],{type:'application/json'});
  const f=new File([blob],fn,{type:blob.type}),ios=/iPad|iPhone|Macintosh/.test(navigator.userAgent)&&'ontouchend' in document;
  if(ios&&navigator.canShare?.({files:[f]}))await navigator.share({files:[f]});
  else{const a=document.createElement('a'),u=URL.createObjectURL(blob);a.href=u;a.download=fn;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000)}
  return{fn,espacios:d.espacio?.casa?.espacios?.length||0,proyectos:d.pared.proyectos.length,fotos:d.fotos.length}}

// ---------- abrir ----------
const esCasa=d=>!!d&&d.formato==='casa'&&(d.espacio||d.pared);
async function abrir(d){if(!esCasa(d))throw new Error('No es un archivo de casa');const r={nombre:d.nombre||'Casa',casa:'',proyectos:0,iguales:0,fotos:0};
  // Espacio
  const c=d.espacio?.casa;if(c&&c.id&&Array.isArray(c.espacios)){const old=lsJson('esp.c.'+c.id);
    if(!old||(+c.upd||0)>(+old.upd||0)){lsPut('esp.c.'+c.id,c);r.casa=old?'actualizada':'nueva'}else r.casa='igual';
    const list=lsJson('esp.casas')||[],m=list.find(x=>x.id===c.id);if(m){if(r.casa!=='igual'){m.nombre=c.nombre;m.upd=c.upd}}else list.push({id:c.id,nombre:c.nombre,upd:c.upd||Date.now()});
    lsPut('esp.casas',list);lsPut('esp.casa',c.id);
    for(const[k,u]of Object.entries(d.espacio.texturas||{})){try{const{buf,type}=fromData(u);await tx('espacio','readwrite',s=>s.put(new Blob([buf],{type}),'tex:'+k))}catch(e){}}}
  // Pared
  const metas=lsJson('wp.projects')||[];let primero=null;
  for(const p of d.pared?.proyectos||[]){if(!p?.id||!Array.isArray(p.comps)||!p.comps.length)continue;primero=primero||p.id;const m=metas.find(x=>x.id===p.id);
    if(m&&(+m.upd||0)>=(+p.upd||0)){r.iguales++;continue}
    lsPut('wp.p.'+p.id,{comps:p.comps,ci:p.ci||0});if(m){m.name=p.name;m.upd=p.upd}else metas.push({id:p.id,name:p.name||'Proyecto',upd:p.upd||Date.now()});r.proyectos++}
  if(metas.length)lsPut('wp.projects',metas);if(primero)lsPut('wp.pi',primero);
  // fotos: solo las que no estén ya
  for(const f of d.fotos||[]){if(!f?.id||!f.full)continue;try{const ya=await tx('fotos','readonly',s=>s.count(f.id));if(ya)continue;
    const rec={...f},a=fromData(f.full);rec.full=a.buf;rec.fullT=a.type;if(f.thumb){const t=fromData(f.thumb);rec.thumb=t.buf;rec.thumbT=t.type}else{rec.thumb=a.buf;rec.thumbT=a.type}
    rec.added=rec.added||Date.now();await tx('fotos','readwrite',s=>s.put(rec));r.fotos++}catch(e){}}
  return r}

function resumen(r){const p=[];if(r.casa==='nueva')p.push('casa nueva en Espacio');else if(r.casa==='actualizada')p.push('casa actualizada en Espacio');else if(r.casa==='igual')p.push('la casa de Espacio ya estaba al día');
  if(r.proyectos)p.push(`${r.proyectos} ${r.proyectos===1?'proyecto':'proyectos'} de Pared`);if(r.iguales)p.push(`${r.iguales} ya al día`);if(r.fotos)p.push(`${r.fotos} fotos nuevas`);return`«${r.nombre}»: ${p.join(', ')||'nada nuevo'}`}

window.Casa={guardar,abrir,esCasa,resumen,reunir};
})();
