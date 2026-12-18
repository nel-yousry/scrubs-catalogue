import io,re,sys
p='/tmp/sc/index.html'
s=io.open(p,encoding='utf-8').read()
css=io.open('/tmp/sc/_study.css',encoding='utf-8').read()
js=io.open('/tmp/sc/_study.js',encoding='utf-8').read()
orig=len(s)
def sub1(old,new,label):
    global s
    n=s.count(old)
    if n!=1:
        print('ANCHOR FAIL',label,'count',n); sys.exit(1)
    s=s.replace(old,new,1)
    print('ok',label)

# 1) CSS before first </style>
i=s.index('</style>')
s=s[:i]+'\n'+css+s[i:]
print('ok css at',i)

# 2) JS before the router section
sub1('/* ---------- router ---------- */', js+'\n/* ---------- router ---------- */','js')

# 3) routes
sub1("  if(h==='/help') return {name:'help'};",
"""  if(h==='/study') return {name:'study'};
  if(h==='/quiz') return {name:'quiz'};
  if(h==='/sheet') return {name:'sheet'};
  if(h==='/compare') return {name:'compare'};
  if(h==='/ask') return {name:'ask'};
  if(h==='/wrong') return {name:'wrong'};
  if(h==='/cards') return {name:'cards'};
  if(h==='/help') return {name:'help'};""",'routes')

# 4) render chain
sub1("  else if(S.route.name==='help') body=viewSetHelp();",
"""  else if(S.route.name==='study') body=viewStudy();
  else if(S.route.name==='quiz') body=viewQuiz();
  else if(S.route.name==='sheet') body=viewSheet();
  else if(S.route.name==='compare') body=viewCompare();
  else if(S.route.name==='ask') body=viewAsk();
  else if(S.route.name==='wrong') body=viewWrong();
  else if(S.route.name==='cards') body=viewCards();
  else if(S.route.name==='help') body=viewSetHelp();""",'render')

# 5) guest guard
sub1("'theme','help','chat','complete','review'].indexOf(S.route.name)>=0",
     "'theme','help','chat','complete','review','study','quiz','sheet','compare','ask','wrong','cards'].indexOf(S.route.name)>=0",'guard')

# 6) settings row (first row of the canEdit block)
sub1("  if(canEdit()){\n    h+=sLink(ICO_FIELDS,'الخانات',",
     "  if(canEdit()){\n    h+=sLink(ICO_BOOK,'مراجعة ودراسة','اختبار · ورقة لكل ماركة · مقارنة · سؤال بالعامية','study');\n    h+=sLink(ICO_FIELDS,'الخانات',",'settings row')

# 7) filtered(): parse the question-style query
sub1("""function filtered(){
  const q=searchNorm(S.filter.q);
  return S.products.filter(p=>{""",
"""function filtered(qOverride){
  const askP=parseAsk(qOverride==null?S.filter.q:qOverride);
  const terms=askP.terms||[];
  const res=S.products.filter(p=>{""",'filtered head')

sub1("""    if(!q) return true;
    return searchNorm(Object.values(v).join(' ')).includes(q);
  });
}""",
"""    if(askP.priceMax!==null||askP.priceMin!==null){
      const pr=priceNum(p).n;
      if(pr===null) return false;
      if(askP.priceMax!==null&&pr>askP.priceMax) return false;
      if(askP.priceMin!==null&&pr<askP.priceMin) return false;
    }
    if(askP.gender&&String(v.gender||'').trim()!==askP.gender) return false;
    if(askP.colour){
      const want=norm(askP.colour);
      const has=splitList(val(p,'colours')).some(function(x){const c=colourMatch(x);return norm(c?c[0]:x)===want||norm(c?c[1]:x)===want;});
      if(!has) return false;
    }
    if(!terms.length) return true;
    const hay=searchNorm(Object.values(v).join(' '));
    for(let i=0;i<terms.length;i++){ if(hay.indexOf(terms[i])<0) return false; }
    return true;
  });
  if(askP.light){
    const dir=askP.light;
    const withScore=res.map(function(p){return {p:p,s:fabricLightScore(p)};});
    withScore.sort(function(a,b){
      const av=a.s, bv=b.s;
      if(av===null&&bv===null) return 0;
      if(av===null) return 1;
      if(bv===null) return -1;
      return dir>0?(av-bv):(bv-av);
    });
    return withScore.map(function(x){return x.p;});
  }
  return res;
}""",'filtered tail')

# 8) list: show what the question parser understood
sub1("  const stethN=live.filter(p=>String(p.cat||'')==='stethoscopes').length;",
"""  const askP=parseAsk(S.filter.q);
  if(askP.chips.length) h+=askChipsRow(askP);
  const stethN=live.filter(p=>String(p.cat||'')==='stethoscopes').length;""",'list chips')

# 9) action handlers
sub1("  else if(a==='signout'){",
"""  else if(a==='qbrand'){QZ().brand=t.dataset.v||'';render();}
  else if(a==='qfield'){const k=t.dataset.v;const Q=QZ();Q.fields[k]=Q.fields[k]?0:1;render();}
  else if(a==='qstart'){const Q=QZ();Q.drill=false;Q.qs=buildQuiz(false);Q.i=0;Q.ans=null;Q.score=[];Q.on=true;if(!Q.qs.length){Q.on=false;toast('مفيش أسئلة كفاية بالبيانات المتاحة');}render();}
  else if(a==='qdrill'){const Q=QZ();Q.drill=true;Q.qs=buildQuiz(true);Q.i=0;Q.ans=null;Q.score=[];Q.on=true;if(!Q.qs.length){Q.on=false;toast('مفيش أسئلة محفوظة');}else{location.hash='#/quiz';}render();}
  else if(a==='qans'){const Q=QZ();if(Q.ans!==null) return;const i=+t.dataset.v;const q=Q.qs[Q.i];Q.ans=i;Q.score[Q.i]=(i===q.ans);if(i!==q.ans) wrongAdd(q);render();setTimeout(function(){const b=document.querySelector('[data-a="qnext"]');if(b)b.scrollIntoView({block:'center'});},40);}
  else if(a==='qlen'){QZ().len=+t.dataset.v||10;render();}
  else if(a==='qnext'){const Q=QZ();Q.i=Q.i+1;Q.ans=null;if(Q.i>=Q.qs.length){histAdd(Q.score.filter(Boolean).length,Q.qs.length);}render();}
  else if(a==='askvoice'){
    const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
    if(!SR){toast('المتصفح ده مش بيدعم الكلام. اكتب عادي.');return;}
    try{
      const r=new SR(); r.lang='ar-EG'; r.interimResults=false; r.maxAlternatives=1;
      r.onresult=function(ev){ try{const txt=(ev.results[0][0].transcript||'').trim(); if(txt){ASK().q=txt;render();}}catch(e){} };
      r.onerror=function(){ toast('مش سامعك. جرّب تاني أو اكتب.'); };
      r.start(); toast('اتكلم…');
    }catch(e){ toast('الميكروفون مش شغال هنا. اكتب عادي.'); }
  }
  else if(a==='qskip'){const Q=QZ();Q.i=Q.i+1;Q.ans=null;render();}
  else if(a==='qagain'){const Q=QZ();Q.qs=buildQuiz(!!Q.drill);Q.i=0;Q.ans=null;Q.score=[];Q.on=true;render();}
  else if(a==='qsetup'){const Q=QZ();Q.on=false;Q.qs=[];Q.i=0;Q.ans=null;Q.score=[];render();}
  else if(a==='sheetbrand'){S.sheetBrand=t.dataset.v||'';render();}
  else if(a==='cmpopen'){CMP().pick=t.dataset.v||'a';CMP().q='';render();}
  else if(a==='cmpcancel'){CMP().pick='';CMP().q='';render();}
  else if(a==='cmppick'){const C=CMP();const id=t.dataset.id||'';if(C.pick==='b')C.b=id;else C.a=id;C.pick='';C.q='';render();}
  else if(a==='cmpmode'){CMP().mode=t.dataset.v||'p';CMP().pick='';render();}
  else if(a==='cmpba'){const v=t.dataset.v||'';if(v)CMP().ba=v;render();}
  else if(a==='cmpbb'){const v=t.dataset.v||'';if(v)CMP().bb=v;render();}
  else if(a==='cmpswap'){const C=CMP();const x=C.a;C.a=C.b;C.b=x;render();}
  else if(a==='cmpclear'){const C=CMP();C.a='';C.b='';C.pick='';C.q='';render();}
  else if(a==='askex'){ASK().q=t.dataset.v||'';render();}
  else if(a==='askclear'){ASK().q='';S.filter.q='';render();}
  else if(a==='wrongclear'){wrongClear();render();}
  else if(a==='crdbrand'){const C=CRD();C.brand=t.dataset.v||'';C.i=0;C.hidden=false;render();}
  else if(a==='crdprev'){const C=CRD();if(C.i>0)C.i--;C.hidden=false;render();}
  else if(a==='crdnext'){const C=CRD();C.i++;C.hidden=false;render();}
  else if(a==='crdflip'){const C=CRD();C.hidden=!C.hidden;render();}
  else if(a==='signout'){""",'handlers')

# 10) live input for the ask box + compare picker search
sub1("""  if(el.id==='q'){""",
"""  if(el.id==='askq'){
    const v=el.value; ASK().q=v;
    clearTimeout(askT);
    askT=setTimeout(function(){render();const n=document.getElementById('askq');if(n){n.focus();try{n.setSelectionRange(v.length,v.length);}catch(e){}}},220);
    return;
  }
  if(el.id==='cmpq'){CMP().q=el.value;render();const n=document.getElementById('cmpq');if(n){n.focus();try{n.setSelectionRange(el.value.length,el.value.length);}catch(e){}}return;}
  if(el.id==='q'){""",'input')


# 11) البيانات الناقصة: فلتر بالخانة الناقصة (على نفس الشاشة، مش شاشة جديدة)
sub1("""  const flt=S.comp.filter;
  const shown=rows.filter(function(p){const s=compScore(p);return flt==='all'||(flt==='miss'&&s<COMP_FIELDS.length)||(flt==='done'&&s===COMP_FIELDS.length);});""",
"""  const flt=S.comp.filter;
  const fld=S.comp.field||'';
  const shown0=rows.filter(function(p){const s=compScore(p);return flt==='all'||(flt==='miss'&&s<COMP_FIELDS.length)||(flt==='done'&&s===COMP_FIELDS.length);});
  const shown=fld?shown0.filter(function(p){return !String(val(p,fld)||'').trim();}):shown0;
  const fieldGaps=COMP_FIELDS.map(function(f){return {k:f.k,l:f.l,n:live.filter(function(p){return !String(val(p,f.k)||'').trim();}).length};}).filter(function(x){return x.n>0;});""",'complete filter')

sub1("""  h+='<div class="chips">'+
     [['all','الكل'],['miss','ناقص'],['done','كامل']].map(function(o){return '<button class="chip '+(flt===o[0]?'on':'')+'" data-a="compfilter" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+
     '</div>';""",
"""  h+='<div class="chips">'+
     [['all','الكل'],['miss','ناقص'],['done','كامل']].map(function(o){return '<button class="chip '+(flt===o[0]?'on':'')+'" data-a="compfilter" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+
     '</div>';
  if(fieldGaps.length){
    h+='<div class="chips" style="padding-top:0"><span class="mini" style="align-self:center;margin-inline-end:2px">ناقص:</span>'+
      fieldGaps.map(function(g){return '<button class="chip '+(fld===g.k?'on':'')+'" data-a="compfield" data-v="'+g.k+'">'+esc(g.l)+' ('+g.n+')</button>';}).join('')+
      (fld?'<button class="chip" data-a="compfield" data-v="'+fld+'">✕ امسح</button>':'')+
      '</div>';
  }""",'complete chips')


# 12) معالج فلتر الخانة الناقصة
sub1("""  else if(a==='compfilter'){S.comp.filter=t.dataset.v||'all';render();}""",
"""  else if(a==='compfilter'){S.comp.filter=t.dataset.v||'all';render();}
  else if(a==='compfield'){const v=t.dataset.v||'';S.comp.field=(S.comp.field===v?'':v);render();}""",'compfield handler')

io.open(p,'w',encoding='utf-8').write(s)
print('bytes',orig,'->',len(s))
