import io,sys
p='/tmp/sc/index.html'
s=io.open(p,encoding='utf-8').read()
def sub1(old,new,label):
    global s
    n=s.count(old)
    if n!=1:
        print('ANCHOR FAIL',label,'count',n); sys.exit(1)
    s=s.replace(old,new,1)
    print('ok',label)

css=io.open('/tmp/sc/_fab.css',encoding='utf-8').read()
js=io.open('/tmp/sc/_fab.js',encoding='utf-8').read()

i=s.index('</style>')
s=s[:i]+'\n'+css+s[i:]
print('ok css')

sub1('.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:9px;margin:9px 0}',
     '.tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:9px;margin:9px 0}', 'tiles css')

sub1('/* ---------- router ---------- */', js+'\n/* ---------- router ---------- */','js block')

sub1("  if(h==='/members') return {name:'members'};",
     "  if(h==='/fabrics') return {name:'fabrics'};\n  const fbm=h.match(/^\\/fabric\\/(.+)$/);\n  if(fbm) return {name:'fabric',id:decodeURIComponent(fbm[1])};\n  if(h==='/members') return {name:'members'};",'routes')

sub1("  else if(S.route.name==='steth') body=viewSteth();",
     "  else if(S.route.name==='steth') body=viewSteth();\n  else if(S.route.name==='fabrics') body=viewFabrics();\n  else if(S.route.name==='fabric') body=viewFabric();",'render chain')

sub1("""    '<button class="tile" data-a="go" data-r="crocs"><span class="t-ico">🥿</span><span class="t-t">كروكس</span><span class="t-n">'+CROCS_ITEMS.length+'</span></button>'+""",
     """    '<button class="tile" data-a="go" data-r="crocs"><span class="t-ico">🥿</span><span class="t-t">كروكس</span><span class="t-n">'+CROCS_ITEMS.length+'</span></button>'+
    '<button class="tile" data-a="go" data-r="fabrics"><span class="t-ico">🧵</span><span class="t-t">خامات</span><span class="t-n">'+(S.fabrics||[]).length+'</span></button>'+""",'tile')

sub1("  S.unsub.push(onSnapshot(doc(S.db,'meta','store'),sn=>{",
     """  S.unsub.push(onSnapshot(doc(S.db,'meta','fabrics'),sn=>{
    const d=sn.data();
    S.fabricsLoaded=true; S.fabricsExists=sn.exists();
    S.fabrics=(d&&Array.isArray(d.items))?d.items:[];
    maybeSeedFabrics();
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  S.unsub.push(onSnapshot(doc(S.db,'meta','store'),sn=>{""",'subscribe')

sub1("  else if(a==='go'){S.editing=false;S.draft=null;nav(t.dataset.r);if(parseHash().name===S.route.name)render();}",
     """  else if(a==='fabnew'){S.fabDraft=null;S.fabEditing=true;location.hash='#/fabric/new';if(parseHash().name==='fabric')render();}
  else if(a==='fabopen'){S.fabDraft=null;S.fabEditing=false;location.hash='#/fabric/'+encodeURIComponent(t.dataset.id||'');if(parseHash().name==='fabric')render();}
  else if(a==='fabedit'){S.fabEditing=true;render();}
  else if(a==='fabcancel'){S.fabEditing=false;S.fabDraft=null;render();}
  else if(a==='fabsave'){await saveFabricDraft();}
  else if(a==='go'){S.editing=false;S.draft=null;nav(t.dataset.r);if(parseHash().name===S.route.name)render();}""",'click handlers')

sub1("const EDIT_ONLY=['new','edit','del','undo','save','retryimg','addfield','delfield','movefield','newfield','import','move','crop','cropsave'];",
     "const EDIT_ONLY=['new','edit','del','undo','save','retryimg','addfield','delfield','movefield','newfield','import','move','crop','cropsave','fabnew','fabsave'];",'edit only')

sub1("  if(el.dataset&&el.dataset.in){",
     """  if(el.dataset&&el.dataset.fabf){
    if(!S.fabDraft) S.fabDraft={key:'new',name:'',details:''};
    if(el.dataset.fabf==='name') S.fabDraft.name=el.value;
    else S.fabDraft.details=el.value;
    return;
  }
  if(el.dataset&&el.dataset.in){""",'input handler')

sub1("\"      allow read: if id in ['brands','colours','store','bank','schema','sizes'] || isApproved();\",",
     "\"      allow read: if id in ['brands','colours','store','bank','schema','sizes','fabrics'] || isApproved();\",",'rulesText')

io.open(p,'w',encoding='utf-8').write(s)
print('written',len(s))
