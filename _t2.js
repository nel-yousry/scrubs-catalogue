const fs=require('fs');
const src=fs.readFileSync('/tmp/sc/index.html','utf8');
function grab(name){
  const i=src.indexOf('function '+name+'(');
  if(i<0) throw new Error('missing '+name);
  let d=0; const j=src.indexOf('{',i);
  for(let k=j;k<src.length;k++){const c=src[k]; if(c==='{')d++; else if(c==='}'){d--; if(d===0) return src.slice(i,k+1);}}
}
const names=['searchNorm','val','splitList','priceNum','fabricNames','fieldOf','sizesOf','pnm','pbr','pById','studyLive','studyBrands','uniqVals','uniqSizes','uniqColours','shuffle','pickOthers','sizeRank','priceOf','makeQ','buildQuiz','QZ','quizAvail'];
const decls=src.slice(src.indexOf('const SIZE_ORDER='),src.indexOf('function sizeRank('))+src.slice(src.indexOf('function QZ('),src.indexOf('function makeQ('));
let code='const norm=e=>String(e||\'\').trim().toLowerCase();\n'+decls+names.map(grab).join('\n');
const prods=JSON.parse(fs.readFileSync('/downloads/scrubs-backup-2026-12-18-0250-products.json','utf8')).map(p=>Object.assign({id:p.id},p.data));
global.S={products:prods,filter:{q:''}};
global.visibleProduct=()=>true;
code+='\nmodule.exports={makeQ,buildQuiz,QZ,quizAvail,studyLive};';
const m=new module.constructor(); m._compile(code,'/tmp/sc/_eval2.js');
const E=m.exports;
console.log('avail all:',JSON.stringify(E.quizAvail('')));
console.log('avail رويال:',JSON.stringify(E.quizAvail('رويال')));
const live=E.studyLive();
const bad=[];
['brand','price','sizes','fabric','colours'].forEach(function(f){
  let made=0, dup=0, noans=0;
  live.forEach(function(p){
    const q=E.makeQ(p,f); if(!q) return; made++;
    const set={}; q.opts.forEach(function(o){const k=String(o); if(set[k]) dup++; set[k]=1;});
    if(q.ans<0||q.ans>=q.opts.length) noans++;
    if(q.opts.length!==4) bad.push(f+' opts='+q.opts.length);
  });
  console.log(f,'questions',made,'dupOptions',dup,'badAns',noans);
});
for(let t=0;t<3;t++){ const qs=E.buildQuiz(false); console.log('quiz',t,'n=',qs.length, qs.map(function(q){return q.short;}).join(',')); }
const q=E.buildQuiz(false)[0];
console.log('sample:',q.q,'|',q.opts.join(' / '),'| ans',q.opts[q.ans]);
console.log('bad:',bad.slice(0,5));
