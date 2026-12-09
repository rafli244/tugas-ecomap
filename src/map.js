import 'ol/ol.css';
import Map from 'ol/Map.js';
import View from 'ol/View.js';
import TileLayer from 'ol/layer/Tile.js';
import VectorLayer from 'ol/layer/Vector.js';
import OSM from 'ol/source/OSM.js';
import VectorSource from 'ol/source/Vector.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import Overlay from 'ol/Overlay.js';
import {Style,Stroke,Fill,Circle as CircleStyle} from 'ol/style.js';
import {fromLonLat} from 'ol/proj.js';
import {defaults as defaultControls,FullScreen,ScaleLine} from 'ol/control.js';
import {collection,categoryLabels} from './data.js';
import {makeBuffers} from './analysis.js';

export const layerSpecs=[
  ['tps','TPS eksisting','#15803d',true],['illegal','TPS-IL','#9333ea',true],['waste','Titik sampah','#f59e0b',true],['unknown','Titik belum terklasifikasi','#64748b',false],
  ['roads','Jalan utama','#2563eb',true],['tpsBuffer','Buffer TPS','#22c55e',true],['roadBuffer','Buffer jalan','#38bdf8',false],['density','Kepadatan titik sampah','#7c3aed',false],['recommendations','Prioritas rekomendasi','#e11d48',true]
];
const colors={tinggi:'#dc2626',sedang:'#eab308',rendah:'#16a34a'};
const fmt=new GeoJSON();
const pointStyle=(color,radius=6,stroke='#fff',width=2)=>new Style({image:new CircleStyle({radius,fill:new Fill({color}),stroke:new Stroke({color:stroke,width})})});
const distanceLabel=m=>m>=1000?`${(m/1000).toFixed(2)} km`:`${Math.round(m)} m`;
const escape=s=>String(s??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createMap(target,survey,roads,initial){
  const vector={};
  const sources={};
  const styles={
    tps:pointStyle('#15803d',9), illegal:pointStyle('#9333ea',7),waste:pointStyle('#f59e0b',6),unknown:pointStyle('#64748b',5),
    roads:f=>new Style({stroke:new Stroke({color:({trunk:'#1e3a8a',primary:'#2563eb',secondary:'#60a5fa'})[f.get('highway')],width:f.get('highway')==='trunk'?3:2})}),
    tpsBuffer:new Style({fill:new Fill({color:'rgba(22,163,74,0.13)'}),stroke:new Stroke({color:'#16a34a',width:1.5})}),
    roadBuffer:new Style({fill:new Fill({color:'rgba(56,189,248,0.09)'}),stroke:new Stroke({color:'rgba(14,165,233,0.22)',width:0.8})}),
    density:f=>pointStyle(colors[f.get('density')],Math.min(19,5+f.get('count')*2),'rgba(255,255,255,0.9)',1),
    recommendations:f=>new Style({image:new CircleStyle({radius:f.get('priority')==='tinggi'?12:9,fill:new Fill({color:'rgba(255,255,255,0.15)'}),stroke:new Stroke({color:colors[f.get('priority')],width:3})})})
  };
  for(const [key,label,,visible] of layerSpecs){sources[key]=new VectorSource();vector[key]=new VectorLayer({source:sources[key],style:styles[key],visible,properties:{key,title:label}});}
  const replace=(key,fc)=>{sources[key].clear();sources[key].addFeatures(fmt.readFeatures(fc,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}));};
  for(const key of ['tps','illegal','waste','unknown'])replace(key,collection(survey.features.filter(f=>f.properties.category===key)));
  replace('roads',roads);
  const basemap=new TileLayer({source:new OSM()});
  const map=new Map({target,layers:[basemap,...['roadBuffer','tpsBuffer','roads','density','tps','illegal','waste','unknown','recommendations'].map(k=>vector[k])],view:new View({center:fromLonLat([101.46,.53]),zoom:12}),controls:defaultControls().extend([new FullScreen(),new ScaleLine()])});
  const popup=document.createElement('div');popup.className='map-popup';popup.hidden=true;document.body.append(popup);
  const overlay=new Overlay({element:popup,positioning:'bottom-center',offset:[0,-15],autoPan:{animation:{duration:200}}});map.addOverlay(overlay);
  let current=initial,roadBufferRadius=null,roadFilter='all',pointFilter='all';
  function showPopup(coordinate,html){popup.innerHTML='<button class="popup-close" aria-label="Tutup">×</button>'+html;popup.hidden=false;overlay.setPosition(coordinate);popup.querySelector('button').onclick=closePopup;}
  function closePopup(){popup.hidden=true;overlay.setPosition(undefined);}
  function info(f){const p=f.getProperties(),actual=current.features.find(x=>x.properties.OID===p.OID)?.properties;
    if(p.OID!==undefined){return `<strong>${escape(p.Name)}</strong><small>OID ${p.OID} · ${escape(categoryLabels[p.category])}</small>${actual?`<dl><dt>Kepadatan</dt><dd>${actual.count} titik</dd><dt>TPS terdekat</dt><dd>${escape(actual.nearestTPS)} · ${distanceLabel(actual.distanceTPS)}</dd><dt>Jalan terdekat</dt><dd>${escape(actual.nearestRoad)} · ${distanceLabel(actual.distanceRoad)}</dd><dt>Prioritas</dt><dd>${escape(actual.priority)}</dd></dl>`:''}`;}
    if(p.highway)return `<strong>${escape(p.name||'Jalan tanpa nama')}</strong><small>Kelas: ${escape(p.highway)}</small>`;
    return '<strong>Zona buffer</strong><small>Visualisasi jarak analisis</small>';
  }
  map.on('singleclick',e=>{const hit=map.forEachFeatureAtPixel(e.pixel,(f,l)=>l?.get('key')&&!['roadBuffer','tpsBuffer'].includes(l.get('key'))?f:undefined,{hitTolerance:5});hit?showPopup(e.coordinate,info(hit)):closePopup();});
  map.on('pointermove',e=>map.getTargetElement().style.cursor=map.hasFeatureAtPixel(e.pixel,{hitTolerance:3,layerFilter:l=>!['roadBuffer','tpsBuffer'].includes(l.get('key'))})?'pointer':'');
  function filteredRoads(){return roads.features.filter(f=>roadFilter==='all'||f.properties.highway===roadFilter);}
  function bufferRoad(){if(roadBufferRadius===current.params.roadRadius)return;replace('roadBuffer',makeBuffers(filteredRoads(),current.params.roadRadius,4));roadBufferRadius=current.params.roadRadius;}
  function applyPointFilter(){const rows=current.features.filter(f=>pointFilter==='all'||f.properties.priority===pointFilter);replace('recommendations',collection(rows));}
  function update(result){closePopup();current=result;replace('tpsBuffer',makeBuffers(survey.features.filter(f=>f.properties.category==='tps'),result.params.tpsRadius,16));replace('density',collection(result.features));applyPointFilter();if(vector.roadBuffer.getVisible())bufferRoad();}
  function fit(){map.updateSize();const ext=fmt.readFeatures(survey,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'}).reduce((a,f)=>{const e=f.getGeometry().getExtent();return [Math.min(a[0],e[0]),Math.min(a[1],e[1]),Math.max(a[2],e[2]),Math.max(a[3],e[3])];},[Infinity,Infinity,-Infinity,-Infinity]);map.getView().fit(ext,{padding:[40,40,40,40],maxZoom:15,duration:250});}
  function focus(id){const f=survey.features.find(x=>x.properties.OID===Number(id));if(!f)return false;const coordinate=fromLonLat(f.geometry.coordinates);map.getView().animate({center:coordinate,zoom:17,duration:350});showPopup(coordinate,info(fmt.readFeature(f,{dataProjection:'EPSG:4326',featureProjection:'EPSG:3857'})));return true;}
  update(initial);
  return {map,fit,focus,update,closePopup,setBasemapVisible(visible){basemap.setVisible(visible);},setVisible(key,visible){closePopup();if(key==='roadBuffer'&&visible)bufferRoad();vector[key].setVisible(visible);},setPriority(value){closePopup();pointFilter=value;applyPointFilter();},setRoadClass(value){closePopup();roadFilter=value;replace('roads',collection(filteredRoads()));roadBufferRadius=null;if(vector.roadBuffer.getVisible())bufferRoad();},setOpacity(v){vector.tpsBuffer.setOpacity(v);vector.roadBuffer.setOpacity(v);},resize(){map.updateSize();}};
}
