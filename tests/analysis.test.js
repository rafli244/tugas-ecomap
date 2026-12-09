import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {convertSurvey,validateRoads} from '../src/data.js';
import {analyze,haversine,pointLineDistance,makeBuffers} from '../src/analysis.js';
const load=name=>JSON.parse(readFileSync(new URL('../public/data/'+name,import.meta.url),'utf8'));
const survey=convertSurvey(load('survey(1).json')),roads=validateRoads(load('export.geojson'));
test('audit data survei dan geometri jalan',()=>{
  assert.equal(survey.features.length,28);assert.equal(roads.features.length,679);
  for(const [key,n] of Object.entries({tps:5,illegal:6,waste:16,unknown:1}))assert.equal(survey.features.filter(f=>f.properties.category===key).length,n);
  for(const [key,n] of Object.entries({trunk:62,primary:418,secondary:199}))assert.equal(roads.features.filter(f=>f.properties.highway===key).length,n);
});
test('jarak metrik dan jarak ke bagian tengah segmen',()=>{
  assert.ok(Math.abs(haversine([101,0],[101,.01])-1111.95)<1);
  assert.ok(pointLineDistance([101,0],[[100.99,0],[101.01,0]])<.01);
  assert.ok(Math.abs(pointLineDistance([101,.001],[[100.99,0],[101.01,0]])-111.195)<1);
});
test('skenario default sesuai perhitungan awal dan OID unik',()=>{
  const result=analyze(survey,roads);assert.equal(result.stats.total,22);assert.equal(result.stats.high,8);assert.equal(result.stats.medium,11);assert.equal(result.stats.low,3);assert.equal(result.stats.inside,2);assert.equal(result.stats.outside,20);assert.equal(result.stats.nearRoad,21);assert.equal(result.stats.dense,8);
  assert.deepEqual(result.features.filter(f=>f.properties.priority==='tinggi').map(f=>f.properties.OID).sort((a,b)=>a-b),[18,20,21,22,23,24,25,26]);
  const f=result.features.find(f=>f.properties.OID===21).properties;assert.equal(f.count,7);assert.ok(Math.abs(f.distanceTPS-9671)<5);assert.ok(Math.abs(f.distanceRoad-12)<2);
});
test('parameter baru benar-benar mengubah hasil',()=>{
  let result=analyze(survey,roads,{minDensity:8});assert.equal(result.stats.high,0);
  result=analyze(survey,roads,{roadRadius:10});assert.ok(result.stats.high<8);
  assert.throws(()=>analyze(survey,roads,{densityRadius:0}));
});
test('buffer TPS dan jalan dibuat sebagai poligon',()=>{
  const tps=makeBuffers(survey.features.filter(f=>f.properties.category==='tps'),1000,8);assert.equal(tps.features.length,5);assert.ok(tps.features.every(f=>['Polygon','MultiPolygon'].includes(f.geometry.type)));
  const road=makeBuffers(roads.features,300,4);assert.equal(road.features.length,679);assert.ok(road.features.every(f=>['Polygon','MultiPolygon'].includes(f.geometry.type)));
});

for (const [label,params,expected] of [
  ['radius kepadatan 500 m',{densityRadius:500},[0,19,3,20,21]],
  ['batas kepadatan 8 titik',{minDensity:8},[0,19,3,20,21]],
  ['jangkauan TPS 10000 m',{tpsRadius:10000},[2,9,11,6,21]],
  ['jarak jalan 10 m',{roadRadius:10},[5,7,10,20,10]],
  ['skenario gabungan',{densityRadius:500,minDensity:3,tpsRadius:2000,roadRadius:100},[7,7,8,15,17]],
]) test('regresi skenario: '+label,()=>{
  const {stats:s,features}=analyze(survey,roads,params);
  assert.deepEqual([s.high,s.medium,s.low,s.outside,s.nearRoad],expected);
  assert.equal(s.high+s.medium+s.low,s.total);
  for(const {properties:p} of features){
    assert.equal(p.score,Number(p.dense)+Number(p.outside)+Number(p.nearRoad));
    assert.equal(p.priority,p.score===3?'tinggi':p.score===2?'sedang':'rendah');
  }
});

test('parameter non-finite dan pecahan jumlah titik ditolak',()=>{
  for(const params of [{densityRadius:NaN},{tpsRadius:Infinity},{roadRadius:-1},{minDensity:2.5}])
    assert.throws(()=>analyze(survey,roads,params));
});
