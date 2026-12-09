// Atribut asli dipertahankan; kategori diturunkan dari label survei.
export const categoryLabels = {tps:'TPS eksisting',illegal:'TPS-IL',waste:'Titik sampah',unknown:'Belum terklasifikasi'};
export function classify(name='') {
  name=String(name).trim();
  if (/^TPS-IL\b/i.test(name)) return 'illegal';
  if (/^TPS\s*\d*$/i.test(name)) return 'tps';
  if (/^Sampah\b/i.test(name)) return 'waste';
  return 'unknown';
}
export const collection = features => ({type:'FeatureCollection',features});
export function convertSurvey(raw) {
  if(raw.geometryType!=='esriGeometryPoint' || raw.spatialReference?.wkid!==4326 || !Array.isArray(raw.features)) throw Error('Format survei atau CRS tidak sesuai.');
  const ids=new Set();
  return collection(raw.features.map(({attributes:a,geometry:g})=>{
    if(!Number.isFinite(g?.x)||!Number.isFinite(g?.y)||Math.abs(g.x)>180||Math.abs(g.y)>90) throw Error('Koordinat tidak valid: '+a?.OID);
    if(!Number.isInteger(a?.OID)||ids.has(a.OID)) throw Error('OID tidak valid/duplikat: '+a?.OID);
    ids.add(a.OID);
    return {type:'Feature',id:a.OID,properties:{...a,category:classify(a.Name)},geometry:{type:'Point',coordinates:[g.x,g.y]}};
  }));
}
export function validateRoads(raw){
  if(raw?.type!=='FeatureCollection'||!Array.isArray(raw.features)) throw Error('Format jalan tidak sesuai.');
  const ids=new Set();
  for(const item of raw.features){
    if(item.geometry?.type!=='LineString'||item.geometry.coordinates.length<2||!item.geometry.coordinates.every(c=>Number.isFinite(c[0])&&Number.isFinite(c[1])&&Math.abs(c[0])<=180&&Math.abs(c[1])<=90)) throw Error('Geometri jalan tidak valid.');
    if(!['trunk','primary','secondary'].includes(item.properties?.highway)) throw Error('Kelas jalan tidak dikenali.');
    const id=item.properties['@id']; if(!id||ids.has(id)) throw Error('ID jalan tidak valid/duplikat.'); ids.add(id);
  }
  return raw;
}
export async function loadData(){
  const base=import.meta.env.BASE_URL;
  const results=await Promise.all(['survey(1).json','export.geojson'].map(async f=>{const r=await fetch(base+'data/'+f);if(!r.ok)throw Error('Gagal membaca '+f);return r.json();}));
  return {survey:convertSurvey(results[0]),roads:validateRoads(results[1])};
}
