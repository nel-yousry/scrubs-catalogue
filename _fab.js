/* ---------- الخامات: صفحة مستقلة ببياناتها، منفصلة عن مستندات الأصناف ---------- */
function fabId(){ return 'fb'+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
/* كل الأسماء اللي الخامة عرفت بيها: اسمها الحالي + الأسماء القديمة اللي اتسمّت بيها قبل كده.
   كده تعديل الاسم مبيقطعش الأصناف اللي مكتوب عليها الاسم القديم. */
function fabKeys(f){
  const out=[];
  [f&&f.name].concat((f&&f.aliases)||[]).forEach(function(a){ const k=norm(a); if(k&&out.indexOf(k)<0) out.push(k); });
  return out;
}
function fabItems(f){
  const keys=fabKeys(f);
  if(!keys.length) return [];
  return (S.products||[]).filter(function(p){ return !p.deleted&&visibleProduct(p); }).filter(function(p){
    return fabricNames(p).some(function(n){ return keys.indexOf(norm(n))>=0; });
  });
}
function fabricsSorted(){
  return (S.fabrics||[]).slice().sort(function(a,b){
    return (a.order||0)-(b.order||0)||String(a.name||'').localeCompare(String(b.name||''),'ar');
  });
}
function productFabricNames(){
  const seen={},out=[];
  (S.products||[]).filter(function(p){ return !p.deleted; }).forEach(function(p){
    fabricNames(p).forEach(function(n){ const k=norm(n); if(k&&!seen[k]){ seen[k]=1; out.push(n); } });
  });
  return out;
}
async function saveFabrics(items){
  await setDoc(doc(S.db,'meta','fabrics'),{items:items,updatedAt:serverTimestamp()},{merge:true});
  S.fabrics=items; S.fabricsExists=true;
}
let fabSeedTried=false;
async function maybeSeedFabrics(){
  if(fabSeedTried||!S.fabricsLoaded||S.fabricsExists) return;
  if(!canEdit()||!(S.products||[]).length) return;
  const names=productFabricNames();
  if(!names.length) return;
  fabSeedTried=true;
  try{
    const items=names.map(function(n,i){ return {id:fabId(),name:n,aliases:[n],details:'',order:i}; });
    await saveFabrics(items);
    if(!S.editing) render();
  }catch(e){ console.warn('seed fabrics',e); fabSeedTried=false; }
}
function viewFabrics(){
  const list=fabricsSorted();
  let h='<div class="bar"><div class="top">'+
    '<button class="btn ghost sm" data-a="go" data-r="list" aria-label="رجوع للكتالوج">→</button>'+
    '<div style="flex:1"><h1>الخامات</h1><div class="sub">'+list.length+' خامة</div></div>'+
    (canEdit()?'<button class="btn sm" data-a="fabnew">+ خامة</button>':'')+
  '</div></div>';
  h+='<div class="wrap">';
  if(!list.length){
    h+='<div class="empty"><div class="big">🧵</div>مفيش خامات لسه.'+
      (canEdit()?'<div style="height:12px"></div><button class="btn" data-a="fabnew">ضيف أول خامة</button>':'')+'</div>';
  }else{
    h+='<div class="fablist">'+list.map(function(f){
      const det=String(f.details||'').trim();
      const n=fabItems(f).length;
      return '<button class="card fabcard" data-a="fabopen" data-id="'+esc(f.id)+'">'+
        '<div class="fabtop"><span class="fabname">'+esc(f.name||'خامة بدون اسم')+'</span><span class="mini">'+n+' صنف</span></div>'+
        '<div class="fabdet'+(det?'':' fempty')+'">'+(det?esc(det):'مفيش تفاصيل لسه')+'</div>'+
      '</button>';
    }).join('')+'</div>';
  }
  h+='<div class="publichint">الخامات دي متجمّعة من تركيبة القماش اللي في الأصناف.'+(canEdit()?' تعديل الاسم أو التفاصيل مش بيغيّر بيانات الأصناف.':'')+'</div>';
  h+='</div>';
  return h;
}
function currentFabric(){
  const id=S.route.id;
  return (S.fabrics||[]).filter(function(f){ return f.id===id; })[0]||null;
}
function viewFabric(){
  const isNew=S.route.id==='new';
  if(isNew&&!canEdit()) return viewFabrics();
  const f=isNew?null:currentFabric();
  if(!isNew&&!f){
    return '<div class="wrap"><div class="empty"><div class="big">🧵</div>الخامة دي مش موجودة (ممكن تكون اتمسحت من جهاز تاني).<div style="height:12px"></div><button class="btn" data-a="go" data-r="fabrics">رجوع للخامات</button></div></div>';
  }
  const key=isNew?'new':f.id;
  if(!S.fabDraft||S.fabDraft.key!==key){
    S.fabDraft={key:key,name:isNew?'':(f.name||''),details:isNew?'':(f.details||'')};
    S.fabEditing=isNew;
  }
  const editing=!!S.fabEditing&&canEdit();
  const title=isNew?'خامة جديدة':(f.name||'خامة بدون اسم');
  let h='<div class="bar"><div class="top">'+
    '<button class="btn ghost sm" data-a="go" data-r="fabrics" aria-label="رجوع للخامات">→</button>'+
    '<div style="flex:1"><h1>'+esc(title)+'</h1><div class="sub">'+(editing?'بتعدّل دلوقتي':'عرض')+'</div></div>'+
    (editing?'<button class="btn sm" data-a="fabsave">حفظ</button>':'')+
    ((!editing&&canEdit())?'<button class="btn sm" data-a="fabedit">تعديل</button>':'')+
  '</div></div>';
  h+='<div class="wrap">';
  if(editing){
    h+='<div class="card pad">'+
      '<div class="field"><label>اسم الخامة</label><input id="fabname" dir="auto" value="'+esc(S.fabDraft.name)+'" placeholder="مثال: بوليستر"></div>'+
      '<div class="field"><label>التفاصيل</label><textarea id="fabdet" dir="auto" style="min-height:150px" placeholder="اكتب تفاصيل الخامة زي ما تحب">'+esc(S.fabDraft.details)+'</textarea></div>'+
      '<div class="hint">التفاصيل دي بتظهر لأي حد بيفتح الصفحة. تعديل الاسم مش بيغيّر بيانات الأصناف.</div>'+
      '<div style="display:flex;gap:8px;margin-top:12px">'+
        '<button class="btn" data-a="fabsave" style="flex:1">حفظ</button>'+
        '<button class="btn ghost" data-a="fabcancel" style="flex:1">إلغاء</button>'+
      '</div></div>';
  }else{
    const det=String((f&&f.details)||'').trim();
    const used=fabItems(f);
    h+='<div class="card pad"><div class="fabname">'+esc((f&&f.name)||'')+'</div>'+
      '<div class="fabdet full">'+(det?esc(det):'<span class="fempty">مفيش تفاصيل لسه</span>')+'</div></div>';
    h+='<div class="sec">أصناف بتستخدم الخامة ('+used.length+')</div>';
    if(used.length){
      h+='<div class="card pad"><div class="fabuses">'+used.map(function(p){
        const nm=val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم';
        return '<button class="fabuse" data-a="open" data-id="'+p.id+'">'+esc(nm)+'</button>';
      }).join('')+'</div></div>';
    }else{
      h+='<div class="card pad"><div class="mini">مفيش صنف مكتوب عليه الخامة دي حالياً.</div></div>';
    }
  }
  h+='</div>';
  return h;
}
async function saveFabricDraft(){
  if(!canEdit()) return toast('مش مسموح لك بالتعديل');
  const d=S.fabDraft||{key:'new',name:'',details:''};
  const nmEl=document.getElementById('fabname'), dtEl=document.getElementById('fabdet');
  if(nmEl) d.name=nmEl.value;
  if(dtEl) d.details=dtEl.value;
  const name=String(d.name||'').trim();
  if(!name) return toast('اكتب اسم الخامة الأول');
  const items=(S.fabrics||[]).map(function(x){ return Object.assign({},x); });
  const isNew=d.key==='new';
  const clash=items.filter(function(x){ return !(!isNew&&x.id===d.key)&&norm(x.name)===norm(name); })[0];
  if(clash) return toast('في خامة تانية اسمها «'+clash.name+'»');
  let it=null;
  if(isNew){
    it={id:fabId(),name:name,aliases:[name],details:String(d.details||''),order:items.length,createdAt:Date.now()};
    items.push(it);
  }else{
    it=items.filter(function(x){ return x.id===d.key; })[0];
    if(!it) return toast('الخامة دي مش موجودة');
    if(norm(name)!==norm(it.name)){
      const seen={},al=[];
      [it.name].concat(it.aliases||[]).forEach(function(a){ const k=norm(a); if(k&&!seen[k]){ seen[k]=1; al.push(String(a)); } });
      it.aliases=al;
      it.name=name;
    }else if(!(it.aliases||[]).length){ it.aliases=[name]; }
    it.details=String(d.details||'');
    it.updatedAt=Date.now();
  }
  try{
    await saveFabrics(items);
    S.fabDraft={key:it.id,name:it.name,details:it.details};
    S.fabEditing=false;
    location.hash='#/fabric/'+encodeURIComponent(it.id);
    toast('اتحفظت');
    render();
  }catch(e){
    toast('مش قادر أحفظ: '+(e.code||e.message||'مش معروف'),9000);
  }
}
