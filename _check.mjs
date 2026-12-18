
import { initializeApp } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, setPersistence, browserLocalPersistence, browserSessionPersistence, EmailAuthProvider, reauthenticateWithCredential, updatePassword, updateProfile, sendEmailVerification, sendPasswordResetEmail } from 'firebase/auth';
import { getFirestore, doc, getDoc, setDoc, addDoc, updateDoc, deleteDoc, collection, onSnapshot, query, orderBy, limit, getDocs, serverTimestamp, writeBatch, startAfter, enableIndexedDbPersistence, arrayUnion } from 'firebase/firestore';

const CFG_KEY='scrubs_cfg_v1', STEP_KEY='scrubs_step_v1';
const USER_DOMAIN='scrubs-catalogue.app';
const BAKED_CFG={apiKey:"AIzaSyCdTiJW0-77w3ywy7uN_RVJeEGpsP7ugro",authDomain:"scrubs-catalogue.firebaseapp.com",projectId:"scrubs-catalogue",storageBucket:"scrubs-catalogue.firebasestorage.app",messagingSenderId:"116537954537",appId:"1:116537954537:web:115609e63f2c388de52078",adminUser:"nel",adminEmail:""};
const app=document.getElementById('app'), toastEl=document.getElementById('toast');
/* iOS مبيحطّش زرار «تم» على كيبورد الأرقام، فالخانة كانت بتقفل لوحدها مفيش.
   بنحطّ زرار «تم» فوق الكيبورد، وبنقفل الخانة لو دوست في أي حتة براها. */
function doneBarEl(){
  let b=document.getElementById('donebar');
  if(!b){ b=document.createElement('div'); b.id='donebar'; b.className='donebar';
    b.innerHTML='<button type="button" id="donebtn">تم</button>'; document.body.appendChild(b); }
  return b;
}
function doneBarShow(on){ try{ doneBarEl().classList.toggle('on',!!on); }catch(e){} }
function isNumField(el){
  if(!el||el.tagName!=='INPUT') return false;
  const m=String(el.getAttribute('inputmode')||'').toLowerCase();
  return m==='numeric'||m==='decimal'||el.type==='number';
}
document.addEventListener('focusin',function(ev){ doneBarShow(isNumField(ev.target)); });
document.addEventListener('focusout',function(){ setTimeout(function(){ doneBarShow(isNumField(document.activeElement)); },150); });
document.addEventListener('pointerdown',function(ev){
  const b=document.getElementById('donebtn');
  if(b&&(ev.target===b||b.contains(ev.target))){ ev.preventDefault(); const a=document.activeElement; if(a&&a.blur) a.blur(); doneBarShow(false); return; }
  const a=document.activeElement;
  if(a&&a.tagName==='INPUT'&&a!==ev.target&&!a.contains(ev.target)){ try{a.blur();}catch(e){} }
},true);

const DEFAULT_FIELDS=[
 {id:'nameAr',label:'الاسم بالعربي',type:'text',card:true},
 {id:'nameEn',label:'الاسم بالإنجليزي',type:'text',card:false},
 {id:'brand',label:'الماركة',type:'text',card:true},
 {id:'price',label:'السعر (جنيه)',type:'price',card:true},
 {id:'gender',label:'رجالي / حريمي',type:'choice',options:['رجالي','حريمي','للاتنين'],card:true},
 {id:'pocket',label:'نوع الجيب',type:'choice',options:['جيب أمامي','جيب خلفي','جيب جانبي','جيب أمامي + جانبي','جيوب متعددة','بدون جيوب'],card:true},
 {id:'colours',label:'الألوان المتاحة',type:'list',card:true},
 {id:'sizes',label:'المقاسات',type:'list',card:true},
 {id:'fabric',label:'تركيبة القماش',type:'text',card:false},
 {id:'model',label:'رقم الموديل',type:'text',card:false},
 {id:'features',label:'المميزات ووصف المنتج',type:'long',card:false},
 {id:'care',label:'العناية بالغسيل',type:'long',card:false},
 {id:'fabricGuide',label:'دليل الخامة التفصيلي',type:'long',card:false},
 {id:'salesPitch',label:'شرح مبسط للعميل',type:'long',card:false}
];

const S={
 cfg:null, app:null, auth:null, db:null, user:null,
 schema:null, products:[], members:[], authorized:false, booting:true,
 route:{name:'list',id:null}, editing:false, draft:null, dirty:{}, saveTimer:null,
 filter:{q:'',brand:'',gender:'',colour:'',colourOpen:false}, versions:[], versionsFor:'', versionSaved:false, hist:[], histI:-1, histT:0, sessionSnap:null, sessionVersionId:null, wizStep:0, wizEmail:'', wizErr:'', authMode:'in', authErr:'', busy:false,
 remember:true, fab:null, trCol:false, reorder:false, roIds:[], prodLoading:false, me:null, pending:false, rejected:false, accMsg:'', accErr:false, passMsg:'', passErr:false, nameMsg:'', nameErr:false, blocked:false, needVerify:false, verifyMsg:'', verifyErr:false, authMsg:'', pardonMsg:'', pardonErr:false, accessLost:false, retrying:false, accessErr:'', invites:[], inviteCode:'', inviteDoc:null, inviteState:'', inviteErr:'', inviteBusy:false, inviteLink:'',
 unsub:[], offlineErr:false,
 brands:[], brandsLoaded:false, brandsExists:false, colours:[], coloursLoaded:false, colourAll:false, bank:{}, bankExists:false, store:{}, storeExists:false, cust:false, guest:false, up:{},
 chat:{live:[],older:[],docs:[],unsub:null,loading:false,olderBusy:false,text:'',img:null,imgBusy:false,err:''}, share:null, stockLog:[], stockLogFor:'', cost:{}, costFor:'', audit:[], auditFor:'', sizes:{}, sizeBrand:'', sheet:null,
 comp:{open:'',filter:'all'}, rev:{items:[],loaded:false,busy:false,filter:'pending',dec:{},err:''},
};
const THEME_KEY='scrubs-theme';
const COLLANG_KEY='scrubs-colourlang';
function cl(){if(S.colourLang==='ar'||S.colourLang==='en') return S.colourLang;try{return localStorage.getItem(COLLANG_KEY)==='en'?'en':'ar';}catch(e){return 'ar';}}
function themePref(){try{return localStorage.getItem(THEME_KEY)||'auto';}catch(e){return 'auto';}}
function themeIsDark(){const p=themePref();return p==='dark'||(p==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);}
function applyTheme(){const d=themeIsDark();document.documentElement.setAttribute('data-theme',d?'dark':'light');const m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',d?'#0d0e10':'#f4f4f5');}
function setTheme(v){try{localStorage.setItem(THEME_KEY,v);}catch(e){} applyTheme(); render();}
try{window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change',()=>{if(themePref()==='auto'){applyTheme();render();}});}catch(e){}
applyTheme();


const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* only ever put an image data URL or an https URL into a src attribute: a member with edit rights
   must not be able to break out of the attribute and run script in another member's browser */
const IMG_OK=/^data:image\/(png|jpe?g|webp|gif|svg\+xml);/i;
/* صور Cloudinary بنطلبها بصيغة حديثة وجودة تلقائية: الملف بيبقى أخف بكتير،
   و f_auto بيختار webp/avif للمتصفحات اللي بتدعمها ويسيب jpeg للباقي، فمفيش صورة بتتكسر */
function cloudAuto(v,w){
  if(!/^https:\/\/res\.cloudinary\.com\//i.test(v)) return v;
  if(/\/image\/upload\/(f_auto|q_auto|w_|c_)/.test(v)) return v;
  const t=w?('f_auto,q_auto,w_'+w):'f_auto,q_auto';
  return v.replace('/image/upload/','/image/upload/'+t+'/');
}
/* w اختياري: بنطلب الصورة بعرض مناسب للمكان اللي هتتعرض فيه بدل ما ننزّل مقاس كامل
   في شبكة الأصناف. الصفحة الكاملة بتطلبها بحجمها الأصلي. */
function imgSrc(u,w){const v=String(u==null?'':u); if(!v) return ''; return (IMG_OK.test(v)||/^https:\/\//i.test(v))?cloudAuto(v,w):'';}
const uid=()=>Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4);
const norm=e=>String(e||'').trim().toLowerCase();

let toastT=null;
function toast(msg,ms){toastEl.textContent=msg;toastEl.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>toastEl.classList.remove('on'),ms||2600);}
/* upload progress: the bar stays on screen from the moment a photo is picked
   until the server write comes back, so nobody has to guess whether it is working */
let upClearT={};
function uprogEl(){
  let e=document.getElementById('uprog');
  if(!e){ e=document.createElement('div'); e.id='uprog'; e.className='uprog'; document.body.appendChild(e); }
  return e;
}
/* every image has its own status row: one upload can never make another look finished,
   and 100% only appears after the server acknowledges the write */
function upS(k){ return (S.up&&S.up[k])||null; }
function setUp(k,patch){
  S.up=S.up||{};
  S.up[k]=Object.assign({phase:'idle',pct:0,label:''},S.up[k]||{},patch);
  clearTimeout(upClearT[k]);
  renderUp();
  if((S.up[k].phase==='saved'||S.up[k].phase==='failed')&&S.editing) render();
  if(S.up[k].phase==='saved') upClearT[k]=setTimeout(function(){ upClear(k); },2600);
}
function upClear(k){
  if(S.up&&S.up[k]){ delete S.up[k]; renderUp(); if(!S.editing) render(); }
}
function renderUp(){
  const host=uprogEl();
  const keys=['big','small'].filter(function(k){ return S.up&&S.up[k]&&S.up[k].phase!=='idle'; });
  [...host.querySelectorAll('.upr-row')].forEach(function(r){ if(keys.indexOf(r.dataset.k)<0) r.remove(); });
  if(!keys.length){ host.classList.remove('on'); return; }
  host.classList.add('on');
  keys.forEach(function(k){
    let row=host.querySelector('[data-k="'+k+'"]');
    if(!row){
      row=document.createElement('div'); row.className='upr-row'; row.dataset.k=k;
      row.innerHTML='<div class="upr-t"><span class="upr-l"></span><span class="upr-p"></span></div><div class="upr-k"><div class="upr-f"></div></div>';
      host.appendChild(row);
    }
    const st=S.up[k];
    row.className='upr-row '+(st.phase==='failed'?'bad':(st.phase==='saved'?'good':(st.phase==='pending'?'wait':'')));
    row.querySelector('.upr-l').textContent=(k==='big'?'الصورة الكبيرة · ':'اللوجو · ')+(st.label||'');
    row.querySelector('.upr-p').textContent=(st.phase==='saved')?'اتحفظت':(st.phase==='failed'?'مش اتحفظت':Math.round(st.pct||0)+'%');
    row.querySelector('.upr-f').style.width=Math.max(0,Math.min(100,Math.round(st.pct||0)))+'%';
  });
}
function imgStatusLine(which){
  const st=upS(which); if(!st||st.phase==='idle') return '';
  if(st.phase==='saved') return '<div class="upstat ok">✓ اتحفظت على السيرفر</div>';
  if(st.phase==='failed') return '<div class="upstat bad">✕ مش اتحفظت</div>';
  if(st.phase==='pending') return '<div class="upstat wait">⏳ الصورة ظاهرة عندك، ولسه مستنية تأكيد السيرفر</div>';
  return '<div class="upstat wait">⏳ '+(st.label||'بيتحفظ…')+'</div>';
}
function saveFailMsg(e,data){
  e=e||{};
  const code=String(e.code||e.name||'');
  const kb=data?Math.round(data.length*0.75/1024):0;
  const sz=kb?' ('+kb+' كيلو)':'';
  if(code==='doc-too-big') return 'الصورة مش اتحفظت'+sz+': بيانات الصنف عدّت الحد المسموح في قاعدة البيانات. جرّب صورة أصغر أو امسح الصورة التانية.';
  if(code==='permission-denied') return 'السيرفر رفض يحفظ الصورة (صلاحيات). اتأكد إن حسابك مسموح له بالتعديل.';
  if(code==='unavailable'||code==='deadline-exceeded'||code==='network-request-failed') return 'النت فصل والصورة مش وصلت للسيرفر. الصورة لسه معروضة، دوس «حاول تحفظ تاني» لما النت يرجع.';
  if(code==='resource-exhausted'||code==='quota-exceeded') return 'الحد المسموح في قاعدة البيانات خلص. الصورة مش اتحفظت، جرّب بعد شوية.';
  if(code==='invalid-argument') return 'السيرفر رفض بيانات الصورة'+sz+'. جرّب صورة تانية.';
  if(code==='unauthenticated') return 'الجلسة خلصت. اعمل خروج ودخول تاني وجرّب.';
  if(code==='no-product') return 'الصنف اتقفل قبل ما الصورة تتسجل. افتح الصنف تاني وجرّب.';
  return 'الصورة مش اتحفظت'+sz+'. السبب: '+(code||e.message||'مش معروف')+'. جرّب تاني، ولو فضلت المشكلة ابعتلي الرسالة دي.';
}

function parseCfg(raw){
  const t=String(raw||'').replace(/\u200f|\u200e/g,'');
  const get=k=>{const m=t.match(new RegExp(k+'\\s*[:=]\\s*["\']([^"\']+)["\']'));return m?m[1]:'';};
  let obj=null;
  try{const j=t.slice(t.indexOf('{'),t.lastIndexOf('}')+1);obj=JSON.parse(j.replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g,'$1"$2":').replace(/'/g,'"'));}catch(e){}
  const cfg={
    apiKey:get('apiKey')||obj?.apiKey||'',
    authDomain:get('authDomain')||obj?.authDomain||'',
    projectId:get('projectId')||obj?.projectId||'',
    storageBucket:get('storageBucket')||obj?.storageBucket||'',
    messagingSenderId:get('messagingSenderId')||obj?.messagingSenderId||'',
    appId:get('appId')||obj?.appId||''
  };
  if(!cfg.apiKey||!cfg.projectId||!cfg.authDomain) return null;
  return cfg;
}

function rulesText(){
  /* the rules that actually run on the server. No email is written in them:
     access comes from the members record, so adding or renaming an admin is a
     data change, not a rules change. */
  return [
"rules_version = '2';",
"service cloud.firestore {",
"  match /databases/{database}/documents {",
"",
"    function signedIn() {",
"      return request.auth != null && request.auth.token.email != null;",
"    }",
"    function myEmail() { return request.auth.token.email.lower(); }",
"    function memberDoc() { return /databases/$(database)/documents/members/$(myEmail()); }",
"    function hasMember() { return signedIn() && exists(memberDoc()); }",
"    function mdata() { return get(memberDoc()).data; }",
"    function statusOf() {",
"      return hasMember() ? (mdata().keys().hasAny(['status']) ? mdata().status : 'approved') : 'none';",
"    }",
"    function isApproved() {",
"      return hasMember() && statusOf() == 'approved'",
"        && (!mdata().keys().hasAny(['blocked']) || mdata().blocked != true);",
"    }",
"    function roleOf() {",
"      return isApproved() ? (mdata().keys().hasAny(['role']) ? mdata().role : 'view') : 'none';",
"    }",
"    function canEdit() { return roleOf() == 'edit' || roleOf() == 'manage'; }",
"    function canManage() { return roleOf() == 'manage'; }",
"",
"    match /products/{id} {",
"      allow read: if true;",
"      allow write: if canEdit();",
"      match /versions/{vid} { allow read, write: if canEdit(); }",
"    }",
"    /* meta: المستندات اللي الموقع العام ولينك الزباين محتاجينها بس هي اللي بتتقرا من غير تسجيل.",
"       أي مستند تاني في meta (زي meta/review) محتاج عضو معتمد. */",
"    match /meta/{id} {",
"      allow read: if id in ['brands','colours','store','bank','schema','sizes'] || isApproved();",
"      allow write: if canEdit();",
"    }",
"",
"    match /members/{id} {",
"      allow get: if signedIn() && (id == myEmail() || canManage());",
"      allow list: if canManage();",
"      allow create: if canManage()",
"        || (signedIn() && id == myEmail()",
"            && request.auth.token.email_verified == true",
"            && request.resource.data.keys().hasOnly(['email','username','status','requestedAt'])",
"            && request.resource.data.email == myEmail()",
"            && request.resource.data.status == 'pending');",
"      allow update: if canManage()",
"        || (signedIn() && id == myEmail()",
"            && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['username','lastSeen']));",
"      allow delete: if canManage();",
"    }",
"",
"    match /invites/{code} { allow read, write: if canManage(); }",
    "",
    "    match /chat/{id} {",
    "      allow read: if isApproved();",
    "      allow create: if isApproved()",
    "        && request.resource.data.keys().hasOnly(['uid','email','name','text','img','at'])",
    "        && request.resource.data.uid == request.auth.uid",
    "        && request.resource.data.text is string",
    "        && request.resource.data.text.size() <= 1000",
    "        && (request.resource.data.img == null",
    "            || (request.resource.data.img is string && request.resource.data.img.size() <= 400));",
    "      allow update: if false;",
    "      allow delete: if canManage() || (isApproved() && resource.data.uid == request.auth.uid);",
    "    }",
"  }",
"}"
  ].join('\n');
}

function loadCfg(){
  try{localStorage.removeItem(CFG_KEY);localStorage.removeItem(STEP_KEY);}catch(e){}
  S.cfg=Object.assign({},BAKED_CFG);
  try{const o=localStorage.getItem('scrubs_admin_v1');if(o) S.cfg.adminUser=o;}catch(e){}
  return true;
}

function boot(){
  S.app=initializeApp({apiKey:S.cfg.apiKey,authDomain:S.cfg.authDomain,projectId:S.cfg.projectId,storageBucket:S.cfg.storageBucket||'',messagingSenderId:S.cfg.messagingSenderId||'',appId:S.cfg.appId});
  S.auth=getAuth(S.app); S.db=getFirestore(S.app);
  /* بيانات آخر مرة محفوظة على الجهاز، عشان الكتالوج يفتح من غير نت */
  try{ enableIndexedDbPersistence(S.db).catch(function(){}); }catch(e){}
  onAuthStateChanged(S.auth, async u=>{
    S.user=u||null; S.booting=false;
    if(!u){
      /* the catalogue is public: no account needed to look at it */
      S.guest=true;S.me=null;S.authorized=true;S.pending=false;S.rejected=false;S.blocked=false;S.accessLost=false;S.offlineErr=false;S.needVerify=false;
      if(['settings','fields','members','guide','overhead'].indexOf(S.route.name)>=0) S.route={name:'list',id:null};
      subscribeAll();render();return;
    }
    S.guest=false;
    /* the "email confirmed" flag lives on the account itself, so read it fresh
       every time before deciding what this person is allowed to see */
    try{ await u.reload(); }catch(e){}
    if(S.auth.currentUser) S.user=S.auth.currentUser;
    await checkAccess();
  });
}

function unsubAll(){S.unsub.forEach(f=>{try{f();}catch(e){}});S.unsub=[];}

const DENY_CODES=['permission-denied','unauthenticated','failed-precondition'];
function isDenied(code){return DENY_CODES.indexOf(code)>=0;}
async function checkAccess(){
  S.authorized=false;S.blocked=false;S.offlineErr=false;S.accessErr='';S.needVerify=false;
  const em=norm(S.user&&S.user.email);
  const verified=!!(S.user&&S.user.emailVerified);
  let meCode='';
  try{
    const msnap=await getDoc(doc(S.db,'members',em));
    S.me=msnap.exists()?msnap.data():null;
  }catch(e){S.me=null;meCode=(e&&e.code)||'unknown';}
  if(meCode&&!isDenied(meCode)){
    /* the connection failed, not the permission: never tell a member they are unauthorised */
    S.offlineErr=true;S.accessErr=meCode;render();return;
  }
  if(!S.me){
    if(!verified){
      /* nothing is written for an address that has not been confirmed yet */
      S.needVerify=true;unsubAll();render();return;
    }
    const uname=suggestUser();
    try{
      await setDoc(doc(S.db,'members',em),{email:em,username:uname,status:'pending',requestedAt:serverTimestamp()});
      S.me={email:em,username:uname,status:'pending'};
    }catch(e){
      const c=(e&&e.code)||'';
      if(c==='permission-denied'||c==='unauthenticated'){
        /* a fresh token sometimes still says "email not confirmed" right after
           someone clicks the link in the email, so refresh it and try once more
           before telling a new member anything */
        try{
          await S.user.getIdToken(true);
          await setDoc(doc(S.db,'members',em),{email:em,username:uname,status:'pending',requestedAt:serverTimestamp()});
          S.me={email:em,username:uname,status:'pending'};
        }catch(e3){}
        if(!S.me){
          /* the server refused: an earlier rejection is still on record */
          try{const again=await getDoc(doc(S.db,'members',em));S.me=again.exists()?again.data():null;}catch(e2){}
        }
        if(!S.me){S.accessErr=c;S.authorized=false;unsubAll();render();return;}
      }else{
        S.offlineErr=true;S.accessErr=c;render();return;
      }
    }
  }
  const st=statusOf(S.me);
  S.pending=(st==='pending');S.rejected=(st==='rejected');S.blocked=(st==='blocked');
  if(S.pending||S.rejected||S.blocked){S.authorized=false;S.products=[];S.schema=null;unsubAll();render();return;}
  try{
    const snap=await getDoc(doc(S.db,'meta','schema'));
    S.authorized=true;S.offlineErr=false;S.accessErr='';
    if(!snap.exists()&&canEdit()){
      await setDoc(doc(S.db,'meta','schema'),{fields:DEFAULT_FIELDS,updatedAt:serverTimestamp()});
    }
    subscribeAll();
  }catch(e){
    S.authorized=false;
    const c=(e&&e.code)||'unknown';
    S.accessErr=c;
    S.offlineErr=!isDenied(c);
    render();
  }
}
async function retryAccess(){
  if(S.busy||!S.user) return;
  S.busy=true;S.retrying=true;render();
  try{ await checkAccess(); }
  finally{ S.busy=false;S.retrying=false;render(); }
}
try{window.addEventListener('online',()=>{ if(S.user&&!S.authorized&&S.offlineErr) retryAccess(); });}catch(e){}

function userOk(v){return /^[a-z0-9][a-z0-9._-]{1,22}[a-z0-9]$/.test(norm(v));}
/* a bare word still maps to the old internal address, so an older account keeps working */
function userToEmail(v){const x=norm(v);if(!x) return '';if(x.indexOf('@')>=0) return x;if(!userOk(x)) return '';return x+'@'+USER_DOMAIN;}
function emailToUser(e){const x=norm(e);return x.slice(-(USER_DOMAIN.length+1))==='@'+USER_DOMAIN?x.slice(0,-(USER_DOMAIN.length+1)):x;}
function validEmail(v){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v||''));}
function emailToLogin(raw){const x=norm(raw);if(!x) return '';return x.indexOf('@')>=0?x:userToEmail(x);}
function suggestUser(){
  const u=S.user||{};
  const dn=String(u.displayName||'').trim();
  if(dn) return dn;
  const e=norm(u.email); const i=e.indexOf('@');
  return i>0?e.slice(0,i):e;
}
function statusOf(m){
  if(!m) return 'none';
  const st=m.status;
  if(st==='pending'||st==='approved'||st==='rejected'||st==='blocked') return st;
  return m.blocked?'blocked':'approved';
}
function myRole(){
  if(!S.me) return 'none';
  if(statusOf(S.me)!=='approved') return 'none';
  return S.me.role||'view';
}
function isAdmin(){return myRole()==='manage';}
function canEdit(){const r=myRole();return r==='edit'||r==='manage';}
function canManage(){return myRole()==='manage';}
function roleLabel(r){return r==='manage'?'شريك في القهوة':(r==='edit'?'يقدر يعدل':'مشاهدة فقط');}
function tsMs(v){if(!v) return 0;if(typeof v==='number') return v;if(v.seconds) return v.seconds*1000;if(v.toMillis) return v.toMillis();return 0;}
function fmtDate(v){const ms=tsMs(v);if(!ms) return '';const d=new Date(ms);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}

/* products arrive in pages so the first ones show up fast: the first page is live,
   the rest is fetched in the background, then the whole collection is live again */
const PROD_PAGE=6;
let prodUnsub=null, prodFull=false;
function mergeProducts(docs){
  const byId={};
  S.products.forEach(p=>byId[p.id]=p);
  docs.forEach(d=>{ byId[d.id]=Object.assign({id:d.id},d.data()); });
  S.products=Object.keys(byId).map(k=>byId[k]).sort((a,b)=>(a.order||0)-(b.order||0));
}
function subscribeProducts(){
  if(prodUnsub){ try{prodUnsub();}catch(e){} prodUnsub=null; }
  prodFull=false;
  S.prodLoading=true;
  prodUnsub=onSnapshot(query(collection(S.db,'products'),orderBy('order'),limit(PROD_PAGE)),sn=>{
    mergeProducts(sn.docs);
    maybeSeedBrands();
    if(!S.editing) render();
    if(!prodFull){
      const last=sn.docs[sn.docs.length-1];
      if(last) loadRestOfProducts(last); else attachFullProducts();
    }
  },err=>{console.warn(err);});
  S.unsub.push(function(){ if(prodUnsub){try{prodUnsub();}catch(e){} prodUnsub=null;} });
}
async function loadRestOfProducts(cursor){
  try{
    for(let i=0;i<80;i++){
      const snap=await getDocs(query(collection(S.db,'products'),orderBy('order'),startAfter(cursor),limit(PROD_PAGE)));
      if(!snap.docs.length) break;
      mergeProducts(snap.docs);
      if(!S.editing) render();
      cursor=snap.docs[snap.docs.length-1];
      if(snap.docs.length<PROD_PAGE) break;
    }
  }catch(e){ console.warn('rest products',e); }
  attachFullProducts();
}
function attachFullProducts(){
  if(prodFull) return;
  prodFull=true;
  S.prodLoading=false;
  if(prodUnsub){ try{prodUnsub();}catch(e){} prodUnsub=null; }
  prodUnsub=onSnapshot(query(collection(S.db,'products'),orderBy('order')),sn=>{
    S.products=sn.docs.map(d=>({id:d.id,...d.data()}));
    maybeSeedBrands();
    if(!S.editing) render();
  },err=>{console.warn(err);});
}

function subscribeAll(){
  unsubAll();
  S.unsub.push(onSnapshot(doc(S.db,'meta','schema'),sn=>{
    const d=sn.data();
    S.schema=d&&Array.isArray(d.fields)?d.fields:JSON.parse(JSON.stringify(DEFAULT_FIELDS));
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  subscribeProducts();
  S.unsub.push(onSnapshot(doc(S.db,'meta','brands'),sn=>{
    const d=sn.data();
    S.brandsLoaded=true; S.brandsExists=sn.exists();
    S.brands=(d&&Array.isArray(d.items))?d.items:[];
    maybeSeedBrands();
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  S.unsub.push(onSnapshot(doc(S.db,'meta','colours'),sn=>{
    const d=sn.data();
    S.coloursLoaded=true;
    S.colours=(d&&Array.isArray(d.items))?d.items:[];
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  S.unsub.push(onSnapshot(doc(S.db,'meta','bank'),sn=>{
    const d=sn.data();
    S.bankExists=sn.exists();
    S.bank=(d&&typeof d==='object')?d:{};
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  S.unsub.push(onSnapshot(doc(S.db,'meta','sizes'),sn=>{
    const d=sn.data();
    S.sizes=(d&&d.brands&&typeof d.brands==='object')?d.brands:{};
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  S.unsub.push(onSnapshot(doc(S.db,'meta','store'),sn=>{
    const d=sn.data();
    S.storeExists=sn.exists();
    S.store=(d&&typeof d==='object')?d:{};
    if(!S.editing) render();
  },err=>{console.warn(err);}));
  if(canManage()){
    const onErr=err=>{if(err&&err.code==='permission-denied'){S.accessLost=true;S.authorized=false;render();}};
    S.unsub.push(onSnapshot(collection(S.db,'members'),sn=>{
      S.members=sn.docs.map(d=>({id:d.id,...d.data()}));
      if((S.route.name==='settings'||S.route.name==='members')&&!S.editing) render();
    },onErr));
  }
  render();
}

function render(){
  if(S.booting||S.retrying){app.innerHTML='<div class="wrap"><div class="empty">لحظة…</div></div>';return;}
  setTimeout(syncUndoBtns,0);
  if(S.route.name==='invite'&&!S.authorized){
    /* invites are retired: an old link must never start or grant access */
    app.innerHTML=viewInviteRetired();return;
  }
  if(!S.user&&!S.guest){app.innerHTML=viewLogin();return;}
  if(S.pending){app.innerHTML=viewPending();return;}
  if(S.rejected){app.innerHTML=viewRejected();return;}
  if(S.blocked||S.accessLost){app.innerHTML=viewBlocked();return;}
  if(S.needVerify){app.innerHTML=viewVerify();return;}
  if(!S.authorized){app.innerHTML=S.offlineErr?viewOffline():viewNoAccess();return;}
  if(S.guest&&['settings','fields','members','guide','account','catalogue','data','theme','help','chat','complete','review','study','quiz','sheet','compare','ask','wrong','cards'].indexOf(S.route.name)>=0) S.route={name:'list',id:null};
  /* customer link: catalogue and product pages only, nothing internal */
  if(S.cust&&['list','product','care','bank'].indexOf(S.route.name)<0) S.route={name:'list',id:null};
  /* صفحة «التعامل مع العميل» داخلية: محتاجة تسجيل دخول */
  if(S.route.name==='client'&&!S.user) S.route={name:'list',id:null};

  if(S.route.name!=='chat'&&S.chat.unsub) stopChatSub();
  let body='';
  if(S.route.name==='product') body=viewProduct();
  else if(S.route.name==='chat') body=viewChat();
  else if(S.route.name==='fields') body=canEdit()?viewFields():viewList();
  else if(S.route.name==='members') body=canManage()?viewMembers():viewList();
  else if(S.route.name==='settings') body=viewSettings();
  else if(S.route.name==='account') body=viewSetAccount();
  else if(S.route.name==='catalogue') body=canManage()?viewSetCatalogue():viewList();
  else if(S.route.name==='data') body=canEdit()?viewSetData():viewList();
  else if(S.route.name==='theme') body=viewSetTheme();
  else if(S.route.name==='stock') body=canEdit()?viewStock():viewList();
  else if(S.route.name==='trash') body=canEdit()?viewTrash():viewList();
  else if(S.route.name==='sizes') body=canEdit()?viewSizes():viewList();
  else if(S.route.name==='complete') body=viewComplete();
  else if(S.route.name==='review') body=viewReview();
  else if(S.route.name==='study') body=viewStudy();
  else if(S.route.name==='quiz') body=viewQuiz();
  else if(S.route.name==='sheet') body=viewSheet();
  else if(S.route.name==='compare') body=viewCompare();
  else if(S.route.name==='ask') body=viewAsk();
  else if(S.route.name==='wrong') body=viewWrong();
  else if(S.route.name==='cards') body=viewCards();
  else if(S.route.name==='help') body=viewSetHelp();
  else if(S.route.name==='guide') body=viewGuide();
  else if(S.route.name==='client') body=viewClient();
  else if(S.route.name==='care') body=viewCare();
  else if(S.route.name==='bank') body=viewBank();
  else if(S.route.name==='overhead') body=viewOverhead();
  else if(S.route.name==='crocs') body=viewCrocs();
  else if(S.route.name==='steth') body=viewSteth();
  else body=viewList();
  app.innerHTML=body+tabs()+shareSheet()+sizeSheet();
}

function tabs(){
  if(S.cust) return '';
  const r=S.route.name;
  const on=n=>r===n||(n==='list'&&r==='product')||(n==='settings'&&['account','catalogue','data','theme','help','fields','members','sizes','stock','trash','complete','review'].indexOf(r)>=0)?'on':'';
  const I=(d)=>'<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
  return '<div class="tabs">'+
   '<button data-a="go" data-r="list" class="'+on('list')+'">'+I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>')+'الكتالوج</button>'+
(S.guest?'':'<button data-a="go" data-r="chat" class="'+on('chat')+'">'+I('<path d="M21 12a8 8 0 0 1-8 8H7l-4 3v-6.5A8 8 0 0 1 11 4h2a8 8 0 0 1 8 8z"/>')+'المحادثة</button>')+(S.guest?'':'<button data-a="go" data-r="settings" class="'+on('settings')+'">'+I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3V3a2 2 0 1 1 4 0v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9h0a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>')+'الإعدادات</button>')+
  '</div>';
}

/* ---------- login ---------- */
function waveSwap(){
  const w=document.getElementById('lgwave'), g=document.getElementById('lgwrap');
  if(!w||!g||w.dataset.busy==='1') return;
  w.dataset.busy='1';
  w.classList.remove('down'); w.classList.add('up');
  setTimeout(function(){
    g.classList.toggle('b');
    w.classList.remove('up'); w.classList.add('down');
    setTimeout(function(){
      w.style.transition='none'; w.classList.remove('down'); void w.offsetWidth; w.style.transition='';
      w.dataset.busy='0';
    },500);
  },480);
}
function viewLogin(){
  const signup=S.authMode==='up';
  const A='<div class="lgA">'+
   '<div class="logo">🩺</div>'+
   '<h1 style="font-size:20px;margin-bottom:4px">كتالوج السكرابس</h1>'+
   '<div class="mini" style="margin-bottom:16px">'+esc(S.cfg.projectId)+'</div>'+
   '<div class="card pad">'+
   (S.authErr?'<div class="err">'+esc(S.authErr)+'</div>':'')+
   (S.authMsg?'<div class="ok">'+esc(S.authMsg)+'</div>':'')+
   '<div class="field"><label>البريد الإلكتروني</label><input id="email" type="email" inputmode="email" autocapitalize="none" spellcheck="false" dir="ltr" autocomplete="username" placeholder="name@gmail.com" value="'+esc(S.lastEmail||'')+'"></div>'+
   (signup?'<div class="field"><label>الاسم اللي يظهر للأعضاء</label><input id="dispname" dir="auto" autocapitalize="words" placeholder="مثال: محمد"></div>':'')+
   '<div class="field"><label>الباسورد</label><input id="pass" type="password" dir="ltr" autocomplete="'+(signup?'new-password':'current-password')+'"></div>'+
   (signup
     ?'<div class="hint">هتبعتلك رسالة تأكيد على الإيميل. لازم تدوس على اللينك قبل ما طلبك يوصل.</div>'
     :'<label class="remember"><input type="checkbox" id="remember"'+(S.remember?' checked':'')+'><span>تسجيل الدخول تلقائيًا</span></label>')+
   '<button class="btn wide" data-a="login">'+(signup?'إنشاء حساب':'دخول')+'</button>'+
   (signup?'':'<div style="height:10px"></div><button class="btn ghost wide" data-a="forgot">نسيت الباسورد؟</button>')+
   '<div style="height:10px"></div>'+
   '<button class="btn ghost wide" data-a="authmode">'+(signup?'عندك حساب؟ سجّل دخول':'معندكش حساب؟ اعمل حساب جديد')+'</button>'+
   '</div>'+
   '<div class="hint" style="text-align:center;margin-top:14px">'+
     (signup?'أي حد يقدر يعمل حساب. الحساب بيفضل معلّق ومش شايف حاجة غير لما نل يوافق عليه.'
            :'ادخل بإيميلك والباسورد بتاعك. لو نسيت الباسورد، دوس «نسيت الباسورد؟».')+
   '</div>'+
   '<div style="height:6px"></div>'+
   '<button class="btn ghost wide" data-a="wave">إيه الكتالوج ده؟</button>'+
   (S.guest?'<div style="height:8px"></div><button class="btn ghost wide" data-a="guestmode">رجوع للكتالوج من غير تسجيل</button>':'')+
   '</div>';
  const B='<div class="lgB">'+
   '<div class="logo">🩺</div>'+
   '<h1 style="font-size:20px;margin-bottom:4px">الكتالوج بيشتغل إزاي</h1>'+
   '<div class="mini" style="margin-bottom:16px">صور وأصناف ومقاسات في مكان واحد</div>'+
   '<div class="card pad">'+
   '<div class="wrow"><span class="wnum">١</span><span>بتعمل حساب بإيميلك، وبتأكد الإيميل من الرسالة اللي بتجيلك.</span></div>'+
   '<div class="wrow"><span class="wnum">٢</span><span>بعد التأكيد بس، طلبك بيوصل لنل ويقبله أو يرفضه.</span></div>'+
   '<div class="wrow"><span class="wnum">٣</span><span>أي تعديل بيتحفظ على السيرفر، وبيوصل لكل الأعضاء على طول.</span></div>'+
   '</div>'+
   '<div style="height:10px"></div>'+
   '<button class="btn wide" data-a="wave">رجوع للدخول</button>'+
   '</div>';
  return '<div class="wrap"><div class="loginbox"><div class="lgwrap" id="lgwrap">'+A+B+
   '<div class="lgwave" id="lgwave"><svg viewBox="0 0 100 46" preserveAspectRatio="none" aria-hidden="true"><path d="M0 46 L0 26 C8 12 16 34 26 26 C36 18 44 36 54 28 C64 20 72 34 82 26 C90 20 96 24 100 22 L100 46 Z"/></svg></div>'+
   '</div></div></div>';
}

function viewVerify(){
  const em=esc(norm(S.user?S.user.email:''));
  return '<div class="wrap"><div class="loginbox"><div class="logo">✉️</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">فعّل إيميلك الأول</h1>'+
   '<p>بعتنالك رسالة تأكيد على <b dir="ltr">'+em+'</b>. افتح الرسالة واضغط على اللينك، وبعدها ارجع هنا واضغط «فعّلت الإيميل».</p>'+
   '<p class="hint">طلبك مش بيوصل لنل غير بعد ما تأكد الإيميل. لو الرسالة مش موجودة، بص في الـ Spam.</p>'+
   (S.verifyMsg?'<div class="'+(S.verifyErr?'err':'ok')+'">'+esc(S.verifyMsg)+'</div>':'')+
   '<div style="height:10px"></div><button class="btn wide" data-a="verified">فعّلت الإيميل — كمّل</button>'+
   '<div style="height:8px"></div><button class="btn ghost wide" data-a="resendverify">ابعت الرسالة تاني</button>'+
   '<div style="height:8px"></div><button class="btn ghost wide" data-a="signout">تسجيل خروج</button>'+
   '</div></div>';
}

function viewBlocked(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">🚫</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">تم إيقاف وصولك</h1>'+
   '<p>حسابك موقوف من الكتالوج دلوقتي، فمش قادر يقرأ أو يعدّل أي حاجة.</p>'+
   '<p class="hint">كلم نل لو ده حصل بالغلط.</p>'+
   '<div style="height:10px"></div><button class="btn wide" data-a="signout">تسجيل خروج</button></div></div>';
}

function viewPending(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">⏳</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">حسابك مستني موافقة</h1>'+
   '<p>إيميلك <b dir="ltr">'+esc(norm(S.user?S.user.email:''))+'</b> اتأكد، وطلبك وصل لنل. أول ما يقبله، هتدخل الكتالوج على طول.</p>'+
   '<p class="hint">قبل الموافقة مفيش وصول للكتالوج، ومفيش حاجة محتاج تعملها دلوقتي غير إنك تستنى.</p>'+
   '<div style="height:10px"></div><button class="btn wide" data-a="recheck">اتأكد تاني</button>'+
   '<div style="height:8px"></div><button class="btn ghost wide" data-a="signout">تسجيل خروج</button>'+
   '</div></div>';
}
function viewRejected(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">🚫</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">طلبك اترفض</h1>'+
   '<p>الإيميل <b dir="ltr">'+esc(norm(S.user?S.user.email:''))+'</b> مش مسموح له بالكتالوج، ومش هيقدر يقدّم طلب تاني.</p>'+
   '<p class="hint">لو ده حصل بالغلط، كلم نل — هو يقدر يسامح الإيميل ده من شاشة الأعضاء.</p>'+
   '<div style="height:10px"></div><button class="btn wide" data-a="signout">تسجيل خروج</button>'+
   '</div></div>';
}
function viewNoAccess(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">🔒</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">الحساب ده مش مصرّح له</h1>'+
   '<p>سجلت دخول بإيميل <b dir="ltr">'+esc(norm(S.user?S.user.email:''))+'</b>، بس السيرفر رفض الطلب.</p>'+
   (S.accessErr?'<p class="hint">كود المشكلة: <span dir="ltr">'+esc(S.accessErr)+'</span></p>':'')+
   '<p class="hint">كلم نل يبص على سجلك في تاب الأعضاء.</p>'+
   '<div style="height:10px"></div><button class="btn wide" data-a="signout">تسجيل خروج</button>'+
   '</div></div>';
}

function viewOffline(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">📶</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">مش قادر أوصل للسيرفر</h1>'+
   '<p>النت فصل أو السيرفر مش مستجيب. بياناتك محفوظة زي ما هي، وكل اللي محتاج تعمله إنك تجرب تاني.</p>'+
   (S.accessErr?'<p class="hint">كود المشكلة: <span dir="ltr">'+esc(S.accessErr)+'</span></p>':'')+
   '<div style="height:10px"></div><button class="btn wide" data-a="retry">حاول تاني</button>'+
   '<div style="height:8px"></div><button class="btn ghost wide" data-a="signout">تسجيل خروج</button>'+
   '</div></div>';
}

function fieldById(id){return (S.schema||[]).find(f=>f.id===id);}
function val(p,id){return (p.v&&p.v[id])||'';}

function searchNorm(str){
  let t=String(str||'');
  t=t.replace(/\u0640/g,'').replace(/[\u064B-\u0652\u0670]/g,'');
  t=t.replace(/[\u0660-\u0669]/g,function(d){return String(d.charCodeAt(0)-0x0660);});
  t=t.replace(/[\u06F0-\u06F9]/g,function(d){return String(d.charCodeAt(0)-0x06F0);});
  t=t.toLowerCase();
  t=t.replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A');
  t=t.replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
  return t;
}
function catalogueSizes(){
  const seen={},out=[];
  (S.products||[]).forEach(function(p){ splitList(val(p,'sizes')).forEach(function(x){ const t=String(x).trim(), k=norm(t); if(k&&!seen[k]){seen[k]=1;out.push(t);} }); });
  const order=['XS','S','M','L','XL','2XL','XXL','3XL','XXXL','4XL'];
  out.sort(function(a,b){
    const ia=order.indexOf(String(a).toUpperCase()), ib=order.indexOf(String(b).toUpperCase());
    if(ia>=0&&ib>=0) return ia-ib;
    if(ia>=0) return -1;
    if(ib>=0) return 1;
    return String(a).localeCompare(String(b),'ar');
  });
  return out;
}
function createdMs(p){ const c=p.createdAt; try{ if(c&&c.toDate) return c.toDate().getTime(); if(c) return new Date(c).getTime()||0; }catch(e){} return 0; }
function sortProducts(arr){
  const s=S.filter.sort||'order';
  if(s==='order') return arr;
  const a2=arr.slice();
  if(s==='new') a2.sort(function(a,b){ return createdMs(b)-createdMs(a); });
  else if(s==='price-asc') a2.sort(function(a,b){ const x=priceNum(a).n, y=priceNum(b).n; if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; return x-y; });
  else if(s==='price-desc') a2.sort(function(a,b){ const x=priceNum(a).n, y=priceNum(b).n; if(x==null&&y==null) return 0; if(x==null) return 1; if(y==null) return -1; return y-x; });
  return a2;
}
function filtered(qOverride){
  const askP=parseAsk(qOverride==null?S.filter.q:qOverride);
  const terms=askP.terms||[];
  const res=S.products.filter(p=>{
    if(p.deleted) return false;
    if(!visibleProduct(p)) return false;
    const v=p.v||{};
    if(S.filter.brand&&v.brand!==S.filter.brand) return false;
    if(S.filter.gender&&v.gender!==S.filter.gender) return false;
    if(S.filter.colour){
      const want=norm(S.filter.colour);
      const has=splitList(val(p,'colours')).some(x=>{const c=colourMatch(x);return norm(c?c[0]:x)===want;});
      if(!has) return false;
    }
    if(S.filter.size){
      const want=norm(S.filter.size);
      const has=splitList(val(p,'sizes')).some(function(x){ return norm(x)===want; });
      if(!has) return false;
    }
    if(askP.priceMax!==null||askP.priceMin!==null){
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
}

function catalogueColours(){
  const seen={},out=[],ov=colourOverrides();
  (S.products||[]).forEach(p=>splitList(val(p,'colours')).forEach(x=>{
    const c=colourMatch(x), key=norm(c?c[0]:x);
    if(!key||seen[key]) return; seen[key]=1;
    const o=ov[key];
    out.push({v:c?c[0]:x, ar:(o&&o.ar)?o.ar:(c?(c[1]||c[0]):x), hex:(o&&o.hex)?o.hex:(c?c[2]:'')});
  }));
  out.sort((a,b)=>String(a.ar).localeCompare(String(b.ar),'ar'));
  return out;
}
/* ---------- brands: one managed list in meta/brands ---------- */
function brandsAll(){
  const out=[],seen={};
  (S.brands||[]).forEach(b=>{const t=String(b||'').trim(),k=norm(t); if(k&&!seen[k]){seen[k]=1;out.push(t);}});
  return out.sort((a,b)=>String(a).localeCompare(String(b),'ar'));
}
function productBrands(){
  const out=[],seen={};
  (S.products||[]).forEach(p=>{const t=String(val(p,'brand')||'').trim(),k=norm(t); if(k&&!seen[k]){seen[k]=1;out.push(t);}});
  return out;
}
function brandsMissing(){
  const have={}; brandsAll().forEach(b=>have[norm(b)]=1);
  return productBrands().filter(b=>!have[norm(b)]);
}
function brandUse(name){
  const k=norm(name);
  return (S.products||[]).filter(p=>norm(val(p,'brand'))===k);
}
async function saveBrands(arr){
  const seen={},items=[];
  (arr||[]).forEach(b=>{const t=String(b||'').trim(),k=norm(t); if(k&&!seen[k]){seen[k]=1;items.push(t);}});
  await setDoc(doc(S.db,'meta','brands'),{items:items,updatedAt:serverTimestamp()},{merge:true});
  S.brands=items; S.brandsExists=true;
  return items;
}
/* ---------- colours: names he can change himself, stored in meta/colours ---------- */
function colourOverrides(){
  const m={};
  (S.colours||[]).forEach(c=>{ if(c&&c.v){ const k=norm(c.v); if(k) m[k]=c; } });
  return m;
}
function colourList(){
  const ov=colourOverrides(), out=[], seen={};
  const push=function(v){
    const c=colourMatch(v), canon=(c?c[0]:String(v||'').trim()), k=norm(canon);
    if(!k||seen[k]) return; seen[k]=1;
    const o=ov[k];
    out.push({v:canon, name:(o&&o.ar)?o.ar:(c?(c[1]||c[0]):canon), en:canon, hex:(o&&o.hex)?o.hex:(c?(c[2]||''):''), custom:!!o, hidden:!!(o&&o.hidden)});
  };
  COLOUR_PAL.forEach(function(c){ push(c[0]); });
  (S.colours||[]).forEach(function(c){ if(c&&c.v) push(c.v); });
  (S.products||[]).forEach(function(p){ splitList(val(p,'colours')).forEach(push); });
  out.sort(function(a,b){ if(!!a.hidden!==!!b.hidden) return a.hidden?1:-1; return String(a.name).localeCompare(String(b.name),'ar'); });
  return out;
}
/* الأصناف اللي لسه مكتوب فيها اللون ده بالاسم */
function colourUsage(v){
  const k=norm(v), hits=[];
  (S.products||[]).forEach(function(p){
    if(!p||p.deleted) return;
    const list=splitList(val(p,'colours'));
    const has=list.some(function(tok){ const c=colourMatch(tok); return norm(c?c[0]:tok)===k; });
    if(has) hits.push({id:p.id,name:val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم'});
  });
  return hits;
}
function colourRow(c){
  const used=colourUsage(c.v).length, hx=c.hex||'#808080';
  return '<div class="ccard'+(c.hidden?' off':'')+'">'+
    '<div class="crow1">'+
      '<label class="csw" title="غيّر الدرجة"><input type="color" data-chex="1" value="'+esc(hx)+'"><i style="background:'+esc(hx)+'"></i></label>'+
      '<div class="cnm">'+
        '<input data-car="1" dir="auto" value="'+esc(c.name)+'" placeholder="الاسم بالعربي" aria-label="الاسم بالعربي">'+
        '<input data-cen="1" dir="ltr" value="'+esc(c.en)+'" placeholder="English name" aria-label="English name">'+
      '</div>'+
    '</div>'+
    '<div class="crow2">'+
      '<span class="mini">'+(c.hidden?'متشال من القايمة':(used?used+' صنف بيستخدمه':'مش مستخدم في أي صنف'))+'</span>'+
      '<div style="display:flex;gap:6px">'+
        (c.hidden
          ? '<button class="btn ghost sm" data-a="colourrestore" data-v="'+esc(c.v)+'">رجّعه</button>'
          : '<button class="btn sm" data-a="coloursave" data-v="'+esc(c.v)+'">حفظ السطر</button>'+
            '<button class="btn danger sm" data-a="colourdel" data-v="'+esc(c.v)+'">مسح</button>')+
      '</div>'+
    '</div>'+
  '</div>';
}
function colourFixBanner(){
  const f=S.colourFix; if(!f||!f.ids||!f.ids.length) return '';
  const n=f.ids.length;
  const who=(n===1)?('صنف واحد لسه مكتوب فيه «'+f.from+'»: '+f.names[0]):(n+' صنف لسه مكتوب فيهم «'+f.from+'»');
  const lead=(f.kind==='rename')?('الاسم بقى «'+f.to+'»، بس '):'اللون اتشال من القايمة، بس ';
  return '<div class="card pad fixb" style="margin-bottom:10px">'+
    '<div style="font-weight:700;font-size:13.5px;margin-bottom:6px">'+lead+who+'</div>'+
    '<div class="mini" style="margin-bottom:10px;line-height:1.6">لو حابب أدّيهم كلهم دلوقتي، دوس الزرار. اللي هيتغيّر هو خانة الألوان في الأصناف دي بس، ومش هلمس أي خانة تانية.</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-a="coloursync">'+(f.kind==='rename'?'حدّث '+n+' صنف':'شيله من '+n+' صنف')+'</button><button class="btn ghost" data-a="colourfixskip">سيبها زي ما هي</button></div>'+
  '</div>';
}
async function saveColours(items){
  const clean=[];
  (items||[]).forEach(function(c){
    const v=String(c&&c.v||'').trim(); if(!v) return;
    const ar=String(c.ar||v).trim()||v, hex=String(c.hex||'').trim();
    const o={v:v, ar:ar, hex:hex};
    if(c&&c.hidden) o.hidden=true;
    clean.push(o);
  });
  await setDoc(doc(S.db,'meta','colours'),{items:clean,updatedAt:serverTimestamp()},{merge:true});
  S.colours=clean;
  return clean;
}

/* ---------- bank details: he types them himself, stored in meta/bank ---------- */
/* shown only when nothing is stored yet; once he saves, his values win and empty fields stay hidden */
const BANK_DEFAULT={name:'Medical Store',acct:'10006147462',iban:'EG060010001000000000106147462'};
function bankData(){
  const src=(S.bankExists&&S.bank)?S.bank:BANK_DEFAULT;
  return {
    name:String(src.name||'').trim(),
    acct:String(src.acct||'').trim(),
    iban:String(src.iban||'').replace(/\s+/g,'').toUpperCase()
  };
}
function bankRows(){
  const b=bankData();
  return [
    {ar:'الاسم', en:'Name', v:b.name, iban:false},
    {ar:'رقم الحساب', en:'Account Number', v:b.acct, iban:false},
    {ar:'الآيبان', en:'IBAN', v:b.iban, iban:true}
  ].filter(function(r){ return !!r.v; });
}
function ibanGroups(v){
  const s=String(v||'').replace(/\s+/g,'');
  return s.replace(/(.{4})/g,'$1 ').trim();
}
/* ---------- customer link + order button: settings live in meta/store ---------- */
function storeWa(){
  const raw=String((S.storeExists&&S.store&&S.store.waPhone)||'').replace(/[^0-9]/g,'');
  return raw;
}
/* الأصناف اللي لسه من غير اسم مش بتظهر للزائر، وبتفضل ظاهرة لأي حد داخل بحساب */
function namedProduct(p){ return !!(val(p,'nameAr')||val(p,'nameEn')); }
function isPublished(p){ return !p || p.published!==false; }
/* الزائر ولينك الزباين بيشوفوا المنشور بس، وأي حد داخل بيشوف الكل */
function visibleProduct(p){ return !!S.user || (namedProduct(p)&&isPublished(p)); }
function stockOf(p){
  const v=p&&p.stock;
  return (typeof v==='number'&&isFinite(v))?v:null;
}
function stockLabel(p){
  const st=stockOf(p);
  if(st===null) return 'محتاج إدخال';
  if(st<=0) return 'خلص';
  return 'متوفر · '+st+' قطعة';
}
function stockTag(p){
  const st=stockOf(p);
  if(st===null) return '';
  return st<=0?'<span class="tag sbadge out">خلص</span>':'';
}
async function loadStockLog(id){
  if(!canEdit()||!id) return;
  if(S.stockLogFor===id) return;
  S.stockLogFor=id;
  try{
    const q=query(collection(S.db,'products',id,'stocklog'),orderBy('at','desc'),limit(5));
    const sn=await getDocs(q);
    S.stockLog=sn.docs.map(d=>Object.assign({id:d.id},d.data()));
    render();
  }catch(e){ S.stockLog=[]; }
}
async function logAudit(id,what){
  if(!canEdit()||!id) return;
  try{
    await setDoc(doc(S.db,'products',id,'private','audit'),
      {entries:arrayUnion({at:new Date().toISOString(),by:(S.user&&S.user.email)||'',what:what||''})},{merge:true});
    S.auditFor='';
  }catch(e){ console.warn('audit',e); }
}
async function loadAudit(id){
  if(!canEdit()||!id) return;
  if(S.auditFor===id) return;
  S.auditFor=id;
  try{
    const sn=await getDoc(doc(S.db,'products',id,'private','audit'));
    const d=sn.exists()?(sn.data()||{}):{};
    const arr=Array.isArray(d.entries)?d.entries:[];
    S.audit=arr.slice(-8).reverse();
    render();
  }catch(e){ S.audit=[]; }
}
async function loadCost(id){
  if(!canEdit()||!id) return;
  if(S.costFor===id) return;
  S.costFor=id;
  try{
    const sn=await getDoc(doc(S.db,'products',id,'private','cost'));
    S.cost=sn.exists()? (sn.data()||{}) : {};
    render();
  }catch(e){ S.cost={}; }
}
async function saveCost(id,v){
  const p=S.products.find(x=>x.id===id);
  if(!p) return;
  const n=Math.max(0,Math.floor(Number(v)||0));
  try{
    await setDoc(doc(S.db,'products',id,'private','cost'),{cost:n,updatedAt:serverTimestamp(),by:(S.user&&S.user.email)||''},{merge:true});
    S.cost={cost:n};
    toast(n?('سعر التكلفة اتحفظ: '+n):'اتمسح سعر التكلفة');
    render();
  }catch(e){ console.warn(e); toast('مش قادر أحفظ سعر التكلفة'); }
}
function marginText(p){
  const c=Number(S.cost&&S.cost.cost)||0;
  const pr=priceNum(p);
  if(!c) return 'محتاج إدخال سعر التكلفة';
  if(!pr.num) return 'سعر البيع مش متسجل';
  const gain=pr.num-c;
  const pct=Math.round((gain/pr.num)*1000)/10;
  return (gain>=0?'الربح ':'الخسارة ')+Math.abs(gain)+' جنيه · '+Math.abs(pct)+'% من سعر البيع';
}
async function setStock(id,v,note){
  const p=S.products.find(x=>x.id===id);
  if(!p) return;
  const from=stockOf(p);
  const to=Math.max(0,Math.floor(Number(v)||0));
  try{
    await setDoc(doc(S.db,'products',id),{stock:to,stockAt:serverTimestamp(),stockBy:(S.user&&S.user.email)||''},{merge:true});
    const lp=S.products.find(x=>x.id===id); if(lp) lp.stock=to;
    try{
      await addDoc(collection(S.db,'products',id,'stocklog'),{at:serverTimestamp(),by:(S.user&&S.user.email)||'',from:from,to:to,note:note||''});
    }catch(e){ console.warn('stocklog',e); }
    S.stockLogFor='';
    toast('المخزون بقى '+to);
    await loadStockLog(id);
    render();
  }catch(e){ console.warn(e); toast('مش قادر أحفظ المخزون'); }
}
function sizeRows(brand){
  const b=String(brand||'');
  const g=S.sizes&&S.sizes[b];
  return (g&&Array.isArray(g.rows))?g.rows:[];
}
function sizeText(brand){
  return sizeRows(brand).map(function(r){return r.size+' | '+r.m;}).join('\n');
}
async function saveSizeGuide(brand,txt){
  const rows=String(txt||'').split('\n').map(function(l){return l.trim();}).filter(Boolean).map(function(l){
    const i=l.indexOf('|');
    return i<0? {size:l,m:''} : {size:l.slice(0,i).trim(), m:l.slice(i+1).trim()};
  });
  const next=Object.assign({},S.sizes);
  if(rows.length) next[brand]={rows:rows}; else delete next[brand];
  try{
    await setDoc(doc(S.db,'meta','sizes'),{brands:next,updatedAt:serverTimestamp()},{merge:true});
    S.sizes=next; toast('دليل المقاسات اتحفظ'); render();
  }catch(e){ console.warn(e); toast('مش قادر أحفظ الدليل'); }
}
function openSizes(brand){
  S.sheet={type:'sizes',brand:brand||''};
  render();
}
function closeSheet(){ S.sheet=null; render(); }
function sizeSheet(){
  const sh=S.sheet;
  if(!sh||sh.type!=='sizes') return '';
  const rows=sizeRows(sh.brand);
  return '<div class="shback" data-a="sheetclose"></div>'+
    '<div class="shsheet">'+
      '<div class="shhead">دليل المقاسات · '+esc(sh.brand||'')+'</div>'+
      (rows.length
        ? '<div class="card pad"><table class="sztab"><thead><tr><th>المقاس</th><th>المقاسات (سم)</th></tr></thead><tbody>'+
            rows.map(function(r){return '<tr><td>'+esc(r.size)+'</td><td>'+esc(r.m)+'</td></tr>';}).join('')+'</tbody></table></div>'
        : '<div class="mini" style="text-align:center;padding:10px">مفيش دليل مقاسات للماركة دي لسه.</div>')+
      '<div style="height:10px"></div><button class="btn ghost wide" data-a="sheetclose">إغلاق</button>'+
    '</div>';
}
function customerLink(){
  return location.origin+location.pathname+'?c=1';
}
function orderText(p){
  const name=(val(p,'nameAr')||val(p,'nameEn')||'صنف').replace(/[،,\s]+$/,'');
  const pr=priceNum(p);
  const link=location.origin+location.pathname+'#/p/'+p.id;
  return 'عايز أطلب: '+name+(pr.raw?(' · '+pr.raw+' جنيه'):'')+'\n'+link;
}
function orderWhatsApp(p){
  if(!p) return;
  const wa=storeWa();
  if(!wa){ toast('الطلب على واتساب لسه مش متظبط'); return; }
  window.open('https://wa.me/'+wa+'?text='+encodeURIComponent(orderText(p)),'_blank');
}
function saveWa(){
  const el=document.getElementById('waphone');
  const raw=String((el&&el.value)||'').replace(/[^0-9]/g,'');
  if(raw && raw.length<10){ toast('الرقم قصير، اكتبه بالكود الدولي'); return; }
  setDoc(doc(S.db,'meta','store'),{waPhone:raw,updatedAt:serverTimestamp()},{merge:true})
    .then(function(){ toast(raw?'اتحفظ رقم الواتساب':'اتمسح رقم الواتساب'); })
    .catch(function(e){ console.warn(e); toast('مش قادر أحفظ الرقم'); });
}
function saveBank(v){
  return setDoc(doc(S.db,'meta','bank'),{name:v.name||'',acct:v.acct||'',iban:v.iban||'',updatedAt:serverTimestamp()},{merge:true});
}

/* the very first run builds the list from the brands already written in products */
let brandSeedTried=false;
async function maybeSeedBrands(){
  if(brandSeedTried||!S.brandsLoaded||S.brandsExists) return;
  if(!canEdit()||!(S.products||[]).length) return;
  brandSeedTried=true;
  try{ await saveBrands(productBrands()); if(!S.editing) render(); }catch(e){ console.warn('seed brands',e); }
}
function showPrompt(title,ph,cb,val){
  const d=document.createElement('div'); d.className='mask'; d.id='mask';
  d.innerHTML='<div class="sheet"><h3>'+esc(title)+'</h3>'+
    '<div class="field"><input id="promptval" dir="auto" value="'+esc(val||'')+'" placeholder="'+esc(ph||'')+'"></div>'+
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn" data-p="ok" style="flex:1">حفظ</button>'+
    '<button class="btn ghost" data-p="no" style="flex:1">إلغاء</button></div></div>';
  document.body.appendChild(d);
  const inp=d.querySelector('#promptval');
  setTimeout(function(){try{inp.focus();}catch(e){}},60);
  const done=function(ok){const v=inp.value.trim(); d.remove(); if(ok&&v) cb(v);};
  d.addEventListener('click',function(ev){const b=ev.target.closest('[data-p]'); if(!b) return; done(b.dataset.p==='ok');});
  inp.addEventListener('keydown',function(ev){if(ev.key==='Enter'){ev.preventDefault(); done(true);}});
}
function priceNum(p){
  const raw=String(val(p,'price')==null?'':val(p,'price')).trim();
  const n=Number(raw.replace(/[^\d.]/g,''));
  return {raw:raw,n:(raw!==''&&isFinite(n)&&n>0)?n:null};
}
function bulkPreview(brand,amt){
  const ps=brandUse(brand);
  if(!ps.length) return toast('الماركة دي ملهاش أصناف');
  const rows=ps.map(p=>{
    const pr=priceNum(p);
    const next=(pr.n!==null)?Math.round((pr.n+amt)*100)/100:null;
    return {id:p.id,name:String(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم'),old:pr.n,
      next:(next!==null&&next>0)?next:null, why:(pr.n===null?'no-price':'too-low')};
  });
  const go=rows.filter(r=>r.next!==null), skip=rows.filter(r=>r.next===null);
  if(!go.length) return toast('مفيش صنف في الماركة دي له سعر يتعدل');
  const diff=Math.round(go.reduce((a,r)=>a+(r.next-r.old),0)*100)/100;
  let html='<div style="max-height:44vh;overflow:auto;direction:rtl"><table style="width:100%;font-size:12.5px;border-collapse:collapse">'+
    '<tr style="color:#5d6b73"><th style="text-align:start;padding:4px 0">الصنف</th><th>قبل</th><th>بعد</th></tr>';
  rows.forEach(r=>{
    html+='<tr style="border-top:1px solid rgba(0,0,0,.08)"><td style="padding:5px 2px">'+esc(r.name)+'</td>'+
      '<td style="text-align:center;white-space:nowrap">'+(r.old!==null?r.old:'—')+'</td>'+
      '<td style="text-align:center;white-space:nowrap;font-weight:700">'+(r.next!==null?r.next:(r.why==='no-price'?'هيتخطى (مفيش سعر)':'هيتخطى (هيبقى صفر)'))+'</td></tr>';
  });
  html+='</table></div><div style="margin-top:10px;font-size:12.5px;line-height:1.7">هيتغير <b>'+go.length+'</b> صنف'+
    (skip.length?' · هيتخطى <b>'+skip.length+'</b> صنف ملهاش سعر':'')+'<br>إجمالي الفرق: <b>'+diff+'</b> جنيه</div>';
  showChoice('معاينة تعديل سعر «'+brand+'»',html,[
    {label:'طبّق على '+go.length+' صنف',cb:function(){bulkApply(go);}},
    {label:'إلغاء',ghost:true}
  ]);
}
async function bulkApply(rows){
  let ok=0,fail=0;
  for(const r of rows){
    try{ await setDoc(doc(S.db,'products',r.id),{v:{price:String(r.next)},updatedAt:serverTimestamp()},{merge:true}); ok++; }
    catch(e){ fail++; }
  }
  toast('اتغيّر سعر '+ok+' صنف'+(fail?' · فشل '+fail+' صنف':''),8000);
  render();
}
function newBrandDialog(){
  showPrompt('تسجيل ماركة جديدة','اسم الماركة زي ما هو مكتوب عند المورد',async function(name){
    try{
      const list=brandsAll();
      if(!list.some(b=>norm(b)===norm(name))) await saveBrands(list.concat([name]));
      if(S.draft){ S.draft.v.brand=name; S.dirty.brand=true; scheduleSave(); }
      render();
      toast('اتسجلت «'+name+'» واتاختارت');
    }catch(e){ toast('مش قادر أسجّل الماركة: '+(e.code||e.message||'مش معروف'),9000); }
  });
}

/* Medical Store brand mark (from medicalstoreeg.com header logo), inlined so the page stays single-file */
const MSLOGO='data:image/png;base64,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';

/* fabric names for the card line: names only, never percentages, never invented */
function fabricNames(p){
  const raw=String(val(p,'fabric')||'').trim();
  if(!raw) return [];
  const parts=raw.split(/[—–\-\/,،;؛|+]|\s+و\s+/).map(function(x){return x.trim();}).filter(Boolean);
  const out=[];
  parts.forEach(function(x){
    let y=x.replace(/[٠-٩0-9]+([.,][٠-٩0-9]+)?\s*[%٪]/g,'').replace(/[٠-٩0-9]+([.,][٠-٩0-9]+)?/g,'').replace(/\s+/g,' ').trim();
    if(!y) return;
    if(out.indexOf(y)<0) out.push(y);
  });
  return out;
}

function pcardHtml(p){
    const big=p.big&&p.big.u, small=p.small&&p.small.u;
    const bigSafe=imgSrc(big,400), smallSafe=imgSrc(small,200);
    const name=val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم';
    return '<div class="card pcard" data-a="open" data-id="'+p.id+'">'+
      '<div class="imgs"><div class="inner">'+
        (bigSafe?'<img class="big" src="'+esc(bigSafe)+'" style="width:'+(p.big.w||100)+'%" alt="" loading="lazy" decoding="async">':phBox('big'))+
        (smallSafe?'<img class="lgobadge" style="'+logoStyle(p)+'" src="'+esc(smallSafe)+'" alt="">':'')+
      '</div></div>'+
      '<div class="body"><h3>'+esc(name)+'</h3>'+
      (val(p,'nameEn')?'<div class="en">'+esc(val(p,'nameEn'))+'</div>':'')+
      (val(p,'price')?'<div class="row"><span class="price">'+esc(val(p,'price'))+' جنيه</span>'+(canEdit()&&stockOf(p)!==null?'<span class="mini">· '+stockOf(p)+' في المخزن</span>':'')+'</div>':'')+
      (stockTag(p)?'<div class="row">'+stockTag(p)+'</div>':'')+
      ((S.user&&!isPublished(p))?'<div class="row"><span class="tag sbadge out">مسودة</span></div>':'')+
      '<div class="row">'+
        (val(p,'brand')?'<span class="tag">'+esc(val(p,'brand'))+'</span>':'')+
        (val(p,'gender')?'<span class="tag g">'+esc(val(p,'gender'))+'</span>':'')+
        (val(p,'pocket')?'<span class="tag">'+esc(val(p,'pocket'))+'</span>':'')+
      '</div>'+
      '<div class="row">'+
        (val(p,'colours')?'<span class="mini">'+esc(val(p,'colours').split('،').length)+' لون</span>':'')+
        (val(p,'sizes')?'<span class="mini">· '+esc(val(p,'sizes'))+'</span>':'')+
      '</div>'+
      (function(){const f=fabricNames(p);return f.length?'<div class="row fabchips">'+f.map(function(x){return '<span class="tag">'+esc(x)+'</span>';}).join('')+'</div>':'';})()+
      '</div></div>';
}

function viewReorder(){
  const byId={}; S.products.forEach(p=>byId[p.id]=p);
  const ids=S.roIds.filter(id=>byId[id]);
  let h='<div class="bar"><div class="top"><div><h1>ترتيب الأصناف</h1><div class="sub">'+ids.length+' صنف</div></div>'+
    '<button class="btn sm" data-a="rosave">حفظ الترتيب</button>'+
    '<button class="btn ghost sm gbtn" data-a="rocancel">إلغاء</button></div></div>';
  h+='<div class="wrap"><div class="rohint">حرّك الصنف لفوق أو لتحت بالسهمين. الترتيب مش بيتغير عند الناس غير لما تدوس «حفظ الترتيب».</div>';
  h+=ids.map((id,i)=>{
    const p=byId[id];
    const name=val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم';
    return '<div class="rorow"><span class="ron">'+(i+1)+'</span><span class="roname">'+esc(name)+'</span>'+
      '<button class="robtn" data-a="romove" data-id="'+esc(id)+'" data-dir="-1"'+(i===0?' disabled':'')+' aria-label="فوق">↑</button>'+
      '<button class="robtn" data-a="romove" data-id="'+esc(id)+'" data-dir="1"'+(i===ids.length-1?' disabled':'')+' aria-label="تحت">↓</button>'+
    '</div>';
  }).join('');
  h+='<div class="rosavebar"><button class="btn wide" data-a="rosave">حفظ الترتيب</button></div>';
  h+='</div>';
  return h;
}

function viewList(){
  if(S.reorder) return viewReorder();
  const live=S.products.filter(function(x){return !x.deleted&&visibleProduct(x);});
  const pubN=live.filter(isPublished).length, draftN=live.length-pubN;
  const ps=sortProducts(filtered().filter(p=>String(p.cat||'')!=='stethoscopes'));
  const brands=[...new Set(live.map(p=>val(p,'brand')).filter(Boolean))];
  const genders=[...new Set(live.map(p=>val(p,'gender')).filter(Boolean))];
  let h='<div class="bar" id="hdr"><div class="top"><img class="mslogo" alt="Medical Store" src="'+MSLOGO+'"><div><h1>كتالوج السكرابس</h1><div class="sub">'+(S.user?(pubN+' منشور · '+draftN+' مسودة'):(pubN+' صنف'))+' · '+brands.length+' ماركة</div></div>'+
    (canEdit()&&!S.cust?'<button class="btn sm" data-a="new">+ صنف</button>':'')+
    '<button class="btn ghost sm gbtn" data-a="go" data-r="care">سياسة الغسيل</button>'+
    ((S.cust||!S.user)?'':'<button class="btn ghost sm gbtn" data-a="go" data-r="client">التعامل مع العميل</button>')+
    '<button class="btn ghost sm gbtn" data-a="go" data-r="bank">CIB</button>'+
    (canEdit()&&!S.cust?'<button class="btn ghost sm gbtn" data-a="reorder">تعديل</button>':'')+
    (S.guest&&!S.cust?'<button class="btn ghost sm gbtn" data-a="gologin">دخول</button>':'')+'</div>'+
    '<div class="search">'+
      '<input id="q" placeholder="دور على صنف، ماركة، لون، مقاس…" value="'+esc(S.filter.q)+'">'+
      (S.filter.q?'<button class="sx" data-a="qclear" aria-label="مسح البحث">✕</button>':'')+
      '<button class="sc '+(S.filter.colour?'on':'')+'" data-a="colourtoggle" aria-label="فلترة بالألوان"><span class="cc"></span></button>'+
      '<span class="ic">🔍</span>'+
    '</div>'+
    (((S.filter.colourOpen||S.filter.colour)&&!S.filter.colourClosed)?'<div class="colourpanel">'+
      '<button class="chip '+(S.filter.colour?'':'on')+'" data-a="fcolour" data-v="">كل الألوان</button>'+
      '<button class="chip clang" data-a="collang" aria-label="تغيير لغة أسماء الألوان">'+(cl()==='ar'?'English':'عربي')+'</button>'+
      catalogueColours().filter(c=>c.hex).map(c=>'<button class="chip '+(norm(S.filter.colour)===norm(c.v)?'on':'')+'" data-a="fcolour" data-v="'+esc(c.v)+'">'+(c.hex?'<i class="cw" style="background:'+c.hex+'"></i>':'')+esc(cl()==='ar'?(c.ar||c.v):c.v)+'</button>').join('')+
    '</div>':'')+
    '<div class="chips">'+
      '<button class="chip '+(S.filter.brand?'':'on')+'" data-a="fbrand" data-v="">كل الماركات</button>'+
      brands.map(b=>'<button class="chip '+(S.filter.brand===b?'on':'')+'" data-a="fbrand" data-v="'+esc(b)+'">'+esc(b)+'</button>').join('')+
    '</div>'+
    (genders.length>1?'<div class="chips" style="padding-top:0">'+
      '<button class="chip '+(S.filter.gender?'':'on')+'" data-a="fgender" data-v="">الكل</button>'+
      genders.map(g=>'<button class="chip '+(S.filter.gender===g?'on':'')+'" data-a="fgender" data-v="'+esc(g)+'">'+esc(g)+'</button>').join('')+
    '</div>':'')+
    (catalogueSizes().length?'<div class="chips" style="padding-top:0">'+
      '<span class="mini" style="align-self:center;margin-inline-end:2px">المقاس</span>'+
      '<button class="chip '+(S.filter.size?'':'on')+'" data-a="fsize" data-v="">الكل</button>'+
      catalogueSizes().map(z=>'<button class="chip '+(S.filter.size===z?'on':'')+'" data-a="fsize" data-v="'+esc(z)+'">'+esc(z)+'</button>').join('')+
    '</div>':'')+
    '<div class="chips" style="padding-top:0">'+
      '<span class="mini" style="align-self:center;margin-inline-end:2px">الترتيب</span>'+
      '<select id="sortsel" data-sort="1" class="sortsel">'+
        [['order','زي ما هو'],['new','الأحدث'],['price-asc','الأرخص الأول'],['price-desc','الأغلى الأول']].map(function(o){return '<option value="'+o[0]+'"'+((S.filter.sort||'order')===o[0]?' selected':'')+'>'+o[1]+'</option>';}).join('')+
      '</select>'+
    '</div>'+
    '</div>';

  const askP=parseAsk(S.filter.q);
  if(askP.chips.length) h+=askChipsRow(askP);
  const stethN=live.filter(p=>String(p.cat||'')==='stethoscopes').length;
  h+='<div class="wrap wide" style="padding-bottom:0"><div class="tiles">'+
    '<button class="tile" data-a="go" data-r="overhead"><span class="t-ico">🧾</span><span class="t-t">الأوفر هيد</span><span class="t-n">'+OVERHEAD_ITEMS.length+'</span></button>'+
    '<button class="tile" data-a="go" data-r="steth"><span class="t-ico">🩺</span><span class="t-t">السماعات الطبية</span><span class="t-n">'+stethN+'</span></button>'+
    '<button class="tile" data-a="go" data-r="crocs"><span class="t-ico">🥿</span><span class="t-t">كروكس</span><span class="t-n">'+CROCS_ITEMS.length+'</span></button>'+
  '</div></div>';

  if(!ps.length){
    /* while later groups are still on their way, an empty result is not final */
    if(S.prodLoading){
      let sk='';
      for(let i=0;i<6;i++) sk+='<div class="card pcard sk"><div class="imgs"><div class="skimg"></div></div>'+
        '<div class="body"><div class="skl w70"></div><div class="skl w40"></div><div class="skl w55"></div></div></div>';
      h+='<div class="wrap wide"><div class="grid">'+sk+'</div>'+
        '<div class="mini" style="text-align:center;padding:10px 0 4px">بنجيب الأصناف… النتايج هتظهر أول ما توصل.</div></div>';
      return h;
    }
    h+='<div class="wrap"><div class="empty"><div class="big">🧺</div>'+
      (S.products.length?'مفيش نتايج للفلتر ده.':'الكتالوج فاضي لسه.')+
      '<div style="height:14px"></div>'+
      (S.products.length?'<button class="btn ghost" data-a="clearfilter">امسح الفلتر</button>':(canEdit()?'<button class="btn" data-a="import">استورد ملف المنتجات</button>':''))+
      '</div></div>';
    return h;
  }
  h+='<div class="wrap wide"><div class="grid">'+ps.map(pcardHtml).join('')+'</div></div>';
  return h;
}

/* ---------- product ---------- */
function currentProduct(){return S.products.find(p=>p.id===S.route.id);}

const ICO_PIC='<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><circle cx="8.5" cy="10" r="1.5"/><path d="M4.5 17.5l4.6-4.6 3.4 3.4 2.8-2.8 4.2 4.2"/></svg>';
function phBox(cls){return '<div class="ph '+cls+'"><span class="phic">'+ICO_PIC+'</span><span class="phtx">مفيش صورة</span></div>';}
const ICO_REFRESH='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>';
const ICO_CAM='<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg>';
function logoPct(d){
  const p=d&&d.small&&d.small.pos;
  let x=88,y=88;
  if(p&&typeof p==='object'){ if(isFinite(+p.x)) x=+p.x; if(isFinite(+p.y)) y=+p.y; }
  else if(typeof p==='string'){ const m={br:[88,88],bl:[12,88],tr:[88,12],tl:[12,12]}; if(m[p]){x=m[p][0];y=m[p][1];} }
  return {x:Math.max(10,Math.min(90,x)), y:Math.max(8,Math.min(92,y))};
}
/* which edges the badge is stuck to: snapped axes sit exactly on the image border, free axes use percentages */
/* a position saved close enough to a border counts as stuck to it, so records made before snapping existed still render flush */
const LOGO_SNAP_PCT=5;
function logoAutoSnap(d){
  const p=logoPct(d), w=logoW(d);
  const hw=w/2, hh=(w/2)*0.8; /* the photo box is 4:5, so the badge is taller than its width share */
  let x=null, y=null;
  if(p.x-hw<=LOGO_SNAP_PCT) x='left'; else if(100-(p.x+hw)<=LOGO_SNAP_PCT) x='right';
  if(p.y-hh<=LOGO_SNAP_PCT) y='top'; else if(100-(p.y+hh)<=LOGO_SNAP_PCT) y='bottom';
  return {x:x,y:y};
}
function logoSnap(d){
  const p=d&&d.small&&d.small.pos;
  if(p&&typeof p==='object'&&p.snap&&typeof p.snap==='object'){
    const sx=p.snap.x==='left'?'left':(p.snap.x==='right'?'right':null);
    const sy=p.snap.y==='top'?'top':(p.snap.y==='bottom'?'bottom':null);
    const auto=logoAutoSnap(d);
    return {x:sx||auto.x, y:sy||auto.y};
  }
  if(typeof p==='string'){ const m={br:{x:'right',y:'bottom'},bl:{x:'left',y:'bottom'},tr:{x:'right',y:'top'},tl:{x:'left',y:'top'}};
    return m[p]||{x:null,y:null}; }
  if(!p) return {x:'right',y:'bottom'};
  return logoAutoSnap(d);
}
function logoStyle(d){
  const p=logoPct(d), s=logoSnap(d);
  let st='width:'+logoW(d)+'%', tx='0', ty='0';
  if(s.x==='right') st+=';left:auto;right:0';
  else if(s.x==='left') st+=';left:0;right:auto';
  else { st+=';left:'+p.x+'%'; tx='-50%'; }
  if(s.y==='bottom') st+=';top:auto;bottom:0';
  else if(s.y==='top') st+=';top:0;bottom:auto';
  else { st+=';top:'+p.y+'%'; ty='-50%'; }
  return st+';transform:translate('+tx+','+ty+')';
}
function logoW(d){const v=+(d&&d.small&&d.small.w); return Math.max(14,Math.min(34,isFinite(v)&&v>0?v:20));}
function logoImg(d,cls){
  const s=d.small||{};
  if(!s.u) return '';
  const ex=cls&&cls.indexOf('editbadge')>=0?';touch-action:none;cursor:grab':'';
  const su=imgSrc(s.u); if(!su) return '';
  return '<img class="lgobadge '+cls+'" style="'+logoStyle(d)+ex+'" src="'+esc(su)+'" alt="لوجو">';
}
function imgBox(which,label,defW){
  const d=S.draft, im=d[which]||{};
  const w=im.w||defW;
  const isLogo=which==='small';
  if(!S.editing){
    if(isLogo) return '';
    return '<div class="imgbox clean"><div class="pvimg" style="width:'+w+'%">'+
      (imgSrc(im.u)?'<img class="pvbig" src="'+esc(imgSrc(im.u))+'" alt="">':'<div class="none">'+label+' — مفيش صورة لسه</div>')+
      logoImg(d,'')+
    '</div></div>';
  }
  const sw=isLogo?logoW(d):w;
  const pw=isLogo?sw:w;
  const rng=isLogo
    ? '<div class="rng"><span class="mini">حجم اللوجو</span><input type="range" min="14" max="34" step="2" value="'+sw+'" data-rng="'+which+'"><span class="mini" style="width:38px;text-align:left">'+sw+'%</span></div>'
    : '<div class="rng"><span class="mini">حجم '+label+'</span><input type="range" min="20" max="100" step="5" value="'+w+'" data-rng="'+which+'"><span class="mini" style="width:38px;text-align:left">'+w+'%</span></div>';
  const preview = isLogo
    ? (imgSrc(im.u)?'<img src="'+esc(imgSrc(im.u))+'" style="width:'+pw+'%" alt="">':'<div class="none">'+label+' — مفيش صورة لسه</div>')
    : '<div class="pvimg" style="width:'+pw+'%">'+
        (imgSrc(im.u)?'<img class="pvbig" src="'+esc(imgSrc(im.u))+'" alt="">':'<div class="none">'+label+' — مفيش صورة لسه</div>')+
        logoImg(d,'editbadge')+
      '</div>';
  return '<div class="imgbox">'+
    preview+
    rng+
    imgStatusLine(which)+
    (isLogo&&im.u?'<div class="hint" style="margin-top:6px">اسحب اللوجو على الصورة الكبيرة عشان تحدّد مكانه.</div>':'')+
    '<div style="display:flex;gap:6px;margin-top:8px">'+
      '<label class="btn ghost sm" style="flex:1">'+(im.u?ICO_REFRESH+'غيّر الصورة':ICO_CAM+'اختار صورة')+'<input type="file" data-file="'+which+'" style="display:none"></label>'+
      (im.u?'<button class="btn ghost sm" data-a="crop" data-w="'+which+'">قص</button>':'')+
      (im.u?'<button class="btn danger sm" data-a="rmimg" data-w="'+which+'">امسح</button>':'')+
    '</div>'+
  '</div>';
}

function splitList(v){return String(v||'').split(/[،,]/).map(x=>x.trim()).filter(Boolean);}
function joinList(a){return a.join('، ');}
const COLOUR_PAL=[
 ['Black','بلاك','#111111',['blk','black']],['True Black','ترو بلاك','#0b0b0b',['true black']],['White','وايت','#ffffff',['wht','white']],
 ['Navy','نيفي','#1b2a4a',['navy blue','navy']],['True Navy','ترو نيفي','#14243d',['true navy']],['Heather Navy','هيذر نيفي','#3a4a63',['heather navy']],
 ['Royal Blue','رويال بلو','#1f4fd0',['royal blue']],['Sky Blue','سكاي بلو','#7fc4f0',['sky blue']],['Baby Blue','بيبي بلو','#a8d8ea',['baby blue']],
 ['Ceil Blue','سيل بلو','#5c9bd5',['ceilblue','ceil blue','ceil blu','cellblue','cell blue','ciel blue']],['Heather Ceil Blue','هيذر سيل بلو','#7fa8cc',['heather ceil blue','heather ceilblue']],
 ['Blue Ice','بلو آيس','#cfe6f2',['blue ice']],['Teal','تيل','#17b3ac',[]],['Heather Teal','هيذر تيل','#5aa9a4',['heather teal']],['Turquoise','تركواز','#2ec4c9',[]],
 ['Mint','منت','#a8e0c8',[]],['Green','جرين','#2e8b3d',[]],['Hunter Green','هانتر جرين','#1c4a2e',['hunter green']],['Forest Green','فورست جرين','#1f4d2b',['forest green']],
 ['Olive','أوليف','#6b7f3a',[]],['Dark Olive','دارك أوليف','#4a5a26',['dark olive']],['Light Olive','لايت أوليف','#a3b06a',['light olive']],
 ['Heather Olive','هيذر أوليف','#8a9468',['heather olive']],['Spring Leaf','سبرينج ليف','#7fb04a',['spring leave','spring leaf']],['Moss','طحلبي','#6b7a4a',[]],
 ['Wine','نبيتي','#6b1f33',[]],['Rose Wine','نبيتي وردي','#b25a6a',['rose wine']],['Heather Wine','هيذر نبيتي','#8a5a66',['heather wine']],
 ['Burgundy','عنابي','#8a1b2a',['burgandy']],['Red','ريد','#d3222a',[]],['Red Ocher','ريد أوكر','#a8461f',['red ocher','red ochre']],['Rose','روز','#d4737f',[]],
 ['Pink','بينك','#f2a0b5',[]],['Fuchsia','فوشيا','#c9368f',['fuschia']],['Melon','ميلون','#f79a7a',[]],['Heather Melon','هيذر ميلون','#e08a72',['heather melon']],
 ['Grape','جريب','#5b3a7e',[]],['Heather Grape','هيذر جريب','#7a5f96',['heather grape']],['Eggplant','باذنجاني','#3f2a44',['eggplant']],['Lavender','لافندر','#b9a7d6',['levander']],
 ['Yellow','يلو','#f2d022',[]],['Brown','براون','#6b4a2b',[]],['Coffee','كوفي','#5a3d2b',[]],['Cinnamon','قرفي','#a4613a',['cinnammon']],
 ['Galaxy','جالاكسي','#332b55',[]],['Charcoal','تشاركول','#3a3d40',['charchol','chc','charcole']],['Steel Gray','ستيل جراي','#8a8d90',['steal gray','steel gray','steel grey']],
 ['Gray','جراي','#808080',['grey','gray']],['Heather Gray','هيذر جراي','#9a9a98',['heather grey','heather gray']],['Silver','سيلفر','#c0c0c0',[]],
 ['Dark Harbor','دارك هاربر','#2a3a3f',[]],['Caribbean Blue','كاريبيان بلو','#1596b4',['crb','caribbean','carebbian','caribbean blue']],['Simon','سايمون','',['simon']]
];
const SIZE_PAL=['XS','S','M','L','XL','2XL','3XL','4XL','5XL'].concat(Array.from({length:13},(_,i)=>String(36+i)));
const STD_LIST={colours:[],sizes:[]};
function listChips(fid){
  const cur=splitList(S.draft?S.draft.v[fid]:'');
  if(!cur.length) return '<div class="pickchips"><span class="mini">لسه مختارتش حاجة</span></div>';
  return '<div class="pickchips">'+cur.map(x=>{
    const hx=fid==='colours'?colourHex(x):'';
    return '<button type="button" class="pchip" data-a="unpick" data-f="'+esc(fid)+'" data-v="'+esc(x)+'">'+
      (hx?'<i class="cw" style="background:'+hx+'"></i>':'')+esc(fid==='colours'?colourName(x):x)+' ✕</button>';
  }).join('')+'</div>';
}
function addListVal(fid,v){
  const x=String(v||'').trim(); if(!x||!S.draft) return;
  const cur=splitList(S.draft.v[fid]);
  if(!cur.some(c=>norm(c)===norm(x))) cur.push(x);
  S.draft.v[fid]=joinList(cur); S.dirty[fid]=true; scheduleSave(); render();
}
function delListVal(fid,v){
  if(!S.draft) return;
  const cur=splitList(S.draft.v[fid]).filter(c=>norm(c)!==norm(v));
  S.draft.v[fid]=joinList(cur); S.dirty[fid]=true; scheduleSave(); render();
}
function arNorm(v){return String(v||'').replace(/[\u064B-\u0652\u0640]/g,'').replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/\s+/g,'');}
function colourMatch(v){
  const t=norm(v); if(!t) return null;
  const ta=arNorm(v);
  for(let i=0;i<COLOUR_PAL.length;i++){
    const c=COLOUR_PAL[i];
    if(norm(c[0])===t) return c;
    const al=c[3]||[];
    for(let k=0;k<al.length;k++) if(norm(al[k])===t) return c;
    if(ta&&arNorm(c[1])===ta) return c;
  }
  return null;
}
function colourName(v){const o=colourOverrides()[norm(v)];if(o&&o.ar)return o.ar;const c=colourMatch(v);return c?(S.trCol?(c[1]||c[0]):c[0]):v;}
function colourHex(v){const o=colourOverrides()[norm(v)];if(o&&o.hex)return o.hex;const c=colourMatch(v);return c?(c[2]||''):'';}
function paletteFor(fid){
  if(fid==='colours'){
    const base=COLOUR_PAL.map(c=>({v:c[0],label:c[0],ar:c[1],code:'',hex:c[2],alts:c[3]||[]}));
    const have={}; base.forEach(b=>have[norm(b.v)]=1);
    (S.colours||[]).forEach(function(c){
      const k=norm(c&&c.v); if(!k||have[k]) return; have[k]=1;
      base.push({v:c.v,label:c.v,ar:c.ar||c.v,code:'',hex:c.hex||'',alts:[]});
    });
    return base;
  }
  if(fid==='sizes') return SIZE_PAL.map(x=>({v:x,label:x,ar:'',code:'',hex:'',alts:[]}));
  return [];
}
function listItems(fid,q){
  const cur=splitList(S.draft?S.draft.v[fid]:'').map(norm);
  const seen={};
  const out=[];
  const push=(v,label,code,hex,ar,alts)=>{
    if(!v) return;
    const keys=[norm(v),norm(label)].concat((alts||[]).map(norm));
    for(let i=0;i<keys.length;i++) if(cur.indexOf(keys[i])>=0) return;
    const k=norm(v); if(seen[k]) return; seen[k]=1;
    out.push({v:v,label:label||v,ar:ar||'',code:code||'',hex:hex||''});
  };
  paletteFor(fid).forEach(p=>push(p.v,p.label,p.code,p.hex,p.ar,p.alts));
  (STD_LIST[fid]||[]).forEach(x=>push(x,x,'','','',[]));
  (S.products||[]).forEach(p=>splitList(val(p,fid)).forEach(x=>{if(fid==='colours'&&colourMatch(x))return;push(x,x,'','','',[]);}));
  const t=norm(q).trim();
  const hits=t?out.filter(o=>norm(o.label).indexOf(t)>=0||norm(o.v).indexOf(t)>=0||norm(o.code).indexOf(t)>=0||norm(o.ar).indexOf(t)>=0):out;
  return hits.slice(0,60);
}
function knownValue(fid,txt){
  const t=norm(txt).trim(); if(!t) return false;
  return listItems(fid,'').some(o=>norm(o.v)===t||norm(o.label)===t||norm(o.code)===t)||splitList(S.draft?S.draft.v[fid]:'').some(x=>norm(x)===t);
}
function listSugg(fid,q){
  const hits=listItems(fid,q);
  if(!hits.length) return '';
  return hits.map(o=>'<button type="button" class="sugg" data-a="pick" data-f="'+esc(fid)+'" data-v="'+esc(o.v)+'">'+
    (o.hex?'<span class="sw" style="background:'+o.hex+'"></span>':'')+esc(o.label)+'</button>').join('');
}
function parseFab(v){
  return String(v||'').split(/[—–]|،|,/).map(part=>{
    const m=/(\d+(?:\.\d+)?)/.exec(part);
    const pct=m?m[1]:'';
    const name=part.replace(/(\d+(?:\.\d+)?)/g,'').replace(/%/g,'').trim();
    return {name:name,pct:pct};
  }).filter(r=>r.name||r.pct);
}
function composeFab(rows){
  return (rows||[]).filter(r=>r.name||r.pct).map(r=>{
    const p=r.pct?String(r.pct).replace('%','')+'% ':'';
    return (p+r.name).trim();
  }).filter(Boolean).join(' — ');
}
function fabEditor(){
  if(!S.fab) S.fab=parseFab(S.draft?S.draft.v.fabric:'');
  const rows=S.fab;
  return '<div class="fabrows">'+
    (rows.length?rows.map((r,i)=>'<div class="fabrow">'+
      '<input class="nm" data-fab="name" data-i="'+i+'" dir="auto" value="'+esc(r.name)+'" placeholder="اسم الخامة (بوليستر)">'+
      '<input class="pc" data-fab="pct" data-i="'+i+'" inputmode="numeric" enterkeyhint="done" value="'+esc(r.pct)+'" placeholder="73">'+
      '<span class="pcw">%</span>'+
      '<button type="button" class="x" data-a="fabdel" data-i="'+i+'">✕</button></div>').join(''):
      '<div class="mini">مفيش خامات لسه. اضغط "خامة جديدة".</div>')+
    '</div><button type="button" class="btn ghost sm" data-a="fabadd">+ خامة جديدة</button>'+
    (S.draft&&S.draft.v.fabric?'<div class="hint" id="fabhint">بتظهر في الكارت كده: '+esc(S.draft.v.fabric)+'</div>':'');
}

function fieldInput(f,v){
  if(f.id==='fabric') return fabEditor();
  if(f.type==='list') return '<div class="pickwrap">'+listChips(f.id)+
    '<input data-add="'+esc(f.id)+'" dir="auto" value="" autocomplete="off" placeholder="اكتب أو اختار من اللستة تحت">'+
    '<div class="suggbox" data-suggbox="'+esc(f.id)+'">'+listSugg(f.id,'')+'</div></div>';
  const id=esc(f.id), vv=esc(v);
  if(f.id==='brand'){
    const list=brandsAll(), cur=String(v||'').trim();
    const has=cur&&!list.some(b=>norm(b)===norm(cur));
    return '<select data-in="f:'+id+'"><option value="">— اختار —</option>'+
      list.map(b=>'<option value="'+esc(b)+'"'+(norm(b)===norm(cur)?' selected':'')+'>'+esc(b)+'</option>').join('')+
      (has?'<option value="'+esc(cur)+'" selected>'+esc(cur)+'</option>':'')+
      '<option value="__newbrand__">＋ تسجيل ماركة جديدة</option></select>';
  }
  if(f.type==='long') return '<textarea data-in="f:'+id+'" dir="auto" rows="5" placeholder="اكتب هنا…">'+vv+'</textarea>';
  if(f.type==='choice'){
    const opts=(f.options||[]);
    return '<select data-in="f:'+id+'"><option value="">— اختار —</option>'+
      opts.map(o=>'<option value="'+esc(o)+'"'+(v===o?' selected':'')+'>'+esc(o)+'</option>').join('')+
      (v&&!opts.includes(v)?'<option value="'+vv+'" selected>'+vv+'</option>':'')+'</select>';
  }
  if(f.type==='price') return '<input data-in="f:'+id+'" inputmode="decimal" enterkeyhint="done" dir="auto" value="'+vv+'" placeholder="0"><div class="hint">جنيه</div>';
  if(f.type==='list') return '<input data-in="f:'+id+'" dir="auto" value="'+vv+'" placeholder="افصل بينهم بـ ، "><div class="hint">'+
    (v?'<span class="chipsview">'+v.split('،').map(x=>'<span class="tag">'+esc(x.trim())+'</span>').join('')+'</span>':'')+'</div>';
  return '<input data-in="f:'+id+'" dir="auto" value="'+vv+'">';
}

function viewProduct(){
  const p=currentProduct();
  if(p&&!visibleProduct(p)) return '<div class="wrap"><div class="empty"><div class="big">🤷</div>الصنف ده مش موجود (ممكن يكون اتمسح من جهاز تاني).<div style="height:12px"></div><button class="btn" data-a="go" data-r="list">رجوع للكتالوج</button></div></div>';
  if(!p) return '<div class="wrap"><div class="empty"><div class="big">🤷</div>الصنف ده مش موجود (ممكن يكون اتمسح من جهاز تاني).<div style="height:12px"></div><button class="btn" data-a="go" data-r="list">رجوع للكتالوج</button></div></div>';
  if(!S.editing&&canEdit()&&S.versionsFor!==p.id){ loadVersions(p.id).then(()=>render()); }
  if(!S.draft||S.draft.id!==p.id){
    S.draft={id:p.id,v:{...(p.v||{})},big:{...(p.big||{})},small:{...(p.small||{})},order:p.order||0};
    S.dirty={};
    S.fab=parseFab(S.draft.v.fabric);
    histReset();
  }
  const d=S.draft, name=d.v.nameAr||d.v.nameEn||'صنف بدون اسم';
  let h='<div class="bar"><div class="top">'+
    '<button class="btn ghost sm" data-a="back">→</button>'+
    '<div style="flex:1"><h1>'+esc(name)+'</h1><div class="sub">'+(S.editing?'بتعدّل دلوقتي':'عرض')+'</div></div>'+
    (S.editing?'<button class="btn sm" data-a="save">حفظ</button>':'')+
    '</div></div>';

  h+='<div class="wrap">';
  if(S.imgFail) h+='<div class="errbar"><span>'+esc(S.imgFail.msg||'الصورة مش اتحفظت')+'</span><button class="btn sm" data-a="retryimg">حاول تحفظ تاني</button></div>';
  if(canEdit()&&!isPublished(p)) h+='<div class="errbar"><span>الصنف ده مسودة: مش ظاهر للزباين ولا في لينك الزباين.</span></div>';
  if(S.editing) h+='<div class="ok">التعديل بيتحفظ لوحده. أي حد تاني معاه حساب هيشوفه على طول.</div>';
  h+='<div class="card pad">'+imgBox('big','الصورة الكبيرة',100)+imgBox('small','الصورة الصغيرة',50)+'</div>';

  if(S.editing){
    h+='<div class="sec">بيانات الصنف</div><div class="card pad">'+
      (S.schema||[]).map(f=>'<div class="field"><label>'+esc(f.label)+'</label>'+fieldInput(f,d.v[f.id]||'')+'</div>').join('')+
      '<button class="btn ghost wide" data-a="newfield">+ خانة جديدة لكل الأصناف</button>'+
    '</div>'+
    '<div class="sec">أدوات التعديل</div><div class="card pad">'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">'+
      '<button class="btn ghost sm" data-a="sundo">↶ تراجع</button>'+
      '<button class="btn ghost sm" data-a="sredo">↷ إعادة</button>'+
      '<button class="btn ghost sm" data-a="exitdiscard" style="margin-inline-start:auto">خروج بدون تعديل</button>'+
      '</div>'+
      '<div class="hint" style="margin-top:8px">التراجع والإعادة دول بيخصّوا تغييراتك في الجلسة دي بس. للرجوع لنسخة محفوظة قبل كده، استخدم «تراجع عن آخر تعديل» من صفحة الصنف.</div>'+
    '</div>'+
    '<div class="sec">منطقة خطر</div><div class="card pad">'+
      '<div style="display:flex;justify-content:flex-end"><button class="btn danger sm" data-a="del">امسح الصنف</button></div>'+
    '</div>';
  } else {
    let hero='<div class="card pad pv-hero">';
    if(d.v.nameEn) hero+='<div class="en">'+esc(d.v.nameEn)+'</div>';
    if(d.v.price) hero+='<div class="pv-price">'+esc(d.v.price)+' <small>جنيه</small></div>';
    const tags=[];
    if(d.v.brand) tags.push(d.v.brand);
    if(d.v.gender) tags.push(d.v.gender);
    if(d.v.pocket) tags.push(d.v.pocket);
    if(tags.length) hero+='<div class="pv-tags">'+tags.map(t=>'<span class="tag">'+esc(t)+'</span>').join('')+'</div>';
    hero+='</div>';
    let body='';
    (S.schema||[]).forEach(f=>{
      if(['nameAr','nameEn','brand','price','gender','pocket'].indexOf(f.id)>=0) return;
      const v=d.v[f.id]||'';
      if(!v) return;
      if(f.id==='colours'){
        body+='<div class="pv-block"><div class="pv-lab">'+esc(f.label)+
          ' <button type="button" class="trbtn" data-a="trcol">'+(S.trCol?'English':'ترجمة')+'</button></div><div class="cgv">'+
          splitList(v).map(x=>'<span class="cv">'+(colourHex(x)?'<i class="cw" style="background:'+colourHex(x)+'"></i>':'')+esc(colourName(x))+'</span>').join('')+
          '</div></div>';
        return;
      }
      if(f.type==='list'){
        body+='<div class="pv-block"><div class="pv-lab">'+esc(f.label)+'</div><div class="chipsview">'+
          splitList(v).map(x=>'<span class="tag">'+esc(x)+'</span>').join('')+'</div></div>';
        return;
      }
      if(f.type==='long'||String(v).length>70){
        body+='<div class="pv-block"><div class="pv-lab">'+esc(f.label)+'</div><div class="pv-txt">'+esc(v).replace(/\n/g,'<br>')+'</div></div>';
        return;
      }
      body+='<div class="pv-kv"><span class="k">'+esc(f.label)+'</span><span class="v">'+esc(v)+'</span></div>';
    });
    h+=hero+(body?'<div class="card pad">'+body+'</div>':'<div class="card pad"><div class="mini">مفيش بيانات لسه.</div></div>');
    if(canEdit()&&S.versions&&S.versions.length){
      const uv=S.versions[0];
      h+='<div class="card pad" style="margin-top:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+
        '<div style="flex:1;min-width:160px"><div style="font-weight:700;font-size:14px">فيه نسخة قديمة محفوظة</div>'+
        '<div class="mini">آخر تعديل محفوظ: '+esc(fmtWhen(uv.at))+(S.versions.length>1?' · ومعاك '+(S.versions.length-1)+' نسخة أقدم':'')+'</div></div>'+
        '<button class="btn ghost sm" data-a="undo">تراجع عن آخر تعديل</button></div>';
    }
    if(canEdit()&&!S.editing){
      h+='<div class="card pad" style="margin-top:12px"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">'+
        '<div style="flex:1;min-width:130px"><div class="pv-lab">حالة الصنف</div>'+
        '<div style="font-weight:700;font-size:15px">'+(isPublished(p)?'منشور · ظاهر للزباين':'مسودة · مخفي عن الزباين')+'</div></div>'+
        '<button class="btn '+(isPublished(p)?'ghost':'')+' sm" data-a="pubtoggle">'+(isPublished(p)?'حوّله مسودة':'انشره')+'</button>'+
      '</div></div>';
      loadStockLog(p.id);
      const st=stockOf(p);
      const lg=(S.stockLogFor===p.id?S.stockLog:[]);
      h+='<div class="card pad" style="margin-top:12px">'+
        '<div class="pv-lab">المخزون</div>'+
        '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px">'+
          '<div style="flex:1;min-width:120px;font-weight:700;font-size:15px">'+esc(stockLabel(p))+'</div>'+
          '<button class="btn ghost sm" data-a="stockzero">خلص</button>'+
        '</div>'+
        '<div style="display:flex;gap:8px;align-items:center">'+
          '<input id="stockin" class="stin" type="number" inputmode="numeric" enterkeyhint="done" min="0" placeholder="عدد القطع" value="'+(st===null?'':st)+'">'+
          '<button class="btn sm" data-a="stocksave">حفظ الكمية</button>'+
        '</div>'+
        '<div class="mini" style="margin-top:10px">'+
          (lg.length? 'آخر حركة: '+esc(String(lg[0].from===null?'محتاج إدخال':lg[0].from)+' ← '+lg[0].to)+' · '+esc(fmtWhen(lg[0].at))+(lg[0].by?' · '+esc(lg[0].by):'')
                    : 'مفيش حركة مخزون مسجلة للصنف ده لسه.')+
        '</div>'+
      '</div>';
    }
    if(canEdit()&&!S.editing){
      loadCost(p.id);
      const c=(S.costFor===p.id)?(Number(S.cost&&S.cost.cost)||0):null;
      h+='<div class="card pad" style="margin-top:12px">'+
        '<div class="pv-lab">سعر التكلفة</div>'+
        '<div style="font-weight:700;font-size:15px;margin-bottom:10px">'+
          (c===null?'بحمّل…':(c?('التكلفة '+c+' جنيه · '+marginText(p)):'محتاج إدخال'))+'</div>'+
        '<div style="display:flex;gap:8px;align-items:center">'+
          '<input id="costin" class="stin" type="number" inputmode="numeric" enterkeyhint="done" min="0" placeholder="سعر التكلفة" value="'+(c?c:'')+'">'+
          '<button class="btn sm" data-a="costsave">حفظ التكلفة</button>'+
        '</div>'+
        '<div class="mini" style="margin-top:10px">الخانة دي مش بتتنزل لجهاز أي حد صلاحيته «مشاهدة فقط»، ولا للزوار. الحجب من قواعد فايرستور نفسها.</div>'+
      '</div>';
    }
    if(canEdit()&&!S.editing){
      loadAudit(p.id);
      const au=(S.auditFor===p.id?S.audit:[]);
      h+='<div class="card pad" style="margin-top:12px">'+
        '<div class="pv-lab">سجل التعديلات</div>'+
        (au.length? au.map(function(e){return '<div class="strow"><div class="stn">'+esc(e.what||'تعديل')+
            '<div class="mini">'+esc(fmtWhen(e.at))+(e.by?' · '+esc(e.by):'')+'</div></div></div>';}).join('')
          : '<div class="mini">مفيش تعديلات مسجلة لسه.</div>')+
      '</div>';
    }
    if(val(p,'brand')&&sizeRows(val(p,'brand')).length){
      h+='<div style="margin-top:12px"><button class="btn ghost wide" data-a="sizesopen">دليل المقاسات</button></div>';
    }
    if(S.cust&&storeWa()) h+='<div style="margin-top:14px"><button class="btn wide" data-a="orderwa">اطلب على واتساب</button></div>';
    h+='<div style="margin-top:'+(S.cust?'8px':'14px')+'"><button class="btn'+(S.cust?' ghost':'')+' wide" data-a="shareprod">شارك الصنف على واتساب</button></div>';
    if(canEdit()) h+='<div style="margin-top:8px"><button class="btn ghost wide" data-a="edit">تعديل الصنف</button></div>';
  }
  h+='</div>';
  return h;
}

/* ---------- fields manager ---------- */
function viewFields(){
  let h='<div class="bar"><div class="top">'+backBtn()+'<div><h1>الخانات</h1><div class="sub">أي خانة تزودها هنا بتظهر في كل الأصناف</div></div>'+
    '<button class="btn sm" data-a="addfield">+ خانة</button></div></div>';
  h+='<div class="wrap">';
  h+='<div class="card pad">'+
    (S.schema||[]).map((f,i)=>'<div style="border-bottom:1px solid #f0ede7;padding-bottom:12px;margin-bottom:12px">'+
      '<div style="display:flex;gap:6px;align-items:center">'+
        '<input data-fld="'+i+'" data-k="label" value="'+esc(f.label)+'" style="flex:1;padding:9px 10px;border:1px solid #ddd7cc;border-radius:10px;font:inherit;font-size:14px">'+
        '<button class="btn ghost sm" data-a="movefield" data-i="'+i+'" data-dir="-1">⬆️</button>'+
        '<button class="btn ghost sm" data-a="movefield" data-i="'+i+'" data-dir="1">⬇️</button>'+
        '<button class="btn danger sm" data-a="delfield" data-i="'+i+'">✕</button>'+
      '</div>'+
      '<div style="display:flex;gap:6px;margin-top:6px;align-items:center">'+
        '<select data-fld="'+i+'" data-k="type" style="flex:1;padding:8px;border:1px solid #ddd7cc;border-radius:10px;font:inherit;font-size:13px">'+
          [['text','نص قصير'],['long','نص طويل'],['list','قائمة قيم (ألوان/مقاسات)'],['choice','اختيار من قايمة'],['price','سعر']]
            .map(t=>'<option value="'+t[0]+'"'+(f.type===t[0]?' selected':'')+'>'+t[1]+'</option>').join('')+
        '</select>'+
        '<label class="mini" style="display:flex;align-items:center;gap:4px"><input type="checkbox" data-fld="'+i+'" data-k="card"'+(f.card?' checked':'')+'> في الكارت</label>'+
      '</div>'+
      (f.type==='choice'?'<input data-fld="'+i+'" data-k="options" value="'+esc((f.options||[]).join('، '))+'" placeholder="الاختيارات، افصل بينهم بـ ،" style="width:100%;margin-top:6px;padding:8px 10px;border:1px solid #ddd7cc;border-radius:10px;font:inherit;font-size:13px">':'')+
    '</div>').join('')+
    '<div class="hint">لو مسحت خانة، بياناتها بتتشال من العرض بس (بتفضل في قاعدة البيانات).</div>'+
  '</div>';
  h+='<button class="btn wide" data-a="addfield">+ زوّد خانة جديدة</button>';
  h+='</div>';
  return h;
}

/* ---------- settings ---------- */
function prevNameOf(m){
  const list=(m&&m.prevUsernames)||[];
  if(!list.length) return '';
  const cutoff=Date.now()-30*24*3600*1000;
  const fresh=list.filter(x=>tsMs(x.at)>cutoff);
  if(!fresh.length) return '';
  fresh.sort((a,b)=>tsMs(b.at)-tsMs(a.at));
  return fresh[0].u||'';
}
function displayUser(m){
  const u=(m&&m.username)||emailToUser((m&&m.email)||'');
  const prev=prevNameOf(m);
  return prev&&norm(prev)!==norm(u)?(u+' ('+prev+')'):u;
}
function memberStateBadge(u,blocked,status){
  const st=(status==='blocked'||blocked)?'blocked':status;
  if(st==='pending') return '<span class="badge" style="background:#fdf1e0;color:#a2630a">مستني موافقة</span>';
  if(st==='rejected') return '<span class="badge" style="background:#fdeceb;color:#a5271f">مرفوض</span>';
  if(st==='blocked') return '<span class="badge" style="background:#fdeceb;color:#a5271f">موقوف</span>';
  return '<span class="badge" style="background:#e3f3ea;color:#0f6d68">مقبول</span>';
}

function sIco(d){
  return '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg>';
}
const ICO_USER='<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6"/>';
const ICO_USERS='<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="3.5"/><path d="M22 21v-2a3.8 3.8 0 0 0-3-3.6"/><path d="M16 3.6a3.5 3.5 0 0 1 0 6.8"/>';
const ICO_TAG='<path d="M3 4h8l9.5 9.5-8 8L3 12z"/><circle cx="7.5" cy="7.5" r="1.4"/>';
const ICO_CARD='<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19"/>';
const ICO_FIELDS='<path d="M4 6h16M4 12h16M4 18h10"/>';
const ICO_MOON='<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>';
const ICO_BOOK='<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5"/>';
const ICO_KEY='<circle cx="8" cy="8" r="4"/><path d="M11 11l9 9"/><path d="M17.5 17.5l2-2"/>';
function sLink(icon,title,sub,r){
  return '<div class="srow" data-a="go" data-r="'+r+'"><span class="sico">'+sIco(icon)+'</span>'+
    '<span class="stxt"><span class="stt">'+title+'</span>'+(sub?'<span class="ss">'+sub+'</span>':'')+'</span>'+
    '<span class="schev">›</span></div>';
}
function backBtn(){return '<button class="btn ghost sm" data-a="go" data-r="settings" aria-label="رجوع للإعدادات" title="رجوع للإعدادات">→</button>';}
function setPage(title,sub,body){
  return '<div class="bar"><div class="top">'+backBtn()+'<div><h1>'+title+'</h1>'+(sub?'<div class="sub">'+sub+'</div>':'')+'</div></div></div><div class="wrap">'+body+'</div>';
}

/* ---------- settings: one row per page ---------- */
function viewSizes(){
  const brands=[...new Set(S.products.filter(function(p){return !p.deleted;}).map(function(p){return val(p,'brand');}).filter(Boolean))];
  const cur=S.sizeBrand||brands[0]||'';
  S.sizeBrand=cur;
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings">→</button><div style="flex:1"><h1>دليل المقاسات</h1><div class="sub">مقاسات لكل ماركة</div></div></div></div><div class="wrap">';
  h+='<div class="chips">'+brands.map(function(b){return '<button class="chip '+(b===cur?'on':'')+'" data-a="sizebrand" data-v="'+esc(b)+'">'+esc(b)+'</button>';}).join('')+'</div>';
  h+='<div class="card pad"><div class="pv-lab">'+esc(cur||'مفيش ماركات')+'</div>'+
     '<div class="hint">كل مقاس في سطر، وبين المقاس والمقاسات علامة |. مثال: M | صدر 94-98 · طول 68</div>'+
     '<textarea id="sizeguide" style="width:100%;min-height:170px;border:1px solid var(--line);background:var(--surface);color:var(--text);border-radius:12px;padding:10px;font:inherit;font-size:13.5px;margin-top:8px" placeholder="S | صدر 88-92 · طول 66&#10;M | صدر 94-98 · طول 68">'+esc(sizeText(cur))+'</textarea>'+
     '<div style="height:10px"></div><button class="btn wide" data-a="sizesave">حفظ الدليل</button></div>';
  h+='<div class="hint" style="margin-top:12px;text-align:center">الدليل بيظهر للزبون في صفحة أي صنف من الماركة دي.</div></div>';
  return h;
}

function viewTrash(){
  const gone=S.products.filter(p=>p.deleted);
  const row=p=>'<div class="strow"><div class="stn">'+esc(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم')+
    (val(p,'brand')?'<span class="mini"> · '+esc(val(p,'brand'))+'</span>':'')+
    (p.deletedAt?'<div class="mini">'+esc(fmtWhen(p.deletedAt))+(p.deletedBy?' · '+esc(p.deletedBy):'')+'</div>':'')+'</div>'+
    '<button class="btn ghost sm" data-a="restore" data-id="'+p.id+'">رجّع</button>'+
    '<button class="btn danger sm" data-a="purge" data-id="'+p.id+'">امسح خالص</button></div>';
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings">→</button><div style="flex:1"><h1>سلة المحذوفات</h1>'+
    '<div class="sub">'+gone.length+' صنف</div></div></div></div><div class="wrap">';
  h+='<div class="card pad">'+(gone.length?gone.map(row).join(''):'<div class="mini">السلة فاضية.</div>')+'</div>';
  h+='<div class="hint" style="margin-top:12px;text-align:center">«امسح خالص» بيشيل الصنف من قاعدة البيانات نهائي ومش بيرجع.</div></div>';
  return h;
}
async function restoreProduct(id){
  try{
    await setDoc(doc(S.db,'products',id),{deleted:false,deletedAt:null,deletedBy:null},{merge:true});
    const lp=S.products.find(x=>x.id===id); if(lp) lp.deleted=false;
    await logAudit(id,'اترجّع من سلة المحذوفات');
    toast('رجع للكتالوج'); render();
  }catch(e){ toast('مش قادر أرجّعه'); }
}
async function purgeProduct(id){
  try{
    await deleteVersions(id);
    await deleteDoc(doc(S.db,'products',id));
    S.products=S.products.filter(x=>x.id!==id);
    toast('اتمسح خالص'); render();
  }catch(e){ toast('مش قادر أمسحه'); }
}

function viewStock(){
  const ps=S.products.slice().filter(p=>String(p.cat||'')!=='stethoscopes');
  const missing=ps.filter(p=>stockOf(p)===null);
  const out=ps.filter(p=>stockOf(p)!==null&&stockOf(p)<=0);
  const row=p=>'<div class="strow"><div class="stn">'+esc(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم')+
    (val(p,'brand')?'<span class="mini"> · '+esc(val(p,'brand'))+'</span>':'')+'</div>'+
    '<span class="sbadge '+(stockOf(p)===null?'in':'out')+'">'+(stockOf(p)===null?'محتاج إدخال':'خلص')+'</span>'+
    '<button class="btn ghost sm" data-a="open" data-id="'+p.id+'">افتح</button></div>';
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings">→</button><div style="flex:1"><h1>المخزون</h1>'+
    '<div class="sub">'+out.length+' خلص · '+missing.length+' محتاج إدخال</div></div></div></div><div class="wrap">';
  h+='<div class="card pad"><div class="pv-lab">خلص من المخزن</div>'+(out.length?out.map(row).join(''):'<div class="mini">مفيش حاجة خلصت.</div>')+'</div>';
  h+='<div style="height:12px"></div><div class="card pad"><div class="pv-lab">لسه محتاج إدخال كمية</div>'+(missing.length?missing.map(row).join(''):'<div class="mini">كل الأصناف ليها كمية مسجلة.</div>')+'</div>';
  h+='<div class="hint" style="margin-top:12px;text-align:center">الأصناف اللي فيها كمية أكبر من صفر مش بتظهر هنا. الكميات بتتكتب من صفحة الصنف.</div>';
  h+='</div>';
  return h;
}

function viewSettings(){
  const em=norm(S.user?S.user.email:'');
  const verified=!!(S.user&&S.user.emailVerified);
  const dispName=(S.me&&S.me.username)||emailToUser(em);
  const roleTxt=roleLabel(myRole());
  const themeName=themePref()==='dark'?'ليلي':(themePref()==='light'?'نهاري':'تلقائي');
  let h='<div class="bar"><div class="top"><div><h1>الإعدادات</h1><div class="sub">'+esc(S.cfg.projectId)+'</div></div></div></div><div class="wrap">';
  h+='<div class="scard">';
  h+=sLink(ICO_USER,'حسابي',esc(dispName)+' · '+esc(roleTxt)+' · '+(verified?'الإيميل متأكد':'الإيميل لسه مش متأكد'),'account');
  if(canManage()){
    const all=S.members||[];
    const pend=all.filter(m=>statusOf(m)==='pending').length;
    const appr=all.filter(m=>{const st=statusOf(m);return st==='approved'||st==='blocked';}).length;
    h+=sLink(ICO_USERS,'الأعضاء',appr+' عضو · '+pend+' طلب مستني','members');
    h+=sLink(ICO_TAG,'الكتالوج','الماركات · أسماء الألوان · تعديل سعر بالجملة','catalogue');
  }
  if(canEdit()){
    h+=sLink(ICO_BOOK,'مراجعة ودراسة','اختبار · ورقة لكل ماركة · مقارنة · سؤال بالعامية','study');
    h+=sLink(ICO_FIELDS,'الخانات','أي خانة تزودها هنا بتظهر في كل الأصناف','fields');
    h+=sLink(ICO_CARD,'بيانات الدفع والنسخ','حساب CIB · نسخة احتياطية · استيراد ملف','data');
    h+=sLink(ICO_TAG,'المخزون','اللي خلص · اللي محتاج إدخال كمية','stock');
    h+=sLink(ICO_BOOK,'سلة المحذوفات','أصناف متمسوحة تقدر ترجّعها','trash');
    h+=sLink(ICO_FIELDS,'دليل المقاسات','مقاسات كل ماركة اللي بتظهر للزبون','sizes');
    h+=sLink(ICO_FIELDS,'البيانات الناقصة','درجة اكتمال كل صنف · املأ الخانات الفاضية في مكان واحد','complete');
    h+=sLink(ICO_BOOK,'مراجعة التغييرات','كل تعديل وموافقة أو رفض في قايمة واحدة','review');
  }
  if(canEdit()&&!S.cust){
    h+='</div><div class="subhead">لينك الزباين</div><div class="card pad">'+
      '<div class="mini">ابعت اللينك ده للزبون. بيفتح الكتالوج من غير تسجيل، ومن غير أي حاجة داخلية.</div>'+
      '<div class="clink">'+esc(customerLink())+'</div>'+
      '<button class="btn ghost wide" data-a="copycustlink">انسخ لينك الزباين</button>'+
      '<div class="field" style="margin-top:12px"><label>رقم واتساب الطلبات</label><input id="waphone" dir="ltr" inputmode="tel" autocomplete="off" placeholder="201012345678" value="'+esc(storeWa())+'"></div>'+
      '<button class="btn wide" data-a="savewa">حفظ رقم الواتساب</button>'+
      '<div class="hint">اكتب الرقم بالكود الدولي، من غير + ومن غير مسافات. مثال: 201012345678. الرقم ده اللي زرار «اطلب على واتساب» بيفتح عليه. لحد ما تحفظه، الزرار مش بيظهر للزبون.</div>'+
      '</div><div class="scard">';
  }
  h+=sLink(ICO_MOON,'المظهر',themeName,'theme');
  h+=sLink(ICO_BOOK,'المساعدة','دليل التركيب · قواعد الأمان','help');
  h+='</div>';
  h+='<div style="height:14px"></div><button class="btn ghost wide" data-a="signout">تسجيل خروج</button>';
  h+='<div class="hint" style="text-align:center;margin-top:16px">البيانات محفوظة على Firebase · محدش بيشوفها غير الحسابات المضافة</div>';
  h+='</div>';
  return h;
}

function viewSetAccount(){
  const em=norm(S.user?S.user.email:'');
  const verified=!!(S.user&&S.user.emailVerified);
  const dispName=(S.me&&S.me.username)||emailToUser(em);
  const roleTxt=roleLabel(myRole());
  let b='<div class="kv"><div class="k">الإيميل</div><div class="v" dir="ltr">'+esc(em)+'</div></div>'+
    '<div class="kv"><div class="k">الاسم المعروض</div><div class="v">'+esc(dispName)+'</div></div>'+
    '<div class="kv"><div class="k">الصلاحية</div><div class="v">'+esc(roleTxt)+'</div></div>'+
    '<div class="kv"><div class="k">حالة الإيميل</div><div class="v">'+(verified?'متأكد':'لسه مش متأكد')+'</div></div>';
  if(!verified) b+='<div style="height:10px"></div><button class="btn ghost wide" data-a="resendverify">ابعت رسالة التأكيد تاني</button>';
  b+='<div class="subhead">تغيير الباسورد</div>'+
    (S.passMsg?'<div class="'+(S.passErr?'err':'ok')+'">'+esc(S.passMsg)+'</div>':'')+
    '<div class="field"><label>الباسورد الحالي</label><input id="curpass" type="password" dir="ltr" autocomplete="current-password"></div>'+
    '<div class="field"><label>الباسورد الجديد</label><input id="newpass" type="password" dir="ltr" autocomplete="new-password"></div>'+
    '<div class="field"><label>الباسورد الجديد تاني</label><input id="newpass2" type="password" dir="ltr" autocomplete="new-password"></div>'+
    '<button class="btn wide" data-a="chpass">غيّر الباسورد</button>';
  b+='<div class="subhead">تغيير الاسم المعروض</div>'+
    (S.nameMsg?'<div class="'+(S.nameErr?'err':'ok')+'">'+esc(S.nameMsg)+'</div>':'')+
    '<div class="field"><label>الاسم الجديد</label><input id="newuname" dir="auto" autocapitalize="words" placeholder="مثال: محمد"></div>'+
    '<button class="btn wide" data-a="chuser">غيّر الاسم</button>'+
    '<div class="hint">ده الاسم اللي بيظهر في قائمة الأعضاء بس. الدخول بيفضل بالإيميل والباسورد، فمفيش حاجة هتتقفل عليك.'+
    (isAdmin()?' الاسم القديم بيفضل معروض جنب الجديد لمدة ٣٠ يوم.':'')+'</div>';
  return setPage('حسابي',esc(em),b);
}

function viewSetCatalogue(){
  let b='<div class="subhead first">الماركات</div>';
  const bl=brandsAll();
  b+= bl.length? bl.map(x=>{
    const n=brandUse(x).length;
    return '<div class="kv"><div class="k">'+esc(x)+(n?' <span class="mini">('+n+' صنف)</span>':'')+'</div>'+
      '<div class="v" style="display:flex;gap:6px"><button class="btn ghost sm" data-a="brandren" data-v="'+esc(x)+'">تعديل</button>'+
      '<button class="btn danger sm" data-a="branddel" data-v="'+esc(x)+'">مسح</button></div></div>';
  }).join('') : '<div class="hint">مفيش ماركات مسجلة لسه.</div>';
  b+='<div class="field" style="margin-top:10px"><label>أضف ماركة</label><input id="newbrand" dir="auto" placeholder="اسم الماركة"></div>'+
    '<button class="btn wide" data-a="brandadd">أضف الماركة للقايمة</button>'+
    '<div style="height:8px"></div><button class="btn ghost wide" data-a="brandscan">ضيف الماركات اللي في الأصناف ومش في القايمة</button>'+
    '<div class="hint">مسح ماركة بيشيلها من القايمة بس، والأصناف اللي بتستخدمها بتفضل زي ما هي ومش بتتكسر.</div>';
  b+='<div class="subhead">تعديل سعر بالجملة</div>'+
    '<div class="field"><label>الماركة</label><select id="bulkbrand"><option value="">— اختار ماركة —</option>'+
      brandsAll().map(x=>'<option value="'+esc(x)+'">'+esc(x)+' ('+brandUse(x).length+' صنف)</option>').join('')+'</select></div>'+
    '<div class="field"><label>المبلغ اللي يتزود (بالجنيه)</label><input id="bulkamt" inputmode="decimal" enterkeyhint="done" dir="auto" placeholder="مثال: 50"><div class="hint">تقدر تكتب رقم بالسالب لو عايز تنقّص.</div></div>'+
    '<button class="btn wide" data-a="bulkpreview">معاينة قبل التنفيذ</button>'+
    '<div class="hint">هتشوف كل صنف بالسعر القديم والجديد قبل أي تغيير، ومفيش سعر بيتغير غير لما تأكد من المعاينة.</div>';
  const allC=colourList();
  b+='<div class="subhead">الألوان</div>';
  b+='<div class="card pad" style="margin-bottom:10px">'+
    '<div style="font-weight:700;font-size:13.5px;margin-bottom:8px">ضيف لون جديد</div>'+
    '<div class="cnew"><input id="newcolourhex" type="color" value="#808080" aria-label="درجة اللون">'+
      '<div class="cn"><input id="newcolour" dir="auto" placeholder="الاسم بالعربي" aria-label="الاسم بالعربي">'+
      '<input id="newcolour_en" dir="ltr" placeholder="English name" aria-label="English name"></div></div>'+
    '<button class="btn wide" data-a="colouradd">ضيف اللون للقايمة</button></div>';
  b+=colourFixBanner();
  b+='<div class="hint" style="margin-bottom:10px">كل لون في سطر لوحده: دوس على المربع تختار الدرجة نفسها، وعدّل العربي والإنجليزي، وبعدين «حفظ السطر».</div>';
  b+=allC.length? allC.map(colourRow).join('') : '<div class="hint">مفيش ألوان لسه.</div>';
  return setPage('الكتالوج','الماركات · الألوان · تعديل سعر بالجملة',b);
}

function viewSetData(){
  let b='';
  if(canEdit()){
    const bk=bankData();
    b+='<div class="subhead first">حساب CIB</div>'+
      '<div class="hint" style="margin-bottom:10px">البيانات دي بتظهر لكل اللي بيفتح الكتالوج في خانة «CIB». أي خانة تسيبها فاضية مش هتظهر، واللي تكتبه هنا هو اللي بيتنسخ لما حد يدوس عليه.</div>'+
      '<div class="field"><label>Name · الاسم</label><input id="bankname" dir="auto" placeholder="Medical Store" value="'+esc(bk.name)+'"></div>'+
      '<div class="field"><label>Account Number · رقم الحساب</label><input id="bankacct" dir="ltr" inputmode="numeric" autocomplete="off" placeholder="10006147462" value="'+esc(bk.acct)+'"></div>'+
      '<div class="field"><label>IBAN · الآيبان</label><input id="bankiban" dir="ltr" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="EG.." value="'+esc(bk.iban)+'"></div>'+
      '<button class="btn wide" data-a="banksave">حفظ بيانات الحساب</button>';
  }
  b+='<div class="subhead">نسخة احتياطية</div>'+
    '<div class="hint" style="margin-bottom:8px">نزّل ملف فيه كل الأصناف والخانات، أو استورد ملف (زي ملف المنتجات اللي جالك).</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
    '<button class="btn ghost sm" data-a="export">⬇️ نزّل نسخة</button>'+
    '<button class="btn ghost sm" data-a="exportread">📖 نسخة مقروءة</button>'+
    '<label class="btn ghost sm">⬆️ استورد ملف<input type="file" accept=".json,application/json" data-import="1" style="display:none"></label>'+
    '</div>';
  return setPage('بيانات الدفع والنسخ','حساب CIB · نسخة احتياطية · استيراد ملف',b);
}

function viewSetTheme(){
  const b='<div class="seg">'+
    [['light','نهاري'],['dark','ليلي'],['auto','تلقائي']].map(function(o){return '<button class="segbtn'+(themePref()===o[0]?' on':'')+'" data-a="theme" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+
    '</div><div class="hint">تلقائي بيتبع إعداد الموبايل وبيتغير لوحده لما الموبايل يتحول. اختيارك بيتحفظ على الجهاز ده.</div>';
  return setPage('المظهر','نهاري · ليلي · تلقائي',b);
}

function viewSetHelp(){
  const b='<div class="scard"><div class="li" data-a="go" data-r="guide"><span class="lico">'+sIco(ICO_BOOK)+'</span><span class="sp">دليل التركيب والصيانة</span><span class="mini">›</span></div>'+
    '<div class="li" data-a="copyrules2"><span class="lico">'+sIco(ICO_KEY)+'</span><span class="sp">انسخ قواعد الأمان تاني</span><span class="mini">›</span></div></div>';
  return setPage('المساعدة','دليل التركيب · قواعد الأمان',b);
}

function viewMembers(){
  const em=norm(S.user?S.user.email:'');
  const all=S.members||[];
  const pend=all.filter(m=>statusOf(m)==='pending');
  const rej=all.filter(m=>statusOf(m)==='rejected');
  const appr=all.filter(m=>statusOf(m)==='approved'||statusOf(m)==='blocked');
  let h='<div class="bar"><div class="top">'+backBtn()+'<div><h1>الأعضاء</h1><div class="sub">'+appr.length+' عضو · '+pend.length+' طلب مستني · '+rej.length+' مرفوض</div></div></div></div><div class="wrap">';

  h+='<div class="sec">طلبات الانضمام</div><div class="card pad">';
  if(!pend.length) h+='<div class="mini">مفيش طلبات جديدة.</div>';
  pend.forEach(m=>{
    const mid=norm(m.email||m.id);
    h+='<div class="mrow"><div class="mhead"><span class="muser">'+esc(displayUser({...m,email:mid}))+'</span>'+memberStateBadge('',false,'pending')+'</div>'+
      '<div class="mini" dir="ltr" style="margin:2px 0 0">'+esc(mid)+'</div>'+
      '<div class="mini" style="margin:4px 0 8px">طلب في: '+esc(m.requestedAt?fmtDate(m.requestedAt):'—')+'</div>'+
      '<div class="mact"><select data-approve-role-for="'+esc(mid)+'">'+['view','edit','manage'].map(r=>'<option value="'+r+'"'+(r==='view'?' selected':'')+'>'+roleLabel(r)+'</option>').join('')+'</select>'+
      '<button class="btn sm" data-a="approve" data-e="'+esc(mid)+'">اقبل</button>'+
      '<button class="btn ghost sm" data-a="reject" data-e="'+esc(mid)+'">ارفض</button></div></div>';
  });
  h+='<div class="hint" style="margin-top:8px">مش بيظهر هنا غير الإيميل اللي صاحبه دوس على لينك التأكيد. اختار الصلاحية اللي عايزها الأول، وبعدين «اقبل».</div></div>';

  h+='<div class="sec">سامحوا المرة دي</div><div class="card pad">'+
    '<div class="hint" style="margin-bottom:8px">لو رفضت إيميل وبعدين غيرت رأيك، اكتبه هنا بالظبط. هيتشال من قائمة المرفوضين نهائي، ويدخل قايمة الأعضاء بصلاحية «مشاهدة فقط» — وتقدر تغيّرها أو توقفه من هناك في أي وقت.</div>'+
    (S.pardonMsg?'<div class="'+(S.pardonErr?'err':'ok')+'">'+esc(S.pardonMsg)+'</div>':'')+
    '<div class="field"><label>إيميل اللي عايز تسامحه</label><input id="pardonemail" type="email" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="name@gmail.com"></div>'+
    '<button class="btn wide" data-a="pardon">سامحه</button></div>';

  if(rej.length){
    h+='<div class="sec">مرفوضين</div><div class="card pad">';
    rej.forEach(m=>{
      const mid=norm(m.email||m.id);
      h+='<div class="mrow"><div class="mhead"><span class="muser" dir="ltr">'+esc(mid)+'</span>'+memberStateBadge('',false,'rejected')+'</div>'+
        '<div class="mini" style="margin:4px 0 8px">مرفوض في: '+esc(m.rejectedAt?fmtDate(m.rejectedAt):'—')+'</div>'+
        '<div class="mact"><button class="btn ghost sm" data-a="pardonone" data-e="'+esc(mid)+'">سامحه</button>'+
        '<button class="btn sm" data-a="approve" data-e="'+esc(mid)+'">اقبله بدل كده</button></div></div>';
    });
    h+='<div class="hint" style="margin-top:8px">الإيميل المرفوض مش بيقدر يقدّم تاني، والسيرفر بيرفض أي محاولة منه.</div></div>';
  }

  h+='<div class="sec">كل الأعضاء</div><div class="card pad">';
  if(!appr.length) h+='<div class="mini">مفيش حد مضاف.</div>';
  appr.forEach(m=>{
    const mid=norm(m.email||m.id);
    const role=m.role||'view';
    const st=statusOf(m);
    const blocked=(st==='blocked');
    const joined=m.joinedAt?fmtDate(m.joinedAt):'—';
    const me=mid===em;
    h+='<div class="mrow"><div class="mhead"><span class="muser">'+esc(displayUser({...m,email:mid}))+'</span>'+(me?'<span class="badge">إنت</span>':'')+memberStateBadge('',blocked,st)+'</div>'+
      '<div class="mini" dir="ltr" style="margin:2px 0 0">'+esc(mid)+'</div>'+
      '<div class="mini" style="margin:4px 0 8px">'+roleLabel(role)+' · انضم: '+esc(joined)+'</div>'+
      '<div class="mact">'+
      (me?'<div class="mini">ده حسابك إنت.</div>':
        '<select data-role-for="'+esc(mid)+'">'+['view','edit','manage'].map(r=>'<option value="'+r+'"'+(role===r?' selected':'')+'>'+roleLabel(r)+'</option>').join('')+'</select>'+
        '<button class="btn ghost sm" data-a="setrole" data-e="'+esc(mid)+'">حفظ الصلاحية</button>'+
        '<button class="btn '+(blocked?'ghost':'danger')+' sm" data-a="'+(blocked?'unblockmember':'blockmember')+'" data-e="'+esc(mid)+'">'+(blocked?'رجّع الوصول':'أوقف الوصول')+'</button>'+
        '<button class="btn danger sm" data-a="rmmember" data-e="'+esc(mid)+'">امسح</button>')+
      '</div></div>';
  });
  h+='</div>';

  h+='<div class="sec">ضيف عضو على طول</div><div class="card pad">'+
    '<div class="hint" style="margin-bottom:8px">لو حد قدامك وعايز تديله وصول من غير ما يستنى، اكتب إيميله. لازم يكون عامل حساب بنفسه الأول.</div>'+
    '<div class="field"><label>الإيميل</label><input id="newmember" type="email" dir="ltr" autocapitalize="none" spellcheck="false" placeholder="name@gmail.com"></div>'+
    '<div class="field"><label>الصلاحية</label><select id="newrole">'+['view','edit'].map(r=>'<option value="'+r+'"'+(r==='edit'?' selected':'')+'>'+roleLabel(r)+'</option>').join('')+'</select></div>'+
    '<button class="btn wide" data-a="addmember">ضيفه كعضو مقبول</button></div>';

  h+='<div class="hint" style="text-align:center;margin-top:16px">الرفض والإيقاف بيتنفذوا في قواعد السيرفر نفسها، مش في الشاشة بس.</div></div>';
  return h;
}

/* ---------- guide ---------- */
const OVERHEAD_ITEMS=[{"n":"مد هوس اوفر هيد يونيسكس","b":"مد هوس (MED HOUSE)","g":"يونيسكس","p":"325","img":"overhead-1.jpg"},{"n":"بوب كابس اوفر هد يونيسكس","b":"بوب كابس (Bob Caps)","g":"يونيسكس","p":"275","img":"overhead-2.jpg"},{"n":"اوفر هيد ساده","b":"","c":"أسود، كحلي","p":"150","img":"overhead-4.jpg"},{"n":"بوب كابس فيميل","b":"بوب كابس (Bob Caps)","g":"حريمي","d":"أحيانًا بيتستخدم يونيسكس، والفرق إن مقاسها أكبر عشان الشعر الطويل","p":"295","img":"overhead-3b.jpg"}];
function viewSteth(){
  const items=filtered().filter(p=>String(p.cat||'')==='stethoscopes');
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>السماعات الطبية</h1><div class="sub">'+items.length+' صنف</div></div>'+
    (canEdit()?'<button class="btn sm" data-a="new" data-cat="stethoscopes">+ صنف</button>':'')+'</div></div>';
  h+='<div class="wrap wide">';
  if(!items.length){
    h+='<div class="empty sec-empty"><div class="big">🩺</div>مفيش أصناف في قسم السماعات الطبية لسه.'+
      (canEdit()?'<div style="height:12px"></div><button class="btn ghost" data-a="new" data-cat="stethoscopes">ضيف أول سماعة</button>':'')+
      '</div>';
  }else{
    h+='<div class="grid">'+items.map(pcardHtml).join('')+'</div>';
  }
  h+='</div>';
  return h;
}

const CROCS_ITEMS=[{"n":"ديزني","e":"Disney","p":"450","img":"crocs-1.jpg"},{"n":"كلوج","e":"Clog","p":"475","img":"crocs-2.jpg"},{"n":"دويت نسائي","e":"Duet Female","p":"475","img":"crocs-3.jpg"},{"n":"دويت","e":"Duet","p":"650","img":"crocs-4.jpg"},{"n":"دويت مطبوع","e":"Duet Printed","p":"650","img":"crocs-5.jpg"},{"n":"كوكو","e":"Coco","p":"650","img":"crocs-6.jpg"}];
function viewCrocs(){
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>كروكس</h1></div></div></div>';
  h+='<div class="wrap wide">';
  if(!CROCS_ITEMS.length){
    h+='<div class="card pad"><div class="oh-empty">الصفحة لسه فاضية. الكروكس هيتضاف هنا.</div></div>';
  }else{
    h+='<div class="grid ohgrid">'+CROCS_ITEMS.map(it=>
      '<div class="card ohcard">'+
        '<div class="ohimg">'+(it.img?'<img src="'+esc(it.img)+'" alt="" loading="lazy">':'<div class="ohph">مفيش صورة</div>')+'</div>'+
        '<div class="ohbody">'+
          '<h3>'+esc(it.n)+'</h3>'+
          (it.e?'<div class="ohb" dir="ltr">'+esc(it.e)+'</div>':'')+
          ([it.b,it.g].filter(Boolean).length?'<div class="ohb">'+esc([it.b,it.g].filter(Boolean).join(' · '))+'</div>':'')+
          (it.c?'<div class="ohb">الألوان: '+esc(it.c)+'</div>':'')+
          (it.d?'<div class="ohn">'+esc(it.d)+'</div>':'')+
          (it.p?'<div class="ohp">'+esc(it.p)+' جنيه</div>':'')+
        '</div>'+
      '</div>').join('')+'</div>';
  }
  h+='</div>';
  return h;
}
function viewOverhead(){
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>قائمة الأوفر هيد</h1></div></div></div>';
  h+='<div class="wrap wide">';
  if(!OVERHEAD_ITEMS.length){
    h+='<div class="card pad"><div class="oh-empty">الصفحة لسه فاضية. المحتوى هيتضاف هنا.</div></div>';
  }else{
    h+='<div class="grid ohgrid">'+OVERHEAD_ITEMS.map(it=>
      '<div class="card ohcard">'+
        '<div class="ohimg">'+(it.img?'<img src="'+esc(it.img)+'" alt="" loading="lazy">':'<div class="ohph">مفيش صورة</div>')+'</div>'+
        '<div class="ohbody">'+
          '<h3>'+esc(it.n)+'</h3>'+
          ([it.b,it.g].filter(Boolean).length?'<div class="ohb">'+esc([it.b,it.g].filter(Boolean).join(' · '))+'</div>':'')+
          (it.c?'<div class="ohb">الألوان: '+esc(it.c)+'</div>':'')+
          (it.d?'<div class="ohn">'+esc(it.d)+'</div>':'')+
          (it.p?'<div class="ohp">'+esc(it.p)+' جنيه</div>':'')+
        '</div>'+
      '</div>').join('')+'</div>';
  }
  h+='</div>';
  return h;
}
const CARE_GUIDE="سياسة العناية والغسيل\n\nقبل أول استخدام: يُغسل قبل أول لبسة باستخدام الماء والخل للحفاظ على اللون لأطول فترة ممكنة.\n\nالغسيل: تُغسل على درجة حرارة منخفضة.\n\nالعكس أثناء الغسيل والنشر: يُغسل مقلوبًا على الوجه الداخلي، ويُنشر مقلوبًا أيضًا.\n\nنوع المسحوق: يفضل استخدام مسحوق غسيل جل.\n\nالغسيل منفردًا: يفضل غسله منفردًا، وعدم غسله مع أقمشة قطن أو بوليستر عالية الكثافة.\n\nباتّباع هذه الإرشادات، ستحافظ على جودة ولون السكراب لمدة أطول.";
function viewBank(){
  const rows=bankRows();
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>CIB</h1></div></div></div><div class="wrap">';
  h+='<div class="sec">رقم حساب الشركة بالجنيه المصري</div>';
  h+='<div class="card pad"><div class="bankcard">';
  h+='<div class="cibbadge"><i></i> CIB — البنك التجاري الدولي</div>';
  if(!rows.length){
    h+='<div class="hint">مفيش بيانات حساب متسجلة لسه.'+(canEdit()?' تكتبها من الإعدادات.':'')+'</div>';
  }else{
    rows.forEach(function(r){
      const copy=r.v.replace(/\s+/g,'');
      h+='<div class="bankrow" data-a="bankcopy" data-v="'+esc(copy)+'">'+
        '<div class="banklab"><span>'+esc(r.ar)+'</span><span class="en" dir="ltr">'+esc(r.en)+'</span></div>'+
        '<div class="bankval"><span class="v'+(r.iban?' small':'')+'">'+esc(r.iban?ibanGroups(r.v):r.v)+'</span>'+
        '<button class="copybtn" data-a="bankcopy" data-v="'+esc(copy)+'">نسخ</button></div></div>';
    });
    h+='<div class="publichint">دوس على الرقم أو الاسم يتنسخ · البيانات دي ظاهرة لأي حد يفتح الكتالوج</div>';
  }
  h+='</div></div>';
  if(canEdit()) h+='<div style="height:10px"></div><button class="btn ghost wide" data-a="go" data-r="settings">عدّل البيانات من الإعدادات</button>';
  h+='</div>';
  return h;
}
function viewCare(){
  const blocks=CARE_GUIDE.split(/\n{2,}/);
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>العناية والغسيل</h1></div></div></div><div class="wrap">';
  h+='<div class="card pad" id="carecard">';
  h+='<img class="careposter" src="care-poster.jpg" alt="سياسة العناية والغسيل">';
  blocks.forEach((b,i)=>{
    if(i===0){ h+='<h3 style="font-size:16px;margin:14px 0 10px">'+esc(b)+'</h3>'; return; }
    const m=/^([^:]{1,42}):\s*(.+)$/.exec(b);
    if(m){ h+='<p><strong>'+esc(m[1])+':</strong> '+esc(m[2])+'</p>'; return; }
    h+='<p>'+esc(b)+'</p>';
  });
  h+='</div></div>';
  return h;
}
const CLIENT_GUIDE="إزاي نبيع للعميل بطريقة صح\n\nأول ما العميل يدخل الفرع، المفروض أعمل Eye Contact (تواصل بالعين) مع ابتسامة بسيطة، وبعدها أعمل Greeting وأرحب بالعميل.\n\nبعد كده أسيب له مساحة حوالي دقيقة يتفرج على المنتجات براحة، وبعدها أعمل Follow-up وأقول:\n\n\"حضرتك محتاج حاجة معينة؟ أنا موجود مع حضرتك لو محتاج أي مساعدة.\"\n\nأديله فرصة يتفرج ويحدد هو بيدور على إيه، سواء لون معين أو خامة أو موديل.\n\nالقاعدة الأساسية في البيع:\nالعميل يتكلم 80% وأنا أتكلم 20%.\n\nيعني أسمع أكتر ما أتكلم، وأسأل أسئلة تساعدني أفهم احتياجه:\n\n- حضرتك بتدور على نوع خامة معين؟\n- في لون معين في بالك؟\n- بتحب خامة ما تحتاجش كوي كتير؟\n\nمن خلال إجابات العميل أقدر أحدد هو محتاج إيه، وأرشح له المنتج المناسب حسب:\n\n- ذوقه.\n- احتياجه.\n- الخامة المناسبة ليه.\n- الـ Budget الخاص بيه.\n\nبعد ما أفهم احتياج العميل، أبدأ أعرض المنتج بطريقة صح:\n\nمش مجرد أقول اسم المنتج وسعره، لكن أوضح له مميزاته، والخامة، ودرجة الراحة، والمرونة، ومدى مناسبتها لطبيعة شغله واستخدامه.\n\nوأربط كل ميزة باحتياج العميل نفسه.\n\nوخلي بالك من أهم نقطة:\n\nمش هدفنا نعرض أكبر عدد من المنتجات، ولا نضغط على العميل علشان يشتري.\n\nهدفنا نفهم هو محتاج إيه، ونساعده يختار الأنسب ليه، ونخليه يخرج من الفرع وهو مقتنع باختياره وراضي عن تجربته.\n\nالبيع الصح مش مجرد إنك تبيع قطعة، البيع الصح إنك تكسب ثقة العميل وتخليه يرجعلك تاني.";
function viewClient(){
  const blocks=CLIENT_GUIDE.split(/\n{2,}/);
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="list">→</button><div><h1>التعامل مع العميل</h1></div></div></div><div class="wrap">';
  h+='<div class="card pad" id="guidecard">';
  blocks.forEach((b,i)=>{
    const lines=b.split('\n').map(x=>x.trim()).filter(Boolean);
    if(i===0){ h+='<h3 style="font-size:16px;margin-bottom:10px">'+esc(b)+'</h3>'; return; }
    if(lines.length&&lines.every(l=>l.slice(0,2)==='- ')){ h+='<ul class="glist">'+lines.map(l=>'<li>'+esc(l.slice(2))+'</li>').join('')+'</ul>'; return; }
    if(b.charAt(0)==='"'){ h+='<div class="gquote">'+esc(b)+'</div>'; return; }
    if(b.indexOf('القاعدة الأساسية')===0){ h+='<div class="grule">'+lines.map(l=>'<div>'+esc(l)+'</div>').join('')+'</div>'; return; }
    h+='<p>'+esc(b)+'</p>';
  });
  h+='</div></div>';
  return h;
}
function viewGuide(){
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings">→</button><div><h1>دليل التركيب</h1><div class="sub">كل خطوة مكتوبة لو احتجتها تاني</div></div></div></div><div class="wrap">';
  h+='<div class="card pad"><h3 style="font-size:15px;margin-bottom:8px">إزاي الكتالوج شغال</h3>'+
   '<p>الصفحة دي مجرد واجهة. البيانات الحقيقية متخزنة في قاعدة بيانات Firebase، وFirebase بيرفض أي قراءة أو تعديل من غير حساب مسموح. يعني حتى لو حد فتح لينك الموقع وشاف الكود، مش هيشوف ولا صنف.</p>'+
   '<p>ثلاثتكم بتعدلوا نفس البيانات، وأي تعديل بيظهر عند التاني في ثانية.</p></div>';
  h+='<div class="card pad"><h3 style="font-size:15px;margin-bottom:8px">قواعد الأمان</h3>'+
   '<pre class="rules" id="rulesbox">'+esc(rulesText())+'</pre>'+
   '<div style="height:8px"></div><button class="btn ghost wide" data-a="copyrules">📋 انسخ</button>'+
   '<div class="hint" style="margin-top:8px">القواعد دي هي اللي بتحمي البيانات على السيرفر. مفيش إيميل أدمن مكتوب جواها: الصلاحية جاية من سجل العضو في قاعدة البيانات، واللي صلاحيته «شريك في القهوة» هو اللي يقدر يضيف أو يشيل.</div></div>';
  h+='<div class="card pad"><h3 style="font-size:15px;margin-bottom:8px">إزاي تضيف زميل</h3>'+
   '<p>الزميل بيعمل حساب بإيميله من شاشة الدخول، وفايربيز بتبعتله رسالة تأكيد. لازم يدوس على اللينك الأول — قبل كده طلبه مش بيوصل خالص.</p><p>بعد التأكيد، طلبه بيظهر في «الأعضاء» تحت «طلبات الانضمام». «اقبل» يدخل، و«ارفض» بيطلعلك تأكيد قبل ما يتم.</p><p class="hint">الإيميل المرفوض مش بيقدر يقدّم تاني، ولو غيرت رأيك اكتبه في خانة «سامحوا المرة دي» في نفس الشاشة.</p>';
  h+='<div class="card pad"><h3 style="font-size:15px;margin-bottom:8px">إزاي تشيل حد</h3>'+
   '<p>من «الأعضاء»: «أوقف الوصول» بيمنعه فورًا، و«امسح» بيشيل سجله بالكامل. الاتنين بيتنفذوا في قواعد السيرفر، مش في الشاشة بس.</p></div>';
  h+='<div class="card pad"><h3 style="font-size:15px;margin-bottom:8px">ملاحظات مهمة</h3>'+
   '<p>• الصور بتتصغر تلقائيًا قبل الرفع عشان توفّر مساحة. صورة كبيرة + صغيرة للصنف بتاخد حوالي ٣٠٠ كيلوبايت.</p>'+
   '<p>• خطة Firebase المجانية كفاية جدًا لكتالوج بالحجم ده (٥٠ ألف قراءة في اليوم و١ جيجا تخزين).</p>'+
   '<p>• لو غيّرت اسم مستخدم صاحب الكتالوج، لازم تحدّث القواعد في Firebase.</p></div>';
  h+='</div>';
  return h;
}

/* ---------- interactions ---------- */
let confirmCb=null, searchT=null, schemaT=null;

function showConfirm(title,body,cb,yesLabel){
  confirmCb=cb;
  const d=document.createElement('div');
  d.className='mask'; d.id='mask';
  d.innerHTML='<div class="sheet"><h3>'+esc(title)+'</h3><p style="font-size:13.5px;color:#5d6b73">'+esc(body)+'</p>'+
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn" data-a="confirmyes" style="flex:1">'+esc(yesLabel||'أيوه')+'</button>'+
    '<button class="btn ghost" data-a="confirmno" style="flex:1">إلغاء</button></div></div>';
  document.body.appendChild(d);
  setTimeout(()=>{cpkFired=false;},2500);
}
function showChoice(title,bodyHtml,btns){
  const d=document.createElement('div');
  d.className='mask'; d.id='mask';
  d.innerHTML='<div class="sheet"><h3>'+esc(title)+'</h3>'+
    '<div style="font-size:13.5px;color:#5d6b73">'+bodyHtml+'</div>'+
    '<div style="display:flex;flex-direction:column;gap:8px;margin-top:14px">'+
      btns.map((b,i)=>'<button class="btn '+(b.ghost?'ghost':'')+'" data-ch="'+i+'">'+esc(b.label)+'</button>').join('')+
    '</div></div>';
  document.body.appendChild(d);
  d.addEventListener('click',function(ev){
    const t=ev.target.closest('[data-ch]'); if(!t) return;
    const i=+t.dataset.ch, b=btns[i];
    closeConfirm();
    if(b&&b.cb) b.cb();
  });
}
function closeConfirm(){const m=document.getElementById('mask');if(m)m.remove();confirmCb=null;}

async function copyText(txt){
  try{await navigator.clipboard.writeText(txt);toast('اتنسخ');return;}catch(e){}
  const ta=document.createElement('textarea');ta.value=txt;ta.style.position='fixed';ta.style.top='-1000px';
  document.body.appendChild(ta);ta.focus();ta.select();
  try{document.execCommand('copy');toast('اتنسخ');}catch(e){toast('انسخه بإيدك من الصندوق');}
  ta.remove();
}

/* ---------- tap an image to see the whole picture ---------- */
function viewerEl(){
  let v=document.getElementById('viewer');
  if(!v){
    v=document.createElement('div'); v.id='viewer'; v.className='viewer'; v.hidden=true;
    v.innerHTML='<img alt=""><button class="vx" type="button" aria-label="إغلاق">✕</button>';
    document.body.appendChild(v);
    v.addEventListener('click',function(){closeViewer();});
  }
  return v;
}
let vwrPushed=false;
function openViewer(src,cap){
  if(!src) return;
  const v=viewerEl(), img=v.querySelector('img');
  img.src=src; img.alt=cap||'';
  v.hidden=false;
  document.body.style.overflow='hidden';
  if(!vwrPushed){try{history.pushState({vwr:1},'');vwrPushed=true;}catch(e){}}
}
function closeViewer(skipHist){
  const v=document.getElementById('viewer'); if(!v) return;
  v.hidden=true; const i=v.querySelector('img'); if(i) i.removeAttribute('src');
  document.body.style.overflow='';
  if(vwrPushed){vwrPushed=false; if(!skipHist){try{history.back();}catch(e){}}}
}
document.addEventListener('click',ev=>{
  if(S.editing) return;
  const t=ev.target;
  const im=t&&t.closest?t.closest('.imgbox img, .pcard img'):null;
  if(!im) return;
  const src=im.getAttribute('src'); if(!src) return;
  ev.preventDefault(); ev.stopPropagation();
  const card=im.closest('.pcard');
  const h=card?card.querySelector('h3'):document.querySelector('.bar h1');
  openViewer(src,h?h.textContent.trim():'');
},true);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape') closeViewer();});
/* the phone's back button closes the open overlay, it never leaves the page */
window.addEventListener('popstate',()=>{
  if(vwrPushed){closeViewer(true);return;}
  if(cpkPushed){cpkClose(true);return;}
});

document.addEventListener('click',async ev=>{
  const t=ev.target.closest('[data-a]');
  if(!t) return;
  const a=t.dataset.a;
  const EDIT_ONLY=['new','edit','del','undo','save','retryimg','addfield','delfield','movefield','newfield','import','move','crop','cropsave'];
  const MANAGE_ONLY=['addmember','setrole','blockmember','unblockmember','rmmember','pardon','pardonone','approve','reject'];
  if(EDIT_ONLY.indexOf(a)>=0&&!canEdit()) return toast('مش مسموح لك بالتعديل');
  if(MANAGE_ONLY.indexOf(a)>=0&&!canManage()) return toast('مش مسموح لك بإدارة الأعضاء');
  const nav=r=>{location.hash=r==='list'?'#/':'#/'+r;};
  if(a==='retry'){retryAccess();return;}
  if(a==='authmode'){S.authMode=S.authMode==='up'?'in':'up';S.authErr='';render();}
  else if(a==='tologin'){S.inviteState='';S.inviteDoc=null;S.inviteCode='';S.inviteErr='';location.hash='#/';render();}
  else if(a==='recheck'){S.pending=false;S.rejected=false;await checkAccess();render();}
  else if(a==='trcol'){S.trCol=!S.trCol;render();}
  else if(a==='theme'){setTheme(t.dataset.v);}
  else if(a==='retryimg'){await retryImageSave();}
  else if(a==='crop'){cropOpen(t.dataset.w);}
  else if(a==='cropsave'){cropApply();}
  else if(a==='cropcancel'){cropClose();}
  else if(a==='pick'){addListVal(t.dataset.f,t.dataset.v);}
  else if(a==='unpick'){delListVal(t.dataset.f,t.dataset.v);}
  else if(a==='fabadd'){
    if(!S.fab) S.fab=parseFab(S.draft?S.draft.v.fabric:'');
    S.fab.push({name:'',pct:''});
    render();
  }
  else if(a==='fabdel'){
    if(!S.fab) S.fab=parseFab(S.draft?S.draft.v.fabric:'');
    S.fab.splice(+t.dataset.i,1);
    if(S.draft){S.draft.v.fabric=composeFab(S.fab);S.dirty.fabric=true;scheduleSave();}
    render();
  }
  else if(a==='chpass'){
    const cur=(document.getElementById('curpass')||{}).value||'';
    const np=(document.getElementById('newpass')||{}).value||'';
    const np2=(document.getElementById('newpass2')||{}).value||'';
    S.passMsg='';S.passErr=false;
    if(!cur){S.passMsg='اكتب الباسورد الحالي الأول';S.passErr=true;render();return;}
    if(np.length<6){S.passMsg='الباسورد الجديد لازم ٦ حروف على الأقل';S.passErr=true;render();return;}
    if(np!==np2){S.passMsg='الباسوردين الجدد مش زي بعض';S.passErr=true;render();return;}
    try{
      /* الباسورد بيتغير من حساب جوجل نفسه، ومحتاج دخول حديث: بنأكد الباسورد الحالي قبل التغيير */
      await reauthenticateWithCredential(S.user,EmailAuthProvider.credential(norm(S.user.email),cur));
      await updatePassword(S.user,np);
      S.passMsg='اتغير خلاص. استخدم الباسورد الجديد في الدخول بعد كده.';S.passErr=false;
    }catch(err){
      const c=(err&&err.code)||'';
      S.passErr=true;
      S.passMsg=(c==='auth/wrong-password'||c==='auth/invalid-credential')?'الباسورد الحالي غلط، اكتبه زي ما هو بالظبط'
        :(c==='auth/weak-password')?'الباسورد الجديد ضعيف، خليه ٦ حروف على الأقل'
        :(c==='auth/too-many-requests')?'محاولات كتير في وقت قصير. استنى دقيقة وجرب تاني'
        :(c==='auth/network-request-failed')?'النت وقع في النص. اتأكد من الاتصال وجرب تاني'
        :(c==='auth/requires-recent-login')?'لازم تدخل تاني بنفس الباسورد قبل ما تغيّره'
        :('مش قادر أغيّر الباسورد دلوقتي ('+(c||'مش معروف')+')');
    }
    render();
  }
  else if(a==='chuser'){
    const nu=String((document.getElementById('newuname')||{}).value||'').trim();
    S.nameMsg='';S.nameErr=false;
    if(nu.length<2){S.nameMsg='اكتب اسم من حرفين على الأقل';S.nameErr=true;render();return;}
    const em=norm(S.user.email);
    const prev=((S.me&&S.me.prevUsernames)||[]).concat([{u:(S.me&&S.me.username)||emailToUser(em),at:Date.now()}]).slice(-10);
    try{
      /* الاسم لوحده الأول: ده اللي القواعد بتسمح بيه لأي عضو في سجله هو */
      await updateDoc(doc(S.db,'members',em),{username:nu});
      /* وبعدين نسجّل الاسم القديم لو القواعد بتسمح (بيتفشل بهدوء لو مش مسموح) */
      try{ await updateDoc(doc(S.db,'members',em),{prevUsernames:prev,nameAt:serverTimestamp()}); }catch(e){}
      S.me=Object.assign({},S.me||{},{username:nu,prevUsernames:prev});
      S.nameMsg='الاسم المعروض بقى «'+nu+'»';S.nameErr=false;
      toast('اتغير الاسم');
    }catch(err){
      const c=(err&&err.code)||'';
      S.nameErr=true;
      S.nameMsg=(c==='permission-denied')?'مش قادر أغيّر الاسم: الصلاحية الحالية مابتسمحش بكتابة الاسم في سجلك'
        :(c==='unavailable'||c==='auth/network-request-failed')?'النت وقع في النص. جرب تاني'
        :('مش قادر أغيّر الاسم دلوقتي ('+(c||'مش معروف')+')');
    }
    render();
  }
  else if(a==='setrole'){
    const mid=norm(t.dataset.e);
    const sel=document.querySelector('[data-role-for="'+mid+'"]');
    const role=sel?sel.value:'view';
    if(mid===norm(S.user.email)) return toast('مش تقدر تغيّر صلاحيتك إنت');
    try{await updateDoc(doc(S.db,'members',mid),{role:role,roleAt:serverTimestamp()});toast('الصلاحية اتغيرت');render();}
    catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
  }
  else if(a==='blockmember'){
    const mid=norm(t.dataset.e);
    showConfirm('توقف وصول '+mid+'؟','مش هيقدر يقرأ أو يعدّل أي حاجة، وهيتقفل على طول. تقدر ترجّعه في أي وقت.',async()=>{
      try{await updateDoc(doc(S.db,'members',mid),{status:'blocked',blocked:true,blockedAt:serverTimestamp()});toast('اتوقف');render();}
      catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
    },'أوقف');
  }
  else if(a==='unblockmember'){
    const mid=norm(t.dataset.e);
    try{await updateDoc(doc(S.db,'members',mid),{status:'approved',blocked:false,blockedAt:null});toast('رجع الوصول');render();}
    catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
  }
  else if(a==='login'){doLogin();}
  else if(a==='verified'){
    S.verifyMsg='';S.verifyErr=false;
    try{
      if(S.user){ await S.user.reload(); if(S.auth.currentUser) S.user=S.auth.currentUser; await S.user.getIdToken(true); }
    }catch(e){}
    if(S.user&&S.user.emailVerified){ await checkAccess(); }
    else { S.verifyMsg='لسه الإيميل مش متأكد. افتح اللينك اللي في الرسالة الأول.';S.verifyErr=true;render(); }
  }
  else if(a==='resendverify'){
    S.verifyMsg='';S.verifyErr=false;
    try{
      if(S.user) await sendEmailVerification(S.user);
      S.verifyMsg='بعتنالك رسالة جديدة. بص في الـ Spam كمان.';S.verifyErr=false;
    }catch(e){
      S.verifyMsg=(e&&e.code==='auth/too-many-requests')?'طلبت الرسالة كتير، استنى شوية وجرب تاني':'مش قادر أبعت الرسالة دلوقتي';
      S.verifyErr=true;
    }
    render();
  }
  else if(a==='forgot'){
    const e=emailToLogin(norm((document.getElementById('email')||{}).value||''));
    S.authErr='';S.authMsg='';
    if(!validEmail(e)){S.authErr='اكتب إيميلك في خانة البريد الإلكتروني الأول';render();return;}
    try{ await sendPasswordResetEmail(S.auth,e); S.authMsg='بعتنا رابط تغيير الباسورد على '+e+'. بص في الـ Spam لو مش لقيته.'; }
    catch(err){ S.authErr=(err&&err.code==='auth/user-not-found')?'الإيميل ده مش معمول له حساب':'مش قادر أبعت الرسالة دلوقتي'; }
    render();
  }
  else if(a==='wave'){waveSwap();}
  else if(a==='qbrand'){QZ().brand=t.dataset.v||'';render();}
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
  else if(a==='signout'){await signOut(S.auth);S.products=[];S.schema=null;S.members=[];S.invites=[];S.me=null;S.draft=null;S.editing=false;S.pending=false;S.rejected=false;S.blocked=false;S.needVerify=false;S.accessLost=false;S.offlineErr=false;S.guest=true;S.authorized=true;unsubAll();S.brandsLoaded=false;location.hash='#/';subscribeAll();render();}

  else if(a==='copyrules'||a==='copyrules2'){
    let txt='';
    const box=document.getElementById('rulesbox');
    if(box) txt=box.textContent;
    if(!txt) txt=rulesText();
    if(a==='copyrules2'){showConfirm('قواعد الأمان',txt,()=>{},'تمام');const sh=document.querySelector('#mask .sheet');if(sh){sh.innerHTML='<h3>قواعد الأمان</h3><pre class="rules">'+esc(txt)+'</pre><div style="height:8px"></div><button class="btn wide" data-a="copyrules3">📋 انسخ</button><div style="height:8px"></div><button class="btn ghost wide" data-a="confirmno">قفل</button>';}}
    else copyText(txt);
  }
  else if(a==='copyrules3'){const pre=document.querySelector('#mask pre');if(pre)copyText(pre.textContent);}
  else if(a==='copyshare'){copyText(location.origin+location.pathname);}
  else if(a==='go'){S.editing=false;S.draft=null;nav(t.dataset.r);if(parseHash().name===S.route.name)render();}
  else if(a==='shareprod'){shareProduct(currentProduct());}
  else if(a==='orderwa'){orderWhatsApp(currentProduct());}
  else if(a==='pubtoggle'){
    const p=currentProduct();
    if(p){
      const next=!isPublished(p);
      setDoc(doc(S.db,'products',p.id),{published:next},{merge:true}).then(function(){
        p.published=next;
        logAudit(p.id, next?'اتنشر':'اتحوّل مسودة');
        toast(next?'الصنف بقى منشور':'الصنف بقى مسودة'); render();
      }).catch(function(){ toast('مش قادر أغيّر الحالة'); });
    }
  }
  else if(a==='compfilter'){S.comp.filter=t.dataset.v||'all';render();}
  else if(a==='compfield'){const v=t.dataset.v||'';S.comp.field=(S.comp.field===v?'':v);render();}
  else if(a==='compopen'){const id=t.dataset.id||'';S.comp.open=(S.comp.open===id?'':id);render();}
  else if(a==='compclose'){S.comp.open='';render();}
  else if(a==='compsave'){compSave(t.dataset.id);}
  else if(a==='compsug'){const k=t.dataset.k,v=t.dataset.v||'',el=document.getElementById('cf_'+k);if(el){if(k==='care'||k==='salesPitch'||k==='features'||k==='fabricGuide'){el.value=v;}else{const cur=String(el.value||'').split(/[،,]/).map(function(x){return x.trim();}).filter(Boolean);if(cur.indexOf(v)<0)cur.push(v);el.value=cur.join('، ');}t.classList.add('used');}}
  else if(a==='revfilter'){S.rev.filter=t.dataset.v||'pending';render();}
  else if(a==='revhelp'){S.rev.hideHelp=true;render();}
  else if(a==='revreload'){S.rev.loaded=false;S.rev.items=[];render();}
  else if(a==='revok'){revSet(t.dataset.k,'ok');}
  else if(a==='revno'){revSet(t.dataset.k,'no');}
  else if(a==='stocksave'){const el=document.getElementById('stockin');setStock(S.route.id,(el&&el.value)||0,'');}
  else if(a==='stockzero'){setStock(S.route.id,0,'خلص');}
  else if(a==='costsave'){const el=document.getElementById('costin');saveCost(S.route.id,(el&&el.value)||0);}
  else if(a==='restore'){restoreProduct(t.dataset.id);}
  else if(a==='sheetclose'){closeSheet();}
  else if(a==='sizesopen'){openSizes(val(currentProduct()||{},'brand'));}
  else if(a==='sizebrand'){S.sizeBrand=t.dataset.v||'';render();}
  else if(a==='sizesave'){const el=document.getElementById('sizeguide');saveSizeGuide(S.sizeBrand||val(currentProduct()||{},'brand'),(el&&el.value)||'');}
  else if(a==='purge'){const id=t.dataset.id;showConfirm('مسح خالص','الصنف هيتشال من قاعدة البيانات نهائي ومش هيرجع.',()=>purgeProduct(id),'امسح خالص');}
  else if(a==='copycustlink'){copyText(customerLink());}
  else if(a==='savewa'){saveWa();}
  else if(a==='sharewa'){downloadShare();}
  else if(a==='sharedl'){downloadShare();}
  else if(a==='sharenative'){nativeShare();}
  else if(a==='shareclose'){closeShare();}
  else if(a==='chatsend'){chatSend();}
  else if(a==='chatolder'){chatOlder();}
  else if(a==='chatimgclear'){S.chat.img=null;render();}
  else if(a==='open'){S.editing=false;S.draft=null;location.hash='#/p/'+t.dataset.id;}
  else if(a==='back'){if(S.editing){await flushSave();S.editing=false;S.draft=null;S.versionsFor='';}location.hash='#/';render();}
  else if(a==='edit'){S.editing=true;S.versionSaved=false;S.draft=null;S.hist=[];S.histI=-1;S.sessionSnap=null;S.sessionVersionId=null;S.imgFail=null;render();}
  else if(a==='save'){await flushSave();S.editing=false;S.draft=null;S.versionsFor='';toast('اتحفظ');render();}
  else if(a==='new'){await newProduct(t.dataset.cat||'');}
  else if(a==='reorder'){S.reorder=true;S.roIds=S.products.slice().sort((x,y)=>(x.order||0)-(y.order||0)).map(p=>p.id);render();window.scrollTo(0,0);}
  else if(a==='rocancel'){S.reorder=false;S.roIds=[];render();}
  else if(a==='romove'){
    const id=t.dataset.id, dir=+t.dataset.dir;
    const i=S.roIds.indexOf(id), j=i+dir;
    if(i>=0&&j>=0&&j<S.roIds.length){ const tmp=S.roIds[i]; S.roIds[i]=S.roIds[j]; S.roIds[j]=tmp; render(); }
  }
  else if(a==='rosave'){await saveReorder();}
  else if(a==='undo'){
    const v=S.versions[0];
    showConfirm('تراجع عن آخر تعديل','هترجع بيانات وصور الصنف زي ما كانت قبل تعديل '+fmtWhen(v&&v.at)+'. أي تعديل اتعمل بعد كده هيضيع.',undoLast,'رجّع');
  }
  else if(a==='del'){
    showConfirm('مسح الصنف','الصنف هيتشال من الكتالوج لكل الناس. مش هيترجع.',async()=>{
      try{
        await setDoc(doc(S.db,'products',S.route.id),{deleted:true,deletedAt:new Date().toISOString(),deletedBy:(S.user&&S.user.email)||''},{merge:true});
        const lp=S.products.find(x=>x.id===S.route.id); if(lp) lp.deleted=true;
        await logAudit(S.route.id,'اتحط في سلة المحذوفات');
      }catch(e){toast('مش قادر أمسح');}
      S.editing=false;S.draft=null;location.hash='#/';render();
    },'امسح');
  }
  else if(a==='sundo'){ histApply(S.histI-1); }
  else if(a==='sredo'){ histApply(S.histI+1); }
  else if(a==='exitdiscard'){
    const changed=S.hist.length>1&&S.histI>0;
    if(!changed&&!Object.keys(S.dirty||{}).length){
      S.editing=false; S.draft=null; S.dirty={}; S.versionsFor=''; render(); return;
    }
    showConfirm('خروج بدون تعديل','هيتم تجاهل كل اللي عملته في الجلسة دي، والصنف هيرجع زي ما كان قبل ما تبدأ.',async()=>{
      try{
        if(S.sessionSnap&&S.sessionVersionId){
          await setDoc(doc(S.db,'products',S.sessionSnap.id||S.draft.id),{v:S.sessionSnap.v||{},big:S.sessionSnap.big||null,small:S.sessionSnap.small||null,order:S.sessionSnap.order||0,updatedAt:serverTimestamp(),by:(S.user&&S.user.email)||''});
          try{ await deleteDoc(versionRef(S.draft.id,S.sessionVersionId)); }catch(e){}
        }
      }catch(e){ toast('مش قادر أرجّع: '+(e.code||e.message)); return; }
      S.editing=false; S.draft=null; S.dirty={}; S.hist=[]; S.histI=-1; S.sessionSnap=null; S.sessionVersionId=null; S.versionsFor='';
      toast('خرجت من غير ما تحفظ');
      render();
    },'اخرج');
  }
  else if(a==='move'){
    const dir=+t.dataset.dir, p=currentProduct(); if(!p) return;
    const sorted=S.products.slice().sort((x,y)=>(x.order||0)-(y.order||0));
    const i=sorted.findIndex(x=>x.id===p.id), j=i+dir;
    if(j<0||j>=sorted.length) return;
    const a1=sorted[i], b1=sorted[j];
    await setDoc(doc(S.db,'products',a1.id),{order:b1.order||j+1},{merge:true});
    await setDoc(doc(S.db,'products',b1.id),{order:a1.order||i+1},{merge:true});
    toast('اتحرك');
  }
  else if(a==='rmimg'){
    const w=t.dataset.w;
    const before=S.draft[w];
    S.draft[w]={};
    S.imgFail=null;
    try{
      await setDoc(doc(S.db,'products',S.draft.id),{[w]:null},{merge:true});
      toast('اتمسحت');render();
    }catch(e){
      S.draft[w]=before||{};
      render();
      toast('مش قادر أمسح الصورة: '+(e.code||e.message||'مش معروف')+'. جرّب تاني.',9000);
    }
  }
  else if(a==='qclear'){S.filter.q='';render();}
  else if(a==='brandadd'){
    const el=document.getElementById('newbrand'); const v=el?el.value.trim():'';
    if(!v) return toast('اكتب اسم الماركة الأول');
    try{ await saveBrands(brandsAll().concat([v])); toast('اتضافت «'+v+'»'); render(); }
    catch(e){ toast('مش قادر أضيف الماركة: '+(e.code||e.message||'مش معروف'),9000); }
  }
  else if(a==='brandren'){
    const old=t.dataset.v;
    showPrompt('تعديل اسم الماركة','الاسم الجديد',async function(nv){
      try{
        await saveBrands(brandsAll().map(b=>norm(b)===norm(old)?nv:b));
        render();
        const used=brandUse(old);
        if(!used.length){ toast('اتغير الاسم'); return; }
        showConfirm('الاسم اتغير في القايمة بس','فيه '+used.length+' صنف لسه مكتوب فيهم «'+old+'». تحب أغيّره فيهم كمان؟',async function(){
          try{
            for(const p of used){ await setDoc(doc(S.db,'products',p.id),{v:{brand:nv},updatedAt:serverTimestamp()},{merge:true}); }
            toast('اتغير في '+used.length+' صنف'); render();
          }catch(e){ toast('مش قادر أغيّره في الأصناف: '+(e.code||e.message||'مش معروف'),9000); }
        },'غيّره في الأصناف كمان');
      }catch(e){ toast('مش قادر أعدّل الماركة: '+(e.code||e.message||'مش معروف'),9000); }
    },old);
  }
  else if(a==='branddel'){
    const name=t.dataset.v, used=brandUse(name);
    showConfirm('مسح ماركة «'+name+'»',
      used.length
        ? ('هتتشال من قايمة الماركات بس. فيه '+used.length+' صنف مكتوب فيهم الاسم ده، وهيفضلوا زي ما هما ومش هيتكسروا، والاسم هيفضل باين في بياناتهم وفي فلتر الماركات، بس مش هتلاقيه في القايمة تاني.')
        : 'الماركة مش مستخدمة في أي صنف، وهتتشال من القايمة.',
      async function(){
        try{ await saveBrands(brandsAll().filter(b=>norm(b)!==norm(name))); toast('اتمسحت من القايمة'); render(); }
        catch(e){ toast('مش قادر أمسح الماركة: '+(e.code||e.message||'مش معروف'),9000); }
      },'امسح من القايمة');
  }
  else if(a==='bulkpreview'){
    const bs=document.getElementById('bulkbrand'), ai=document.getElementById('bulkamt');
    const brand=bs?bs.value:'', raw=ai?ai.value.trim():'';
    if(!brand) return toast('اختار ماركة الأول');
    const amt=Number(String(raw).replace(/[^\d.\-]/g,''));
    if(!raw||!isFinite(amt)||amt===0) return toast('اكتب مبلغ صح، وميكونش صفر');
    bulkPreview(brand,amt);
  }
  else if(a==='brandscan'){
    const miss=brandsMissing();
    if(!miss.length) return toast('مفيش ماركات ناقصة، القايمة فيها كل اللي في الأصناف');
    try{ await saveBrands(brandsAll().concat(miss)); toast('اتضاف '+miss.length+' ماركة: '+miss.join('، '),7000); render(); }
    catch(e){ toast('مش قادر أضيف: '+(e.code||e.message||'مش معروف'),9000); }
  }
  else if(a==='gologin'){S.guest=false;render();}
  else if(a==='guestmode'){S.guest=true;S.authErr='';S.authMode='in';if(!S.authorized||!S.products.length){subscribeAll();}render();}
  else if(a==='bankcopy'){
    const bv=t.dataset.v||'';
    if(!bv) return;
    copyText(bv);
  }
  else if(a==='banksave'){
    const bn=document.getElementById('bankname'), ba=document.getElementById('bankacct'), bi=document.getElementById('bankiban');
    const nv={name:(bn?bn.value:'').trim(), acct:(ba?ba.value:'').trim(), iban:(bi?bi.value:'').replace(/\s+/g,'').toUpperCase()};
    try{
      await saveBank(nv);
      S.bank=nv; S.bankExists=true;
      toast('اتحفظت بيانات الحساب');
      render();
    }catch(e){ toast('مش قادر أحفظ بيانات الحساب: '+(e.code||e.message||'مش معروف'),9000); }
  }
  else if(a==='coloursave'){
    const card=(t.closest?t.closest('.ccard'):null);
    const oldV=t.dataset.v||'';
    if(!card||!oldV) return;
    const arIn=card.querySelector('input[data-car]'), enIn=card.querySelector('input[data-cen]'), hexIn=card.querySelector('input[data-chex]');
    const ar=String((arIn&&arIn.value)||'').trim()||oldV;
    const en=String((enIn&&enIn.value)||'').trim()||oldV;
    const hex=String((hexIn&&hexIn.value)||'').trim()||colourHex(oldV);
    if(norm(en)!==norm(oldV)){
      const clash=(S.colours||[]).some(function(c){return norm(c.v)===norm(en)&&norm(c.v)!==norm(oldV);});
      if(clash){ toast('فيه لون تاني اسمه «'+en+'» بالفعل'); return; }
      const hits=colourUsage(oldV);
      try{
        const items=(S.colours||[]).filter(function(c){return norm(c.v)!==norm(oldV)&&norm(c.v)!==norm(en);});
        items.push({v:en, ar:ar, hex:hex});
        await saveColours(items);
        S.colourFix=hits.length?{kind:'rename',from:oldV,to:en,ids:hits.map(function(h){return h.id;}),names:hits.map(function(h){return h.name;})}:null;
        toast(hits.length?('الاسم اتغيّر، وفيه '+hits.length+' صنف محتاج تحديث'):'اتحفظ السطر',7000);
        render();
      }catch(e){ toast('مش قادر أحفظ: '+((e&&e.code)||'مش معروف'),9000); }
      return;
    }
    try{
      const items=(S.colours||[]).filter(function(c){return norm(c.v)!==norm(oldV);});
      items.push({v:oldV, ar:ar, hex:hex});
      await saveColours(items); toast('اتحفظ السطر'); render();
    }catch(e){ toast('مش قادر أحفظ: '+((e&&e.code)||'مش معروف'),9000); }
  }
  else if(a==='colourdel'){
    const cv=t.dataset.v||''; if(!cv) return;
    const hits=colourUsage(cv);
    try{
      const items=(S.colours||[]).filter(function(c){return norm(c.v)!==norm(cv);});
      items.push({v:cv, ar:colourName(cv), hex:colourHex(cv), hidden:true});
      await saveColours(items);
      S.colourFix=hits.length?{kind:'delete',from:cv,to:'',ids:hits.map(function(h){return h.id;}),names:hits.map(function(h){return h.name;})}:null;
      toast(hits.length?('اتشال من القايمة، وفيه '+hits.length+' صنف لسه فيه'):'اتشال من القايمة',7000);
      render();
    }catch(e){ toast('مش قادر أمسح اللون: '+((e&&e.code)||'مش معروف'),9000); }
  }
  else if(a==='colourrestore'){
    const cv=t.dataset.v||''; if(!cv) return;
    try{
      const items=(S.colours||[]).filter(function(c){return norm(c.v)!==norm(cv);});
      items.push({v:cv, ar:colourName(cv), hex:colourHex(cv)});
      await saveColours(items);
      if(S.colourFix&&norm(S.colourFix.from)===norm(cv)) S.colourFix=null;
      toast('رجّعته للقايمة'); render();
    }catch(e){ toast('مش قادر أرجّعه: '+((e&&e.code)||'مش معروف'),9000); }
  }
  else if(a==='colourfixskip'){S.colourFix=null;render();}
  else if(a==='coloursync'){
    const f=S.colourFix; if(!f||!f.ids||!f.ids.length) return;
    const k=norm(f.from); let done=0, failed=0;
    for(const id of f.ids){
      const p=S.products.find(function(x){return x.id===id;}); if(!p) continue;
      const list=splitList(val(p,'colours')), out=[];
      list.forEach(function(tok){
        const c=colourMatch(tok), kk=norm(c?c[0]:tok);
        if(kk===k){ if(f.kind==='rename'&&f.to) out.push(f.to); }
        else out.push(tok);
      });
      const nv=out.join('، ');
      if(nv===String(val(p,'colours')||'')) continue;
      try{
        try{ await setDoc(doc(collection(S.db,'products',id,'versions')),{at:Date.now(),v:Object.assign({},p.v||{}),big:p.big||null,small:p.small||null,order:p.order||0,by:(S.user&&S.user.email)||'',createdAt:serverTimestamp()}); }catch(e){}
        await setDoc(doc(S.db,'products',id),{v:{colours:nv},updatedAt:serverTimestamp(),by:(S.user&&S.user.email)||''},{merge:true});
        p.v=Object.assign({},p.v||{},{colours:nv});
        done++;
      }catch(e){ failed++; }
    }
    S.colourFix=null;
    toast(failed?('اتحدّث '+done+' صنف، و'+failed+' فشلوا'):('اتحدّث '+done+' صنف'),7000);
    render();
  }
  else if(a==='colouradd'){
    const ni=document.getElementById('newcolour'), ei=document.getElementById('newcolour_en'), hi=document.getElementById('newcolourhex');
    const ar=String((ni&&ni.value)||'').trim();
    const en=String((ei&&ei.value)||'').trim()||ar;
    if(!ar){ toast('اكتب اسم اللون الأول'); return; }
    if((S.colours||[]).some(function(c){return norm(c.v)===norm(en);})){ toast('فيه لون بالاسم ده بالفعل'); return; }
    try{
      const items=(S.colours||[]).slice();
      items.push({v:en, ar:ar, hex:(hi&&hi.value)||'#808080'});
      await saveColours(items); toast('اتضاف «'+ar+'»'); render();
    }catch(e){ toast('مش قادر أضيف اللون: '+((e&&e.code)||'مش معروف'),9000); }
  }
  else if(a==='colourtoggle'){S.filter.colourClosed=false;S.filter.colourOpen=!S.filter.colourOpen;render();}
  else if(a==='collang'){S.colourLang=cl()==='ar'?'en':'ar';try{localStorage.setItem(COLLANG_KEY,S.colourLang);}catch(e){} render();}
  else if(a==='fcolour'){if(cpkFired){cpkFired=false;return;}const cv=t.dataset.v||'';S.filter.colour=(cv&&norm(S.filter.colour)===norm(cv))?'':cv;S.filter.colourOpen=true;S.filter.colourClosed=false;render();}
  else if(a==='fbrand'){const v=t.dataset.v||'';S.filter.brand=(v&&norm(S.filter.brand)===norm(v))?'':v;render();}
  else if(a==='fgender'){const v=t.dataset.gv||t.dataset.v||'';S.filter.gender=(v&&norm(S.filter.gender)===norm(v))?'':v;render();}
  else if(a==='fsize'){const v=t.dataset.v||'';S.filter.size=(v&&norm(S.filter.size)===norm(v))?'':v;render();}
  else if(a==='clearfilter'){S.filter={q:'',brand:'',gender:'',colour:'',size:'',sort:'order',colourOpen:false,colourClosed:false};render();}
  else if(a==='import'){nav('settings');}
  else if(a==='export'){exportJson();}
  else if(a==='exportread'){exportReadable();}
  else if(a==='approve'){
    const e=norm(t.dataset.e);
    if(!e) return;
    const sel=document.querySelector('[data-approve-role-for="'+e+'"]');
    const role=(sel&&['view','edit','manage'].indexOf(sel.value)>=0)?sel.value:'view';
    const cur=(S.members||[]).find(m=>norm(m.email||m.id)===e)||{};
    const who=displayUser({...cur,email:e});
    showConfirm('هتقبله بصلاحية '+roleLabel(role)+'؟',who+' — '+e+' — الصلاحية: '+roleLabel(role)+'. تقدر تغيّرها في أي وقت من قايمة الأعضاء.',async()=>{
      try{
        await updateDoc(doc(S.db,'members',e),{status:'approved',role:role,blocked:false,approvedAt:serverTimestamp()});
        toast('اتقبل بصلاحية '+roleLabel(role));render();
      }catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
    },'أيوه، اقبله');
  }
  else if(a==='reject'){
    const e=norm(t.dataset.e);
    if(!e) return;
    showConfirm('ترفض '+e+'؟','مش هيقدر يقدّم تاني ولا يشوف الكتالوج. لو غيرت رأيك بعدين، اكتب إيميله في خانة «سامحوا المرة دي» وهيرجع عضو في الكتالوج بصلاحية مشاهدة.',async()=>{
      try{await updateDoc(doc(S.db,'members',e),{status:'rejected',rejectedAt:serverTimestamp()});toast('اترفض');render();}
      catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
    },'أيوه، ارفضه');
  }
  else if(a==='pardon'||a==='pardonone'){
    const el=document.getElementById('pardonemail');
    const e=norm(a==='pardonone'?t.dataset.e:(el?el.value:''));
    S.pardonMsg='';S.pardonErr=false;
    if(!validEmail(e)){S.pardonMsg='اكتب إيميل صح';S.pardonErr=true;render();return;}
    const hit=(S.members||[]).find(m=>norm(m.email||m.id)===e&&statusOf(m)==='rejected');
    if(!hit){S.pardonMsg='الإيميل ده مش في قائمة المرفوضين';S.pardonErr=true;render();return;}
    showConfirm('تسامح '+e+'؟','هيتشال من قائمة المرفوضين نهائي، ويرجع عضو في الكتالوج بصلاحية «مشاهدة فقط». تقدر تغيّر الصلاحية أو توقفه من قايمة الأعضاء في أي وقت.',async()=>{
      try{
        await updateDoc(doc(S.db,'members',e),{status:'approved',role:hit.role||'view',blocked:false,pardonedAt:serverTimestamp(),approvedAt:serverTimestamp()});
        if(el) el.value='';
        S.pardonMsg='اتسامح عنه ودخل قايمة الأعضاء: '+e;S.pardonErr=false;
        toast('اتسامح عنه');render();
      }catch(err){S.pardonMsg='مش قادر: '+((err&&err.code)||'حاول تاني');S.pardonErr=true;render();}
    },'سامحه');
  }
  else if(a==='addmember'){
    const el=document.getElementById('newmember');
    const e=norm(el?el.value:'');
    if(!validEmail(e)) return toast('اكتب إيميل صح');
    if((S.members||[]).some(m=>norm(m.email||m.id)===e&&statusOf(m)==='approved')) return toast('الإيميل ده عضو بالفعل');
    const roleEl=document.getElementById('newrole');
    const role=roleEl?roleEl.value:'edit';
    try{
      await setDoc(doc(S.db,'members',e),{email:e,username:e.slice(0,e.indexOf('@')),role:role,status:'approved',blocked:false,joinedAt:serverTimestamp(),approvedAt:serverTimestamp(),addedBy:norm(S.user.email)});
      if(el) el.value='';
      toast('اتضاف كعضو مقبول');render();
    }catch(err){toast('مش قادر: '+((err&&err.code)||'حاول تاني'));}
  }
  else if(a==='rmmember'){
    const e=t.dataset.e;
    if(norm(e)===norm(S.user.email)) return toast('مش تقدر تمسح نفسك');
    showConfirm('تشيل '+e+'؟','مش هيقدر يشوف الكتالوج بعد كده.',async()=>{
      try{await deleteDoc(doc(S.db,'members',e));toast('اتشال');render();}catch(err){toast('مش قادر');}
    },'شيله');
  }
  else if(a==='addfield'){S.schema=(S.schema||[]).concat([{id:'f'+uid(),label:'خانة جديدة',type:'text',card:false}]);saveSchema();render();}
  else if(a==='delfield'){
    const i=+t.dataset.i;
    showConfirm('مسح خانة "'+(S.schema[i]?S.schema[i].label:'')+'"','هتختفي من كل الأصناف. البيانات نفسها بتفضل في قاعدة البيانات.',()=>{
      S.schema.splice(i,1);saveSchema();render();
    },'امسح');
  }
  else if(a==='movefield'){
    const i=+t.dataset.i,j=i+ +t.dataset.dir;
    if(j<0||j>=(S.schema||[]).length) return;
    const tmp=S.schema[i];S.schema[i]=S.schema[j];S.schema[j]=tmp;saveSchema();render();
  }
  else if(a==='newfield'){S.editing=true;nav('fields');if(parseHash().name==='fields')render();}
  else if(a==='confirmyes'){const cb=confirmCb;closeConfirm();if(cb)await cb();}
  else if(a==='confirmno'){closeConfirm();}
});

document.addEventListener('input',ev=>{
  const el=ev.target;
  if(el.id==='adminmail'){
    const box=document.getElementById('rulesbox');
    if(box) box.textContent=rulesText(norm(el.value)||'your-email@gmail.com');
    return;
  }
  if(el&&el.dataset&&el.dataset.chex){
    const i=el.parentNode&&el.parentNode.querySelector('i');
    if(i) i.style.background=el.value;
    return;
  }
  if(el.id==='askq'){
    const v=el.value; ASK().q=v;
    clearTimeout(askT);
    askT=setTimeout(function(){render();const n=document.getElementById('askq');if(n){n.focus();try{n.setSelectionRange(v.length,v.length);}catch(e){}}},220);
    return;
  }
  if(el.id==='cmpq'){CMP().q=el.value;render();const n=document.getElementById('cmpq');if(n){n.focus();try{n.setSelectionRange(el.value.length,el.value.length);}catch(e){}}return;}
  if(el.id==='q'){
    const v=el.value; S.filter.q=v;
    clearTimeout(searchT);
    searchT=setTimeout(()=>{render();const n=document.getElementById('q');if(n){n.focus();try{n.setSelectionRange(v.length,v.length);}catch(e){}}},170);
    return;
  }
  if(el.dataset&&el.dataset.add){
    const fid=el.dataset.add;
    const sb=document.querySelector('[data-suggbox="'+fid+'"]');
    if(sb) sb.innerHTML=listSugg(fid,el.value);
    return;
  }
  if(el.dataset&&el.dataset.fab){
    if(!S.fab) S.fab=parseFab(S.draft?S.draft.v.fabric:'');
    const i=+el.dataset.i; if(!S.fab[i]) return;
    if(el.dataset.fab==='pct') S.fab[i].pct=el.value.replace(/[^0-9.]/g,'');
    else S.fab[i].name=el.value;
    if(S.draft){S.draft.v.fabric=composeFab(S.fab);S.dirty.fabric=true;scheduleSave();
      const fh=document.getElementById('fabhint'); if(fh) fh.textContent='بتظهر في الكارت كده: '+S.draft.v.fabric;}
    return;
  }
  if(el.dataset&&el.dataset.in){
    const m=/^f:(.+)$/.exec(el.dataset.in);
    if(m&&S.draft){
      if(m[1]==='brand'&&el.value==='__newbrand__'){
        el.value=S.draft.v.brand||'';
        newBrandDialog();
        return;
      }
      S.draft.v[m[1]]=el.value;S.dirty[m[1]]=true;scheduleSave();
    }
    return;
  }
  if(el.dataset&&el.dataset.rng){
    const w=el.dataset.rng; S.draft[w]=S.draft[w]||{}; S.draft[w].w=+el.value;
    const lab=el.nextElementSibling; if(lab) lab.textContent=el.value+'%';
    const box=el.closest('.imgbox');
    if(w==='small'){
      const im=box?box.querySelector('img'):null; if(im) im.style.width=el.value+'%';
      const eb=document.querySelector('.editbadge');
      if(eb){
        eb.style.width=el.value+'%';
        const wr=eb.parentElement.getBoundingClientRect();
        if(wr.width&&wr.height){
          const hw=(wr.width*el.value/100)/2;
          const mx=hw/wr.width*100, my=hw/wr.height*100;
          const cur=logoPct(S.draft), sn=logoSnap(S.draft);
          const nx=sn.x?cur.x:Math.max(mx,Math.min(100-mx,cur.x));
          const ny=sn.y?cur.y:Math.max(my,Math.min(100-my,cur.y));
          if(Math.abs(nx-cur.x)>0.05||Math.abs(ny-cur.y)>0.05){
            S.draft.small.pos=Object.assign({},S.draft.small.pos||{},{x:+nx.toFixed(1),y:+ny.toFixed(1)});
            eb.setAttribute('style',logoStyle(S.draft));
            saveLogoPos();
          }
        }
      }
    } else {
      const pv=box?box.querySelector('.pvimg'):null;
      if(pv) pv.style.width=el.value+'%';
      else { const im=box?box.querySelector('img'):null; if(im) im.style.width=el.value+'%'; }
    }
    clearTimeout(S.imgT); S.imgT=setTimeout(()=>saveImg(w),400);
    return;
  }
  if(el.dataset&&el.dataset.fld!==undefined&&el.dataset.fld!==''){
    const i=+el.dataset.fld,k=el.dataset.k,f=S.schema[i]; if(!f) return;
    if(k==='card') f.card=el.checked;
    else if(k==='options') f.options=el.value.split('،').map(s=>s.trim()).filter(Boolean);
    else f[k]=el.value;
    saveSchema(); return;
  }
});
/* long press on a colour chip shows a big readable card; a normal tap still filters */
let cpkT=null, cpkXY=null, cpkFired=false, cpkShield=0;
/* the card covers the whole screen and closes on any touch; for a moment after
   closing, the same touch is swallowed so nothing underneath reacts to it */
let cpkPushed=false;
function cpkClose(skipHist){
  const d=document.getElementById('cpk');
  if(d&&!d.dataset.closing){
    d.dataset.closing='1';
    d.style.transition='opacity .12s'; d.style.opacity='0';
    cpkShield=Date.now()+380;
    setTimeout(()=>{const x=document.getElementById('cpk'); if(x) x.remove();},420);
  }
  clearTimeout(cpkT);
  cpkFired=false;
  if(cpkPushed){cpkPushed=false; if(!skipHist){try{history.back();}catch(e){}}}
}
function showColourPeek(v){
  const c=colourMatch(v);
  const ar=c?(c[1]||c[0]):v, en=c?c[0]:v, hex=c?(c[2]||''):'';
  const old=document.getElementById('cpk'); if(old) old.remove();
  const d=document.createElement('div');
  d.className='cpk'; d.id='cpk';
  d.innerHTML='<div class="cpkc"><div class="cpkt"><div class="cpkd" style="background:'+(hex||'transparent')+'"></div></div>'+
    '<div class="cpkf"><div class="cpka">'+esc(ar)+'</div><div class="cpke">'+esc(en)+'</div></div></div>';
  document.body.appendChild(d);
  if(!cpkPushed){try{history.pushState({cpk:1},'');cpkPushed=true;}catch(e){}}
  const shut=ev=>{if(ev){if(ev.cancelable) ev.preventDefault(); ev.stopPropagation();} cpkClose();};
  d.addEventListener('pointerdown',shut,{passive:false});
  d.addEventListener('touchstart',shut,{passive:false});
  d.addEventListener('click',ev=>{ev.preventDefault();ev.stopPropagation();},{passive:false});
  d.addEventListener('contextmenu',ev=>ev.preventDefault());
  document.addEventListener('keydown',shut,{once:true});
}
['pointerdown','pointerup','touchstart','touchend','click','mousedown','mouseup','contextmenu'].forEach(t=>{
  document.addEventListener(t,ev=>{
    if(Date.now()<cpkShield){if(ev.cancelable) ev.preventDefault(); ev.stopPropagation();}
  },{capture:true,passive:false});
});
document.addEventListener('pointerdown',ev=>{
  const el=ev.target&&ev.target.closest?ev.target.closest('.colourpanel .chip[data-a="fcolour"]'):null;
  if(!el||document.getElementById('cpk')) return;
  cpkFired=false; cpkXY={x:ev.clientX,y:ev.clientY};
  clearTimeout(cpkT);
  const v=el.dataset.v;
  cpkT=setTimeout(()=>{cpkFired=true;showColourPeek(v);},400);
},{passive:true});
document.addEventListener('pointerup',()=>{clearTimeout(cpkT);},{passive:true});
document.addEventListener('pointercancel',()=>{clearTimeout(cpkT);},{passive:true});
document.addEventListener('pointermove',ev=>{
  if(cpkXY&&(Math.abs(ev.clientX-cpkXY.x)>25||Math.abs(ev.clientY-cpkXY.y)>25)) clearTimeout(cpkT);
},{passive:true});
let __hdrY=0;
window.addEventListener('scroll',()=>{
  const bar=document.getElementById('hdr'); if(!bar) return;
  const y=window.scrollY||document.documentElement.scrollTop||0;
  if(y<50){ bar.classList.remove('hide'); __hdrY=y; return; }
  const dy=y-__hdrY;
  if(Math.abs(dy)<6) return;
  if(dy>0) bar.classList.add('hide'); else bar.classList.remove('hide');
  __hdrY=y;
},{passive:true});
window.addEventListener('scroll',ev=>{
  if(!S.filter.colourOpen&&!S.filter.colour) return;
  if(S.filter.colourClosed) return;
  const t=ev.target;
  if(t&&t.closest&&t.closest('.colourpanel')) return;
  S.filter.colourClosed=true; S.filter.colourOpen=false; render();
},{passive:true});
document.addEventListener('contextmenu',ev=>{
  const el=ev.target&&ev.target.closest?ev.target.closest('.colourpanel .chip'):null;
  if(el) ev.preventDefault();
});
document.addEventListener('keydown',ev=>{
  const el=ev.target;
  if(el&&el.dataset&&el.dataset.add){
    const fid=el.dataset.add;
    if(ev.key==='Enter'||ev.key===','||ev.key==='،'){ev.preventDefault();addListVal(fid,el.value);return;}
    if(ev.key===' '&&knownValue(fid,el.value)){ev.preventDefault();addListVal(fid,el.value);return;}
  }
});
document.addEventListener('change',ev=>{
  const el=ev.target;
  if(el.dataset&&el.dataset.file){const f=el.files&&el.files[0];if(f)handleImage(el.dataset.file,f);el.value='';return;}
  if(el.dataset&&el.dataset.import){const f=el.files&&el.files[0];if(f)importJson(f);el.value='';return;}
  if(el.dataset&&el.dataset.sort){S.filter.sort=el.value||'order';render();return;}
  if(el.dataset&&el.dataset.chatimg){const f=el.files&&el.files[0];if(f)chatPickImage(f);el.value='';return;}
  if(el.dataset&&el.dataset.fld!==undefined&&el.dataset.fld!==''){
    const i=+el.dataset.fld,k=el.dataset.k,f=S.schema[i]; if(!f) return;
    if(k==='card') f.card=el.checked;
    else if(k==='options') f.options=el.value.split('،').map(s=>s.trim()).filter(Boolean);
    else f[k]=el.value;
    saveSchema();
  }
});

function authErrMsg(code,mode){
  const BAD='البريد الإلكتروني أو كلمة المرور غلط';
  if(mode!=='up'&&(code==='auth/invalid-credential'||code==='auth/wrong-password'||code==='auth/user-not-found'||code==='auth/invalid-login-credentials'||code==='auth/missing-password'||code==='auth/missing-email')) return BAD;
  const m={
   'auth/invalid-email':'الإيميل مش مكتوب صح',
   'auth/email-already-in-use':'الإيميل ده معمول له حساب قبل كده — اضغط «دخول» واكتب الباسورد',
   'auth/weak-password':'الباسورد لازم ٦ حروف على الأقل',
   'auth/network-request-failed':'مفيش نت. اتأكد من الاتصال وجرب تاني',
   'auth/operation-not-allowed':'تسجيل الدخول مش مفعّل في Firebase',
   'auth/too-many-requests':'محاولات كتير. استنى شوية وجرب تاني'
  };
  if(!m[code]) console.warn('auth error:',code);
  return m[code]||'حصلت مشكلة، جرب تاني';
}


async function doLogin(){
  const raw=norm((document.getElementById('email')||{}).value||'');
  const p=(document.getElementById('pass')||{}).value||'';
  const rb=document.getElementById('remember');
  if(rb) S.remember=!!rb.checked;
  S.lastEmail=raw; S.authErr=''; S.authMsg='';
  if(!raw||!p){S.authErr='اكتب الإيميل والباسورد';render();return;}
  if(S.authMode==='up'&&raw.indexOf('@')<0){S.authErr='الحساب الجديد لازم بإيميل حقيقي، زي name@gmail.com';render();return;}
  const e=emailToLogin(raw);
  if(!validEmail(e)){S.authErr='اكتب إيميل صح، زي name@gmail.com';render();return;}
  if(S.busy) return;
  S.busy=true;
  try{
    await setPersistence(S.auth,S.remember?browserLocalPersistence:browserSessionPersistence);
    if(S.authMode==='up'){
      const nm=String((document.getElementById('dispname')||{}).value||'').trim();
      const cred=await createUserWithEmailAndPassword(S.auth,e,p);
      if(nm){ try{ await updateProfile(cred.user,{displayName:nm}); }catch(err0){} }
      /* the request record itself is written only once the address is confirmed:
         the server rules refuse it before that, so an address nobody can open
         never turns into a request in his list */
      try{ await sendEmailVerification(cred.user); }catch(err2){ console.warn('verify mail',err2&&err2.code); }
    }
    else await signInWithEmailAndPassword(S.auth,e,p);
    S.authErr='';
  }catch(err){S.authErr=authErrMsg(err.code,S.authMode);render();}
  finally{S.busy=false;}
}

/* ---------- invites ---------- */
function viewInviteRetired(){
  return '<div class="wrap"><div class="loginbox"><div class="logo">🎟️</div>'+
   '<h1 style="font-size:18px;margin-bottom:8px">الدعوات اتلغت</h1>'+
   '<p>نظام أكواد الدعوة مبقاش شغال. عشان تدخل الكتالوج، اعمل حساب بنفسك من شاشة الدخول، ونل هيقبل الطلب.</p>'+
   '<div style="height:10px"></div><button class="btn wide" data-a="tologin">روح لشاشة الدخول</button>'+
   '</div></div>';
}
/* ---------- writes ---------- */
function scheduleSave(){
  histPush(false);clearTimeout(S.saveTimer);S.saveTimer=setTimeout(flushSave,900);}

function productSnapshot(p){
  return {at:Date.now(),v:Object.assign({},(p&&p.v)||{}),
    big:(p&&p.big)?Object.assign({},p.big):null,
    small:(p&&p.small)?Object.assign({},p.small):null,
    order:(p&&p.order)||0};
}
function versionsCol(id){return collection(S.db,'products',id,'versions');}
function versionRef(id,vid){return doc(S.db,'products',id,'versions',vid);}
async function ensureVersion(){
  if(!S.draft||S.versionSaved) return;
  S.versionSaved=true;
  const p=S.products.find(x=>x.id===S.draft.id);
  if(!p) return;
  const snap=JSON.parse(JSON.stringify(productSnapshot(p)));   /* value copy: a later write cannot leak into it */
  snap.by=(S.user&&S.user.email)||'';
  snap.createdAt=serverTimestamp();
  S.sessionSnap=snap;
  try{
    const ref=doc(versionsCol(p.id));
    S.sessionVersionId=ref.id||(ref.path?ref.path[ref.path.length-1]:null);
    await setDoc(ref,snap);
    await pruneVersions(p.id);
  }catch(e){}
}
async function pruneVersions(id){
  try{
    const snap=await getDocs(query(versionsCol(id),orderBy('at','desc')));
    const rows=snap.docs||[];
    for(let i=3;i<rows.length;i++){ try{await deleteDoc(versionRef(id,rows[i].id));}catch(e){} }
  }catch(e){}
}
async function loadVersions(id){
  S.versions=[]; S.versionsFor=id;
  try{
    const snap=await getDocs(query(versionsCol(id),orderBy('at','desc'),limit(3)));
    S.versions=(snap.docs||[]).map(d=>Object.assign({id:d.id},d.data()));
  }catch(e){ S.versions=[]; }
}
async function deleteVersions(id){
  try{
    const snap=await getDocs(query(versionsCol(id)));
    const rows=snap.docs||[];
    for(let i=0;i<rows.length;i++){ try{await deleteDoc(versionRef(id,rows[i].id));}catch(e){} }
  }catch(e){}
}
async function undoLast(){
  const p=currentProduct(), v=S.versions[0];
  if(!p||!v) return;
  try{
    await setDoc(doc(S.db,'products',p.id),{v:v.v||{},big:v.big||null,small:v.small||null,order:v.order||0,
      updatedAt:serverTimestamp(),by:(S.user&&S.user.email)||''});
    await deleteDoc(versionRef(p.id,v.id));
    S.editing=false; S.draft=null; S.versionSaved=false;
    await loadVersions(p.id);
    toast('رجعت النسخة السابقة');
    render();
  }catch(e){ toast('مش قادر أرجّع: '+(e.code||e.message)); }
}
function fmtWhen(ts){
  if(!ts) return '';
  if(typeof ts.toDate==='function'){ try{ ts=ts.toDate(); }catch(e){} }
  const d=new Date(ts), now=new Date();
  let t='';
  try{ t=d.toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'}); }catch(e){ t=d.toTimeString().slice(0,5); }
  if(d.toDateString()===now.toDateString()) return t;
  let dd='';
  try{ dd=d.toLocaleDateString('ar-EG',{day:'numeric',month:'short'}); }catch(e){ dd=d.toISOString().slice(0,10); }
  return dd+' '+t;
}
function draftSnap(){
  if(!S.draft) return null;
  return {v:Object.assign({},S.draft.v||{}),
    big:S.draft.big?Object.assign({},S.draft.big):null,
    small:S.draft.small?Object.assign({},S.draft.small):null,
    order:S.draft.order||0};
}
function syncUndoBtns(){
  try{
    const u=document.querySelector('[data-a="sundo"]'), r=document.querySelector('[data-a="sredo"]');
    if(u) u.disabled=!(S.histI>0);
    if(r) r.disabled=!(S.histI<S.hist.length-1);
  }catch(e){}
}
function histReset(){ S.hist=[]; S.histI=-1; S.histT=0; const d=draftSnap(); if(d){S.hist=[d];S.histI=0;} }
function histPush(force){
  if(!S.draft) return;
  const now=Date.now();
  if(!force&&now-S.histT<700) return;
  const cur=draftSnap(); if(!cur) return;
  S.histT=now;
  const last=S.hist[S.histI];
  if(last&&JSON.stringify(last)===JSON.stringify(cur)) return;
  S.hist=S.hist.slice(0,S.histI+1);
  S.hist.push(cur);
  if(S.hist.length>60){ S.hist.shift(); }
  S.histI=S.hist.length-1;
  syncUndoBtns();
}
function histApply(i){
  if(!S.draft||i<0||i>=S.hist.length||i===S.histI) return;
  const sn=S.hist[i], d=S.draft;
  d.v=Object.assign({},sn.v||{});
  (S.schema||[]).forEach(f=>{ S.dirty[f.id]=true; });
  d.big=sn.big?Object.assign({},sn.big):null;
  d.small=sn.small?Object.assign({},sn.small):null;
  S.histI=i;
  (async()=>{
    try{ await setDoc(doc(S.db,'products',d.id),{big:d.big,small:d.small},{merge:true}); }catch(e){}
  })();
  scheduleSave();
  render();
}
async function flushSave(){
  clearTimeout(S.saveTimer);
  if(!S.draft||!Object.keys(S.dirty).length) return;
  const id=S.draft.id, patch={v:{},updatedAt:serverTimestamp(),by:S.user.email};
  Object.keys(S.dirty).forEach(k=>patch.v[k]=S.draft.v[k]||'');
  S.dirty={};
  await ensureVersion();
  const lp=S.products.find(x=>x.id===id); if(lp) lp.v=Object.assign({},lp.v,patch.v);
  try{await setDoc(doc(S.db,'products',id),patch,{merge:true});}
  catch(e){toast('مش قادر أحفظ: '+(e.code||e.message));}
  logAudit(id,'تعديل بيانات الصنف');
}

async function saveLogoPos(){
  if(!S.draft||!S.draft.small) return;
  const pp=logoPct(S.draft), sn=logoSnap(S.draft);
  const pos={x:pp.x,y:pp.y,snap:{x:sn.x||null,y:sn.y||null}};
  await ensureVersion();
  try{await setDoc(doc(S.db,'products',S.draft.id),{small:{pos:pos}},{merge:true});}catch(e){ toast('مش قادر أحفظ مكان اللوجو'); }
}
async function saveImg(w){
  if(!S.draft) return;
  const v=S.draft[w]||{};
  await ensureVersion();
  try{await setDoc(doc(S.db,'products',S.draft.id),{[w]:{w:v.w}},{merge:true});}catch(e){}
}

function saveSchema(){
  clearTimeout(schemaT);
  schemaT=setTimeout(async()=>{
    try{await setDoc(doc(S.db,'meta','schema'),{fields:S.schema,updatedAt:serverTimestamp()},{merge:true});}
    catch(e){toast('مش قادر أحفظ الخانات');}
  },600);
}

async function saveReorder(){
  if(!S.reorder) return;
  const ids=S.roIds.slice();
  if(!ids.length){ S.reorder=false; render(); return; }
  try{
    const batch=writeBatch(S.db);
    let changed=0;
    ids.forEach((id,i)=>{
      const p=S.products.find(x=>x.id===id);
      if(!p) return;
      if((p.order||0)!==i+1){ batch.update(doc(S.db,'products',id),{order:i+1}); changed++; }
    });
    if(changed){ await batch.commit(); }
    S.reorder=false; S.roIds=[];
    toast(changed?'اتحفظ الترتيب':'الترتيب زي ما هو');
    render();
  }catch(e){
    toast('مش قادر أحفظ الترتيب: '+(e.code||e.message));
  }
}

async function newProduct(cat){
  const order=Math.max(0,...S.products.map(p=>p.order||0))+1;
  const v={}; (S.schema||[]).forEach(f=>v[f.id]='');
  try{
    const ref=doc(collection(S.db,'products'));
    const base={v,order,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),by:S.user.email};
    if(cat) base.cat=cat;
    await setDoc(ref,base);
    S.editing=true; S.draft=null; location.hash='#/p/'+ref.id;
  }catch(e){toast('مش قادر أضيف: '+(e.code||e.message));}
}

/* ---------- images ---------- */
const IMG_MAX_BYTES=40*1024*1024;   /* raw pick limit, well above any phone photo */
const IMG_DECODE_MS=20000;          /* one decode attempt, then we stop waiting */
const IMG_READ_MS=30000;            /* reading the picked file's bytes */
const IMG_MIME={jpeg:'image/jpeg',png:'image/png',webp:'image/webp',gif:'image/gif',bmp:'image/bmp',avif:'image/avif',heic:'image/heic',tiff:'image/tiff'};
function fileExt(n){const m=String(n||'').toLowerCase().match(/\.([a-z0-9]{1,6})$/);return m?m[1]:'';}
/* The picker lies. Downloads and galleries hand back empty MIME types, doubled
   extensions, and WebP or AVIF bytes sitting inside a .jpg name. So the format is
   read from the leading bytes, never from the name or the reported type, and the
   decode itself decides what is usable. */
function sniffImage(b){
  const s=(i,n)=>{let r='';for(let k=0;k<n;k++){const v=b[i+k];if(v===undefined)return r;r+=String.fromCharCode(v);}return r;};
  if(!b||!b.length) return 'empty';
  if(b[0]===0xFF&&b[1]===0xD8&&b[2]===0xFF) return 'jpeg';
  if(b[0]===0x89&&s(1,3)==='PNG') return 'png';
  if(s(0,4)==='GIF8') return 'gif';
  if(s(0,4)==='RIFF'&&s(8,4)==='WEBP') return 'webp';
  if(b[0]===0x42&&b[1]===0x4D) return 'bmp';
  if(b[0]===0x49&&b[1]===0x49&&b[2]===0x2A) return 'tiff';
  if(b[0]===0x4D&&b[1]===0x4D&&b[2]===0x00&&b[3]===0x2A) return 'tiff';
  if(s(4,4)==='ftyp'){
    const br=s(8,4).toLowerCase();
    if(br==='avif'||br==='avis') return 'avif';
    if(br==='heic'||br==='heix'||br==='hevc'||br==='heim'||br==='heis'||br==='mif1'||br==='msf1') return 'heic';
    return 'ftyp';
  }
  if(s(0,4)==='%PDF') return 'pdf';
  if(s(0,4)==='8BPS') return 'psd';
  return 'unknown';
}
function timeoutP(p,ms,code){
  return new Promise((res,rej)=>{
    const t=setTimeout(()=>rej(Object.assign(new Error('timeout'),{code:code||'timeout'})),ms);
    p.then(v=>{clearTimeout(t);res(v);},e=>{clearTimeout(t);rej(e);});
  });
}
function imgFromUrl(u){
  return new Promise((res,rej)=>{
    const im=new Image();
    im.onload=()=>res(im);
    im.onerror=()=>rej(Object.assign(new Error('decode'),{code:'decode'}));
    im.src=u;
  });
}
function readViaReader(file,onp){
  return new Promise((res,rej)=>{
    let done=false;
    const fr=new FileReader();
    const t=setTimeout(()=>{if(done)return;done=true;try{fr.abort();}catch(e){}rej(Object.assign(new Error('read'),{code:'timeout'}));},IMG_READ_MS);
    const fin=(fn,v)=>{if(done)return;done=true;clearTimeout(t);fn(v);};
    fr.onprogress=ev=>{try{if(onp&&ev&&ev.lengthComputable&&ev.total) onp(ev.loaded/ev.total);}catch(e){}};
    fr.onload=()=>fin(res,new Uint8Array(fr.result));
    fr.onerror=()=>fin(rej,Object.assign(new Error('read'),{code:'unreadable',err:(fr.error&&fr.error.name)||''}));
    fr.onabort=()=>fin(rej,Object.assign(new Error('read'),{code:'unreadable',err:'abort'}));
    try{fr.readAsArrayBuffer(file);}catch(e){fin(rej,Object.assign(new Error('read'),{code:'unreadable',err:e.name}));}
  });
}
/* Read every byte the picker handed us. Some Android pickers give back a content
   URI whose stream stops early; we compare against the size the picker reported and
   try two more read routes before calling it unreadable. */
async function readAll(file,onp){
  const want=(file&&file.size)||0;
  const routes={};
  let best=null;
  const take=(name,b)=>{ routes[name]=b?b.length:'err'; if(b&&(!best||b.length>best.length))best=b; };
  try{ take('reader',await readViaReader(file,onp)); }catch(e){ routes.reader='err'; }
  try{ take('arrayBuffer',new Uint8Array(await file.arrayBuffer())); }catch(e){ routes.arrayBuffer='err'; }
  if(!best||(want&&best.length<want)){
    try{ take('slice',new Uint8Array(await file.slice(0,file.size).arrayBuffer())); }catch(e){ routes.slice='err'; }
  }
  if(!best||(want&&best.length<want)){
    try{ take('blob',new Uint8Array(await new Blob([file]).arrayBuffer())); }catch(e){ routes.blob='err'; }
  }
  if(!best||(want&&best.length<want)){
    try{
      const u=URL.createObjectURL(file);
      try{ take('url',new Uint8Array(await (await fetch(u)).arrayBuffer())); }finally{ try{URL.revokeObjectURL(u);}catch(e){} }
    }catch(e){ routes.url='err'; }
  }
  if(!best||!best.length){
    throw Object.assign(new Error('read'),{code:'unreadable',got:best?best.length:0,want:want,routes:routes});
  }
  return {bytes:best,want:want,routes:routes};
}
/* Try every route the browser offers, cheapest on memory first. */
async function decodeBytes(bytes,target,kind){
  const mime=IMG_MIME[kind]||'';
  const blob=new Blob([bytes],{type:mime||'application/octet-stream'});
  const tries=[];
  if(window.createImageBitmap){
    try{
      const bmp=await timeoutP(createImageBitmap(blob,{resizeWidth:target,resizeQuality:'high'}),IMG_DECODE_MS,'timeout');
      if(bmp&&bmp.width&&bmp.height) return {src:bmp,w:bmp.width,h:bmp.height,kind:kind,done:function(){try{bmp.close();}catch(e){}}};
    }catch(e){ tries.push('bmpR:'+((e&&(e.name||e.code))||'x')); }
    try{
      const bmp=await timeoutP(createImageBitmap(blob),IMG_DECODE_MS,'timeout');
      if(bmp&&bmp.width&&bmp.height) return {src:bmp,w:bmp.width,h:bmp.height,kind:kind,done:function(){try{bmp.close();}catch(e){}}};
    }catch(e){ tries.push('bmp:'+((e&&(e.name||e.code))||'x')); }
  }
  let u='';
  try{
    u=URL.createObjectURL(blob);
    const im=await timeoutP(imgFromUrl(u),IMG_DECODE_MS,'decode');
    if(im&&im.naturalWidth) return {src:im,w:im.naturalWidth,h:im.naturalHeight,kind:kind,done:function(){try{URL.revokeObjectURL(u);}catch(e){}}};
    tries.push('img:empty');
  }catch(e){ tries.push('img:'+((e&&e.code)||'x')); }
  try{
    if(u){try{URL.revokeObjectURL(u);}catch(e){}u='';}
    const durl=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=()=>rej(new Error('read'));fr.readAsDataURL(blob);});
    const im2=await timeoutP(imgFromUrl(durl),IMG_DECODE_MS,'decode');
    if(im2&&im2.naturalWidth) return {src:im2,w:im2.naturalWidth,h:im2.naturalHeight,kind:kind,done:function(){}};
    tries.push('data:empty');
  }catch(e){ tries.push('data:'+((e&&e.code)||'x')); }
  if(u){try{URL.revokeObjectURL(u);}catch(e){}}
  throw Object.assign(new Error('decode'),{code:'decode',kind:kind,tries:tries.join(',')});
}
function canvasFor(w,h){
  const cv=document.createElement('canvas');
  cv.width=Math.max(1,w); cv.height=Math.max(1,h);
  const ctx=cv.getContext('2d');
  if(!ctx) throw Object.assign(new Error('canvas'),{code:'canvas'});
  ctx.fillStyle='#fff'; ctx.fillRect(0,0,cv.width,cv.height);
  return cv;
}
function encData(cv,q){
  try{ const w=cv.toDataURL('image/webp',q); if(/^data:image\/webp;/.test(w)) return w; }catch(e){}
  return cv.toDataURL('image/jpeg',q);
}
function encodeCanvas(cv,spec){
  const sc=Math.min(1,spec.max/Math.max(cv.width,cv.height));
  let out=cv;
  if(sc<1){
    const n=canvasFor(Math.round(cv.width*sc),Math.round(cv.height*sc));
    n.getContext('2d').drawImage(cv,0,0,n.width,n.height); out=n;
  }
  let q=spec.q, data=encData(out,q), guard=0;
  while(data.length*0.75>spec.target&&guard<7){
    if(q>0.45){q-=0.12;}
    else{
      const n=canvasFor(Math.round(out.width*0.82),Math.round(out.height*0.82));
      n.getContext('2d').drawImage(out,0,0,n.width,n.height); out=n; q=0.6;
    }
    data=encData(out,q); guard++;
  }
  return data;
}
async function compressFile(file,spec,onp){
  const rep=p=>{try{onp&&onp(p);}catch(e){}};
  const rd=await readAll(file,f=>rep(0.04+0.36*f));
  const bytes=rd.bytes, kind=sniffImage(bytes);
  if(kind==='empty') throw Object.assign(new Error('empty'),{code:'empty',kind:'empty',got:0,want:rd.want});
  if(rd.want&&bytes.length<rd.want) throw Object.assign(new Error('truncated'),{code:'truncated',kind:kind,got:bytes.length,want:rd.want});
  if(kind==='pdf'||kind==='psd'||kind==='ftyp') throw Object.assign(new Error('notimage'),{code:'notimage',kind:kind,got:bytes.length,want:rd.want});
  rep(0.45);
  let img=null;
  try{ img=await decodeBytes(bytes,spec.max,kind); }
  catch(e){ throw Object.assign(e,{got:bytes.length,want:rd.want,kind:kind}); }
  rep(0.62);
  await new Promise(r=>setTimeout(r,40));   /* let the bar paint before the heavy canvas work */
  try{
    const scale=Math.min(1,spec.max/Math.max(img.w,img.h));
    let w=Math.max(1,Math.round(img.w*scale)), h=Math.max(1,Math.round(img.h*scale));
    for(let attempt=0;attempt<3;attempt++){
      try{
        const cv=canvasFor(w,h);
        cv.getContext('2d').drawImage(img.src,0,0,w,h);
        return encodeCanvas(cv,spec);
      }catch(e){ w=Math.max(1,Math.round(w*0.6)); h=Math.max(1,Math.round(h*0.6)); }
    }
    throw Object.assign(new Error('canvas'),{code:'canvas',kind:kind,got:bytes.length,want:rd.want});
  } finally { try{img.done();}catch(e){} }
}
const IMG_BUDGET=700000;   /* chars of image data allowed in one product doc (1 MiB doc limit, base64) */
function cleanObj(o){const r={};for(const k in o){if(o[k]!==undefined)r[k]=o[k];}return r;}
async function shrinkDataUrl(u,target){
  if(!u) return null;
  const im=await imgFromUrl(u);
  const max=1500, sc=Math.min(1,max/Math.max(im.naturalWidth||1,im.naturalHeight||1));
  const cv=canvasFor(Math.max(1,Math.round(im.naturalWidth*sc)),Math.max(1,Math.round(im.naturalHeight*sc)));
  cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
  return encodeCanvas(cv,{max:max,q:0.7,target:target});
}
async function saveImage(which,data,idOverride){
  const id=(idOverride||(S.draft&&S.draft.id)||'');
  if(!id) throw Object.assign(new Error('no product'),{code:'no-product'});
  const live=!!(S.draft&&S.draft.id===id);
  const cur=(live&&S.draft[which])||{};
  const otherKey=which==='big'?'small':'big';
  const other=(live&&S.draft[otherKey])||null;
  let mine=cleanObj({u:data,w:cur.w||(which==='big'?100:20),pos:cur.pos});
  const theirsBase=(other&&other.u)?cleanObj({u:other.u,w:other.w,pos:other.pos}):null;
  let theirs=theirsBase;
  const total=()=>mine.u.length+((theirs&&theirs.u)?theirs.u.length:0);
  const ladder=otherKey==='big'?[220*1024,150*1024,100*1024]:[90*1024,60*1024];
  for(const t of ladder){
    if(total()<=IMG_BUDGET) break;
    if(!theirs||!theirs.u) break;
    try{ const sh=await shrinkDataUrl(theirs.u,t); if(sh&&sh.length<theirs.u.length) theirs=cleanObj({u:sh,w:theirs.w,pos:theirs.pos}); }catch(e){ break; }
  }
  for(const t of [220*1024,150*1024,100*1024]){
    if(total()<=IMG_BUDGET) break;
    try{ const sh=await shrinkDataUrl(mine.u,t); if(sh&&sh.length<mine.u.length) mine=cleanObj({u:sh,w:mine.w,pos:mine.pos}); }catch(e){ break; }
  }
  if(total()>1048576-50000) throw Object.assign(new Error('too big'),{code:'doc-too-big'});
  const payload={}; payload[which]=mine; payload.updatedAt=serverTimestamp();
  if(theirs&&theirsBase&&theirs.u!==theirsBase.u) payload[otherKey]=theirs;
  ensureVersion().catch(function(){});   /* snapshot is built now, written in the background */
  const w=setDoc(doc(S.db,'products',id),payload,{merge:true});
  const race=await Promise.race([w.then(function(){return 'ok';}).catch(function(e){return e||new Error('write');}),
    new Promise(function(r){setTimeout(function(){r('slow');},2200);})]);
  if(race&&race!=='ok'&&race!=='slow') throw race;
  if(S.draft&&S.draft.id===id){
    S.draft[which]=mine;
    if(payload[otherKey]&&theirs) S.draft[otherKey]=theirs;
  }
  /* acked=false means the write is still in flight: the caller must not claim it saved */
  return {img:mine, acked:(race==='ok'), done:w};
}
function imgFailMsg(file,e){
  e=e||{};
  const kind=e.kind||'unknown';
  const got=e.got||0, want=e.want||((file&&file.size)||0);
  const sz=n=>{n=n||0;return n<1024?(n+' بايت'):(Math.max(1,Math.round(n/1024))+' كيلو');};
  if(kind==='empty'||(!got&&!want)) return 'الملف فاضي (صفر بايت). اختار صورة تانية.';
  if(e.code==='truncated') return 'الصورة ما وصلتش كاملة: وصلني '+sz(got)+' من '+sz(want)+'. جرّب تختارها من تطبيق «الملفات» بدل المعرض، أو نزّلها تاني وجرّب.';
  if(e.code==='unreadable'){const rt=e.routes||{};const r=['reader','arrayBuffer','slice','blob','url'].map(k=>rt[k]===undefined?'-':rt[k]).join('، ');return 'المتصفح مش قادر يقرا الملف ده من المكان اللي جاي منه ('+sz(want)+'). جرّب تختاره من تطبيق «الملفات» بدل المعرض. [وصل: '+r+']';}
  if(e.code==='timeout') return 'الصورة كبيرة ('+(Math.round(want/104857.6)/10)+' ميجا) والموبايل أخد وقت طويل في قراءتها. جرّب صورة أصغر.';
  if(e.code==='canvas') return 'الصورة كبيرة أوي على ذاكرة الموبايل. جرّب صورة أصغر.';
  if(kind==='heic') return 'الصورة بصيغة HEIC ('+sz(got)+') ومتصفحك مش قادر يقراها. من تطبيق الصور: اعمل مشاركة كـ JPG، أو صوّر بإعداد JPG.';
  if(kind==='avif') return 'الصورة بصيغة AVIF ('+sz(got)+') ومتصفحك مش قادر يقراها. حوّلها لـ JPG وجرّب تاني.';
  if(kind==='pdf'||kind==='psd'||kind==='ftyp') return 'الملف ده مش صورة. اختار صورة JPG أو PNG.';
  if(kind==='unknown') return 'مش عارف صيغة الملف ده: وصلني '+sz(got)+' من '+sz(want)+'. جرّب صورة JPG أو PNG.';
  return 'مش قادر أفتح الصورة دي: وصلني '+sz(got)+' من '+sz(want)+' بصيغة '+kind.toUpperCase()+'. جرّب تحوّلها لـ JPG.';
}
async function handleImage(which,file){
  if(!S.draft||!file) return;
  if(file.size>IMG_MAX_BYTES){ toast('الصورة كبيرة أوي ('+Math.round(file.size/1048576)+' ميجا). أقصى حجم ٤٠ ميجا، جرّب صورة أصغر.',6000); return; }
  const id0=S.draft.id;
  const spec=which==='big'?{max:1200,q:0.72,target:220*1024}:{max:800,q:0.7,target:80*1024};
  S.imgFail=null;
  setUp(which,{phase:'read',pct:2,label:'بقرا الصورة…'});
  let data=null;
  histPush(true);
  try{ data=await compressFile(file,spec,p=>setUp(which,{phase:p<0.4?'read':'encode',pct:Math.round(p*70),label:p<0.4?'بقرا الصورة…':'بضغط الصورة…'})); }
  catch(e){ setUp(which,{phase:'failed',pct:0,label:'مش اتحفظت'}); toast(imgFailMsg(file,e),9000); return; }
  /* show it in its place right away, then write it to the product */
  if(S.draft&&S.draft.id===id0){
    const cur=S.draft[which]||{};
    S.draft[which]=cleanObj({u:data,w:cur.w||(which==='big'?100:20),pos:cur.pos});
    render();
  }
  setUp(which,{phase:'save',pct:88,label:'بحفظ على السيرفر…'});
  const pendT=setTimeout(function(){
    const st=upS(which);
    if(st&&st.phase==='save') setUp(which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'});
  },2500);
  try{
    const res=await saveImage(which,data,id0);
    const saved=res.img;
    if(S.draft&&S.draft.id===id0) S.draft[which]=saved;
    if(res.acked){
      clearTimeout(pendT);
      S.imgFail=null;
      setUp(which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
      toast('اتحفظت ('+Math.round(saved.u.length*0.75/1024)+' كيلو)');
      if(S.draft&&S.draft.id===id0) render();
    }else{
      /* server has not acknowledged yet: hold at pending, then follow the real write */
      clearTimeout(pendT);
      setUp(which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'});
      res.done.then(function(){
        S.imgFail=null;
        setUp(which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
        toast('اتحفظت ('+Math.round(saved.u.length*0.75/1024)+' كيلو)');
        if(S.draft&&S.draft.id===id0) render();
      }).catch(function(e){
        setUp(which,{phase:'failed',pct:0,label:'مش اتحفظت'});
        const m=saveFailMsg(e,data);
        S.imgFail={which:which,data:data,id:id0,msg:m};
        if(S.draft&&S.draft.id===id0) render();
        toast(m,11000);
      });
    }
  }catch(e){
    clearTimeout(pendT);
    setUp(which,{phase:'failed',pct:0,label:'مش اتحفظت'});
    const msg=saveFailMsg(e,data);
    S.imgFail={which:which,data:data,id:id0,msg:msg};
    if(S.draft&&S.draft.id===id0) render();
    toast(msg,11000);
  }
}
async function retryImageSave(){
  const f=S.imgFail;
  if(!f||!f.data) return;
  setUp(f.which,{phase:'save',pct:88,label:'بحفظ على السيرفر…'});
  const pendT=setTimeout(function(){ const st=upS(f.which); if(st&&st.phase==='save') setUp(f.which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'}); },2500);
  try{
    const res=await saveImage(f.which,f.data,f.id);
    const saved=res.img;
    if(S.draft&&S.draft.id===f.id) S.draft[f.which]=saved;
    if(res.acked){
      clearTimeout(pendT);
      S.imgFail=null;
      setUp(f.which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
      toast('اتحفظت ('+Math.round(saved.u.length*0.75/1024)+' كيلو)');
      render();
    }else{
      clearTimeout(pendT);
      setUp(f.which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'});
      res.done.then(function(){
        S.imgFail=null;
        setUp(f.which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
        toast('اتحفظت ('+Math.round(saved.u.length*0.75/1024)+' كيلو)');
        render();
      }).catch(function(e){
        setUp(f.which,{phase:'failed',pct:0,label:'مش اتحفظت'});
        S.imgFail=Object.assign({},f,{msg:saveFailMsg(e,f.data)});
        render();
        toast(S.imgFail.msg,11000);
      });
    }
  }catch(e){
    clearTimeout(pendT);
    setUp(f.which,{phase:'failed',pct:0,label:'مش اتحفظت'});
    S.imgFail=Object.assign({},f,{msg:saveFailMsg(e,f.data)});
    render();
    toast(S.imgFail.msg,11000);
  }
}
/* ---------- crop an uploaded image ---------- */
const CROP={which:null,mode:null,corner:null,rect:null,px:0,py:0,start:null};
function cropSpec(which){return which==='big'?{max:1200,q:0.72,target:220*1024}:{max:800,q:0.7,target:80*1024};}
function cropEl(){
  let c=document.getElementById('cropper');
  if(!c){
    c=document.createElement('div'); c.id='cropper'; c.className='cropper'; c.hidden=true;
    c.innerHTML='<div class="chead"><button class="x" data-a="cropcancel" aria-label="رجوع">✕</button><div class="t">قص الصورة</div><div style="width:38px"></div></div>'+
      '<div class="cstage"><img class="cimg" alt=""><div class="cbox"><i class="ch tl"></i><i class="ch tr"></i><i class="ch bl"></i><i class="ch br"></i></div></div>'+
      '<div class="chint">اسحب الزوايا الأربعة عشان تحدد الجزء اللي عايزه، واسحب نص المربع عشان تحرّكه.</div>'+
      '<div class="cropnote">لو خرجت من غير ما تدوس «قص واحفظ»، الصورة بتفضل زي ما هي.</div>'+
      '<div class="cropbar"><button class="btn" data-a="cropsave">قص واحفظ</button><button class="btn ghost" data-a="cropcancel">رجوع</button></div>';
    document.body.appendChild(c);
    c.addEventListener('pointerdown',cropDown);
    c.addEventListener('pointermove',cropMove);
    c.addEventListener('pointerup',cropUp);
    c.addEventListener('pointercancel',cropUp);
  }
  return c;
}
function cropImgRect(){
  const c=document.getElementById('cropper'); if(!c) return {x:0,y:0,w:1,h:1};
  const st=c.querySelector('.cstage'), img=c.querySelector('.cimg');
  const cs=getComputedStyle(st);
  const pl=parseFloat(cs.paddingLeft)||0, pr=parseFloat(cs.paddingRight)||0;
  const pt=parseFloat(cs.paddingTop)||0, pb=parseFloat(cs.paddingBottom)||0;
  const W=Math.max(1,(st.clientWidth||1)-pl-pr), H=Math.max(1,(st.clientHeight||1)-pt-pb);
  const nw=img.naturalWidth||1, nh=img.naturalHeight||1;
  const sc=Math.min(W/nw,H/nh), w=nw*sc, h=nh*sc;
  const x=pl+(W-w)/2, y=pt+(H-h)/2;
  img.style.left=x+'px'; img.style.top=y+'px'; img.style.width=w+'px'; img.style.height=h+'px';
  return {x:x,y:y,w:w,h:h};
}
function cropPaint(){
  const c=document.getElementById('cropper'); if(!c||c.hidden||!CROP.rect) return;
  const box=c.querySelector('.cbox'), R=CROP.rect;
  box.style.left=R.x+'px'; box.style.top=R.y+'px'; box.style.width=R.w+'px'; box.style.height=R.h+'px';
}
function cropFull(){
  const ir=cropImgRect();
  CROP.rect={x:ir.x,y:ir.y,w:ir.w,h:ir.h};
  cropPaint();
}
function cropOpen(which){
  if(!canEdit()) return toast('مش مسموح لك بالتعديل');
  const im=(S.draft||{})[which];
  if(!im||!im.u) return;
  const c=cropEl();
  CROP.which=which; CROP.mode=null;
  const img=c.querySelector('.cimg');
  img.onload=function(){ if(CROP.which===which){ cropFull(); } };
  img.src=im.u;
  c.hidden=false; document.body.style.overflow='hidden';
  if(img.complete&&img.naturalWidth) setTimeout(cropFull,60);
}
function cropClose(){
  const c=document.getElementById('cropper');
  if(c){ c.hidden=true; const i=c.querySelector('.cimg'); if(i){ i.onload=null; i.removeAttribute('src'); } }
  CROP.mode=null; CROP.rect=null; CROP.which=null;
  document.body.style.overflow='';
}
function cropDown(e){
  const c=document.getElementById('cropper');
  if(!c||c.hidden) return;
  const st=c.querySelector('.cstage'), img=c.querySelector('.cimg');
  if(!img.naturalWidth) return;
  const r=st.getBoundingClientRect();
  const px=e.clientX-r.left, py=e.clientY-r.top;
  const ir=cropImgRect();
  if(px<ir.x-2||py<ir.y-2||px>ir.x+ir.w+2||py>ir.y+ir.h+2) return;
  const box=c.querySelector('.cbox'), t=e.target;
  let mode='move', corner=null;
  if(t&&t.classList&&t.classList.contains('ch')){
    mode='resize';
    corner=(t.className.match(/\b(tl|tr|bl|br)\b/)||[])[1]||null;
  } else if(!(box&&box.contains(t))){ mode='new'; }
  CROP.mode=mode; CROP.corner=corner; CROP.px=px; CROP.py=py;
  CROP.start={x:CROP.rect.x,y:CROP.rect.y,w:CROP.rect.w,h:CROP.rect.h};
  if(mode==='new'){ CROP.rect={x:px,y:py,w:0,h:0}; cropPaint(); }
  try{ st.setPointerCapture(e.pointerId); }catch(err){}
  e.preventDefault();
}
function cropMove(e){
  if(!CROP.mode) return;
  const c=document.getElementById('cropper');
  if(!c||c.hidden) return;
  const st=c.querySelector('.cstage');
  const r=st.getBoundingClientRect();
  const px=e.clientX-r.left, py=e.clientY-r.top;
  const ir=cropImgRect();
  const cl=function(v,a,b){return Math.max(a,Math.min(b,v));};
  const MIN=Math.min(64,Math.max(24,ir.w*0.25));
  let R;
  if(CROP.mode==='move'){
    const dx=px-CROP.px, dy=py-CROP.py, s=CROP.start;
    R={x:cl(s.x+dx,ir.x,ir.x+ir.w-s.w), y:cl(s.y+dy,ir.y,ir.y+ir.h-s.h), w:s.w, h:s.h};
  } else if(CROP.mode==='new'){
    const x0=cl(CROP.px,ir.x,ir.x+ir.w), y0=cl(CROP.py,ir.y,ir.y+ir.h);
    const x1=cl(px,ir.x,ir.x+ir.w), y1=cl(py,ir.y,ir.y+ir.h);
    R={x:Math.min(x0,x1), y:Math.min(y0,y1), w:Math.abs(x1-x0), h:Math.abs(y1-y0)};
  } else {
    const s=CROP.start, k=CROP.corner;
    let x1=s.x, y1=s.y, x2=s.x+s.w, y2=s.y+s.h;
    if(k==='tl'||k==='bl') x1=cl(px,ir.x,x2-MIN);
    if(k==='tr'||k==='br') x2=cl(px,x1+MIN,ir.x+ir.w);
    if(k==='tl'||k==='tr') y1=cl(py,ir.y,y2-MIN);
    if(k==='bl'||k==='br') y2=cl(py,y1+MIN,ir.y+ir.h);
    R={x:x1,y:y1,w:x2-x1,h:y2-y1};
  }
  CROP.rect=R; cropPaint();
  e.preventDefault();
}
function cropUp(){
  if(!CROP.mode) return;
  CROP.mode=null;
  if(!CROP.rect||CROP.rect.w<12||CROP.rect.h<12) cropFull();
}
async function cropApply(){
  const c=document.getElementById('cropper');
  if(!c||c.hidden) return;
  const img=c.querySelector('.cimg'), ir=cropImgRect(), R=CROP.rect;
  if(!img.naturalWidth||!R||R.w<12||R.h<12) return toast('حدد الجزء اللي عايزه الأول');
  const which=CROP.which;
  const sx=img.naturalWidth/ir.w, sy=img.naturalHeight/ir.h;
  const cx=Math.max(0,(R.x-ir.x)*sx), cy=Math.max(0,(R.y-ir.y)*sy);
  const cw=Math.min(img.naturalWidth-cx,R.w*sx), ch=Math.min(img.naturalHeight-cy,R.h*sy);
  const cv=canvasFor(Math.round(cw),Math.round(ch));
  cv.getContext('2d').drawImage(img,cx,cy,cw,ch,0,0,cv.width,cv.height);
  const data=encodeCanvas(cv,cropSpec(which));
  cropClose();
  toast('بضغط الصورة…',4000);
  setUp(which,{phase:'save',pct:88,label:'بحفظ على السيرفر…'});
  const pendT=setTimeout(function(){ const st=upS(which); if(st&&st.phase==='save') setUp(which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'}); },2500);
  try{
    const res=await saveImage(which,data);
    const saved=res.img;
    if(S.draft){ S.draft[which]=saved; render(); }
    if(res.acked){
      clearTimeout(pendT);
      setUp(which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
      toast('اتحفظت ('+Math.round(data.length*0.75/1024)+' كيلو)');
    }else{
      clearTimeout(pendT);
      setUp(which,{phase:'pending',pct:92,label:'مستني تأكيد السيرفر…'});
      res.done.then(function(){
        setUp(which,{phase:'saved',pct:100,label:'اتحفظت على السيرفر'});
        toast('اتحفظت ('+Math.round(data.length*0.75/1024)+' كيلو)');
      }).catch(function(e){
        setUp(which,{phase:'failed',pct:0,label:'مش اتحفظت'});
        toast(saveFailMsg(e,data),11000);
      });
    }
  }
  catch(err){
    clearTimeout(pendT);
    setUp(which,{phase:'failed',pct:0,label:'مش اتحفظت'});
    toast(saveFailMsg(err,data),11000);
  }
}

/* ---------- drag the logo badge over the main image (edit mode) ---------- */
let LOGODRAG=null;
function logoDown(e){
  const el=e.target;
  if(!S.editing||!S.draft||!S.draft.small||!el||!el.classList||!el.classList.contains('editbadge')) return;
  const wrap=el.parentElement; if(!wrap) return;
  const wr=wrap.getBoundingClientRect(), br=el.getBoundingClientRect();
  LOGODRAG={el:el,wrap:wrap,w:wr.width,h:wr.height,bw:br.width,bh:br.height,px:null,py:null,sx:null,sy:null,
    ox:el.style.cssText, pid:e.pointerId};
  try{ el.setPointerCapture(e.pointerId); }catch(err){}
  el.style.cursor='grabbing'; el.classList.add('dragging');
  e.preventDefault(); e.stopPropagation();
}
const LOGO_SNAP=16;
function logoMove(e){
  if(!LOGODRAG) return;
  const g=LOGODRAG, wr=g.wrap.getBoundingClientRect();
  const x=Math.max(g.bw/2, Math.min(g.w-g.bw/2, e.clientX-wr.left));
  const y=Math.max(g.bh/2, Math.min(g.h-g.bh/2, e.clientY-wr.top));
  g.px=(x/g.w)*100; g.py=(y/g.h)*100;
  /* magnetic edges: within a thumb's reach of a border the badge sticks flat to it */
  g.sx=(x-g.bw/2<=LOGO_SNAP)?'left':((g.w-(x+g.bw/2))<=LOGO_SNAP?'right':null);
  g.sy=(y-g.bh/2<=LOGO_SNAP)?'top':((g.h-(y+g.bh/2))<=LOGO_SNAP?'bottom':null);
  const st=g.el.style;
  st.left=g.sx?'auto':g.px.toFixed(2)+'%';
  st.right=g.sx==='right'?'0':'auto';
  if(g.sx==='left') st.left='0';
  st.top=g.sy?'auto':g.py.toFixed(2)+'%';
  st.bottom=g.sy==='bottom'?'0':'auto';
  if(g.sy==='top') st.top='0';
  st.transform='translate('+(g.sx?'0':'-50%')+','+(g.sy?'0':'-50%')+')';
  e.preventDefault();
}
function logoUp(e){
  if(!LOGODRAG) return;
  const g=LOGODRAG; LOGODRAG=null;
  g.el.style.cursor='grab'; g.el.classList.remove('dragging');
  try{ g.el.releasePointerCapture(g.pid); }catch(err){}
  if(e&&e.type==='pointercancel'){
    g.el.style.cssText=g.ox||'';
    return;
  }
  if(g.px!==null&&S.draft&&S.draft.small){
    S.draft.small=Object.assign({},S.draft.small,{pos:{x:+g.px.toFixed(1),y:+g.py.toFixed(1),snap:{x:g.sx||null,y:g.sy||null}}});
    saveLogoPos();
    toast(g.sx||g.sy?'اللوجو اتلزق على الحافة':'اتحفظ مكان اللوجو');
  }
}
document.addEventListener('pointerdown',logoDown);
document.addEventListener('pointermove',logoMove);
document.addEventListener('pointerup',logoUp);
document.addEventListener('pointercancel',logoUp);

/* a broken image must never leave a spinner or a broken icon behind */
document.addEventListener('error',ev=>{
  const t=ev.target;
  if(!t||t.tagName!=='IMG') return;
  if(t.classList&&t.classList.contains('lgobadge')){ t.remove(); return; }
  const isBig=t.classList&&t.classList.contains('big');
  const isPv=t.classList&&t.classList.contains('pvbig');
  if(!isBig&&!isPv){
    if(t.closest&&t.closest('#viewer')){ closeViewer(); toast('الصورة مش ظاهرة'); }
    return;
  }
  const d=document.createElement('div');
  if(isBig){ d.className='ph big'; d.innerHTML='<span class="phic">'+ICO_PIC+'</span><span class="phtx">مفيش صورة</span>'; }
  else { d.className='none'; d.textContent='الصورة مش ظاهرة'; }
  if(t.parentNode) t.parentNode.replaceChild(d,t);
},true);

/* ---------- backup ---------- */
function readableCss(){
  return [
  '*{box-sizing:border-box}',
  'body{margin:0;padding:24px;background:#f6f5f2;color:#16181a;font-family:"Segoe UI",Tahoma,"Noto Naskh Arabic",Arial,sans-serif;line-height:1.6}',
  'header{max-width:900px;margin:0 auto 18px}',
  'header h1{margin:0;font-size:26px}',
  'header .sub{color:#6b7280;font-size:14px;margin-top:4px}',
  '.p{max-width:900px;margin:0 auto 18px;background:#fff;border:1px solid #e6e2d8;border-radius:16px;overflow:hidden;display:flex;gap:0;page-break-inside:avoid}',
  '.ph{flex:0 0 42%;background:#efeee9;display:flex;align-items:center;justify-content:center;min-height:220px}',
  '.ph img{width:100%;height:100%;object-fit:cover;display:block}',
  '.noimg{color:#9aa0a6;font-size:14px}',
  '.info{flex:1;padding:16px 18px}',
  '.info h2{margin:0 0 2px;font-size:19px}',
  '.en{color:#6b7280;font-size:13px;margin-bottom:8px}',
  '.meta{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}',
  '.price{font-weight:700;font-size:17px;margin-inline-start:auto}',
  '.tag{background:#f1f0ec;border:1px solid #e2ddd3;border-radius:999px;padding:2px 9px;font-size:12px}',
  '.row{display:flex;gap:8px;padding:5px 0;border-top:1px dashed #ece8df;font-size:13.5px}',
  '.row .k{color:#6b7280;flex:0 0 32%}',
  '.row .v{flex:1}',
  '.cv{display:inline-flex;align-items:center;gap:5px;background:#f6f5f2;border:1px solid #e6e2d8;border-radius:999px;padding:1px 8px;font-size:12px;margin:0 3px 3px 0}',
  '.cv i{width:10px;height:10px;border-radius:50%;display:inline-block;border:1px solid rgba(0,0,0,.15)}',
  'footer{max-width:900px;margin:26px auto 0;color:#9aa0a6;font-size:12px;text-align:center}',
  '@media print{body{background:#fff;padding:0}.p{border-color:#ddd;border-radius:0;margin-bottom:10px}header,footer{display:none}}',
  '@media (max-width:640px){.p{flex-direction:column}.ph{flex:none;min-height:180px}}'
  ].join('\n');
}
function readableHtml(){
  const ps=(S.products||[]).slice().sort((a,b)=>(a.order||0)-(b.order||0));
  let ds='';
  try{ ds=new Date().toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'}); }catch(e){ ds=new Date().toISOString().slice(0,10); }
  const chips=(p,fid)=>splitList(val(p,fid)).map(x=>{
    if(fid==='colours'){
      const hx=colourHex(x);
      return '<span class="cv">'+(hx?'<i style="background:'+hx+'"></i>':'')+esc(colourName(x))+'</span>';
    }
    return '<span class="tag">'+esc(x)+'</span>';
  }).join('');
  let body='';
  ps.forEach(p=>{
    const img=(p.big&&p.big.u)?'<img src="'+p.big.u+'" alt="">':'<div class="noimg">مفيش صورة</div>';
    let rows='';
    (S.schema||[]).forEach(f=>{
      if(['nameAr','nameEn','brand','price'].indexOf(f.id)>=0) return;
      const v=val(p,f.id); if(!v) return;
      const inner=(f.id==='colours'||f.id==='sizes')?chips(p,f.id):esc(v).replace(/\n/g,'<br>');
      rows+='<div class="row"><span class="k">'+esc(f.label)+'</span><span class="v">'+inner+'</span></div>';
    });
    body+='<article class="p"><div class="ph">'+img+'</div><div class="info">'+
      '<h2>'+esc(val(p,'nameAr')||val(p,'nameEn')||'صنف')+'</h2>'+
      (val(p,'nameEn')?'<div class="en">'+esc(val(p,'nameEn'))+'</div>':'')+
      '<div class="meta">'+
        (val(p,'brand')?'<span class="tag">'+esc(val(p,'brand'))+'</span>':'')+
        (val(p,'gender')?'<span class="tag">'+esc(val(p,'gender'))+'</span>':'')+
        (val(p,'price')?'<span class="price">'+esc(val(p,'price'))+' <small>جنيه</small></span>':'')+
      '</div>'+rows+'</div></article>';
  });
  return '<!doctype html><html lang="ar-EG" dir="rtl"><head><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>كتالوج السكرابس — '+esc(ds)+'</title><style>'+readableCss()+'</style></head><body>'+
    '<header><h1>كتالوج السكرابس</h1><div class="sub">'+ps.length+' صنف · '+esc(ds)+'</div></header>'+
    body+
    '<footer>ملف مقروء من كتالوج السكرابس — بيتفتح على أي موبايل من غير نت.</footer>'+
    '</body></html>';
}
function exportReadable(){
  try{
    const html=readableHtml();
    const blob=new Blob([html],{type:'text/html;charset=utf-8'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='scrubs-catalogue-readable-'+new Date().toISOString().slice(0,10)+'.html';
    document.body.appendChild(a); a.click();
    setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
    toast('اتنزّلت النسخة المقروءة في التنزيلات',3500);
  }catch(e){ toast('مش قادر أطلع النسخة: '+(e.code||e.message),5000); }
}
function exportJson(){
  const data={app:'scrubs-catalogue',version:1,exportedAt:new Date().toISOString(),
    schema:{fields:S.schema},
    products:S.products.map(p=>({v:p.v||{},big:p.big||null,small:p.small||null,order:p.order||0}))};
  const blob=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='scrubs-catalogue-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
  toast('اتنزّل الملف في التنزيلات');
}

function normName(str){
  let t=String(str||'');
  t=t.replace(/\u0640/g,'');
  t=t.replace(/[\u064B-\u0652\u0670]/g,'');
  t=t.replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x0660));
  t=t.replace(/[\u06F0-\u06F9]/g,d=>String(d.charCodeAt(0)-0x06F0));
  t=t.toLowerCase();
  t=t.replace(/[\u0623\u0625\u0622]/g,'\u0627').replace(/\u0649/g,'\u064A').replace(/\u0629/g,'\u0647').replace(/\u0624/g,'\u0648').replace(/\u0626/g,'\u064A');
  t=t.split(/[\u2013\u2014\-|]/)[0];
  t=t.replace(/[^\p{L}\p{N}\s]/gu,' ');
  t=t.replace(/\s+/g,' ').trim();
  return t;
}
function matchKeys(p){
  const keys=[];
  const v=(p&&p.v)||{};
  const code=String(v.code||'').trim().toLowerCase();
  if(code) keys.push('c:'+code);
  const nm=normName(v.nameAr||v.nameEn);
  if(nm){
    keys.push('n:'+nm);
    const br=normName(v.brand);
    if(br&&nm.indexOf(br)===0){ const rest=nm.slice(br.length).trim(); if(rest) keys.push('n:'+rest); }
  }
  return keys;
}
function planImport(prods){
  const byKey={};
  (S.products||[]).forEach(p=>matchKeys(p).forEach(k=>{ if(!byKey[k]) byKey[k]=p; }));
  return prods.map(raw=>{
    const p=(raw&&raw.v)?raw:{v:raw};
    let hit=null,how='';
    const keys=matchKeys(p);
    for(let i=0;i<keys.length;i++){ if(byKey[keys[i]]){ hit=byKey[keys[i]]; how=(keys[i].charAt(0)==='c'?'code':'name'); break; } }
    return {src:p,hit,how};
  });
}
async function doImportUpdate(plan,schema){
  const batch=writeBatch(S.db);
  let order=Math.max(0,...(S.products||[]).map(p=>p.order||0));
  let upd=0,add=0,skipped=0;
  plan.forEach(it=>{
    const v=it.src.v||{};
    if(it.hit){
      const patch={v:{},updatedAt:serverTimestamp(),by:S.user.email};
      let touched=false;
      Object.keys(v).forEach(k=>{
        if(it.how==='name'&&(k==='nameAr'||k==='nameEn')) return;
        patch.v[k]=v[k]; touched=true;
      });
      if(it.src.big!==undefined){ patch.big=it.src.big; touched=true; }
      if(it.src.small!==undefined){ patch.small=it.src.small; touched=true; }
      if(!touched){ skipped++; return; }
      batch.set(doc(S.db,'products',it.hit.id),patch,{merge:true});
      upd++;
    }else{
      const ref=doc(collection(S.db,'products'));
      order++;
      batch.set(ref,{v:v,big:it.src.big||null,small:it.src.small||null,order,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),by:S.user.email});
      add++;
    }
  });
  try{
    await batch.commit();
    if(schema&&(!S.schema||!S.schema.length)) await setDoc(doc(S.db,'meta','schema'),{fields:schema,updatedAt:serverTimestamp()});
    toast('اتحدّث '+upd+' · اتضاف '+add+(skipped?' · اتخطى '+skipped:''),5000);
    location.hash='#/';
  }catch(e){ toast('الاستيراد فشل: '+(e.code||e.message),5000); }
}
async function doImportAppend(prods,schema){
  try{
    const batch=writeBatch(S.db);
    let order=Math.max(0,...(S.products||[]).map(p=>p.order||0));
    prods.forEach(raw=>{
      const p=(raw&&raw.v)?raw:{v:raw};
      const ref=doc(collection(S.db,'products'));
      order++;
      batch.set(ref,{v:p.v||{},big:p.big||null,small:p.small||null,order,createdAt:serverTimestamp(),updatedAt:serverTimestamp(),by:S.user.email});
    });
    if(schema&&(!S.schema||!S.schema.length)) batch.set(doc(S.db,'meta','schema'),{fields:schema,updatedAt:serverTimestamp()});
    await batch.commit();
    toast('تم استيراد '+prods.length+' صنف',3500);
    location.hash='#/';
  }catch(e){ toast('الاستيراد فشل: '+(e.code||e.message),4000); }
}
async function importJson(file){
  let data=null;
  try{ data=JSON.parse(await file.text()); }catch(e){ return toast('الملف مش مقروء (لازم يكون JSON)'); }
  const prods=Array.isArray(data&&data.products)?data.products:(Array.isArray(data)?data:null);
  if(!prods||!prods.length) return toast('مفيش أصناف في الملف');
  const schema=(data&&data.schema&&Array.isArray(data.schema.fields))?data.schema.fields:null;
  const plan=planImport(prods);
  const matched=plan.filter(x=>x.hit).length, fresh=plan.length-matched;
  const body='<div style="display:flex;gap:10px;justify-content:space-between;text-align:center;margin:4px 0 10px">'+
    '<div style="flex:1"><div style="font-weight:700;font-size:19px">'+plan.length+'</div><div class="mini">في الملف</div></div>'+
    '<div style="flex:1"><div style="font-weight:700;font-size:19px">'+matched+'</div><div class="mini">موجود قبل كده</div></div>'+
    '<div style="flex:1"><div style="font-weight:700;font-size:19px">'+fresh+'</div><div class="mini">جديد</div></div>'+
  '</div>'+
  '<div class="mini">التحديث بيغيّر الخانات اللي في الملف، وبيرجّع صور الأصناف كمان لو الملف فيه صور (نسخة الـJSON فيها الصور). ترتيب الأصناف بيفضل زي ما هو. المطابقة بالكود لو موجود، وإلا بالاسم بعد توحيده.</div>';
  showChoice('استيراد '+plan.length+' صنف',body,[
    {label:'حدّث الموجود ('+matched+') وأضف الجديد ('+fresh+')',cb:()=>doImportUpdate(plan,schema)},
    {label:'ضيف الكل كأصناف جديدة ('+plan.length+')',ghost:true,cb:()=>doImportAppend(prods,schema)},
    {label:'إلغاء',ghost:true}
  ]);
}

/* ---------- public chat ---------- */
/* ---------- share a product as an image ---------- */
function loadImgCors(src){
  return new Promise(function(res,rej){
    const im=new Image();
    im.crossOrigin='anonymous';
    im.onload=function(){res(im);};
    im.onerror=function(){rej(new Error('image'));};
    im.src=src;
  });
}
function wrapLines(ctx,text,maxW,maxLines){
  const words=String(text||'').split(/\s+/), lines=[];
  let cur='';
  for(let i=0;i<words.length;i++){
    const t=cur?cur+' '+words[i]:words[i];
    if(ctx.measureText(t).width<=maxW||!cur) cur=t;
    else{ lines.push(cur); cur=words[i]; if(lines.length===maxLines-1) break; }
  }
  if(cur&&lines.length<maxLines) lines.push(cur);
  return lines;
}
async function productPoster(p){
  const W=1080,H=1350;
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const ctx=cv.getContext('2d');
  ctx.fillStyle='#ffffff'; ctx.fillRect(0,0,W,H);
  ctx.direction='rtl';
  const src=imgSrc((p.big&&p.big.u)||(p.small&&p.small.u)||'');
  if(src){
    try{
      const im=await loadImgCors(src);
      const boxW=W-120, boxH=760, boxX=60, boxY=60;
      const sc=Math.min(boxW/im.width, boxH/im.height);
      const dw=im.width*sc, dh=im.height*sc;
      ctx.save();
      const r=28, x=boxX+(boxW-dw)/2, y=boxY+(boxH-dh)/2;
      ctx.beginPath();
      ctx.moveTo(x+r,y); ctx.lineTo(x+dw-r,y); ctx.quadraticCurveTo(x+dw,y,x+dw,y+r);
      ctx.lineTo(x+dw,y+dh-r); ctx.quadraticCurveTo(x+dw,y+dh,x+dw-r,y+dh);
      ctx.lineTo(x+r,y+dh); ctx.quadraticCurveTo(x,y+dh,x,y+dh-r);
      ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y);
      ctx.closePath(); ctx.clip();
      ctx.drawImage(im,x,y,dw,dh);
      ctx.restore();
    }catch(e){}
  }
  const name=val(p,'nameAr')||val(p,'nameEn')||'صنف';
  ctx.fillStyle='#111111';
  ctx.font='700 46px system-ui, -apple-system, "Segoe UI", Arial';
  ctx.textAlign='right';
  const lines=wrapLines(ctx,name,W-120,2);
  let ty=890;
  lines.forEach(function(l){ ctx.fillText(l,W-60,ty); ty+=60; });
  const pr=priceNum(p);
  const meta=[val(p,'brand'),val(p,'sizes')].filter(Boolean).join(' · ');
  if(meta){
    ctx.fillStyle='#6b6b6b';
    ctx.font='400 30px system-ui, -apple-system, "Segoe UI", Arial';
    const ml=wrapLines(ctx,meta,W-120,1);
    if(ml.length) ctx.fillText(ml[0],W-60,ty+10);
    ty+=52;
  }
  if(pr.raw){
    ctx.fillStyle='#111111';
    ctx.font='700 62px system-ui, -apple-system, "Segoe UI", Arial';
    ctx.fillText(pr.raw+' جنيه',W-60,ty+80);
  }
  ctx.fillStyle='#8a8a8a';
  ctx.font='400 26px system-ui, -apple-system, "Segoe UI", Arial';
  ctx.textAlign='center';
  ctx.fillText('Medical Store · كتالوج السكرابس',W/2,H-70);
  ctx.fillText(location.origin+location.pathname,W/2,H-34);
  return new Promise(function(res,rej){
    /* webp أخف بكتير من png وواتساب بيقبلها. لو المتصفح مش بيعرف يعمل webp
       بيرجّع png، فبنعمل jpeg بدالها بدل ما نبعت صورة تقيلة */
    cv.toBlob(function(b){
      if(b&&b.type==='image/webp'){ res(b); return; }
      cv.toBlob(function(j){ j?res(j):rej(new Error('canvas')); },'image/jpeg',0.9);
    },'image/webp',0.82);
  });
}
/* اللينك اللي بيتبعت لازم يفتح لأي حد: الصنف المنشور بلينكه، والمسودة بلينك الزباين */
function shareLinkFor(p){
  if(p&&p.id&&isPublished(p)) return location.origin+location.pathname+'#/p/'+p.id;
  return customerLink();
}
function shareText(p){
  const name=(val(p,'nameAr')||val(p,'nameEn')||'صنف').replace(/[،,\s]+$/,'');
  const pr=priceNum(p);
  const bits=[name];
  if(pr.raw) bits.push(pr.raw+' جنيه');
  const cols=String(val(p,'colours')||'').split('،').map(function(x){return x.trim();}).filter(Boolean);
  const szs=String(val(p,'sizes')||'').split('،').map(function(x){return x.trim();}).filter(Boolean);
  if(cols.length) bits.push('ألوان: '+cols.join('، '));
  if(szs.length) bits.push('مقاسات: '+szs.join('، '));
  return bits.join(' · ')+'\n'+shareLinkFor(p);
}
function shareFileName(blob,pid){
  const ext=(blob&&blob.type==='image/webp')?'webp':((blob&&blob.type==='image/jpeg')?'jpg':'png');
  return 'product-'+String(pid||'image')+'.'+ext;
}
async function nativeShare(){
  const sh=S.share; if(!sh) return;
  const p=S.products.find(function(x){return x.id===sh.pid;})||{};
  const text=shareText(p), url=shareLinkFor(p);
  try{
    if(sh.blob&&typeof File!=='undefined'&&navigator.canShare){
      try{
        const f=new File([sh.blob],shareFileName(sh.blob,sh.pid),{type:sh.blob.type||'image/jpeg'});
        if(navigator.canShare({files:[f]})){ await navigator.share({files:[f],text:text,url:url}); return; }
      }catch(e){}
    }
    if(navigator.share){ await navigator.share({text:text,url:url}); return; }
  }catch(e){ if(e&&(e.name==='AbortError'||e.name==='NotAllowedError')) return; }
  try{ await navigator.clipboard.writeText(text); toast('اتنسخ الكلام واللينك'); }
  catch(e){ toast('المتصفح ده مش بيدعم المشاركة، انسخ اللينك من تحت'); }
}
async function shareProduct(p){
  if(!p) return;
  toast('بجهّز الصورة…');
  let blob=null;
  try{ blob=await productPoster(p); }catch(e){}
  if(!blob){ window.open('https://wa.me/?text='+encodeURIComponent(shareText(p)),'_blank'); return; }
  S.share={pid:p.id,url:URL.createObjectURL(blob),blob:blob};
  render();
  clearTimeout(toastT); toastEl.classList.remove('on'); toastEl.textContent='';
}
function shareSheet(){
  const sh=S.share;
  if(!sh||!sh.url) return '';
  const p=S.products.find(function(x){return x.id===sh.pid;});
  const wa='https://wa.me/?text='+encodeURIComponent(shareText(p||{}));
  const canNative=(typeof navigator!=='undefined'&&!!navigator.share);
  const acts=(canNative?'<button class="btn wide" data-a="sharenative">شارك</button>':'')+
    '<button class="btn '+(canNative?'ghost ':'')+'wide" data-a="sharedl">حمّل الصورة</button>'+
    '<div class="shhint">'+(canNative?'«شارك» بتفتح قائمة الموبايل، والصورة بتروح مع الكلام واللينك.':'نزّل الصورة الأول، وبعد كده افتح واتساب وابعتها.')+'</div>'+
    '<a class="btn ghost wide" href="'+wa+'" target="_blank" rel="noopener">افتح واتساب</a>';
  return '<div class="shback" data-a="shareclose"></div>'+
    '<div class="shsheet">'+
      '<div class="shhead">صورة الصنف جاهزة</div>'+
      '<div class="shimg"><img src="'+sh.url+'" alt=""></div>'+
      '<div class="shact">'+
        acts+
        '<div style="height:8px"></div>'+
        '<button class="btn ghost wide" data-a="shareclose">إغلاق</button>'+
      '</div>'+
    '</div>';
}
function downloadShare(){
  const sh=S.share; if(!sh||!sh.url) return;
  try{
    const a=document.createElement('a');
    a.href=sh.url;
    a.download=shareFileName(sh.blob,sh.pid);
    document.body.appendChild(a); a.click(); a.remove();
    toast('اتحمّلت الصورة');
  }catch(e){ toast('مش قادر أنزّل الصورة'); }
}
function closeShare(){
  if(S.share&&S.share.url){ try{ URL.revokeObjectURL(S.share.url); }catch(e){} }
  S.share=null; render();
}

const CHAT_CLOUD='mkpryapv';
const CHAT_PRESET='scrubs_unsigned';
const CHAT_PAGE=20;
function chatEnter(){
  if(S.chat.unsub||!S.db||!S.user) return;
  S.chat.loading=!S.chat.live.length;
  const q=query(collection(S.db,'chat'),orderBy('at','desc'),limit(CHAT_PAGE));
  S.chat.unsub=onSnapshot(q,function(snap){
    S.chat.docs=snap.docs;
    S.chat.live=snap.docs.map(function(d){return Object.assign({id:d.id},d.data());});
    S.chat.loading=false; S.chat.err='';
    if(S.route.name==='chat') chatPaint(); else render();
  },function(err){
    S.chat.err=(err&&err.code)||'error'; S.chat.loading=false;
    if(S.route.name==='chat') render();
  });
}
function stopChatSub(){
  try{ if(S.chat.unsub) S.chat.unsub(); }catch(e){}
  S.chat.unsub=null; S.chat.live=[]; S.chat.older=[]; S.chat.docs=[];
}
function fmtDay(d){
  try{
    const now=new Date(), t=new Date(d);
    const k=x=>x.getFullYear()+'-'+x.getMonth()+'-'+x.getDate();
    if(k(t)===k(now)) return 'اليوم';
    const y=new Date(now.getTime()-86400000);
    if(k(t)===k(y)) return 'أمس';
    try{ return t.toLocaleDateString('ar-EG',{day:'numeric',month:'long',year:'numeric'}); }catch(e){ return k(t); }
  }catch(e){ return ''; }
}
function chatRows(){ return S.chat.older.concat(S.chat.live).slice().reverse(); }
function chatListHtml(){
  const rows=chatRows();
  const em=norm(S.user?S.user.email:'');
  let h='';
  if(S.chat.err) h+='<div class="mini" style="text-align:center;padding:14px">مش قادر أحمّل المحادثة ('+esc(S.chat.err)+')</div>';
  else if(S.chat.loading&&!rows.length) h+='<div class="mini" style="text-align:center;padding:14px">بحمّل…</div>';
  if(S.chat.live.length>=CHAT_PAGE||S.chat.older.length)
    h+='<button class="btn ghost sm" data-a="chatolder" style="margin:2px auto 10px;display:block">'+(S.chat.olderBusy?'بحمّل…':'شوف الأقدم')+'</button>';
  if(!rows.length&&!S.chat.loading&&!S.chat.err) h+='<div class="mini" style="text-align:center;padding:22px">مفيش رسايل لسه. ابدأ إنت.</div>';
  let lastDay='';
  rows.forEach(function(m){
    const mine=norm(m.email||'')===em;
    const when=m.at&&m.at.toDate?m.at.toDate():m.at;
    const day=when?fmtDay(when):'';
    if(day&&day!==lastDay){ h+='<div class="cday">'+esc(day)+'</div>'; lastDay=day; }
    const who=mine?'إنت':(m.name||emailToUser(norm(m.email||'')));
    h+='<div class="cmsg'+(mine?' mine':'')+'">'+
        (m.text?'<div class="ctext">'+esc(m.text)+'</div>':'')+
        (m.img?'<div class="cimg"><a href="'+imgSrc(m.img)+'" target="_blank" rel="noopener"><img src="'+imgSrc(m.img)+'" alt="" loading="lazy"></a></div>':'')+
        '<div class="cmeta"><span>'+esc(who)+'</span><span>·</span><span>'+esc(fmtWhen(when))+'</span></div>'+
      '</div>';
  });
  return h;
}
function chatPaint(){
  const el=document.getElementById('chatlist');
  if(!el||S.route.name!=='chat'){ if(S.route.name==='chat') render(); return; }
  const atBottom=(el.scrollHeight-el.scrollTop-el.clientHeight)<90;
  el.innerHTML=chatListHtml();
  if(atBottom) el.scrollTop=el.scrollHeight;
}
function viewChat(){
  chatEnter();
  let h='<div class="bar"><div class="top"><div><h1>المحادثة</h1><div class="sub">كلام وصور بين الأعضاء المعتمدين</div></div></div></div>';
  h+='<div class="wrap chatwrap" id="chatlist">'+chatListHtml()+'</div>';
  h+='<div class="ccomposer"><div class="ccwrap">'+
      '<label class="btn ghost sm cattach" title="صورة">'+(S.chat.imgBusy?'…':'📷')+'<input type="file" accept="image/*" data-chatimg="1" style="display:none"></label>'+
      '<textarea id="chattext" maxlength="1000" rows="1" placeholder="اكتب رسالة…">'+esc(S.chat.text)+'</textarea>'+
      '<button class="btn sm" data-a="chatsend"'+(S.chat.imgBusy?' disabled':'')+'>ابعت</button>'+
    '</div>'+
    (S.chat.img?'<div class="cprev"><img src="'+imgSrc(S.chat.img)+'" alt=""><button class="cprevx" data-a="chatimgclear" title="شيل">×</button></div>':'')+
    '<div class="ccount" id="chatcount">'+(S.chat.text.length?S.chat.text.length+'/1000':'')+'</div>'+
  '</div>';
  return h;
}
async function chatSend(){
  const ta=document.getElementById('chattext');
  const txt=String(ta?ta.value:(S.chat.text||'')).trim();
  if(S.chat.imgBusy) return;
  if(!txt&&!S.chat.img) return;
  if(txt.length>1000) return toast('الرسالة أطول من ١٠٠٠ حرف');
  try{
    await setDoc(doc(collection(S.db,'chat')),{
      uid:S.user.uid,
      email:norm(S.user.email),
      name:(S.me&&S.me.username)||emailToUser(norm(S.user.email)),
      text:txt,
      img:S.chat.img||null,
      at:serverTimestamp()
    });
    S.chat.text=''; S.chat.img=null;
    render();
  }catch(e){ toast('مش قادر أبعت: '+((e&&e.code)||'حاول تاني'),6000); }
}
async function chatOlder(){
  if(S.chat.olderBusy||!S.chat.docs.length) return;
  const last=S.chat.docs[S.chat.docs.length-1];
  S.chat.olderBusy=true; chatPaint();
  try{
    const snap=await getDocs(query(collection(S.db,'chat'),orderBy('at','desc'),startAfter(last),limit(CHAT_PAGE)));
    S.chat.older=S.chat.older.concat(snap.docs.map(function(d){return Object.assign({id:d.id},d.data());}));
    S.chat.docs=S.chat.docs.concat(snap.docs);
  }catch(e){ toast('مش قادر أجيب الأقدم: '+((e&&e.code)||'')); }
  S.chat.olderBusy=false; chatPaint();
}
async function chatPickImage(file){
  if(S.chat.imgBusy) return;
  S.chat.imgBusy=true; render();
  try{
    const data=await compressFile(file,{max:1200,q:0.72,target:300*1024},function(){});
    const blob=await (await fetch(data)).blob();
    const fd=new FormData();
    fd.append('file',blob);
    fd.append('upload_preset',CHAT_PRESET);
    fd.append('folder','chat');
    const r=await fetch('https://api.cloudinary.com/v1_1/'+CHAT_CLOUD+'/image/upload',{method:'POST',body:fd});
    const j=await r.json();
    if(!j||!j.secure_url) throw new Error((j&&j.error&&j.error.message)||'upload failed');
    S.chat.img=j.secure_url;
  }catch(e){ toast('الصورة مش اترفعت: '+((e&&e.message)||''),7000); }
  S.chat.imgBusy=false; render();
}
document.addEventListener('input',function(ev){
  const t=ev.target;
  if(t&&t.id==='chattext'){
    S.chat.text=t.value;
    const c=document.getElementById('chatcount');
    if(c) c.textContent=t.value.length?(t.value.length+'/1000'):'';
  }
});

/* ================= شاشة البيانات الناقصة ================= */
/* حساب «مشاهدة فقط» ممكن يوصل للشاشة دي باللينك المباشر: بدل شاشة مكسورة، بنقوله بصراحة */
function editOnlyCard(what){
  return '<div class="wrap"><div class="empty"><div class="big">🔒</div>'+
    'الشاشة دي محتاجة صلاحية تعديل.'+
    '<div style="height:10px"></div><div class="mini" style="max-width:320px;margin:0 auto;line-height:1.7">صلاحيتك «مشاهدة فقط»، فمش هتقدر '+esc(what)+'. لو محتاجها، اطلب من المسؤول يغيّر صلاحيتك من تبويب الأعضاء.</div>'+
    '<div style="height:14px"></div><button class="btn ghost" data-a="go" data-r="settings">رجوع للإعدادات</button>'+
    '</div></div>';
}
const COMP_FIELDS=[
 {k:'nameEn',l:'الاسم بالإنجليزي',g:'أساسي',t:'text'},
 {k:'model',l:'رقم الموديل',g:'أساسي',t:'text'},
 {k:'pocket',l:'نوع الجيب',g:'أساسي',t:'choice'},
 {k:'sizes',l:'المقاسات',g:'مواصفات',t:'list'},
 {k:'colours',l:'الألوان',g:'مواصفات',t:'list'},
 {k:'fabric',l:'تركيبة القماش',g:'مواصفات',t:'text'},
 {k:'salesPitch',l:'شرح مبسط للعميل',g:'نصوص',t:'long'},
 {k:'features',l:'المميزات ووصف المنتج',g:'نصوص',t:'long'},
 {k:'care',l:'العناية بالغسيل',g:'نصوص',t:'long'},
 {k:'fabricGuide',l:'دليل الخامة التفصيلي',g:'نصوص',t:'long'}
];
const COMP_LABEL={}; COMP_FIELDS.forEach(function(f){COMP_LABEL[f.k]=f.l;});
const SUG_DAY='16 ديسمبر 2026';
/* اقتراحات من مواقع الماركات الرسمية بس. مفيش مصدر = الخانة تفضل فاضية ومكتوب ليه. */
const BRAND_SUG={
 'رويال':{
   sizes:['XS','S','M','L','XL','2XL','3XL'],
   sizesSrc:'royalscrubs.com · صفحات منتجات رويال (8001 و8002)',
   sizesNote:'دي درجات المقاس اللي رويال بتنزلها في منتجاتها، مش مقاسات الصنف ده بالتحديد. اختار اللي بتوفره.',
   colours:['Black','Navy Blue','Burgundy','Charcoal','Dark Harbor','Eggplant','Forest Green','Moss','Olive','Royal Blue','Caribbean Blue','Ceil Blue','Wine','True Navy','Silver','Gray','Rust','Honey','Teal Blue','Sky Blue','Baby Blue','Aqua','Coral','Pewter','Red','Yellow','Turquoise','Brown','Green','Heather Gray'],
   coloursSrc:'royalscrubs.com · ألوان ماركة رويال الرسمية',
   coloursNote:'قايمة ألوان الماركة الرسمية، مش ألوان الصنف ده بالتحديد.',
   careAr:'يُغسل بماء بارد مع قلب القطعة على الداخل، ويُجفف في المجفف على حرارة منخفضة.',
   careRaw:'Wash cold inside-out, tumble dry low to keep it looking and feeling its best.',
   careSrc:'royalscrubs.com · وصف المنتج الرسمي',
   careNote:'دي ترجمة للنص الرسمي المنشور بالإنجليزي على موقع رويال.'
 },
 'شروكي':{
   sizes:['XS','S','M','L','XL','2XL','3XL','4XL','5XL'],
   sizesSrc:'cherokeeuniforms.com/pages/size-chart',
   sizesNote:'درجات المقاس الرسمية لشروكي (الجدول الرسمي بيبدأ من XXS وينتهي 5XL). اختار اللي بتوفره.',
   colours:['Black','Navy','Caribbean Blue','Ciel Blue','Eggplant','Wine','Hunter','True Coral'],
   coloursSrc:'cherokeeuniforms.com · ألوان ماركة شروكي الرسمية',
   coloursNote:'ألوان الماركة الرسمية من صفحاتها، مش ألوان الصنف ده بالتحديد.',
   careAr:'يُغسل بماء بارد أو فاتر مع ألوان متشابهة، ويُجفف على حرارة منخفضة، وبدون كلور. يُفضل قلب القطعة على الداخل قبل الغسيل.',
   careRaw:'Machine wash cold or warm with like colors. Tumble dry low. Do not bleach. Turn garments inside out before washing.',
   careSrc:'cherokeeuniforms.com · صفحة العناية الرسمية (خط Achieve)',
   careNote:'النص الرسمي منشور على صفحة خط Achieve. راجعه لو الصنف من خط تاني.'
 },
 'هيلنج هاند':{
   sizes:['XS','S','M','L','XL','2XL','3XL'],
   sizesSrc:'healinghandsscrubs.com · جدول المقاسات الرسمي (Women)',
   sizesNote:'الجدول الرسمي بيبدأ XXS وينتهي 5XL. اختار اللي بتوفره في الصنف ده.',
   colours:['Black','Navy','Caribbean','Ceil','Pewter','Wine','Rustic Picante','Berry Crush'],
   coloursSrc:'healinghandsscrubs.com · ألوان الماركة الرسمية',
   coloursNote:'ألوان الماركة الرسمية من صفحاتها، مش ألوان الصنف ده بالتحديد.'
 },
 'وندر وينك':{
   sizes:['XS','S','M','L','XL','2XL','3XL'],
   sizesSrc:'winkscrubs.com · الموقع الرسمي للماركة',
   sizesNote:'دي درجات المقاس اللي الماركة بتنزلها. اختار اللي بتوفره في الصنف ده.',
   colours:['Black','Bahama Breeze','Burgundy','Carnation','Coastal Blue','Navy','Pewter','Royal'],
   coloursSrc:'winkscrubs.com · ألوان ماركة Wink الرسمية',
   coloursNote:'ألوان الماركة الرسمية من صفحاتها، مش ألوان الصنف ده بالتحديد.',
   careAr:'يُغسل بماء بارد مع ألوان متشابهة على برنامج لطيف، ويُجفف على حرارة منخفضة ويُخرج من المجفف فورًا. كي بحرارة منخفضة لو احتاج. ممنوع الكلور والمواد القوية.',
   careRaw:'Machine wash cold with like colors on gentle. Tumble dry on low. Promptly remove from dryer. Cool iron if needed. Avoid using bleach or harsh chemicals.',
   careSrc:'winkscrubs.com · صفحة المنتج الرسمية',
   careNote:'دي ترجمة للنص الرسمي المنشور على موقع Wink.'
 },
 'لاندو':{
   sizes:['XS','S','M','L','XL','2XL','3XL'],
   sizesSrc:'landau.com · الموقع الرسمي للماركة',
   sizesNote:'دي درجات المقاس اللي الماركة بتنزلها. اختار اللي بتوفره.',
   careAr:'يُغسل بماء بارد مع ألوان متشابهة. بدون كلور. يُجفف على حرارة منخفضة. كي بحرارة منخفضة لو احتاج.',
   careRaw:'Machine wash cold with similar colors. Do not bleach. Tumble dry low. Cool iron if needed.',
   careSrc:'landau.com · صفحة المنتج الرسمية',
   careNote:'دي ترجمة للنص الرسمي المنشور على موقع لاندو.'
 },
 'ميديكو':{
   sizes:['XS','S','M','L','XL'],
   sizesSrc:'medicowear.org · جداول المقاسات الرسمية',
   sizesNote:'جداول ميديكو الرسمية بتقف عند XL. اختار اللي بتوفره.',
   careAr:'اقلب القطعة على الداخل، غسيل بارد بس ومع ألوان متشابهة. ممنوع الكي المباشر، بخار خفيف لو لازم وابعد عن الطبعة. استخدمها بحرص وابعدها عن الأسطح الخشنة لتقليل الوبر.',
   careRaw:'Turn garment inside out, cold wash only and wash with similar colors. Do not iron directly, light steam only if required and avoid on prints. Wear with care and avoid rubbing into hard surfaces to control pilling issues.',
   careSrc:'medicowear.org · صفحة المنتج الرسمية',
   careNote:'دي ترجمة للنص الرسمي المنشور على موقع ميديكو.'
 },
 'سكرابرز':{
   sizes:['XS','S','M','L','XL','XXL'],
   sizesSrc:'scrubberz.shop/pages/size-chart',
   sizesNote:'الجدول الرسمي لسكرابرز من XS لـ XXL. اختار اللي بتوفره.'
 }
};
function compScore(p){let n=0;COMP_FIELDS.forEach(function(f){if(String(val(p,f.k)||'').trim())n++;});return n;}
function compMissing(p){return COMP_FIELDS.filter(function(f){return !String(val(p,f.k)||'').trim();});}
function compBrand(p){return String(val(p,'brand')||'').trim();}
function compSugFor(p,k){const b=BRAND_SUG[compBrand(p)];if(!b)return null;
  if(k==='sizes'&&b.sizes)return {list:b.sizes,src:b.sizesSrc,note:b.sizesNote};
  if(k==='colours'&&b.colours)return {list:b.colours,src:b.coloursSrc,note:b.coloursNote};
  if(k==='care'&&b.careAr)return {text:b.careAr,raw:b.careRaw,src:b.careSrc,note:b.careNote};
  return null;}
function compField(p,f){
  const v=String(val(p,f.k)||'');
  const miss=!v.trim();
  let inp='';
  if(f.t==='long') inp='<textarea id="cf_'+f.k+'" placeholder="اكتب هنا…">'+esc(v)+'</textarea>';
  else if(f.t==='choice'){
    const opts=['','جيب أمامي','جيب خلفي','جيب جانبي','جيب أمامي + جانبي','جيوب متعددة','بدون جيوب'];
    inp='<select id="cf_'+f.k+'">'+opts.map(function(o){return '<option value="'+esc(o)+'"'+(o===v?' selected':'')+'>'+esc(o||'اختار…')+'</option>';}).join('')+'</select>';
  }
  else inp='<input id="cf_'+f.k+'" value="'+esc(v)+'" '+(f.t==='list'?'placeholder="افصل بينهم بفاصلة ، "':'')+' autocomplete="off">';
  let h='<div class="cfld'+(miss?' miss':'')+'"><label>'+esc(f.l)+(miss?' · فاضية':'')+'</label>'+inp;
  const sg=compSugFor(p,f.k);
  if(sg){
    h+='<div class="sug"><div class="src">المصدر: '+esc(sg.src)+' · '+SUG_DAY+(sg.note?'<br>'+esc(sg.note):'')+(sg.raw?'<br><span dir="ltr" style="font-size:10.5px">'+esc(sg.raw)+'</span>':'')+'</div><div class="sugchips">';
    if(sg.list) h+=sg.list.map(function(x){return '<button type="button" data-a="compsug" data-k="'+f.k+'" data-v="'+esc(x)+'">'+esc(x)+'</button>';}).join('');
    else h+='<button type="button" data-a="compsug" data-k="'+f.k+'" data-v="'+esc(sg.text)+'">استخدم الصياغة دي</button>';
    h+='</div></div>';
  } else if(miss&&(f.k==='sizes'||f.k==='colours'||f.k==='care')){
    const b=compBrand(p);
    h+='<div class="src" style="font-size:11px;color:#8a6d00;margin-top:5px">'+
      (b?(BRAND_SUG[b]?'الموقع الرسمي لـ '+esc(b)+' مش بينشر القيمة دي، فمفيش اقتراح. اكتبها بنفسك.':'مفيش مصدر رسمي لماركة '+esc(b)+' (الموقع الرسمي مش بيغطي الخانة دي). اكتبها بنفسك.'):'الصنف من غير ماركة، فمفيش مصدر نرجع له.')+
      '</div>';
  }
  return h+'</div>';
}
function compEditor(p){
  const groups=['أساسي','مواصفات','نصوص'];
  let h='<div class="card pad" style="margin:0 0 14px">';
  h+='<div style="display:flex;align-items:center;gap:8px"><div style="flex:1;font-weight:700">'+esc(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم')+'</div><button class="btn ghost sm" data-a="compclose">إغلاق</button></div>';
  groups.forEach(function(g){
    const fs=COMP_FIELDS.filter(function(f){return f.g===g;});
    h+='<div class="cgrp"><div class="gh">'+g+'</div>'+fs.map(function(f){return compField(p,f);}).join('')+'</div>';
  });
  h+='<div style="height:12px"></div><button class="btn wide" data-a="compsave" data-id="'+p.id+'">حفظ التعديلات</button>';
  h+='<div class="hint" style="text-align:center;margin-top:8px">بيتحفظ بس اللي غيّرته. باقي خانات الصنف زي ما هي.</div>';
  return h+'</div>';
}
function viewComplete(){
  if(!canEdit()) return '<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings" aria-label="رجوع">→</button><div style="flex:1"><h1>البيانات الناقصة</h1></div></div></div>'+editOnlyCard('تكتب أو تعدّل في بيانات الأصناف');
  const live=S.products.filter(function(p){return !p.deleted;});
  const total=live.length;
  const full=live.filter(function(p){return compScore(p)===COMP_FIELDS.length;}).length;
  const rows=live.slice().sort(function(a,b){return compScore(a)-compScore(b)||String(val(a,'nameAr')||'').localeCompare(String(val(b,'nameAr')||''),'ar');});
  const flt=S.comp.filter;
  const fld=S.comp.field||'';
  const shown0=rows.filter(function(p){const s=compScore(p);return flt==='all'||(flt==='miss'&&s<COMP_FIELDS.length)||(flt==='done'&&s===COMP_FIELDS.length);});
  const shown=fld?shown0.filter(function(p){return !String(val(p,fld)||'').trim();}):shown0;
  const fieldGaps=COMP_FIELDS.map(function(f){return {k:f.k,l:f.l,n:live.filter(function(p){return !String(val(p,f.k)||'').trim();}).length};}).filter(function(x){return x.n>0;});
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings" aria-label="رجوع">→</button><div style="flex:1"><h1>البيانات الناقصة</h1><div class="sub">'+full+' صنف كامل من '+total+'</div></div></div></div>';
  h+='<div class="wrap">';
  h+='<div class="card pad"><div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-weight:700;font-size:15px">'+full+' من '+total+' كامل</div><div class="csc">'+(total-full)+' ناقص</div></div>'+
     '<div class="cbar '+(full*2<total?'low':(full<total?'mid':''))+'"><i style="width:'+Math.round(total?full*100/total:0)+'%"></i></div>'+
     '<div class="mini" style="margin-top:8px">الخانات اللي بنحسبها: '+COMP_FIELDS.length+' خانة لكل صنف. دوس على أي صنف تفتح خاناته وتكتب فيها على طول.</div></div>';
  const trashN=S.products.filter(function(p){return p.deleted;}).length;
  if(trashN) h+='<div class="card pad" style="margin-bottom:10px;display:flex;gap:10px;align-items:center">'+
     '<div style="flex:1;font-size:12.5px;line-height:1.5">فيه '+trashN+' صنف في سلة المحذوفات، مش محسوب في الرقم اللي فوق. تقدر ترجّعه من هناك.</div>'+
     '<button class="btn ghost sm" data-a="go" data-r="trash">السلة</button></div>';
  h+='<div class="chips">'+
     [['all','الكل'],['miss','ناقص'],['done','كامل']].map(function(o){return '<button class="chip '+(flt===o[0]?'on':'')+'" data-a="compfilter" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+
     '</div>';
  if(fieldGaps.length){
    h+='<div class="chips" style="padding-top:0"><span class="mini" style="align-self:center;margin-inline-end:2px">ناقص:</span>'+
      fieldGaps.map(function(g){return '<button class="chip '+(fld===g.k?'on':'')+'" data-a="compfield" data-v="'+g.k+'">'+esc(g.l)+' ('+g.n+')</button>';}).join('')+
      (fld?'<button class="chip" data-a="compfield" data-v="'+fld+'">✕ امسح</button>':'')+
      '</div>';
  }
  if(!shown.length){h+='<div class="empty">مفيش أصناف في الفلتر ده.</div>';}
  shown.forEach(function(p){
    const s=compScore(p), miss=compMissing(p), open=S.comp.open===p.id;
    const big=(p.big&&p.big.u)?imgSrc(p.big.u):'';
    h+='<div class="card" style="margin-bottom:10px;overflow:hidden">';
    h+='<div class="crow" data-a="compopen" data-id="'+p.id+'">'+
       (big?'<img class="cth" src="'+esc(big)+'" alt="" loading="lazy">':'<div class="cth"></div>')+
       '<div class="cn"><h3>'+esc(val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم')+'</h3>'+
       '<span class="mini clamp2">'+esc(compBrand(p)||'بدون ماركة')+(miss.length?' · ناقص: '+esc(miss.slice(0,3).map(function(f){return f.l;}).join('، '))+(miss.length>3?' +'+(miss.length-3):''):' · كل الخانات مليانة')+'</span>'+
       '<div class="cbar '+(s*2<COMP_FIELDS.length?'low':(s<COMP_FIELDS.length?'mid':''))+'"><i style="width:'+Math.round(s*100/COMP_FIELDS.length)+'%"></i></div></div>'+
       '<div class="csc">'+s+'/'+COMP_FIELDS.length+'</div></div>';
    if(open) h+='<div style="padding:0 12px 12px">'+compEditor(p)+'</div>';
    h+='</div>';
  });
  h+='</div>';
  return h;
}
async function compSave(id){
  const p=S.products.find(function(x){return x.id===id;});
  if(!p){toast('الصنف مش موجود');return;}
  const patch={},keys=[];
  COMP_FIELDS.forEach(function(f){
    const el=document.getElementById('cf_'+f.k); if(!el) return;
    const nv=String(el.value||'').trim(), ov=String(val(p,f.k)||'').trim();
    if(nv!==ov){patch[f.k]=nv;keys.push(f.k);}
  });
  if(!keys.length){toast('مفيش حاجة اتغيرت');return;}
  try{
    try{await setDoc(doc(collection(S.db,'products',id,'versions')),{at:Date.now(),v:Object.assign({},p.v||{}),big:p.big||null,small:p.small||null,order:p.order||0,by:(S.user&&S.user.email)||'',createdAt:serverTimestamp()});}catch(e){}
    await setDoc(doc(S.db,'products',id),{v:patch,updatedAt:serverTimestamp(),by:S.user.email},{merge:true});
    p.v=Object.assign({},p.v||{},patch);
    logAudit(id,'استكمال بيانات من شاشة النواقص ('+keys.length+' خانة)');
    toast('اتحفظ '+keys.length+' خانة');
    render();
  }catch(e){toast('مش قادر أحفظ: '+((e&&e.code)||'مش معروف'));}
}

/* ================= شاشة مراجعة التغييرات ================= */
function revLabel(k){return COMP_LABEL[k]||({nameAr:'الاسم بالعربي',price:'السعر',published:'حالة النشر',brand:'الماركة',gender:'رجالي/حريمي'}[k])||k;}
function diffV(a,b){
  const keys={};Object.keys(a||{}).forEach(function(k){keys[k]=1;});Object.keys(b||{}).forEach(function(k){keys[k]=1;});
  const out=[];
  Object.keys(keys).forEach(function(k){
    const x=String((a||{})[k]||'').trim(), y=String((b||{})[k]||'').trim();
    if(x!==y) out.push({k:k,l:revLabel(k),a:x,b:y});
  });
  out.sort(function(x,y){return x.l.localeCompare(y.l,'ar');});
  return out;
}
async function loadReview(){
  if(S.rev.busy||!canEdit())return;
  S.rev.busy=true;S.rev.err='';render();
  try{
    const rd=await getDoc(doc(S.db,'meta','review'));
    S.rev.dec=(rd&&rd.exists()&&rd.data().items)||{};
  }catch(e){S.rev.dec={};}
  const items=[];
  const prods=S.products.filter(function(p){return !p.deleted;});
  try{
    for(let i=0;i<prods.length;i+=6){
      await Promise.all(prods.slice(i,i+6).map(async function(p){
        try{
          const snap=await getDocs(query(collection(S.db,'products',p.id,'versions'),orderBy('at','asc')));
          const vers=(snap.docs||[]).map(function(d){return Object.assign({id:d.id},d.data());});
          if(!vers.length)return;
          let nowAt=Date.now();
          try{if(p.updatedAt&&p.updatedAt.toDate)nowAt=p.updatedAt.toDate().getTime();}catch(e){}
          const chain=vers.concat([{id:'now',at:nowAt,v:p.v||{}}]);
          for(let k=1;k<chain.length;k++){
            const diffs=diffV(chain[k-1].v,chain[k].v);
            if(!diffs.length)continue;
            items.push({key:p.id+'|'+chain[k].id,pid:p.id,name:val(p,'nameAr')||val(p,'nameEn')||'صنف بدون اسم',brand:val(p,'brand'),at:chain[k].at||0,diffs:diffs,last:chain[k].id==='now'});
          }
        }catch(e){}
      }));
    }
  }catch(e){S.rev.err='مش قادر أجيب التغييرات';}
  items.sort(function(a,b){return b.at-a.at;});
  S.rev.items=items;S.rev.loaded=true;S.rev.busy=false;render();
}
async function revSet(key,st){
  const by=(S.user&&S.user.email)||'';
  const payload={};payload[key]={st:st,by:by,at:new Date().toISOString()};
  try{
    await setDoc(doc(S.db,'meta','review'),{items:payload,updatedAt:serverTimestamp()},{merge:true});
    S.rev.dec[key]=payload[key];
    toast(st==='ok'?'اتسجلت الموافقة':'اتسجل الرفض');
    render();
  }catch(e){toast('مش قادر أسجل القرار: '+((e&&e.code)||'مش معروف'));}
}
function revCard(it){
  const d=S.rev.dec[it.key];
  const st=d?(d.st==='ok'?'ok':'no'):'wait';
  const pill=st==='ok'?'<span class="pill ok">موافق عليه</span>':(st==='no'?'<span class="pill no">مرفوض</span>':'<span class="pill wait">مستني مراجعة</span>');
  let h='<div class="card pad" style="margin-bottom:10px">';
  h+='<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">'+
     '<div style="min-width:0"><div style="font-weight:700;font-size:14px">'+esc(it.name)+'</div>'+
     '<div class="mini">'+esc(it.brand||'بدون ماركة')+' · '+esc(fmtWhen(it.at))+(it.last?' · آخر حالة محفوظة':'')+'</div></div>'+pill+'</div>';
  h+='<table class="dtab"><thead><tr><th>الخانة</th><th>قبل</th><th>بعد</th></tr></thead><tbody>';
  const cut=function(t){t=String(t||'');return t.length>220?t.slice(0,220)+'…':(t||'—');};
  it.diffs.forEach(function(x){
    h+='<tr><td>'+esc(x.l)+'</td><td class="old">'+esc(cut(x.a))+'</td><td class="new">'+esc(cut(x.b))+'</td></tr>';
  });
  h+='</tbody></table>';
  if(st==='wait'){
    h+='<div class="revact"><button class="btn" data-a="revok" data-k="'+esc(it.key)+'">موافق</button><button class="btn ghost" data-a="revno" data-k="'+esc(it.key)+'">مرفوض</button></div>';
  }else{
    h+='<div class="mini" style="margin-top:8px">'+(st==='ok'?'اتوافق عليها':'اترفضت')+(d&&d.by?' · '+esc(d.by):'')+(d&&d.at?' · '+esc(fmtWhen(new Date(d.at).getTime())):'')+'</div>';
  }
  return h+'</div>';
}
function viewReview(){
  if(!canEdit()) return '<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings" aria-label="رجوع">→</button><div style="flex:1"><h1>مراجعة التغييرات</h1></div></div></div>'+editOnlyCard('توافق أو ترفض التغييرات');
  if(!S.rev.loaded&&!S.rev.busy) setTimeout(loadReview,0);
  const items=S.rev.items;
  const pend=items.filter(function(i){const d=S.rev.dec[i.key];return !d;}).length;
  const okN=items.filter(function(i){const d=S.rev.dec[i.key];return d&&d.st==='ok';}).length;
  const noN=items.filter(function(i){const d=S.rev.dec[i.key];return d&&d.st==='no';}).length;
  const flt=S.rev.filter;
  const shown=items.filter(function(i){const d=S.rev.dec[i.key];if(flt==='all')return true;if(flt==='pending')return !d;if(flt==='ok')return d&&d.st==='ok';return d&&d.st==='no';});
  let h='<div class="bar"><div class="top"><button class="btn ghost sm" data-a="go" data-r="settings" aria-label="رجوع">→</button><div style="flex:1"><h1>مراجعة التغييرات</h1><div class="sub">'+pend+' تغيير مستني مراجعة</div></div><button class="btn ghost sm" data-a="revreload" aria-label="تحديث">تحديث</button></div></div>';
  h+='<div class="wrap">';
  if(S.rev.busy){h+='<div class="card pad"><div class="mini">بجيب التغييرات من كل الأصناف… استنى شوية.</div><div class="cbar"><i style="width:40%"></i></div></div>';}
  else if(!S.rev.hideHelp) h+='<div class="card pad" style="margin-bottom:10px"><div class="mini" style="line-height:1.6">كل سطر هنا تعديل حصل على صنف: الخانة، وقيمتها قبل وبعد. الموافقة أو الرفض بيتسجلوا في سجل المراجعة، ومش بيغيّروا الصنف نفسه. <button class="btn ghost sm" data-a="revhelp" style="margin-top:6px">تمام، خبّي الشرح</button></div></div>';
  h+='<div class="chips">'+
    [['pending','مستني مراجعة ('+pend+')'],['ok','موافق ('+okN+')'],['no','مرفوض ('+noN+')'],['all','الكل ('+items.length+')']].map(function(o){return '<button class="chip '+(flt===o[0]?'on':'')+'" data-a="revfilter" data-v="'+o[0]+'">'+o[1]+'</button>';}).join('')+
    '</div>';
  if(S.rev.loaded&&!items.length){h+='<div class="empty">مفيش تغييرات مسجلة لسه. أول ما حد يعدّل صنف هيظهر هنا.</div>';}
  if(S.rev.loaded&&items.length&&!shown.length){h+='<div class="empty">مفيش تغييرات في الفلتر ده.</div>';}
  shown.forEach(function(it){h+=revCard(it);});
  h+='</div>';
  return h;
}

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

/* ---------- router ---------- */
function parseHash(){
  const h=location.hash.replace(/^#/,'');
  const m=h.match(/^\/p\/(.+)$/);
  if(m) return {name:'product',id:m[1]};
  if(h==='/fields') return {name:'fields'};
  if(h==='/chat') return {name:'chat'};
  if(h==='/settings') return {name:'settings'};
  if(h==='/account') return {name:'account'};
  if(h==='/catalogue') return {name:'catalogue'};
  if(h==='/data') return {name:'data'};
  if(h==='/theme') return {name:'theme'};
  if(h==='/stock') return {name:'stock'};
  if(h==='/trash') return {name:'trash'};
  if(h==='/sizes') return {name:'sizes'};
  if(h==='/complete') return {name:'complete'};
  if(h==='/review') return {name:'review'};
  if(h==='/study') return {name:'study'};
  if(h==='/quiz') return {name:'quiz'};
  if(h==='/sheet') return {name:'sheet'};
  if(h==='/compare') return {name:'compare'};
  if(h==='/ask') return {name:'ask'};
  if(h==='/wrong') return {name:'wrong'};
  if(h==='/cards') return {name:'cards'};
  if(h==='/help') return {name:'help'};
  if(h==='/guide') return {name:'guide'};
  if(h==='/client') return {name:'client'};
  if(h==='/care') return {name:'care'};
  if(h==='/bank') return {name:'bank'};
  if(h==='/overhead') return {name:'overhead'};
  if(h==='/crocs') return {name:'crocs'};
  if(h==='/steth') return {name:'steth'};
  if(h==='/members') return {name:'members'};
  if(h==='/invite'||h.indexOf('/invite/')===0) return {name:'invite',code:h.slice(8)||null};
  return {name:'list'};
}
window.addEventListener('hashchange',()=>{
  const r=parseHash();
  if(r.name==='account'){S.passMsg='';S.passErr=false;S.nameMsg='';S.nameErr=false;}
  if(r.name!=='product'){S.editing=false;S.draft=null;}
  S.route=r; render();
});

/* لو تهيئة فايربيز علّقت لأي سبب، منسيبش الشاشة على «لحظة…» للأبد:
   بنفتح الكتالوج للزائر بعد ١٢ ثانية وبنقول له إنه يقدر يدوس دخول تاني */
setTimeout(function(){
  try{
    if(S.booting&&!S.user){
      S.booting=false;S.retrying=false;
      S.guest=true;S.authorized=true;
      subscribeAll();
      render();
      toast('التحميل اتأخر، فتحنا الكتالوج من غير تسجيل. دوس «دخول» لو عايز حسابك.',7000);
    }
  }catch(e){}
},12000);
function maybeBoot(){
  if(S.cfg&&!S.app){
    try{boot();}catch(e){toast('إعدادات Firebase مش مظبوطة');}
  }
}

if(loadCfg()){
  if(!S.cfg.adminEmail){
    let st=2; try{st=+localStorage.getItem(STEP_KEY)||2;}catch(e){}
    S.wizStep=Math.max(2,Math.min(5,st));
  }
  maybeBoot();
}
try{ if(new URLSearchParams(location.search).get('c')==='1') S.cust=true; }catch(e){}
if('serviceWorker' in navigator){
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('sw.js',{scope:'./'}).catch(function(){});
  });
}
S.route=parseHash();
render();
