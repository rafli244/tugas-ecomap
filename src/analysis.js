import { collection } from './data.js';
import { buffer } from '@turf/buffer';

// Pendekatan proyeksi lokal equirectangular, cocok untuk area survei kecil dekat ekuator.
// Koordinat dalam meter, bukan selisih derajat. Jarak antar titik memakai Haversine.
const R=6371008.8, RAD=Math.PI/180;
export const defaults=Object.freeze({densityRadius:1000, minDensity:5, tpsRadius:1000, roadRadius:300});
export function haversine(a,b){
  const dlat=(b[1]-a[1])*RAD,dlon=(b[0]-a[0])*RAD;
  const h=Math.sin(dlat/2)**2+Math.cos(a[1]*RAD)*Math.cos(b[1]*RAD)*Math.sin(dlon/2)**2;
  return 2*R*Math.asin(Math.sqrt(Math.min(1,h)));
}
function toLocal(c,origin){return [(c[0]-origin[0])*RAD*R*Math.cos(origin[1]*RAD),(c[1]-origin[1])*RAD*R];}
function segmentDistance(a,b){
  const dx=b[0]-a[0],dy=b[1]-a[1],len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,-(a[0]*dx+a[1]*dy)/len)):0;
  return Math.hypot(a[0]+t*dx,a[1]+t*dy);
}
export function pointLineDistance(p,line){
  let min=Infinity,prev=toLocal(line[0],p);
  for(let i=1;i<line.length;i++){const next=toLocal(line[i],p);min=Math.min(min,segmentDistance(prev,next));prev=next;}
  return min;
}
export function normalizeParams(params={}){
  const p={...defaults,...params};
  for(const key of Object.keys(defaults))if(!Number.isFinite(p[key])||p[key]<=0)throw Error('Parameter analisis harus lebih dari nol.');
  if(!Number.isInteger(p.minDensity))throw Error('Batas jumlah titik harus bilangan bulat.');
  return p;
}
export function analyze(survey,roads,params={}){
  const p=normalizeParams(params);
  const tps=survey.features.filter(f=>f.properties.category==='tps');
  const waste=survey.features.filter(f=>['waste','illegal'].includes(f.properties.category));
  if(!tps.length||!roads.features.length) throw Error('Data TPS atau jalan kosong.');
  const results=waste.map(f=>{
    const coords=f.geometry.coordinates;
    const count=waste.filter(w=>haversine(coords,w.geometry.coordinates)<=p.densityRadius).length;
    let nearestTPS=tps[0],distanceTPS=Infinity;
    for(const t of tps){const d=haversine(coords,t.geometry.coordinates);if(d<distanceTPS){distanceTPS=d;nearestTPS=t;}}
    let nearestRoad=roads.features[0],distanceRoad=Infinity;
    for(const road of roads.features){const d=pointLineDistance(coords,road.geometry.coordinates);if(d<distanceRoad){distanceRoad=d;nearestRoad=road;}}
    const dense=count>=p.minDensity, outside=distanceTPS>p.tpsRadius, nearRoad=distanceRoad<=p.roadRadius;
    const score=Number(dense)+Number(outside)+Number(nearRoad);
    const priority=score===3?'tinggi':score===2?'sedang':'rendah';
    const density=dense?'tinggi':count>=Math.ceil(p.minDensity/2)?'sedang':'rendah';
    const reason=[dense?'Konsentrasi tinggi':'Konsentrasi belum tinggi',outside?'di luar jangkauan TPS tercatat':'dalam jangkauan TPS tercatat',nearRoad?'dekat jalan utama':'jauh dari jalan utama'].join('; ');
    return {...f,properties:{...f.properties,count,nearestTPS:nearestTPS.properties.Name,distanceTPS,nearestRoad:nearestRoad.properties.name||'Tanpa nama',roadClass:nearestRoad.properties.highway,distanceRoad,dense,outside,nearRoad,density,score,priority,reason}};
  });
  results.sort((a,b)=>b.properties.score-a.properties.score||b.properties.count-a.properties.count||a.properties.OID-b.properties.OID);
  return {params:p,features:results,stats:{total:results.length,high:results.filter(f=>f.properties.priority==='tinggi').length,medium:results.filter(f=>f.properties.priority==='sedang').length,low:results.filter(f=>f.properties.priority==='rendah').length,inside:results.filter(f=>!f.properties.outside).length,outside:results.filter(f=>f.properties.outside).length,nearRoad:results.filter(f=>f.properties.nearRoad).length,dense:results.filter(f=>f.properties.dense).length}};
}
// Buffer visual dengan Turf, hasil klasifikasi menggunakan jarak aktual.
export function makeBuffers(features,radius,steps=8){
  const buffered=buffer(collection(features),radius,{units:'meters',steps});
  return buffered?.type==='FeatureCollection'?buffered:collection(buffered?[buffered]:[]);
}
