const fs=require('fs');
const src=fs.readFileSync('/tmp/sc/index.html','utf8');
function grab(name){
  const i=src.indexOf('function '+name+'(');
  if(i<0) throw new Error('missing '+name);
  let d=0;
  const j=src.indexOf('{',i);
  for(let k=j;k<src.length;k++){
    const c=src[k];
    if(c==='{')d++;
    else if(c==='}'){d--; if(d===0) return src.slice(i,k+1);}
  }
  throw new Error('unbalanced '+name);
}
const names=['searchNorm','val','splitList','priceNum','fabricNames','fieldOf','sizesOf','parseAsk','fabricParts','fabricLightScore','filtered'];
const decls=src.slice(src.indexOf('const ASK_FILL='),src.indexOf('function parseAsk('))+src.slice(src.indexOf("const SIZE_ORDER="),src.indexOf('function sizeRank('));
let code='const norm=e=>String(e||\'\').trim().toLowerCase();\n'+decls+names.map(grab).join('\n');
const prods=JSON.parse(fs.readFileSync('/downloads/scrubs-backup-2026-12-18-0250-products.json','utf8')).map(p=>Object.assign({id:p.id},p.data));
global.S={products:prods,filter:{q:'',brand:'',gender:'',colour:''}};
global.visibleProduct=()=>true;
global.colourMatch=()=>null;
code+='\nmodule.exports={searchNorm,val,splitList,priceNum,fabricNames,parseAsk,fabricParts,fabricLightScore,filtered};';
const m=new module.constructor();
m._compile(code,'/tmp/sc/_eval.js');
const E=m.exports;
const live=prods.filter(p=>!p.deleted);
console.log('products',prods.length,'live',live.length);
function show(q){
  const p=E.parseAsk(q);
  const r=E.filtered(q);
  console.log('\nQ:',q);
  console.log('  parsed: price',p.priceMin,'-',p.priceMax,'gender',JSON.stringify(p.gender),'light',p.light,'terms',JSON.stringify(p.terms),'chips',JSON.stringify(p.chips));
  console.log('  hits:',r.length,'|',r.slice(0,5).map(x=>E.val(x,'nameAr')+' | '+E.val(x,'brand')+' | '+E.val(x,'price')+' | score='+E.fabricLightScore(x)).join(' ;; '));
}
show('حاجة خفيفة للصيف تحت ٩٠٠');
show('حريمي فوق ١٢٠٠');
show('رويال مقاس XL');
show('قطن تحت ١٠٠٠');
show('للاتنين جيب أمامي');
show('حاجة سوداء');
show('رويال');
show('تحت 1000');
show('من ٩٠٠ ل ١٢٠٠');
