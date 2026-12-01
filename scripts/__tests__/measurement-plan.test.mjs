import assert from 'node:assert/strict';
import {PLAN} from '../figma-atoms/plan.mjs';
import {scope,scopePlan} from '../figma-atoms/project-scope.mjs';
import {buildAnatomyNode} from '../contracts/emit-contracts.mjs';
import {readFileSync} from 'node:fs';
import {buildOps} from '../contracts/figma/derive-ops.mjs';
import {DEFAULT_COMPONENT_CONFIG} from '../contracts/figma/component-config.mjs';
for(const project of ['altitude','southleft']) {
 const cards=scopePlan(PLAN,scope(project)).filter(x=>x.tag==='al-card');
 assert.equal(cards.length,1,`${project} must select exactly its own card implementation`);
 assert.equal(Boolean(cards[0].brandOnly),project==='southleft');
}
const base=scopePlan(PLAN,scope('altitude'));
for(const name of ['dialog','drawer','popover','tooltip']) {
 assert.ok(base.find(x=>x.tag===`al-${name}`).cases.every(c=>c.measureRoot===`.al-c-${name}__container`));
}
const full=buildAnatomyNode({tag:'div',computed:{display:'flex'},authored:{width:'100%'},kids:[]});
assert.equal(full.layout.fillInline,true);
const hug=buildAnatomyNode({tag:'div',computed:{display:'flex'},authored:{width:'max-content'},kids:[]});
assert.equal(hug.layout.fillInline,undefined);
assert.deepEqual(base.find(x=>x.tag==='al-drawer').cases.map(c=>c.attrs.alignment),[undefined,'right']);
const text=buildAnatomyNode({tag:'span',text:'Example',computed:{fs:12,lh:20,ff:'Public Sans',fw:'400'},kids:[]});
assert.equal(text.fsPx,12); assert.equal(text.lhPx,20); assert.equal(text.ffCss,'Public Sans');
const border=buildAnatomyNode({tag:'div',computed:{bw4:[0,0,1,0]},kids:[]});
assert.deepEqual(border.bw4,[0,0,1,0]);
const dialog=JSON.parse(readFileSync(new URL('../../.altitude/contracts/altitude/al-dialog.contract.json',import.meta.url)));
const axesFor=slot=>buildOps(dialog,{config:{...DEFAULT_COMPONENT_CONFIG,caseAxes:[{dimension:'Footer',slot,property:'Footer'}]}}).axes;
assert.ok(axesFor('footer').some(a=>a.name==='Footer'));
assert.ok(!axesFor('invented-slot').some(a=>a.name==='Footer'));
// Pinned viewports and deeper walks are opt-in per case: exactly the altitude
// organism breakpoints carry them (header, footer and the side nav, whose box
// is a different element below lg), so every other case renders on the ordinary
// 1440 page and measures byte-identically to before.
const pinned=base.flatMap(x=>x.cases.filter(c=>c.viewport||c.maxDepth).map(c=>`${x.tag}|${c.id}|${c.viewport}|${c.maxDepth}`));
assert.deepEqual(pinned.filter(s=>!/^al-(header|footer|side-nav)\|/.test(s)),[]);
assert.deepEqual(base.find(x=>x.tag==='al-footer').cases.map(c=>[c.id,c.viewport,c.fillWidth]),
 [['Breakpoint=Desktop',1440,1440],['Breakpoint=Tablet',768,768],['Breakpoint=Mobile',350,350]]);
// The Breakpoint axis is backed by the MEASURED viewport (derive-ops viewportsOf),
// never by a name: a dimension fans out only when every case records one, one
// distinct viewport per value, widest first.
const leaf={tag:'div',layout:{display:'block'},tokens:{},children:[]};
const organism=(vps)=>({id:'al-x',name:'X',props:[],slots:[],states:[],anatomyCase:'Breakpoint=Desktop',
 anatomy:{root:leaf,cases:[['Breakpoint=Desktop',vps[0]],['Breakpoint=Mobile',vps[1]],['Breakpoint=Tablet',vps[2]]]
  .map(([c,v])=>({case:c,...(v?{viewport:v}:{}),root:leaf}))}});
const bp=(vps)=>buildOps(organism(vps),{config:DEFAULT_COMPONENT_CONFIG}).axes.find(a=>a.name==='Breakpoint');
assert.ok(bp([1440,350,768]),'a dimension whose every value carries its own measured viewport fans out as Breakpoint');
assert.deepEqual(bp([1440,350,768]).values,['Desktop','Tablet','Mobile']);
assert.deepEqual(bp([1440,350,768]).viewports,{Desktop:1440,Tablet:768,Mobile:350});
assert.equal(bp([1440,350,768]).default,'Desktop');
assert.equal(bp([null,null,null]),undefined,'no measured viewport, no axis');
assert.equal(bp([1440,350,1440]),undefined,'two values at one width are not breakpoints');
console.log('measurement-plan: project-specific cards, overlay roots, authored fill and viewport-backed Breakpoint verified');
