/* ================== مراجعة ودراسة: كويز · ورقة ماركة · مقارنة · سؤال بالعامية ==================
   كل حاجة هنا قراءة بس. مفيش أي كتابة في أي صنف. */

const ST_KEY='scrubs-study-wrong';
let askT=null;

function studyLive(){return (S.products||[]).filter(function(p){return !p.deleted&&visibleProduct(p);});}
function pnm(p){return String(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم').trim();}
function pbr(p){return String(val(p,'brand')||'').trim();}
function fieldOf(p,k){return String(val(p,k)||'').trim();}
function sizesOf(p){return splitList(val(p,'sizes'));}
const SIZE_ORDER=['XS','S','M','L','XL','2XL','XXL','3XL','XXXL','4XL','5XL'];
function sizeRank(z){const i=SIZE_ORDER.indexOf(String(z).toUpperCase());return i<0?99:i;}
function priceOf(p){const n=priceNum(p).n;return n===null?null:n;}
function pById(id){return (S.products||[]).find(function(p){return p.id===id;});}
function studyBrands(){
  const seen={},out=[];
  studyLive().forEach(function(p){const b=pbr(p);if(b&&!seen[b]){seen[b]=1;out.push(b);}});
  out.sort(function(a,b){return String(a).localeCompare(String(b),'ar');});
  return out;
}
function uniqVals(k){
  const seen={},out=[];
  studyLive().forEach(function(p){const v=fieldOf(p,k);if(!v)return;const key=norm(v);if(!seen[key]){seen[key]=1;out.push(v);}});
  return out;
}
function uniqSizes(){
  const seen={},out=[];
  studyLive().forEach(function(p){sizesOf(p).forEach(function(z){const key=norm(z);if(!seen[key]){seen[key]=1;out.push(z);}});});
  out.sort(function(a,b){return sizeRank(a)-sizeRank(b);});
  return out;
}
function biggestBrand(){
  let best='',n=-1;
  studyBrands().forEach(function(b){
    const c=studyLive().filter(function(p){return pbr(p)===b;}).length;
    if(c>n){n=c;best=b;}
  });
  return best;
}
function uniqColours(){
  const seen={},out=[];
  studyLive().forEach(function(p){splitList(val(p,'colours')).forEach(function(x){const key=norm(x);if(!seen[key]){seen[key]=1;out.push(x);}});});
  return out;
}
function shuffle(a){const x=a.slice();for(let i=x.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=x[i];x[i]=x[j];x[j]=t;}return x;}
function pickOthers(list,correct,n){
  const key=norm(correct);
  const pool=list.filter(function(x){return norm(x)!==key;});
  return shuffle(pool).slice(0,n);
}
function backTo(r){return '<button class="btn ghost sm" data-a="go" data-r="'+r+'" aria-label="رجوع">→</button>';}

/* ---------- القماش: مكوّنات ونسبة كل واحد ---------- */
function fabricParts(p){
  const raw=fieldOf(p,'fabric');
  if(!raw) return [];
  return raw.split(/[—–\-,،;؛|+]/).map(function(seg){
    const s=String(seg).trim();
    if(!s) return null;
    const m=/([0-9٠-٩]+(?:[.,][0-9٠-٩]+)?)\s*[%٪]?\s*(.+)/.exec(s);
    if(!m) return null;
    const pct=parseFloat(String(m[1]).replace(/[٠-٩]/g,function(d){return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d));}).replace(',','.'));
    const name=searchNorm(m[2]);
    if(!name) return null;
    return {pct:isFinite(pct)?pct:0,name:name};
  }).filter(Boolean);
}
/* أقل رقم = أخف. القطن والرايون والكتان بيبرّدوا، البوليستر بيمسك الحرارة. */
function fabricLightScore(p){
  const parts=fabricParts(p);
  if(!parts.length) return null;
  let light=0,heavy=0;
  parts.forEach(function(x){
    if(/قطن|كتان|رايون|فيسكوز|بامبو|مودال|tencel|lyocell/.test(x.name)) light+=x.pct;
    else if(/بوليستر|polyester/.test(x.name)) heavy+=x.pct;
    else if(/سباندكس|ليكرا|elastane|spandex/.test(x.name)) heavy+=x.pct*0.5;
  });
  return heavy-light;
}

/* ---------- سؤال بالعامية: نفهم الشرط من الكلام ---------- */
const ASK_FILL=['حاجه','عايز','عاوز','محتاج','محتاجه','مطلوب','دور','ابحث','عن','علي','لي','ليه','في','من','كمان','برضو','بس','مع','او','و','اللي','ده','دي','حول','حدود','جنيه','جنية','مقاس','قطعه','قطعتين','حاجتين','مريح'];
const COLOUR_WORDS={'اسود':'Black','سوداء':'Black','سوده':'Black','black':'Black','ابيض':'White','بيضاء':'White','بيضا':'White','white':'White','ازرق':'Blue','زرقاء':'Blue','زرقا':'Blue','blue':'Blue','كحلي':'Navy','navy':'Navy','اخضر':'Green','خضراء':'Green','خضرا':'Green','green':'Green','احمر':'Red','حمراء':'Red','حمرا':'Red','red':'Red','رمادي':'Gray','رمادى':'Gray','رصاصي':'Gray','gray':'Gray','grey':'Gray','بيج':'Beige','beige':'Beige','بني':'Brown','brown':'Brown','وردي':'Pink','بينك':'Pink','pink':'Pink','بنفسجي':'Purple','موف':'Purple','purple':'Purple','اصفر':'Yellow','yellow':'Yellow','تركواز':'Turquoise','teal':'Teal','برتقالي':'Orange','orange':'Orange','سماوي':'Sky Blue','زيتي':'Olive','olive':'Olive','فحمي':'Charcoal','charcoal':'Charcoal','نبيتي':'Burgundy','burgundy':'Burgundy','لبني':'Light Blue'};
const ASK_LIGHT=['صيف','شتا','حر','برد','خفيفه','خفيف','تقيله','تقيل','سميك','دفا','ساقع','تهويه','خفه'];
function parseAsk(raw){
  const out={raw:String(raw||''),priceMin:null,priceMax:null,gender:'',colour:'',light:0,rest:'',terms:[],chips:[]};
  let t=searchNorm(raw);
  if(!t) return out;
  let m=/(?:من)\s*(\d+)\s*(?:ل|الي|الى|حتي|لحد)\s*(\d+)/.exec(t);
  if(m){out.priceMin=+m[1];out.priceMax=+m[2];t=t.replace(m[0],' ');}
  else{
    m=/(?:تحت|اقل من|اقل|لحد|حدود|حوالي)\s*(\d+)/.exec(t);
    if(m){out.priceMax=+m[1];t=t.replace(m[0],' ');}
    m=/(?:فوق|اكتر من|اكتر|اكثر من|اكثر)\s*(\d+)/.exec(t);
    if(m){out.priceMin=+m[1];t=t.replace(m[0],' ');}
  }
  if(out.priceMax!==null&&out.priceMin!==null) out.chips.push('من '+out.priceMin+' لـ '+out.priceMax+' جنيه');
  else if(out.priceMax!==null) out.chips.push('تحت '+out.priceMax+' جنيه');
  else if(out.priceMin!==null) out.chips.push('فوق '+out.priceMin+' جنيه');
  if(/للاتنين|يونيسكس|unisex/.test(t)){out.gender='للاتنين';t=t.replace(/للاتنين|يونيسكس|unisex/g,' ');out.chips.push('للاتنين');}
  else if(/حريمي|نسائي|بناتي|ستاتي/.test(t)){out.gender='حريمي';t=t.replace(/حريمي|نسائي|بناتي|ستاتي/g,' ');out.chips.push('حريمي');}
  else if(/رجالي|ولادي|رجال/.test(t)){out.gender='رجالي';t=t.replace(/رجالي|ولادي|رجال/g,' ');out.chips.push('رجالي');}
  const toks=t.split(' ');
  const keep=[];
  toks.forEach(function(w){
    const en=COLOUR_WORDS[w];
    if(en){ if(!out.colour) out.colour=en; if(out.chips.indexOf('لون '+w)<0) out.chips.push('لون '+w); }
    else keep.push(w);
  });
  t=keep.join(' ');
  if(/خفيف|صيف|مريح للحر|قطن|برود|تهويه/.test(t)){out.light=1;out.chips.push('الأخف الأول');}
  else if(/تقيل|شتا|دفا|سميك|ساقع/.test(t)){out.light=-1;out.chips.push('الأتقل الأول');}
  const strip=function(list){
    list.forEach(function(w){
      t=t.replace(new RegExp('(^|\\s)(?:ال|لل|بال|ف)?'+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=\\s|$)','g'),' ');
    });
  };
  strip(ASK_LIGHT);
  strip(ASK_FILL);
  t=t.replace(/\s+/g,' ').trim();
  out.rest=t;
  out.terms=t?t.split(' ').filter(function(x){return x.length>=2;}):[];
  return out;
}
function askChipsRow(parsed){
  if(!parsed||!parsed.chips.length) return '';
  return '<div class="wrap" style="padding-bottom:0"><div style="display:flex;flex-wrap:wrap;gap:6px;padding-top:8px">'+
    parsed.chips.map(function(c){return '<span class="schip">'+esc(c)+'</span>';}).join('')+
    '<button class="schip" data-a="askclear" style="cursor:pointer">✕ امسح الشرط</button></div></div>';
}

/* ---------- سجل الأخطاء ---------- */
function wrongList(){
  try{const a=JSON.parse(localStorage.getItem(ST_KEY)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}
}
function wrongSave(list){try{localStorage.setItem(ST_KEY,JSON.stringify(list.slice(0,40)));}catch(e){}}
function wrongAdd(q){
  const list=wrongList().filter(function(x){return !(x.pid===q.pid&&x.field===q.field);});
  list.unshift({pid:q.pid,field:q.field,q:q.q,correct:q.opts[q.ans],at:Date.now()});
  wrongSave(list);
}
function wrongClear(){wrongSave([]);}

/* ---------- سجل الاختبارات والسلسلة ---------- */
const HIST_KEY='scrubs-study-hist';
function histList(){
  try{const a=JSON.parse(localStorage.getItem(HIST_KEY)||'[]');return Array.isArray(a)?a:[];}catch(e){return [];}
}
function histAdd(right,total){
  const list=histList();
  list.unshift({at:new Date().toISOString(),right:right,total:total});
  try{localStorage.setItem(HIST_KEY,JSON.stringify(list.slice(0,40)));}catch(e){}
}
function dayKey(iso){const d=new Date(iso);return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function todayKey(){const d=new Date();return d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();}
function histStreak(){
  const days={};
  histList().forEach(function(x){days[dayKey(x.at)]=1;});
  const d=new Date();
  let n=0;
  for(let i=0;i<400;i++){
    const k=d.getFullYear()+'-'+(d.getMonth()+1)+'-'+d.getDate();
    if(days[k]){n++;}
    else if(i>0){break;}
    else{ /* النهاردة لسه مفيش اختبار: نعدّ من إمبارح */ }
    d.setDate(d.getDate()-1);
  }
  return n;
}
function histBest(){
  const l=histList();
  if(!l.length) return null;
  let best=l[0];
  l.forEach(function(x){ if(x.total&&(x.right/x.total)>(best.right/best.total)) best=x; });
  return best;
}

/* ---------- الكويز ---------- */
function QZ(){
  if(!S.quiz) S.quiz={on:false,brand:'',fields:{brand:1,price:1,sizes:1,fabric:1,colours:1,diff:1},len:10,qs:[],i:0,ans:null,score:[],drill:false};
  return S.quiz;
}
function makeQ(p,field){
  const name=pnm(p);
  if(field==='brand'){
    const b=pbr(p);
    if(!b) return null;
    const others=pickOthers(studyBrands(),b,3);
    if(others.length<3) return null;
    const opts=shuffle([b].concat(others));
    return {pid:p.id,field:field,q:'الصنف «'+name+'» من أنهي ماركة؟',opts:opts,ans:opts.indexOf(b),short:'الماركة'};
  }
  if(field==='price'){
    const pr=priceOf(p);
    if(pr===null) return null;
    const correct=String(pr)+' جنيه';
    const seen={};seen[norm(correct)]=1;
    const others=[];
    shuffle(uniqVals('price')).forEach(function(x){
      if(others.length>=3) return;
      const n=priceNum({v:{price:x}}).n;
      const lbl=(n===null?String(x):String(n))+' جنيه';
      if(seen[norm(lbl)]) return;
      seen[norm(lbl)]=1;others.push(lbl);
    });
    if(others.length<3) return null;
    const opts=shuffle([correct].concat(others));
    return {pid:p.id,field:field,q:'كام سعر «'+name+'»؟',opts:opts,ans:opts.indexOf(correct),short:'السعر'};
  }
  if(field==='sizes'){
    const list=sizesOf(p);
    if(list.length<2) return null;
    const sorted=list.slice().sort(function(a,b){return sizeRank(a)-sizeRank(b);});
    const wantMax=Math.random()<0.5;
    const correct=wantMax?sorted[sorted.length-1]:sorted[0];
    const others=pickOthers(uniqSizes(),correct,3);
    if(others.length<3) return null;
    const opts=shuffle([correct].concat(others));
    return {pid:p.id,field:field,q:(wantMax?'أكبر مقاس متاح في «'+name+'»؟':'أصغر مقاس متاح في «'+name+'»؟'),opts:opts,ans:opts.indexOf(correct),short:'المقاسات'};
  }
  if(field==='fabric'){
    const f=fieldOf(p,'fabric');
    if(!f) return null;
    const others=pickOthers(uniqVals('fabric'),f,3);
    if(others.length<3) return null;
    const opts=shuffle([f].concat(others));
    return {pid:p.id,field:field,q:'إيه تركيبة قماش «'+name+'»؟',opts:opts,ans:opts.indexOf(f),short:'القماش',long:true};
  }
  if(field==='diff'){
    const others=studyLive().filter(function(x){return x.id!==p.id&&visibleProduct(x)&&!x.deleted;});
    if(!others.length) return null;
    const other=shuffle(others)[0];
    const kinds=[];
    if(priceOf(p)!==null&&priceOf(other)!==null&&priceOf(p)!==priceOf(other)) kinds.push('price');
    if(sizesOf(p).length&&sizesOf(other).length){
      const mx=function(x){const l=sizesOf(x).slice().sort(function(a,b){return sizeRank(a)-sizeRank(b);});return l[l.length-1];};
      if(norm(mx(p))!==norm(mx(other))) kinds.push('maxsize');
    }
    const cp=splitList(val(p,'colours')).length, co=splitList(val(other,'colours')).length;
    if(cp&&co&&cp!==co) kinds.push('colours');
    if(!kinds.length) return null;
    const kind=shuffle(kinds)[0];
    const A=p, B=other;
    let q,win;
    if(kind==='price'){ q='مين أغلى: «'+pnm(A)+'» ولا «'+pnm(B)+'»؟'; win=priceOf(A)>priceOf(B)?0:1; }
    else if(kind==='maxsize'){
      const mx=function(x){const l=sizesOf(x).slice().sort(function(a,b){return sizeRank(a)-sizeRank(b);});return l[l.length-1];};
      q='مين فيه أكبر مقاس: «'+pnm(A)+'» ولا «'+pnm(B)+'»؟'; win=sizeRank(mx(A))>sizeRank(mx(B))?0:1;
    }else{
      q='مين فيه ألوان أكتر: «'+pnm(A)+'» ولا «'+pnm(B)+'»؟';
      win=splitList(val(A,'colours')).length>splitList(val(B,'colours')).length?0:1;
    }
    const opts=[pnm(A),pnm(B)];
    return {pid:A.id,field:'diff',q:q,opts:opts,ans:win,short:'الفرق'};
  }
  if(field==='colours'){
    const have=splitList(val(p,'colours'));
    if(have.length<3) return null;
    const haveKeys=have.map(norm);
    const pool=uniqColours().filter(function(c){return haveKeys.indexOf(norm(c))<0;});
    if(!pool.length) return null;
    const absent=shuffle(pool)[0];
    const present=shuffle(have).slice(0,3);
    const opts=shuffle(present.concat([absent]));
    return {pid:p.id,field:field,q:'أنهي لون من دول مش موجود في «'+name+'»؟',opts:opts,ans:opts.indexOf(absent),short:'الألوان'};
  }
  return null;
}
function buildQuiz(fromWrong){
  const Q=QZ();
  if(fromWrong){
    const qs=[];
    wrongList().slice(0,10).forEach(function(it){
      const p=pById(it.pid);
      if(!p||p.deleted) return;
      const q=makeQ(p,it.field);
      if(q) qs.push(q);
    });
    return qs;
  }
  const fields=Object.keys(Q.fields).filter(function(k){return Q.fields[k];});
  if(!fields.length) return [];
  const pool=shuffle(studyLive().filter(function(p){return !Q.brand||pbr(p)===Q.brand;}));
  const want=Q.len||10;
  const per=Math.max(2,Math.ceil(want/fields.length));
  const qs=[];
  fields.forEach(function(f){
    let made=0;
    for(let i=0;i<pool.length&&made<per;i++){
      const q=makeQ(pool[i],f);
      if(q){qs.push(q);made++;}
    }
  });
  return shuffle(qs).slice(0,want);
}
function quizAvail(brand){
  const has={
    brand:function(p){return !!pbr(p);},
    price:function(p){return priceOf(p)!==null;},
    sizes:function(p){return sizesOf(p).length>=2;},
    fabric:function(p){return !!fieldOf(p,'fabric');},
    colours:function(p){return splitList(val(p,'colours')).length>=3;},
    diff:function(p){return studyLive().length>1;}
  };
  const ps=studyLive().filter(function(p){return !brand||pbr(p)===brand;});
  const out={};
  Object.keys(has).forEach(function(k){out[k]=ps.filter(has[k]).length;});
  return out;
}
function histCard(){
  const l=histList();
  if(!l.length) return '<div class="card pad"><div class="mini" style="line-height:1.8">لسه مفيش اختبارات محفوظة. أول ما تخلص اختبار، نتيجتك بتتحفظ هنا وبتشوف تقدمك يوم بيوم.</div></div>';
  const last=l.slice(0,5).reverse();
  const best=histBest();
  const st=histStreak();
  let h='<div class="card pad"><div style="display:flex;justify-content:space-between;align-items:baseline"><div class="pv-lab" style="margin:0">آخر '+last.length+' اختبار</div>'+
    '<div class="mini">'+(st>1?('سلسلة '+st+' يوم'):'لسه مفيش سلسلة')+'</div></div>';
  h+='<div style="display:flex;gap:8px;align-items:flex-end;height:64px;margin:12px 0 6px">';
  last.forEach(function(x){
    const pct=x.total?Math.round(100*x.right/x.total):0;
    const hgt=Math.max(8,Math.round(pct*0.56));
    h+='<div style="flex:1;text-align:center"><div style="height:'+hgt+'px;background:var(--accent);border-radius:6px 6px 0 0;opacity:'+(0.5+0.5*pct/100)+'"></div>'+
      '<div class="mini" style="font-size:10px;margin-top:3px">'+x.right+'/'+x.total+'</div></div>';
  });
  h+='</div>';
  h+='<div class="mini" style="line-height:1.7">'+(best?('أحسن نتيجة: <b style="color:var(--text)">'+best.right+'/'+best.total+'</b>'):'')+
    (st>1?(' · '+st+' يوم ورا بعض'):'')+' · إجمالي '+l.length+' اختبار</div></div>';
  return h;
}
function quizSetup(){
  const Q=QZ();
  const brands=studyBrands();
  const av=quizAvail(Q.brand);
  const onFields=Object.keys(Q.fields).filter(function(k){return Q.fields[k]&&av[k]>0;});
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اختبار سريع</h1><div class="sub">'+(Q.brand?esc(Q.brand):'كل الماركات')+' · '+studyLive().length+' صنف</div></div></div></div>';
  h+='<div class="wrap">';
  h+='<div class="card pad"><div class="pv-lab">على أنهي ماركة؟</div><div class="chips">'+
    '<button class="chip '+(Q.brand?'':'on')+'" data-a="qbrand" data-v="">كل الماركات</button>'+
    brands.map(function(b){return '<button class="chip '+(Q.brand===b?'on':'')+'" data-a="qbrand" data-v="'+esc(b)+'">'+esc(b)+'</button>';}).join('')+
    '</div></div>';
  h+='<div class="card pad"><div class="pv-lab">تختبرك في إيه؟</div><div class="chips">'+
    [['brand','الماركة'],['price','السعر'],['sizes','المقاسات'],['fabric','القماش'],['colours','الألوان'],['diff','الفرق بين صنفين']].map(function(o){
      const k=o[0],n=av[k],off=n<1;
      return '<button class="chip '+((Q.fields[k]&&!off)?'on':'')+'" data-a="qfield" data-v="'+k+'"'+(off?' disabled style="opacity:.45"':'')+'>'+o[1]+' ('+n+')</button>';
    }).join('')+
    '</div><div class="hint">الرقم جنب كل خانة هو عدد الأصناف اللي فيها بيانات كفاية للسؤال. الخانة اللي ملهاش رقم كفاية مقفولة، مش هنسألك في حاجة مش متسجلة.</div></div>';
  h+='<div class="card pad"><div class="pv-lab">تحب كام سؤال؟</div><div class="chips">'+
    [[5,'5 أسئلة · على السريع'],[10,'10 أسئلة · أطول شوية']].map(function(o){
      return '<button class="chip '+((Q.len||10)===o[0]?'on':'')+'" data-a="qlen" data-v="'+o[0]+'">'+o[1]+'</button>';
    }).join('')+'</div><div class="hint">كل سؤال بيتحسب، وفي الآخر بتشوف نتيجتك والأخطاء بإجاباتها الصح.</div></div>';
  h+=histCard();
  h+='<button class="btn wide" data-a="qstart"'+(onFields.length?'':' disabled style="opacity:.5"')+'>ابدأ الاختبار</button>';
  const w=wrongList().length;
  if(w) h+='<div style="height:10px"></div><button class="btn ghost wide" data-a="qdrill">اختبرني في اللي غلطت فيه ('+w+')</button>';
  h+='</div>';
  return h;
}
function quizProgress(){
  const Q=QZ();
  const n=Q.qs.length, i=Math.min(Q.i+1,n);
  const pct=n?Math.round(100*(Q.i)/n):0;
  return '<div class="qprog"><span class="mini">سؤال '+i+' من '+n+'</span><span class="qb"><i style="width:'+pct+'%"></i></span></div>';
}
function quizQuestionView(){
  const Q=QZ();
  const q=Q.qs[Q.i];
  const p=pById(q.pid)||{};
  const answered=Q.ans!==null;
  const ok=answered&&Q.ans===q.ans;
  const big=p.big&&p.big.u;
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="qsetup" aria-label="خروج">✕</button><div style="flex:1"><h1>اختبار سريع</h1><div class="sub">'+esc(q.short)+'</div></div><button class="btn ghost sm" data-a="qskip">تخطى</button></div></div>';
  h+='<div class="wrap">'+quizProgress();
  h+='<div class="qcard">';
  if(big) h+='<div class="qimg"><img src="'+esc(imgSrc(big,400))+'" alt="" loading="lazy"></div>';
  h+='<div class="qq">'+esc(q.q)+'</div>';
  q.opts.forEach(function(o,i){
    let cls='qopt';
    if(answered){ if(i===q.ans) cls+=' ok'; else if(i===Q.ans) cls+=' no'; }
    h+='<button class="'+cls+'" data-a="qans" data-v="'+i+'"'+(answered?' disabled':'')+'>'+esc(o)+'</button>';
  });
  if(answered){
    h+='<div class="qfb '+(ok?'ok':'no')+'">'+(ok?'صح':'غلط')+' — الإجابة الصح: <b>'+esc(q.opts[q.ans])+'</b>'+
      (ok?'':'<div class="mini" style="margin-top:6px">محفوظة في «اللي غلطت فيه» عشان ترجع لها.</div>')+'</div>';
    h+='<button class="btn wide" data-a="qnext">'+(Q.i+1<Q.qs.length?'السؤال اللي بعده':'شوف النتيجة')+'</button>';
  }else{
    h+='<div class="hint" style="text-align:center;margin-top:6px">اختار إجابة من فوق.</div>';
  }
  h+='</div></div>';
  return h;
}
function quizResultView(){
  const Q=QZ();
  const total=Q.qs.length;
  const right=Q.score.filter(Boolean).length;
  const pct=total?Math.round(100*right/total):0;
  const byField={};
  Q.qs.forEach(function(q,i){
    if(!byField[q.field]) byField[q.field]={n:0,ok:0,label:q.short};
    byField[q.field].n++;
    if(Q.score[i]) byField[q.field].ok++;
  });
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="qsetup" aria-label="خروج">✕</button><div style="flex:1"><h1>النتيجة</h1><div class="sub">'+right+' من '+total+'</div></div></div></div>';
  h+='<div class="wrap">';
  h+='<div class="card pad" style="text-align:center"><div style="font-size:38px;font-weight:800;font-variant-numeric:tabular-nums">'+right+'/'+total+'</div>'+
    '<div class="mini">'+(pct>=80?'تمام، انت عارفهم.':(pct>=50?'نص ونص. راجع اللي غلطت فيه.':'محتاج مراجعة. الورقة والكويز هيساعدوك.'))+'</div></div>';
  h+='<div class="card pad"><div class="pv-lab">بالخانة</div>';
  Object.keys(byField).forEach(function(k){
    const f=byField[k];
    h+='<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line)"><span>'+esc(f.label)+'</span><b style="font-variant-numeric:tabular-nums">'+f.ok+'/'+f.n+'</b></div>';
  });
  h+='</div>';
  const wrongIdx=[];
  Q.qs.forEach(function(q,i){if(!Q.score[i]) wrongIdx.push(i);});
  if(wrongIdx.length){
    h+='<div class="card pad"><div class="pv-lab">اللي غلطت فيه</div>';
    wrongIdx.forEach(function(i){
      const q=Q.qs[i];
      h+='<div style="padding:8px 0;border-bottom:1px solid var(--line)"><div style="font-size:13px;line-height:1.6">'+esc(q.q)+'</div>'+
        '<div class="mini" style="margin-top:3px">الصح: <b style="color:var(--text)">'+esc(q.opts[q.ans])+'</b></div></div>';
    });
    h+='</div>';
  }
  h+='<button class="btn wide" data-a="qagain">جرّب تاني بنفس الإعدادات</button>';
  h+='<div style="height:10px"></div><button class="btn ghost wide" data-a="qsetup">غيّر الإعدادات</button>';
  h+='<div style="height:10px"></div><button class="btn ghost wide" data-a="go" data-r="study">رجوع لمراجعة ودراسة</button>';
  h+='</div>';
  return h;
}
function viewQuiz(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اختبار سريع</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const Q=QZ();
  if(!Q.on) return quizSetup();
  if(!Q.qs.length) return quizSetup();
  if(Q.i>=Q.qs.length) return quizResultView();
  return quizQuestionView();
}

/* ---------- ورقة دراسة لكل ماركة ---------- */
function viewSheet(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>ورقة دراسة</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const brands=studyBrands();
  let b=S.sheetBrand||'';
  if(brands.indexOf(b)<0) b=biggestBrand()||brands[0]||'';
  S.sheetBrand=b;
  const ps=studyLive().filter(function(p){return pbr(p)===b;});
  const prices=ps.map(priceOf).filter(function(x){return x!==null;});
  const pmin=prices.length?Math.min.apply(null,prices):null;
  const pmax=prices.length?Math.max.apply(null,prices):null;
  const szs=[];
  ps.forEach(function(p){sizesOf(p).forEach(function(z){if(szs.indexOf(z)<0)szs.push(z);});});
  szs.sort(function(x,y){return sizeRank(x)-sizeRank(y);});
  const fabrics={};
  ps.forEach(function(p){fabricNames(p).forEach(function(f){fabrics[f]=1;});});
  const fabList=Object.keys(fabrics);
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>ورقة دراسة</h1><div class="sub">'+ps.length+' موديل · '+esc(b||'مفيش ماركات')+'</div></div></div>'+
    '<div class="chips">'+brands.map(function(x){return '<button class="chip '+(x===b?'on':'')+'" data-a="sheetbrand" data-v="'+esc(x)+'">'+esc(x)+'</button>';}).join('')+'</div></div>';
  h+='<div class="wrap">';
  if(!ps.length){h+='<div class="empty">مفيش موديلات في الماركة دي.</div></div>';return h;}
  h+='<div class="card pad" style="margin-bottom:10px"><div class="mini" style="line-height:1.8">'+
    'السعر: '+(pmin===null?'مش متسجل':(pmin===pmax?('<b>'+pmin+'</b> جنيه'):('من <b>'+pmin+'</b> لـ <b>'+pmax+'</b> جنيه')))+'<br>'+
    'المقاسات اللي بتتكرر: '+(szs.length?esc(szs.join('، ')):'مش متسجلة')+'<br>'+
    'أنواع القماش: '+(fabList.length?esc(fabList.join(' · ')):'مش متسجل')+
    '</div></div>';
  h+='<div class="stwrap"><table class="stable"><thead><tr><th style="width:36%">الصنف</th><th style="width:24%">المقاسات</th><th>القماش</th><th style="width:58px">السعر</th></tr></thead><tbody>';
  ps.forEach(function(p){
    const fab=fabricNames(p).join(' · ');
    const sz=sizesOf(p).join('، ');
    h+='<tr data-a="open" data-id="'+esc(p.id)+'">'+
      '<td class="nm">'+esc(pnm(p))+(fieldOf(p,'gender')?'<div class="mini">'+esc(fieldOf(p,'gender'))+'</div>':'')+'</td>'+
      '<td>'+(sz?esc(sz):'<span class="mini">مش متسجل</span>')+'</td>'+
      '<td>'+(fab?esc(fab):'<span class="mini">مش متسجل</span>')+'</td>'+
      '<td class="pr">'+(priceOf(p)!==null?esc(String(priceOf(p))):'<span class="mini">—</span>')+'</td></tr>';
  });
  h+='</tbody></table></div>';
  h+='<div class="hint" style="margin-top:8px">دوس على أي موديل تفتح صفحته بكل التفاصيل.</div>';
  h+='</div>';
  return h;
}

/* ---------- مقارنة صنفين ---------- */
const STUDY_FIELDS=[
  {k:'brand',l:'الماركة'},
  {k:'nameEn',l:'الاسم الإنجليزي'},
  {k:'model',l:'رقم الموديل'},
  {k:'gender',l:'رجالي/حريمي'},
  {k:'sizes',l:'المقاسات'},
  {k:'fabric',l:'القماش'},
  {k:'price',l:'السعر'},
  {k:'colours',l:'الألوان'},
  {k:'pocket',l:'الجيب'},
  {k:'salesPitch',l:'شرح للعميل'},
  {k:'features',l:'المميزات'}
];
function CMP(){
  if(!S.cmp) S.cmp={a:'',b:'',pick:'',q:'',mode:'p',ba:'',bb:''};
  return S.cmp;
}
function brandStats(b){
  const ps=studyLive().filter(function(p){return pbr(p)===b;});
  const prices=ps.map(priceOf).filter(function(x){return x!==null;});
  const szs={};
  ps.forEach(function(p){sizesOf(p).forEach(function(z){szs[z]=1;});});
  const sizeList=Object.keys(szs).sort(function(x,y){return sizeRank(x)-sizeRank(y);});
  const fabs={};
  ps.forEach(function(p){fabricNames(p).forEach(function(f){fabs[f]=1;});});
  const genders={};
  ps.forEach(function(p){const g=fieldOf(p,'gender');if(g)genders[g]=(genders[g]||0)+1;});
  const cols={};
  ps.forEach(function(p){splitList(val(p,'colours')).forEach(function(c){cols[norm(c)]=1;});});
  return {n:ps.length,pmin:prices.length?Math.min.apply(null,prices):null,pmax:prices.length?Math.max.apply(null,prices):null,
    sizes:sizeList,fabrics:Object.keys(fabs),genders:Object.keys(genders),coloursN:Object.keys(cols).length};
}
function viewCompareBrands(){
  const C=CMP();
  const brands=studyBrands();
  if(!C.ba) C.ba=brands[0]||'';
  if(!C.bb) C.bb=brands[1]||brands[0]||'';
  const A=brandStats(C.ba), B=brandStats(C.bb);
  const rows=[
    {l:'عدد الموديلات',a:String(A.n),b:String(B.n)},
    {l:'السعر',a:(A.pmin!==null?A.pmin+' – '+A.pmax+' جنيه':'مش متسجل'),b:(B.pmin!==null?B.pmin+' – '+B.pmax+' جنيه':'مش متسجل')},
    {l:'المقاسات',a:A.sizes.join('، ')||'مش متسجلة',b:B.sizes.join('، ')||'مش متسجلة'},
    {l:'أنواع القماش',a:A.fabrics.join(' · ')||'مش متسجل',b:B.fabrics.join(' · ')||'مش متسجل'},
    {l:'عدد الألوان',a:A.coloursN?String(A.coloursN):'—',b:B.coloursN?String(B.coloursN):'—'},
    {l:'الفئات',a:A.genders.join(' · ')||'—',b:B.genders.join(' · ')||'—'}
  ];
  rows.forEach(function(r){r.diff=norm(r.a)!==norm(r.b);});
  const diffs=rows.filter(function(r){return r.diff;}).length;
  let h='<div class="chips" style="padding-top:0">'+
    '<button class="chip" data-a="cmpba" data-v="">الماركة الأولى: '+esc(C.ba||'—')+'</button>'+
    '</div><div class="chips" style="padding-top:0">'+brands.map(function(b){return '<button class="chip '+(b===C.ba?'on':'')+'" data-a="cmpba" data-v="'+esc(b)+'">'+esc(b)+'</button>';}).join('')+'</div>';
  h+='<div class="chips" style="padding-top:6px">'+
    '<button class="chip" data-a="cmpbb" data-v="">الماركة التانية: '+esc(C.bb||'—')+'</button>'+
    '</div><div class="chips" style="padding-top:0">'+brands.map(function(b){return '<button class="chip '+(b===C.bb?'on':'')+'" data-a="cmpbb" data-v="'+esc(b)+'">'+esc(b)+'</button>';}).join('')+'</div>';
  h+='<div class="card" style="overflow:hidden;margin-top:12px"><div class="cmp3">'+
    '<div class="h"></div><div class="h">'+esc(C.ba||'—')+'</div><div class="h">'+esc(C.bb||'—')+'</div>';
  rows.forEach(function(r){
    const cls=r.diff?' diff':'';
    h+='<div class="lab'+cls+'">'+esc(r.l)+'</div><div class="val'+cls+'">'+esc(r.a)+'</div><div class="val'+cls+'">'+esc(r.b)+'</div>';
  });
  h+='</div></div>';
  h+='<div class="hint">'+(diffs?'الفرق في '+diffs+' خانة.':'الماركتين متطابقين في الخانات دي.')+' الخانات اللي وراها خلفية باهتة هي اللي بتفرق.</div>';
  return h;
}
function cmpPicker(){
  const C=CMP();
  const q=searchNorm(C.q||'');
  const list=studyLive().filter(function(p){
    if(!q) return true;
    return searchNorm(pnm(p)+' '+fieldOf(p,'nameEn')+' '+pbr(p)+' '+fieldOf(p,'colours')).indexOf(q)>=0;
  });
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="cmpcancel" aria-label="إلغاء">✕</button><div style="flex:1"><h1>اختار صنف</h1><div class="sub">'+(C.pick==='a'?'الصنف الأول':'الصنف التاني')+'</div></div></div>'+
    '<div class="search"><input id="cmpq" placeholder="دور باسم الصنف أو الماركة…" value="'+esc(C.q||'')+'"><span class="ic">🔍</span></div></div>';
  h+='<div class="wrap">';
  if(!list.length){h+='<div class="empty">مفيش صنف بالاسم ده.</div>';}
  list.forEach(function(p){
    h+='<div class="arow" data-a="cmppick" data-id="'+esc(p.id)+'"><div class="t"><b>'+esc(pnm(p))+'</b>'+
      '<span>'+esc(pbr(p)||'بدون ماركة')+(priceOf(p)!==null?' · '+priceOf(p)+' جنيه':'')+'</span></div><span class="mini">›</span></div>';
  });
  h+='</div>';
  return h;
}
function viewCompare(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>مقارنة صنفين</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const C=CMP();
  if(C.pick) return cmpPicker();
  const A=pById(C.a), B=pById(C.b);
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>مقارنة</h1><div class="sub">'+(C.mode==='b'?'ماركتين جنب بعض':(A&&B?'الفرق خانة خانة':'اختار صنفين'))+'</div></div>'+
    (C.mode==='p'&&(A||B)?'<button class="btn ghost sm" data-a="cmpclear">امسح</button>':'')+'</div>'+
    '<div class="chips"><button class="chip '+(C.mode==='p'?'on':'')+'" data-a="cmpmode" data-v="p">صنفين</button>'+
    '<button class="chip '+(C.mode==='b'?'on':'')+'" data-a="cmpmode" data-v="b">ماركتين</button></div></div>';
  h+='<div class="wrap">';
  if(C.mode==='b'){ h+=viewCompareBrands(); h+='</div>'; return h; }
  const slot=function(p,key,label){
    return '<button class="card pad" data-a="cmpopen" data-v="'+key+'" style="text-align:start;width:100%;cursor:pointer;font:inherit;color:var(--text);background:var(--surface)">'+
      '<div class="mini">'+label+'</div>'+
      (p?'<div style="font-weight:700;margin-top:4px">'+esc(pnm(p))+'</div><div class="mini">'+esc(pbr(p)||'بدون ماركة')+(priceOf(p)!==null?' · '+priceOf(p)+' جنيه':'')+'</div>':'<div style="margin-top:4px;color:var(--muted)">اختار صنف</div>')+
      '</button>';
  };
  h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'+slot(A,'a','الصنف الأول')+slot(B,'b','الصنف التاني')+'</div>';
  if(A&&B){
    const rows=[];
    STUDY_FIELDS.forEach(function(f){
      const va=fieldOf(A,f.k), vb=fieldOf(B,f.k);
      if(!va&&!vb) return;
      rows.push({l:f.l,a:va,b:vb,diff:norm(va)!==norm(vb)});
    });
    const diffs=rows.filter(function(r){return r.diff;}).length;
    h+='<div class="card pad" style="margin-top:12px"><div style="display:flex;justify-content:space-between;align-items:center"><b>'+(diffs?'الفرق في '+diffs+' خانة':'مفيش فرق في الخانات المسجلة')+'</b>'+
      '<button class="btn ghost sm" data-a="cmpswap">اقلب</button></div></div>';
    h+='<div class="card" style="overflow:hidden"><div class="cmp3">'+
      '<div class="h"></div><div class="h">'+esc(pnm(A))+'</div><div class="h">'+esc(pnm(B))+'</div>';
    rows.forEach(function(r){
      const cls=r.diff?' diff':'';
      h+='<div class="lab'+cls+'">'+esc(r.l)+'</div>'+
        '<div class="val'+cls+'">'+(r.a?esc(r.a):'<span class="mini">مش متسجل</span>')+'</div>'+
        '<div class="val'+cls+'">'+(r.b?esc(r.b):'<span class="mini">مش متسجل</span>')+'</div>';
    });
    h+='</div></div>';
    h+='<div class="hint">الخانات اللي وراها خلفية باهتة هي اللي فيهم فرق فعلي.</div>';
  }else{
    h+='<div class="card pad" style="margin-top:12px"><div class="mini" style="line-height:1.8">اختار صنفين وهتشوف كل خانة جنب التانية، والخانات اللي بتفرق بينهم بتتعلّم لوحدها. ده أسرع طريقة تجاوب «إيه الفرق بين دي ودي؟» في المحل.</div></div>';
  }
  h+='</div>';
  return h;
}

/* ---------- اسأل بالعامية ---------- */
function ASK(){
  if(!S.ask) S.ask={q:''};
  return S.ask;
}
function viewAsk(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اسأل بالعامية</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const A=ASK();
  const q=A.q||'';
  const parsed=parseAsk(q);
  const res=q?filtered(q):[];
  const voice=!!(window.SpeechRecognition||window.webkitSpeechRecognition);
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اسأل بالعامية</h1><div class="sub">'+(q?(res.length+' نتيجة'):'اكتب أو اتكلم بكلام العميل')+'</div></div></div>'+
    '<div class="search"><input id="askq" placeholder="حاجة خفيفة للصيف تحت ٩٠٠" value="'+esc(q)+'" autofocus>'+(q?'<button class="sx" data-a="askclear" aria-label="مسح">✕</button>':'')+
    (voice?'<button class="sc micbtn" data-a="askvoice" aria-label="اتكلم"><span style="font-size:16px">🎤</span></button>':'')+
    '<span class="ic">🔍</span></div></div>';
  h+='<div class="wrap">';
  if(voice) h+='<div class="mini" style="padding:2px 2px 8px;line-height:1.7">المايك بيبعت الصوت لخدمة الكلام بتاعة المتصفح عشان يتفهم. إحنا مش بنسجله ولا بنخزنه.</div>';
  if(q&&parsed.chips.length){
    h+='<div style="display:flex;flex-wrap:wrap;gap:6px;padding:8px 0">'+parsed.chips.map(function(c){return '<span class="schip">'+esc(c)+'</span>';}).join('')+'</div>';
  }
  if(!q){
    h+='<div class="card pad"><div class="mini" style="line-height:1.8">اكتب طلب العميل بكلامك العادي، وهو يفهم السعر والجنس (رجالي/حريمي) والخفة، ويدور في باقي الكلام على الماركة واللون والمقاس وأي كلمة في بيانات الصنف.</div></div>';
    const ex=['حاجة خفيفة للصيف تحت ٩٠٠','حريمي فوق ١٢٠٠','رويال مقاس XL','قطن تحت ١٠٠٠','للاتنين جيب أمامي','حاجة سوداء'];
    h+='<div class="card pad"><div class="pv-lab">جرّب دي</div><div class="chips">'+ex.map(function(x){return '<button class="chip" data-a="askex" data-v="'+esc(x)+'">'+esc(x)+'</button>';}).join('')+'</div></div>';
  }else if(!res.length){
    h+='<div class="empty">مفيش صنف بالمواصفات دي.'+
      '<div style="height:12px"></div><button class="btn ghost" data-a="askclear">امسح البحث</button></div>';
  }else{
    h+=res.map(function(p){
      const bits=[pbr(p)||'بدون ماركة'];
      if(fieldOf(p,'gender')) bits.push(fieldOf(p,'gender'));
      if(sizesOf(p).length) bits.push(sizesOf(p).join('، '));
      if(fabricNames(p).length) bits.push(fabricNames(p).join(' · '));
      return '<div class="arow" data-a="open" data-id="'+esc(p.id)+'"><div class="t"><b>'+esc(pnm(p))+'</b>'+
        '<span>'+esc(bits.join(' · '))+'</span></div>'+
        '<span style="white-space:nowrap;font-weight:700;font-variant-numeric:tabular-nums">'+(priceOf(p)!==null?priceOf(p)+' ج':'—')+'</span></div>';
    }).join('');
  }
  h+='</div>';
  return h;
}

/* ---------- اللي غلطت فيه ---------- */
function viewWrong(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اللي غلطت فيه</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const list=wrongList();
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>اللي غلطت فيه</h1><div class="sub">'+list.length+' سؤال محفوظ</div></div>'+
    (list.length?'<button class="btn ghost sm" data-a="wrongclear">امسح</button>':'')+'</div></div>';
  h+='<div class="wrap">';
  if(!list.length){
    h+='<div class="empty">مفيش أخطاء محفوظة.<div style="height:8px"></div><div class="mini">أي سؤال تغلط فيه في الاختبار بيتحفظ هنا لوحده.</div></div>';
  }else{
    h+='<button class="btn wide" data-a="qdrill" style="margin-bottom:12px">اختبرني فيهم</button>';
    list.forEach(function(it){
      const p=pById(it.pid);
      h+='<div class="card pad" style="margin-bottom:10px"><div style="font-size:13.5px;line-height:1.6">'+esc(it.q)+'</div>'+
        '<div class="mini" style="margin-top:4px">الصح: <b style="color:var(--text)">'+esc(it.correct)+'</b></div>'+
        (p?'<div style="margin-top:8px"><button class="btn ghost sm" data-a="open" data-id="'+esc(p.id)+'">افتح الصنف</button></div>':'')+
        '</div>';
    });
  }
  h+='</div>';
  return h;
}


/* ---------- بطاقات المذاكرة ---------- */
function CRD(){
  if(!S.cards) S.cards={brand:'',i:0,hidden:false};
  return S.cards;
}
function viewCards(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>بطاقات المذاكرة</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const C=CRD();
  const brands=studyBrands();
  const ps=studyLive().filter(function(p){return !C.brand||pbr(p)===C.brand;});
  if(!ps.length) return '<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>بطاقات المذاكرة</h1></div></div></div><div class="wrap"><div class="empty">مفيش أصناف في الماركة دي.</div></div>';
  if(C.i<0) C.i=0;
  if(C.i>=ps.length) C.i=ps.length-1;
  const p=ps[C.i];
  const big=p.big&&p.big.u;
  let h='<div class="bar"><div class="top">'+backTo('study')+'<div style="flex:1"><h1>بطاقات المذاكرة</h1><div class="sub">'+(C.i+1)+' من '+ps.length+(C.brand?' · '+esc(C.brand):'')+'</div></div>'+
    '<button class="btn ghost sm" data-a="crdflip">'+(C.hidden?'اقلب':'اختبر نفسك')+'</button></div>'+
    '<div class="chips">'+
    '<button class="chip '+(C.brand?'':'on')+'" data-a="crdbrand" data-v="">كل الماركات</button>'+
    brands.map(function(b){return '<button class="chip '+(C.brand===b?'on':'')+'" data-a="crdbrand" data-v="'+esc(b)+'">'+esc(b)+'</button>';}).join('')+
    '</div></div>';
  h+='<div class="wrap">';
  h+='<div class="qcard">';
  if(big) h+='<div class="qimg"><img src="'+esc(imgSrc(big,400))+'" alt="" loading="lazy"></div>';
  h+='<div class="qq" style="margin-bottom:6px">'+esc(pnm(p))+'</div>';
  if(C.hidden){
    h+='<div class="hint" style="text-align:center;padding:14px 0">قول لنفسك: الماركة؟ المقاسات؟ القماش؟ السعر؟ الألوان؟<br>بعدين دوس «اقلب».</div>';
  }else{
    const rows=[];
    rows.push(['الماركة',pbr(p)||'مش متسجل']);
    rows.push(['الفئة',fieldOf(p,'gender')||'مش متسجل']);
    rows.push(['السعر',priceOf(p)!==null?priceOf(p)+' جنيه':'مش متسجل']);
    rows.push(['المقاسات',sizesOf(p).join('، ')||'مش متسجل']);
    rows.push(['القماش',fieldOf(p,'fabric')||'مش متسجل']);
    rows.push(['الألوان',splitList(val(p,'colours')).join('، ')||'مش متسجل']);
    rows.push(['الجيب',fieldOf(p,'pocket')||'مش متسجل']);
    h+='<div style="border-top:1px solid var(--line)">';
    rows.forEach(function(r){
      h+='<div style="display:flex;gap:8px;padding:7px 0;border-bottom:1px solid var(--line)"><span class="mini" style="min-width:64px">'+esc(r[0])+'</span><span style="flex:1;font-size:13px;line-height:1.55">'+esc(r[1])+'</span></div>';
    });
    h+='</div>';
    if(fieldOf(p,'salesPitch')) h+='<div style="margin-top:10px"><div class="mini">إزاي تتكلم عنه</div><div style="font-size:13px;line-height:1.75;margin-top:4px">'+esc(fieldOf(p,'salesPitch'))+'</div></div>';
    if(fieldOf(p,'features')) h+='<div style="margin-top:10px"><div class="mini">المميزات</div><div style="font-size:13px;line-height:1.75;margin-top:4px">'+esc(fieldOf(p,'features')).slice(0,600)+'</div></div>';
  }
  h+='</div>';
  h+='<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">'+
    '<button class="btn ghost" data-a="crdprev"'+(C.i===0?' disabled style="opacity:.4"':'')+'>→ اللي قبله</button>'+
    '<button class="btn" data-a="crdnext"'+(C.i>=ps.length-1?' disabled style="opacity:.4"':'')+'>اللي بعده ←</button></div>';
  h+='<div style="height:10px"></div><button class="btn ghost wide" data-a="open" data-id="'+esc(p.id)+'">افتح صفحة الصنف</button>';
  h+='</div>';
  return h;
}
/* ---------- الصفحة الأم ---------- */
function viewStudy(){
  if(!canEdit()) return '<div class="bar"><div class="top">'+backTo('settings')+'<div style="flex:1"><h1>مراجعة ودراسة</h1></div></div></div>'+editOnlyCard('تفتح قسم المراجعة');
  const live=studyLive();
  const brands=studyBrands();
  const covSizes=live.filter(function(p){return sizesOf(p).length>=2;}).length;
  const covFab=live.filter(function(p){return !!fieldOf(p,'fabric');}).length;
  const covCol=live.filter(function(p){return splitList(val(p,'colours')).length>=3;}).length;
  const w=wrongList().length;
  let h='<div class="bar"><div class="top">'+backTo('settings')+'<div style="flex:1"><h1>مراجعة ودراسة</h1><div class="sub">'+live.length+' صنف · '+brands.length+' ماركة</div></div></div></div>';
  h+='<div class="wrap">';
  h+='<div class="scard">';
  h+=sLink(ICO_BOOK,'اختبار سريع','10 أسئلة: ماركة · سعر · مقاس · قماش · لون','quiz');
  h+=sLink(ICO_FIELDS,'ورقة دراسة لكل ماركة','موديلات الماركة في جدول: المقاسات والقماش والسعر','sheet');
  h+=sLink(ICO_TAG,'مقارنة','صنفين أو ماركتين جنب بعض، والفرق بيتعلّم لوحده','compare');
  h+=sLink(ICO_PIC,'بطاقات المذاكرة','صورة الصنف وكل بياناته، وتقدر تخفيها وتختبر نفسك','cards');
  h+=sLink(ICO_CARD,'اسأل بالعامية','«حاجة خفيفة للصيف تحت ٩٠٠»','ask');
  if(w) h+=sLink(ICO_REFRESH,'اللي غلطت فيه',w+' سؤال محفوظ من الاختبار','wrong');
  const hl=histList();
  const gapsSizes=live.filter(function(p){return sizesOf(p).length<2;}).length;
  const gapsFab=live.filter(function(p){return !fieldOf(p,'fabric');}).length;
  const gapsModel=live.filter(function(p){return !fieldOf(p,'model');}).length;
  h+=sLink(ICO_FIELDS,'نواقص البيانات',gapsFab+' قماش · '+gapsModel+' موديل · '+gapsSizes+' مقاسات','complete');
  h+='</div>';
  if(hl.length){const b=histBest();h+='<div class="card pad" style="margin-bottom:10px"><div class="mini" style="line-height:1.8">آخر نتيجة: <b style="color:var(--text)">'+hl[0].right+'/'+hl[0].total+'</b>'+(b?' · أحسن نتيجة: <b style="color:var(--text)">'+b.right+'/'+b.total+'</b>':'')+'</div></div>';}
  h+='<div class="card pad"><div class="pv-lab">البيانات المتاحة</div><div class="mini" style="line-height:1.9">'+
    'الماركة والسعر والجنس: مسجلين في كل الأصناف ('+live.length+').<br>'+
    'المقاسات: '+covSizes+' صنف.<br>'+
    'الألوان: '+covCol+' صنف.<br>'+
    'القماش: '+covFab+' صنف، و'+(live.length-covFab)+' ناقصهم قماش.<br>'+
    'رقم الموديل: مسجل في صنفين، فمش بنسأل فيه.'+
    '</div></div>';
  h+='</div>';
  return h;
}
