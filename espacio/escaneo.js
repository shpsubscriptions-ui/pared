// Espacio · escaneos 3D (GLB / glTF, también dentro de un .zip como los de Polycam)
// Se carga solo cuando hace falta. Usa three.js (licencia MIT), copiado en ./vendor.
import * as THREE from 'three';
import {GLTFLoader} from './vendor/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from './vendor/jsm/controls/OrbitControls.js';

/* ---------- almacenamiento en el iPad (IndexedDB) ---------- */
const DB='espacio',ST='escaneos';
function db(){return new Promise((res,rej)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore(ST);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})}
async function idb(mode,fn){const d=await db();return new Promise((res,rej)=>{const t=d.transaction(ST,mode),s=t.objectStore(ST),q=fn(s);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error)})}
const put=(k,v)=>idb('readwrite',s=>s.put(v,k));
const get=k=>idb('readonly',s=>s.get(k));
export const borrar=id=>idb('readwrite',s=>{s.delete(id);s.delete(id+':top')});

/* ---------- .zip mínimo (para el archivo que exporta Polycam) ---------- */
export async function unzipFirst(buf,re){const r=await unzipModel(buf,re);return r}
async function unzipModel(buf,re=/\.(glb|gltf)$/i){const v=new DataView(buf),u8=new Uint8Array(buf);let eo=-1;
  for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--)if(v.getUint32(i,true)===0x06054b50){eo=i;break}
  if(eo<0)throw new Error('zip');const n=v.getUint16(eo+10,true);let p=v.getUint32(eo+16,true);const files=[];
  for(let k=0;k<n;k++){const meth=v.getUint16(p+10,true),csz=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),off=v.getUint32(p+42,true),name=new TextDecoder().decode(u8.subarray(p+46,p+46+nl));files.push({name,meth,csz,off});p+=46+nl+xl+cl}
  const f=files.find(f=>/\.glb$/i.test(f.name)&&re.test(f.name))||files.find(f=>re.test(f.name)&&!/(^|\/)__MACOSX\//.test(f.name));if(!f)throw new Error('sin modelo');
  const lnl=v.getUint16(f.off+26,true),lxl=v.getUint16(f.off+28,true),data=u8.subarray(f.off+30+lnl+lxl,f.off+30+lnl+lxl+f.csz);
  if(f.meth===0)return {name:f.name,buf:data.slice().buffer};
  const ds=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return {name:f.name,buf:await new Response(ds).arrayBuffer()}}

const loader=new GLTFLoader();
const parse=buf=>new Promise((res,rej)=>loader.parse(buf,'',res,rej));
function prep(scene){scene.traverse(o=>{if(o.isMesh){const m=Array.isArray(o.material)?o.material[0]:o.material;
  o.material=new THREE.MeshBasicMaterial({map:m&&m.map||null,color:m&&m.map?0xffffff:(m&&m.color?m.color:0xcccccc),side:THREE.DoubleSide})}});return scene}
// muro: parte maciza desde el suelo y, encima, cristal o varillas con travesaños
function muro3d(grp0,i,ew,ed,rd=0){const grp=new THREE.Group();grp.position.set(i.x/100+ew/2,0,i.y/100+ed/2);grp.rotation.y=rd;grp0.add(grp);const H=i.h/100,mh=Math.min(H,Math.max(0,(i.mh??i.h)/100)),cx=0,cz=0,hz=ew>=ed,len=hz?ew:ed;
  const caja=(sx,sy,sz,y,mat,dx=0,dz=0)=>{const g=new THREE.BoxGeometry(sx,sy,sz),m=new THREE.Mesh(g,mat);m.position.set(cx+dx,y,cz+dz);grp.add(m);return m};
  const metal=new THREE.MeshLambertMaterial({color:0x2E3438}),r=.018;
  if(mh>.005){const m=caja(ew,mh,ed,mh/2,new THREE.MeshLambertMaterial({color:i.color?new THREE.Color(i.color):0xE7E3DB}));const l=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:0x26302B,transparent:true,opacity:.35}));l.position.copy(m.position);grp.add(l)}
  const up=H-mh;if(up<=.005)return;
  if(i.arr!=='varillas')caja(hz?ew:.012,up,hz?.012:ed,mh+up/2,new THREE.MeshLambertMaterial({color:0xA9D3E6,transparent:true,opacity:.3,side:THREE.DoubleSide,depthWrite:false}));
  caja(hz?ew:r,r,hz?r:ed,H-r/2,metal);if(!mh)caja(hz?ew:r,r,hz?r:ed,r/2,metal);
  [-len/2+r/2,len/2-r/2].forEach(t=>caja(r,up,r,mh+up/2,metal,hz?t:0,hz?0:t));
  const sep=((i.vsep||(i.arr==='varillas'?12:0))/100);if(sep>0){const n=Math.max(1,Math.round(len/sep));for(let k=1;k<n;k++){const t=-len/2+len*k/n;caja(.012,up,.012,mh+up/2,metal,hz?t:0,hz?0:t)}}
  String(i.trav||'').split(/[,; ]+/).map(Number).filter(v=>v/100>mh&&v/100<H).forEach(v=>caja(hz?ew:r,r,hz?r:ed,v/100,metal))}

// suelo: altura por debajo de la cual queda el 3 % de los vértices (evita el ruido de abajo)
function floorY(scene){const ys=[];scene.updateMatrixWorld(true);const v=new THREE.Vector3();
  scene.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position,st=Math.max(1,Math.floor(a.count/40000));for(let i=0;i<a.count;i+=st){v.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);ys.push(v.y)}});
  ys.sort((a,b)=>a-b);return ys[Math.floor(ys.length*.03)]||0}

const cache=new Map(); // id → {scene,bb,floor}
async function modelo(id){if(cache.has(id))return cache.get(id);const r=await get(id);if(!r)throw new Error('no está');
  const g=await parse(r.buf),sc=prep(g.scene),bb=new THREE.Box3().setFromObject(sc),m={scene:sc,bb,floor:r.floor??floorY(sc)};cache.set(id,m);return m}

/** Abre un archivo elegido por el usuario y lo guarda. Devuelve los datos que guarda el espacio. */
export async function importar(file){let buf=await file.arrayBuffer(),name=file.name;
  if(/\.zip$/i.test(name)||new DataView(buf).getUint32(0,true)===0x04034b50){const z=await unzipModel(buf);buf=z.buf;name=z.name}
  const g=await parse(buf),sc=prep(g.scene),bb=new THREE.Box3().setFromObject(sc),floor=floorY(sc),id='scan_'+Date.now().toString(36);
  await put(id,{buf,name,floor,added:Date.now()});cache.set(id,{scene:sc,bb,floor});
  const s=bb.getSize(new THREE.Vector3());
  return {id,minX:Math.round(bb.min.x*1000)/1000,minZ:Math.round(bb.min.z*1000)/1000,nombre:name.replace(/\.(glb|gltf)$/i,''),ancho:Math.round(s.x*100),fondo:Math.round(s.z*100),alto:Math.round((bb.max.y-floor)*100)}}

/** Vista desde arriba cortada a «corte» metros sobre el suelo. Devuelve URL de imagen y su tamaño en cm. */
export async function planta(id,corte=1.3){const key=id+':top:'+corte;const old=await get(id+':top');
  if(old&&old.key===key)return {url:URL.createObjectURL(old.blob),w:old.w,h:old.h};
  const m=await modelo(id),bb=m.bb,W=bb.max.x-bb.min.x,H=bb.max.z-bb.min.z,px=Math.min(2048,Math.round(Math.max(W,H)*180)),cw=Math.round(px*W/Math.max(W,H)),ch=Math.round(px*H/Math.max(W,H));
  const r=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});r.setPixelRatio(1);r.setSize(cw,ch,false);r.setClearColor(0x000000,0);
  r.localClippingEnabled=true;r.clippingPlanes=[new THREE.Plane(new THREE.Vector3(0,-1,0),m.floor+corte)];
  const sc=new THREE.Scene();sc.add(m.scene);
  const cam=new THREE.OrthographicCamera(bb.min.x,bb.max.x,-bb.min.z,-bb.max.z,.01,100);cam.position.set(0,bb.max.y+1,0);cam.up.set(0,0,-1);cam.lookAt(0,-100,0);
  // con up = -z, la parte de arriba de la imagen es z mínima: x de la imagen = x, y de la imagen = z
  cam.left=bb.min.x;cam.right=bb.max.x;cam.top=-bb.min.z;cam.bottom=-bb.max.z;cam.updateProjectionMatrix();
  r.render(sc,cam);const blob=await new Promise(res=>r.domElement.toBlob(res,'image/png'));sc.remove(m.scene);r.dispose();r.forceContextLoss?.();
  const w=Math.round(W*100),h=Math.round(H*100);await put(id+':top',{key,blob,w,h});return {url:URL.createObjectURL(blob),w,h}}

/* ---------- vista 3D ---------- */
const KCOL={seat:0x8FB5A2,chair:0x8FB5A2,table:0xC9A57A,dining:0xC9A57A,desk:0xC9A57A,night:0xC9A57A,bed:0xB7AEDA,store:0xB9B9D3,tv:0x9C9CC0,lamp:0xF2D48A,rug:0xE9DCC8,curtain:0xD9C6DE,plant:0x7FB069,deco:0xCCD3D8,fixed:0xBFC4C1,wall:0xE7E3DB};
/**
 * Muestra en «el» el espacio en 3D: paredes y muebles del plano y, si hay, el escaneo colocado debajo.
 * map(xcm,ycm) → coordenadas del escaneo (m) según cómo se haya colocado en la planta.
 */
export async function ver3d(el,e,opts){
  const w=el.clientWidth,h=el.clientHeight,r=new THREE.WebGLRenderer({antialias:true});r.setPixelRatio(Math.min(2,devicePixelRatio));r.setSize(w,h);el.innerHTML='';el.appendChild(r.domElement);
  const sc=new THREE.Scene();sc.background=new THREE.Color(0xF4F5F1);sc.add(new THREE.HemisphereLight(0xffffff,0xc8c2b8,2.2));const dl=new THREE.DirectionalLight(0xffffff,1.4);dl.position.set(3,6,2);sc.add(dl);
  const cam=new THREE.PerspectiveCamera(55,w/h,.05,200),ctl=new OrbitControls(cam,r.domElement);ctl.enableDamping=true;
  const L=e.L/100,W=e.W/100,H=e.H/100,grp=new THREE.Group();sc.add(grp);
  let scanObj=null;
  if(opts.scan){try{const m=await modelo(opts.scan.id);scanObj=m.scene;
      // la planta del escaneo se colocó con: x = (X-minX)*100, y = (Z-minZ)*100, girado «rot» en torno al centro de la imagen y movido dx,dy
      const s=opts.scan,bb=m.bb,cx=(bb.max.x-bb.min.x)/2,cz=(bb.max.z-bb.min.z)/2;
      const holder=new THREE.Group(),inner=new THREE.Group();inner.add(scanObj);inner.position.set(-bb.min.x-cx,-m.floor,-bb.min.z-cz);
      holder.add(inner);holder.rotation.y=-(s.rot||0)*Math.PI/180;holder.position.set((s.dx||0)/100+cx,0,(s.dy||0)/100+cz);sc.add(holder)}catch(x){console.warn(x)}}
  // suelo y paredes del plano
  if(!scanObj){const fl=new THREE.Mesh(new THREE.PlaneGeometry(L,W),new THREE.MeshLambertMaterial({color:0xD8C4A8}));fl.rotation.x=-Math.PI/2;fl.position.set(L/2,0,W/2);grp.add(fl)}
  const wallM=new THREE.MeshLambertMaterial({color:new THREE.Color(e.color||'#EBE6DC'),transparent:true,opacity:scanObj?.12:.55,side:THREE.DoubleSide,depthWrite:false});
  [[L/2,0,L,'t'],[L/2,W,L,'b'],[0,W/2,W,'l'],[L,W/2,W,'r']].forEach(([x,z,len,s])=>{const g=new THREE.Mesh(new THREE.BoxGeometry(s==='t'||s==='b'?len:.08,H,s==='t'||s==='b'?.08:len),wallM);g.position.set(x,H/2,z);grp.add(g)});
  // puertas, ventanas y huecos en las paredes
  (e.aberturas||[]).forEach(a=>{const hz=a.lado==='t'||a.lado==='b',an=a.ancho/100,z0=a.tipo==='ventana'?(a.antepecho||90)/100:0,al=Math.min((a.alto||(a.tipo==='ventana'?120:203))/100,H-z0),c=(a.pos+a.ancho/2)/100;
    const col=a.tipo==='ventana'?0x9CC7DD:a.tipo==='puerta'?0x8B6B4E:0x2B332F,m=new THREE.Mesh(new THREE.BoxGeometry(hz?an:.12,al,hz?.12:an),new THREE.MeshLambertMaterial({color:col,transparent:a.tipo==='ventana',opacity:a.tipo==='ventana'?.75:1,side:THREE.DoubleSide}));
    m.position.set(hz?c:(a.lado==='l'?0:L),z0+al/2,hz?(a.lado==='t'?0:W):c);grp.add(m);
    const fr=new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),new THREE.LineBasicMaterial({color:0xF4F5F1}));fr.position.copy(m.position);grp.add(fr)});
  const edge=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(L,H,W)),new THREE.LineBasicMaterial({color:0x24312C}));edge.position.set(L/2,H/2,W/2);grp.add(edge);
  // muebles como volúmenes con su color
  const showItems=opts.items!==false;
  if(showItems)e.items.filter(i=>i.st!=='quitar').forEach(i=>{const k=opts.kind(i),rq=((Math.round((i.rot||0)/90)*90)%360+360)%360,rd=-(((((i.rot||0)%360)+360)%360-rq+540)%360-180)*Math.PI/180,ew=(rq%180?i.d:i.w)/100,ed=(rq%180?i.w:i.d)/100,hh=Math.max(.01,i.h/100);
    if(k==='wall'){muro3d(grp,i,ew,ed,rd);return}
    const col=i.color?new THREE.Color(i.color):new THREE.Color(KCOL[k]||0xcccccc);
    const geo=k==='lamp'||k==='plant'?new THREE.CylinderGeometry(Math.min(ew,ed)/2,Math.min(ew,ed)/2*(k==='plant'?.6:.3),hh,24):new THREE.BoxGeometry(ew,hh,ed);
    const base={color:col,transparent:!!scanObj,opacity:scanObj?.45:1};let mat=new THREE.MeshLambertMaterial(base);
    const tu=opts.tex&&opts.tex(i);if(tu&&!(k==='lamp'||k==='plant')){const tx=new THREE.TextureLoader().load(tu);tx.colorSpace=THREE.SRGBColorSpace;const fm=new THREE.MeshLambertMaterial({...base,color:0xffffff,map:tx});
      // caras de BoxGeometry: +x, -x, +y, -y, +z, -z. El frente según el giro: 0 → -z, 90 → +x, 180 → +z, 270 → -x
      const fi={0:5,90:0,180:4,270:1}[rq];mat=[0,1,2,3,4,5].map(n=>n===fi?fm:(n===2&&k==='rug'?fm:new THREE.MeshLambertMaterial(base)))}
    else if(tu){const tx=new THREE.TextureLoader().load(tu);tx.colorSpace=THREE.SRGBColorSpace;mat=new THREE.MeshLambertMaterial({...base,color:0xffffff,map:tx})}
    const m=new THREE.Mesh(geo,mat);m.position.set(i.x/100+ew/2,hh/2+(opts.z?opts.z(i):0)/100,i.y/100+ed/2);m.rotation.y=rd;grp.add(m);
    const ed2=new THREE.LineSegments(new THREE.EdgesGeometry(geo),new THREE.LineBasicMaterial({color:0x26302B,transparent:true,opacity:.35}));ed2.position.copy(m.position);ed2.rotation.y=rd;grp.add(ed2)});
  cam.position.set(L/2+Math.max(L,W)*.2,Math.max(L,W)*.9,W/2+Math.max(L,W)*.95);ctl.target.set(L/2,0,W/2);ctl.update();
  // corte del techo: en las vistas general y desde arriba se quita lo que pasa de 2 m
  const cutPlane=new THREE.Plane(new THREE.Vector3(0,-1,0),2.0);r.localClippingEnabled=true;const setCut=on=>{r.clippingPlanes=on&&scanObj?[cutPlane]:[]};setCut(true);
  let run=true;const loop=()=>{if(!run)return;ctl.update();r.render(sc,cam);requestAnimationFrame(loop)};loop();
  const ro=new ResizeObserver(()=>{const w=el.clientWidth,h=el.clientHeight;if(!w||!h)return;r.setSize(w,h);cam.aspect=w/h;cam.updateProjectionMatrix()});ro.observe(el);
  return {
    vista(v){const c=new THREE.Vector3(L/2,0,W/2);if(v==='arriba')cam.position.set(c.x,Math.max(L,W)*1.6,c.z+.01);else if(v==='dentro'){cam.position.set(L*.15,1.6,W*.85);ctl.target.set(L*.7,1.2,W*.3)}else cam.position.set(c.x+Math.max(L,W)*.2,Math.max(L,W)*.9,c.z+Math.max(L,W)*.95);if(v!=='dentro')ctl.target.copy(c);setCut(v!=='dentro');ctl.update()},
    dispose(){run=false;ro.disconnect();ctl.dispose();if(scanObj&&scanObj.parent)scanObj.parent.remove(scanObj);r.dispose();r.forceContextLoss?.();el.innerHTML=''}};
}
