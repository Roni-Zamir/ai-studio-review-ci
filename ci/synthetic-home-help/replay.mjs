// A public simulation. The browser controller and the independent probes below
// are authored against the inert public fixture, not against a product tree.
import assert from 'node:assert/strict';
import {readFileSync, readlinkSync, realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {spawn, execFileSync} from 'node:child_process';

const digest = b => createHash('sha256').update(b).digest('hex');
const read = name => readFileSync(new URL(name, import.meta.url));
const input = {'fixture.html':read('fixture.html'), 'cases.json':read('cases.json'), 'replay.mjs':read('replay.mjs')};
const hashes = Object.fromEntries(Object.entries(input).map(([k,v]) => [k,digest(v)]));
const emit = obj => console.log(JSON.stringify(obj));
const cases = [['narrow-start',320,640],['end-lane',390,680],['desktop-gutter',1440,900],['modal-ownership',390,680],['drawer-resize',760,760],['reentry',1024,768]];
assert.equal(hashes['fixture.html'],'9c103dfee3bca9b4af1a209b2c18fc07fd9e4484e8aabe5f2e2fcc012d12f216');
assert.equal(hashes['cases.json'],'538e6d9b70bc0bd5aae274a923ae9b33c41736e894cbe4e0bc2388ea043ee460');
assert.equal(hashes['replay.mjs'],process.env.PIN_REPLAY);
assert.deepEqual(JSON.parse(input['cases.json']).cases.map(({id,viewport,locales})=>[id,...viewport,...locales]), cases.map(c=>[...c,'en','he']));

const css = `
*{box-sizing:border-box} [hidden]{display:none!important}
html{scrollbar-width:none} body{margin:0;font:16px/1.35 sans-serif;color:#182437;background:#edf1f7}
button{font:inherit;min-height:36px;padding:5px 11px;cursor:pointer}
button:focus-visible, h1:focus-visible{outline:3px solid #0647b4;outline-offset:2px}
#test-header{position:sticky;top:0;z-index:3;background:#fff;display:flex;gap:6px;align-items:center;padding:6px 10px;min-height:50px}
#test-menu{display:none} #test-home,#test-away{max-width:920px;margin-inline:auto;padding:19px}
#test-examples{margin-block-start:460px;padding:15px;background:#fff}
#test-end-lane{min-height:105px;padding-block-start:12px;display:flex;justify-content:end;align-items:start}
#test-tail{height:800px} #test-blocker{z-index:1;background:#8097b4}
#test-footprint{display:none;visibility:hidden;pointer-events:none}
#test-drawer{position:fixed;z-index:4;inset-block-start:0;inset-inline-start:0;background:white;padding:7px;display:grid;gap:2px;max-height:100dvh;overflow:auto;width:min(225px,95vw);box-shadow:0 0 14px #27364d70}
#test-dialog{max-height:calc(100dvh - 18px);width:min(365px,94vw);overflow:auto;border:2px solid #304565;padding:12px;background:white;color:inherit}
#test-dialog::backdrop{background:#172b45aa} #test-dialog h2{font-size:1.22rem} #test-dialog form{margin-block:4px}
html[data-compact] #test-dialog form{position:sticky;top:0;background:white} html[data-compact] #test-drawer{align-content:start}
@media(max-width:760px){#test-menu{display:inline-block}#test-desktop-help{display:none}}
@media(min-width:1200px){
  #test-float,#test-footprint,#test-blocker{position:fixed;top:106px;inset-inline-end:18px}
  #test-float,#test-footprint{inline-size:84px;block-size:38px} #test-footprint{display:block}
  #test-blocker{width:105px;height:52px}
}
`;
function controller() {
  const $ = id => document.getElementById(`test-${id}`);
  const make = (tag,id,parent) => {const n=document.createElement(tag); n.id=`test-${id}`; if(tag==='button')n.type='button'; parent.append(n); return n;};
  const header=$('header'), drawer=$('drawer'), home=$('home'), dialog=$('dialog'), lane=$('end-lane'), float=$('float');
  const handheld=matchMedia('(max-width:760px)');
  const ex=home.querySelector('section'); ex.id='test-examples';
  const params=new URL(document.location).searchParams;
  const stock=params.get('stock')==='1', blocked=params.get('blocked')==='1';
  const lang=make('button','locale',header);
  const stockHome=make('button','stock-home',drawer);
  const ordinary=make('button','ordinary',drawer);
  const drawerClose=make('button','drawer-close',drawer);
  const away=make('section','away',home.parentElement); away.hidden=true;
  const awayHeading=make('h1','away-heading',away); awayHeading.tabIndex=-1;
  const returnHome=make('button','return',away);
  const laneNext=make('button','lane-next',lane);laneNext.hidden=true;
  make('div','tail',home);
  const blocker=make('div','blocker',lane); blocker.hidden=true; blocker.setAttribute('aria-hidden','true');
  const footprint=make('span','footprint',lane);footprint.inert=true;footprint.setAttribute('aria-hidden','true');
  const form=dialog.querySelector('form'), close=form.querySelector('button'); close.id='test-dialog-close';
  const summary=dialog.querySelector('summary'); summary.id='test-question';
  const copy={
    en:['Sample Home','Menu','Help','Open sample','Example items','Example A','Example B','Sample help','Where do I begin?','Choose Open sample.','Close help','Sample Home','Select example','Close menu','Second sample screen','Return to sample Home','עברית'],
    he:['דף דוגמה','תפריט','עזרה','פתיחת דוגמה','פריטי דוגמה','דוגמה א׳','דוגמה ב׳','עזרה בדוגמה','איך מתחילים?','בוחרים בפתיחת דוגמה.','סגירת עזרה','דף דוגמה','בחירת דוגמה','סגירת תפריט','מסך דוגמה נוסף','חזרה לדף הדוגמה','English']
  };
  let locale=params.get('lang')==='he'?'he':'en', saved=null, holding=false, view='home';
  const visible = n => {const b=n.getBoundingClientRect(); return !n.closest('[hidden],[inert]') && b.width && b.height && b.left>=0 && b.top>=0 && b.right<=innerWidth && b.bottom<=innerHeight;};
  const use = n => {if(visible(n)) n.focus({preventScroll:true});};
  const menuHelp=$('drawer-help'), headerHelp=$('desktop-help'), menu=$('menu');
  function label() {
    document.documentElement.lang=locale; document.documentElement.dir=locale==='he'?'rtl':'ltr';
    const [one,...rest]=copy[locale]; home.querySelector('h1').textContent=one;
    [menu,headerHelp,$('primary'),$('gallery-heading'),...ex.querySelectorAll('p'),$('help-heading'),summary,dialog.querySelector('p'),close,stockHome,ordinary,drawerClose,awayHeading,returnHome,lang].forEach((n,i)=>n.textContent=rest[i]);
    menuHelp.textContent=headerHelp.textContent; float.textContent=headerHelp.textContent; laneNext.textContent=locale==='he'?'סימון דוגמה':'Mark example';
    drawer.setAttribute('aria-label',menu.textContent);
  }
  function compact() {
    const compact=innerHeight<360;
    document.documentElement.toggleAttribute('data-compact',compact);
    if(!stock){if(compact)stockHome.after(menuHelp);else ordinary.after(menuHelp);}
    if(compact)dialog.prepend(form);else dialog.append(form);
  }
  function placement() {
    if(stock)return;
    const wide=innerWidth>=1200; blocker.hidden=!(blocked&&wide&&view==='home');
    const a=lane.getBoundingClientRect(), h=header.getBoundingClientRect(), m=home.getBoundingClientRect();
    const probe=footprint.getBoundingClientRect(), obstacle=blocker.getBoundingClientRect();
    const rtl=document.documentElement.dir==='rtl';
    const fits=probe.width>0&&probe.height>0&&probe.left>=0&&probe.right<=innerWidth&&
      probe.top>=h.bottom&&probe.bottom<=innerHeight&&(rtl?probe.right<=m.left:probe.left>=m.right);
    const collision=obstacle.width>0&&obstacle.height>0&&probe.left<obstacle.right&&
      probe.right>obstacle.left&&probe.top<obstacle.bottom&&probe.bottom>obstacle.top;
    const allow=view==='home'&&(wide?fits&&!collision:a.top>=h.bottom+8&&a.top+52<innerHeight);
    if(!allow && document.activeElement===float){
      use(drawer.hidden?(handheld.matches?menu:headerHelp):menuHelp);
    }
    float.inert=!allow; float.hidden=!allow; laneNext.hidden=!allow||wide;
  }
  function openDrawer(){drawer.hidden=false;menu.setAttribute('aria-expanded','true');use(stockHome);}
  function shutDrawer(returnFocus=true){drawer.hidden=true;menu.setAttribute('aria-expanded','false');if(returnFocus)use(menu);}
  function visit(next,write){
    saved=null; holding=false; view=next;
    if(dialog.open)dialog.close(); shutDrawer(false);
    home.hidden=next!=='home'; away.hidden=next==='home';
    if(write)history.pushState({view:next},'',`#${next}`);
    placement(); use(next==='home'?$('primary'):awayHeading);
  }
  function openHelp(e){
    if(!e.isTrusted || dialog.open || view!=='home' || !visible(e.currentTarget))return;
    saved=e.currentTarget; summary.parentElement.open=false; dialog.showModal(); close.focus({preventScroll:true});
  }
  if(stock){headerHelp.hidden=true; menuHelp.hidden=true; float.hidden=true; float.inert=true;}
  else for(const b of [menuHelp,headerHelp,float])b.addEventListener('click',openHelp);
  menu.addEventListener('click',openDrawer); drawerClose.addEventListener('click',()=>shutDrawer());
  stockHome.addEventListener('click',()=>shutDrawer());
  ordinary.addEventListener('click',()=>ordinary.toggleAttribute('data-selected'));
  laneNext.setAttribute('aria-pressed','false');laneNext.addEventListener('click',()=>laneNext.setAttribute('aria-pressed',String(laneNext.getAttribute('aria-pressed')!=='true')));
  $('primary').addEventListener('click',()=>visit('away',true)); returnHome.addEventListener('click',()=>visit('home',true));
  lang.addEventListener('click',()=>{locale=locale==='en'?'he':'en'; label(); placement();});
  dialog.addEventListener('close',()=>{
    if(!saved || dialog.open || view!=='home')return;
    const n=saved; saved=null;
    use(visible(n)?n:!drawer.hidden?menuHelp:handheld.matches?menu:headerHelp);
  });
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(dialog.open){holding=true;return;}if(holding){e.preventDefault();return;} if(!drawer.hidden)shutDrawer();},true);
  addEventListener('keyup',e=>{if(e.key==='Escape')holding=false;});
  addEventListener('resize',()=>{
    if(!stock&&!handheld.matches&&!drawer.hidden&&(saved===menuHelp||document.activeElement===menuHelp))shutDrawer(false);
    compact(); placement();
  });
  addEventListener('scroll',placement,{passive:true});
  addEventListener('popstate',e=>visit(e.state?.view==='away'?'away':'home',false));
  history.replaceState({view:'home'},'','#home');
  label(); compact(); placement();
}

const html=input['fixture.html'].toString().replace('</html>', '<link rel="stylesheet" href="/fixture.css"><script src="/fixture.js" defer></script></html>');
let origin;
const unexpected=[];
const server=createServer((req,res)=>{
  const host=new URL(origin).host;
  const url=new URL(req.url,origin), path=url.pathname;
  const queryOK=path==='/'?url.searchParams.size===3&&['en','he'].includes(url.searchParams.get('lang'))&&['0','1'].includes(url.searchParams.get('stock'))&&['0','1'].includes(url.searchParams.get('blocked')):url.search==='';
  const deny=!queryOK || !['/','/fixture.css','/fixture.js','/favicon.ico'].includes(path) || req.method!=='GET' || req.headers.host!==host || !req.url.startsWith('/');
  if(deny){unexpected.push('unexpected HTTP request');res.writeHead(404).end();return;}
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"};
  const [type,body]=path==='/'?['text/html; charset=utf-8',html]:path==='/fixture.css'?['text/css',css]:path==='/fixture.js'?['text/javascript; charset=utf-8',`(${controller.toString()})();`]:['text/plain',''];
  res.writeHead(path==='/favicon.ico'?204:200,{...headers,'Content-Type':type}).end(body);
});

class Pipe {
  constructor(child){
    this.id=0;this.pending=new Map();this.handlers=[];this.buffer=Buffer.alloc(0);this.child=child;
    child.stdio[4].on('data',chunk=>{
      this.buffer=Buffer.concat([this.buffer,chunk]);
      for(let at;(at=this.buffer.indexOf(0))>=0;){
        const msg=JSON.parse(this.buffer.subarray(0,at).toString());this.buffer=this.buffer.subarray(at+1);
        if(msg.id){const p=this.pending.get(msg.id);if(p){clearTimeout(p.timer);this.pending.delete(msg.id);msg.error?p.reject(Error(msg.error.message)):p.resolve(msg.result);}}
        else for(const fn of this.handlers)fn(msg);
      }
    });
    const abort=e=>{for(const p of this.pending.values()){clearTimeout(p.timer);p.reject(Error(`Chrome stopped: ${e}`));}this.pending.clear();};
    child.on('error',abort);child.on('exit',(code,signal)=>abort(signal||code));child.stdio[3].on('error',abort);
  }
  send(method,params={},sessionId){return new Promise((resolve,reject)=>{
    const id=++this.id; const timer=setTimeout(()=>{this.pending.delete(id);reject(Error(`CDP timeout: ${method}`));},7000);
    this.pending.set(id,{timer,resolve,reject});this.child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
  });}
}
const track=()=>{window.probe=[];for(const type of ['keydown','keyup','click','focusin','cancel','close','popstate'])window.addEventListener(type,e=>{window.probe.push({type,key:e.key??null,repeat:e.repeat??false,id:e.target.id??null,trusted:e.isTrusted,view:e.state?.view??null});},true);};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitFor(fn,what){for(let i=0;i<35;i++){const value=await fn();if(value)return value;await sleep(35);}throw Error(`Timed out: ${what}`);}
const obs=()=>{
  const norm=n=>n?.id??'';
  const pack=id=>{const n=document.getElementById(`test-${id}`);if(!n)return null;const q=n.getBoundingClientRect();const r=[q.left,q.top,q.right,q.bottom];
    const inView=q.width>0&&q.height>0&&q.left>=0&&q.top>=0&&q.right<=innerWidth&&q.bottom<=innerHeight;
    const hits=inView?[.5,.2,.8].map(p=>n.contains(document.elementFromPoint(q.left+q.width*p,q.top+q.height*p))):[false,false,false];
    return {r,inView,hits,hidden:n.hidden,inert:n.inert,text:n.textContent.trim()};};
  const dialog=document.querySelector('dialog');
  return {lang:document.documentElement.lang,dir:document.documentElement.dir,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,
    route:location.hash,scroll:scrollY,active:norm(document.activeElement),focusInside:dialog.contains(document.activeElement),bodyOwner:document.activeElement===document.body,
    modal:dialog.matches(':modal'),open:dialog.open,dialogCount:document.querySelectorAll('dialog').length,
    compact:document.documentElement.hasAttribute('data-compact'),firstDialog:dialog.firstElementChild.tagName,
    selected:document.querySelector('#test-ordinary')?.hasAttribute('data-selected'),
    nodes:Object.fromEntries(['float','lane-next','header','desktop-help','drawer-help','drawer','drawer-close','menu','home','away','primary','locale','ordinary','stock-home','examples','end-lane','blocker','footprint','dialog-close','question','help-heading'].map(id=>[id,pack(id)]))};
};
function pageAPI(cdp,session) {
  const send=(method,params)=>cdp.send(method,params,session);
  const ev=async fn=>{const r=await send('Runtime.evaluate',{expression:`(${fn.toString()})()`,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  const frame=()=>ev(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
  const state=()=>ev(obs);
  const key=async(name,{shift=false,hold=false,repeat=false,up=false}={})=>{
    const code={Tab:9,Enter:13,Escape:27,End:35,Home:36,PageDown:34}[name];
    const data={key:name,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code,modifiers:shift?8:0};
    if(shift)await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Shift',code:'ShiftLeft',windowsVirtualKeyCode:16,modifiers:8});
    if(!up)await send('Input.dispatchKeyEvent',{...data,type:name==='Enter'?'keyDown':'rawKeyDown',text:name==='Enter'?'\r':undefined,unmodifiedText:name==='Enter'?'\r':undefined,autoRepeat:repeat});
    if(!hold||up)await send('Input.dispatchKeyEvent',{...data,type:'keyUp'});
    if(shift)await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Shift',code:'ShiftLeft',windowsVirtualKeyCode:16,modifiers:0});
    await frame();
  };
  const click=async id=>{
    const b=(await state()).nodes[id]; assert.ok(b?.hits[0],`pointer target ${id} not hittable`);
    const [l,t,r,d]=b.r;const x=(l+r)/2,y=(t+d)/2;
    for(const type of ['mouseMoved','mousePressed','mouseReleased'])await send('Input.dispatchMouseEvent',{type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1}); await frame();
  };
  const resize=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await frame();};
  const ax=async id=>{
    const {root}=await send('DOM.getDocument'); const {nodeId}=await send('DOM.querySelector',{nodeId:root.nodeId,selector:`#test-${id}`});
    assert.ok(nodeId,`missing DOM owner ${id}`);
    const {node}=await send('DOM.describeNode',{nodeId});const {nodes}=await send('Accessibility.getFullAXTree');
    const matches=nodes.filter(n=>n.backendDOMNodeId===node.backendNodeId&&!n.ignored);
    return matches.map(n=>({role:n.role?.value,name:n.name?.value}));
  };
  return {ev,state,send,key,click,resize,ax,frame};
}

const within=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
const overlaps=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
const hit=(s,id)=>s.nodes[id].inView&&s.nodes[id].hits.every(Boolean);
const tabTo=async(p,id,shift=false)=>{
  for(let i=0;i<16;i++){if((await p.state()).active===`test-${id}`)return;await p.key('Tab',{shift});}
  throw Error(`could not Tab to ${id}`);
};
const shots=async(p,notes,label)=>{const s=await p.state();notes.push({label,...s});return s;};
const checkHidden=async(p,notes,label)=>{
  const s=await shots(p,notes,label), f=s.nodes.float;
  assert.ok(f.hidden&&f.inert&&!f.inView&&!f.hits.some(Boolean));
  const ax=await p.ax('float');assert.deepEqual(ax,[]);notes.push({label:`${label}:float-ax`,nodes:ax});
  const seen=[];for(let i=0;i<6;i++){await p.key('Tab');seen.push((await p.state()).active);}
  assert.ok(!seen.includes('test-float'));notes.push({label:`${label}:tab-owners`,seen});
};
function trusted(events,type,{id,key,repeat}={}){
  assert.ok(events.some(e=>e.trusted&&e.type===type&&(id===undefined||e.id===`test-${id}`)&&(key===undefined||e.key===key)&&(repeat===undefined||e.repeat===repeat)),`missing trusted ${type}/${id??key??''}`);
}
const readEvents=p=>p.ev(()=>window.probe.slice());
async function wheel(p,delta){await p.send('Input.dispatchMouseEvent',{type:'mouseWheel',x:125,y:230,deltaX:0,deltaY:delta});await p.frame();}
async function historyStep(p,delta){
  const h=await p.send('Page.getNavigationHistory');const entry=h.entries[h.currentIndex+delta];assert.ok(entry,`history entry ${delta} missing`);
  await p.send('Page.navigateToHistoryEntry',{entryId:entry.id});await p.frame();
}

async function exercise(id,lang,width,height,setup,notes){
  let p=await setup(lang,width,height);
  const a=await shots(p,notes,'initial');assert.equal(a.lang,lang);assert.equal(a.dir,lang==='he'?'rtl':'ltr');assert.deepEqual(a.viewport,[width,height]);assert.equal(a.dialogCount,1);
  assert.equal(a.route,'#home');assert.ok(!a.open&&a.nodes.away.hidden&&!a.nodes.home.hidden);assert.equal(a.nodes['desktop-help'].text,lang==='he'?'עזרה':'Help');
  let events;
  if(id==='narrow-start'){
    assert.ok(hit(a,'menu')&&hit(a,'primary'));await checkHidden(p,notes,'first-view');
    await tabTo(p,'menu');await p.key('Enter');await tabTo(p,'drawer-help');
    await p.key('Tab',{shift:true});assert.notEqual((await p.state()).active,'test-drawer-help');await tabTo(p,'drawer-help');await p.key('Enter');
    let b=await shots(p,notes,'keyboard-open');assert.ok(b.modal&&!b.selected);assert.equal(b.route,a.route);assert.equal(b.scroll,a.scroll);
    await p.key('Escape');await waitFor(async()=>!(await p.state()).open,'dialog closed');
    await p.key('Escape');assert.ok((await p.state()).nodes.drawer.hidden);
    await p.click('menu');await p.click('drawer-help');assert.ok((await p.state()).modal);
    await p.key('Escape');await p.key('Escape');
    b=await shots(p,notes,'returned-primary');assert.ok(hit(b,'primary')&&!b.selected);assert.deepEqual(b.nodes.primary.r,a.nodes.primary.r);assert.equal(b.route,a.route);assert.equal(b.scroll,a.scroll);
    events=await readEvents(p);trusted(events,'click',{id:'menu'});trusted(events,'click',{id:'drawer-help'});trusted(events,'keydown',{key:'Tab'});trusted(events,'keydown',{key:'Enter'});notes.push({label:'input',events});
  } else if(id==='end-lane'){
    await checkHidden(p,notes,'before-examples');await wheel(p,485);await shots(p,notes,'wheel-fired');await waitFor(async()=>!(await p.state()).nodes.float.hidden,'end lane shown');
    const b=await shots(p,notes,'end-lane-clear'), f=b.nodes.float.r;
    assert.ok(hit(b,'float')&&within(f,b.nodes['end-lane'].r));
    assert.ok(f[1]>=b.nodes.examples.r[3]);for(const n of ['examples','header','primary'])assert.ok(!overlaps(f,b.nodes[n].r));
    const ax=await p.ax('float');assert.equal(ax.length,1);assert.equal(ax[0].role,'button');notes.push({label:'clear-ax',nodes:ax});
    await p.click('lane-next');await tabTo(p,'float',true);await p.key('Tab');assert.equal((await p.state()).active,'test-lane-next');await tabTo(p,'float',true);
    await wheel(p,700);await waitFor(async()=>(await p.state()).nodes.float.hidden,'float after scroll hidden');
    const c=await shots(p,notes,'visible-owner-transfer');assert.equal(c.active,'test-menu');assert.ok(hit(c,'menu'));
    await checkHidden(p,notes,'past-lane');events=await readEvents(p);trusted(events,'keydown',{key:'Tab'});notes.push({label:'input',events});
  } else if(id==='desktop-gutter'){
    const [W,H]=a.viewport, m=a.nodes.home.r;const gutter=lang==='he'?[0,0,m[0],H]:[m[2],0,W,H];
    const box=a.nodes.footprint.r;
    assert.ok(hit(a,'float')&&within(box,gutter));assert.deepEqual(a.nodes.float.r,box);
    assert.ok(!overlaps(box,a.nodes.primary.r)&&a.nodes.blocker.hidden&&!a.nodes.footprint.hits.some(Boolean));
    assert.deepEqual(await p.ax('footprint'),[]);
    const ax=await p.ax('float');assert.equal(ax.length,1);notes.push({label:'gutter-clear',gutter,footprint:box,ax});
    await p.click('float');assert.ok((await p.state()).modal);await p.key('Escape');assert.equal((await p.state()).active,'test-float');
    events=await readEvents(p);trusted(events,'click',{id:'float'});notes.push({label:'clear-input',events});
    p=await setup(lang,width,height,{blocked:true});const b=await shots(p,notes,'gutter-blocked');
    assert.deepEqual(b.nodes.footprint.r,box);
    assert.ok(b.nodes.blocker.inView&&within(b.nodes.blocker.r,gutter)&&overlaps(b.nodes.blocker.r,box));
    assert.ok(!b.nodes.footprint.hits.some(Boolean));assert.deepEqual(await p.ax('footprint'),[]);
    notes.push({label:'gutter-collision',footprint:b.nodes.footprint.r,obstacle:b.nodes.blocker.r,intersection:true});
    await checkHidden(p,notes,'blocked-gutter');assert.ok(hit(await p.state(),'desktop-help'));await p.click('desktop-help');assert.ok((await p.state()).modal);
    events=await readEvents(p);trusted(events,'click',{id:'desktop-help'});notes.push({label:'blocked-input',events});
  } else if(id==='modal-ownership'){
    await p.click('menu');await p.click('drawer-help');
    const b=await shots(p,notes,'pointer-modal');assert.ok(b.modal&&b.focusInside&&hit(b,'dialog-close'));
    assert.equal(b.active,'test-dialog-close');assert.equal(b.nodes['help-heading'].text,lang==='he'?'עזרה בדוגמה':'Sample help');
    const dialogAX=await p.ax('dialog');assert.deepEqual(dialogAX,[{role:'dialog',name:b.nodes['help-heading'].text}]);notes.push({label:'modal-ax',nodes:dialogAX});
    const focusCycle=[];
    for(const shift of [false,true])for(let i=0;i<4;i++){
      await p.key('Tab',{shift});const s=await p.state();assert.ok(s.modal&&(s.focusInside||s.bodyOwner));focusCycle.push({shift,owner:s.active,inside:s.focusInside});
    }
    if(!(await p.state()).focusInside)await p.key('Tab');assert.ok((await p.state()).focusInside);notes.push({label:'native-focus-cycle',focusCycle});
    await p.key('Escape',{hold:true});await waitFor(async()=>!(await p.state()).open,'first Escape closes dialog');
    const c=await shots(p,notes,'first-escape');assert.ok(!c.nodes.drawer.hidden);assert.equal(c.active,'test-drawer-help');
    await p.key('Escape',{hold:true,repeat:true});assert.ok(!(await p.state()).nodes.drawer.hidden);
    await p.key('Escape',{up:true});await p.key('Escape');const d=await shots(p,notes,'second-escape');assert.ok(d.nodes.drawer.hidden);assert.equal(d.active,'test-menu');
    await p.key('Enter');await tabTo(p,'drawer-help');await p.key('Enter');assert.ok((await p.state()).modal);await p.click('dialog-close');assert.ok(!(await p.state()).open);
    events=await readEvents(p);trusted(events,'click',{id:'drawer-help'});trusted(events,'keydown',{key:'Enter'});trusted(events,'keydown',{key:'Escape',repeat:true});trusted(events,'cancel');notes.push({label:'input',events});
    for(const h of [240,300,359,360]){
      p=await setup(lang,width,h);await p.click('menu');await tabTo(p,'drawer-help');assert.ok(hit(await p.state(),'drawer-help'));await p.key('Enter');
      const sh=await shots(p,notes,`height-${h}`);assert.deepEqual(sh.viewport,[width,h]);assert.equal(sh.compact,h<360);assert.equal(sh.firstDialog,h<360?'FORM':'H2');assert.ok(sh.modal&&hit(sh,'dialog-close')&&sh.focusInside);
      await p.key('Enter');assert.ok(!(await p.state()).open);events=await readEvents(p);trusted(events,'keydown',{key:'Tab'});trusted(events,'click',{id:'dialog-close'});notes.push({label:`height-input-${h}`,events});
    }
  } else if(id==='drawer-resize'){
    await p.click('menu');await p.click('drawer-help');assert.ok((await p.state()).modal);await p.resize(761,height);
    const b=await shots(p,notes,'help-resize-761');assert.deepEqual(b.viewport,[761,height]);assert.ok(b.modal&&b.nodes.drawer.hidden&&hit(b,'dialog-close'));
    await p.click('dialog-close');await waitFor(async()=>(await p.state()).active==='test-desktop-help','visible header owner');
    const c=await shots(p,notes,'help-close-761');assert.ok(hit(c,'desktop-help')&&c.nodes.drawer.hidden&&!c.selected);assert.equal(c.route,a.route);
    events=await readEvents(p);trusted(events,'click',{id:'drawer-help'});trusted(events,'click',{id:'dialog-close'});notes.push({label:'input',events});
    const controls=[];
    for(const stock of [true,false]){
      p=await setup(lang,width,height,{stock});await p.click('menu');await p.click('ordinary');const d=await shots(p,notes,`ordinary-760:${stock}`);
      assert.deepEqual(d.viewport,[760,height]);assert.ok(d.selected&&!d.nodes.drawer.hidden);assert.equal(d.active,'test-ordinary');await p.resize(761,height);
      const f=await shots(p,notes,`ordinary-761:${stock}`);assert.deepEqual(f.viewport,[761,height]);assert.ok(f.selected&&!f.nodes.drawer.hidden&&hit(f,'ordinary'));assert.equal(f.active,'test-ordinary');
      await p.click('drawer-close');const g=await shots(p,notes,`ordinary-close:${stock}`);assert.ok(g.nodes.drawer.hidden&&!g.open);controls.push([g.active,g.route,g.scroll,f.nodes.drawer.r,f.nodes.ordinary.r]);
      events=await readEvents(p);trusted(events,'click',{id:'ordinary'});notes.push({label:`ordinary-input:${stock}`,events});
    }
    // Help is an extra row in the treatment, so height can differ. Compare
    // ordinary owner/transition/layout origin, not height due to the new row.
    assert.deepEqual(controls[0].slice(0,3),controls[1].slice(0,3));assert.deepEqual(controls[0][3].slice(0,2),controls[1][3].slice(0,2));assert.deepEqual(controls[0][4],controls[1][4]);
  } else if(id==='reentry'){
    await p.click('primary');assert.equal((await p.state()).route,'#away');
    // The dummy screen has a legitimate Return control. Use a trusted Tab/Enter.
    await tabTo(p,'return');await p.key('Enter');assert.equal((await p.state()).route,'#home');
    await p.click('desktop-help');assert.ok((await p.state()).modal);
    await historyStep(p,-1);await waitFor(async()=>(await p.state()).route==='#away','Back to dummy');
    const b=await shots(p,notes,'history-back');assert.ok(!b.open);assert.ok(b.bodyOwner||b.active==='test-away-heading');
    await historyStep(p,1);await waitFor(async()=>(await p.state()).route==='#home','Forward to Home');
    const c=await shots(p,notes,'history-forward');assert.ok(!c.open);assert.ok(c.bodyOwner||c.active==='test-primary');
    await p.click('locale');const d=await shots(p,notes,'locale-change');assert.equal(d.lang,lang==='he'?'en':'he');assert.equal(d.dir,lang==='he'?'ltr':'rtl');assert.ok(!d.open&&d.route==='#home');
    await p.click('desktop-help');const e=await shots(p,notes,'translated-modal');assert.ok(e.modal&&e.focusInside&&!e.nodes.locale.hits[0]);assert.notEqual(e.nodes['help-heading'].text,b.nodes['help-heading'].text);
    await p.key('Escape');assert.equal((await p.state()).active,'test-desktop-help');
    events=await readEvents(p);trusted(events,'popstate');assert.deepEqual(events.filter(e=>e.type==='popstate').map(e=>e.view),['away','home']);trusted(events,'click',{id:'locale'});notes.push({label:'input',events});
  } else throw Error(`No coverage for ${id}`);
}

const chromeStartupFailed=Symbol('Chrome startup failed');
function startupDiagnostic(){
  const stderr=Buffer.alloc(4096);
  const pipeCodes=['ECONNRESET','EPIPE','ERR_STREAM_DESTROYED','ERR_STREAM_PREMATURE_CLOSE','ECONNABORTED','ENOTCONN'];
  const signals=['SIGABRT','SIGBUS','SIGFPE','SIGHUP','SIGILL','SIGINT','SIGKILL','SIGQUIT','SIGSEGV','SIGSYS','SIGTERM','SIGTRAP','SIGXCPU'];
  let captured=0,truncated=false,stderrReadError=false,pipeError=null,phase='before-launch',active=true;
  return {
    mark(completed){phase=completed;},
    observe(child){
      phase='launch-requested';
      if(!child.stderr)stderrReadError=true;
      else {
        child.stderr.on('data',chunk=>{
          if(!active)return;
          const count=Math.min(chunk.length,stderr.length-captured);
          if(count)chunk.copy(stderr,captured,0,count);
          captured+=count;
          if(count<chunk.length)truncated=true;
        });
        child.stderr.on('error',()=>{if(active)stderrReadError=true;});
      }
      child.stdio[3]?.on('error',e=>{if(active&&pipeError===null)pipeError=pipeCodes.includes(e?.code)?e.code:'OTHER';});
    },
    stop(){active=false;stderr.fill(0);},
    fail(child){
      const sample=stderr.subarray(0,captured).toString('utf8');
      const category=!captured?'none':
        /(?:failed to (?:move to|create) (?:a |the |new )?(?:(?:user|pid|network) )?namespace|no usable sandbox|(?:namespace|sandbox)[^\r\n]{0,100}(?:operation not permitted|permission denied))/i.test(sample)?'namespace-or-sandbox-message':
        /(?:received signal (?:4|6|7|11|31)\b|segmentation fault|illegal instruction|bus error|trace\/breakpoint trap)/i.test(sample)?'crash-message':
        /(?:out of memory|cannot allocate memory|no space left on device|resource temporarily unavailable)/i.test(sample)?'resource-message':'unclassified';
      const rawCode=child?.exitCode,rawSignal=child?.signalCode;
      const code=Number.isInteger(rawCode)&&rawCode>=0&&rawCode<=255?rawCode:null;
      const signal=rawSignal==null?null:signals.includes(rawSignal)?rawSignal:'OTHER';
      const state=signal!==null?'signal':code!==null?'exit':!child?'no-child':Number.isInteger(child.pid)&&child.pid>0?'exit-not-observed':'pid-not-observed';
      this.stop();
      emit({kind:'chrome-startup-failure',phase,pipeError,process:{state,code:state==='exit'?code:null,signal},
        stderr:{category,bytes:captured,truncated,readError:stderrReadError},cleanup:'not-started'});
      return chromeStartupFailed;
    },
  };
}

async function main(){
  const {accessSync,constants,readdirSync}=await import('node:fs');
  const {networkInterfaces}=await import('node:os');
  const text=p=>readFileSync(p,'utf8');
  const field=(body,name)=>{
    const row=body.split('\n').find(s=>s.startsWith(`${name}:`));
    assert.ok(row,`proc status lacks ${name}`);return row.slice(name.length+1).trim();
  };
  const number=(body,name)=>{const n=field(body,name);assert.match(n,/^\d+$/);return Number(n);};
  const pidChain=body=>{const a=field(body,'NSpid').split(/\s+/);assert.ok(a.every(n=>/^[1-9]\d*$/.test(n)));return a;};
  const safeStatus=body=>{
    assert.equal(number(body,'NoNewPrivs'),1);assert.match(field(body,'CapEff'),/^0+$/);
    assert.equal(number(body,'Seccomp'),2);assert.ok(number(body,'Seccomp_filters')>=1);
  };
  const outer=text('/proc/self/status');safeStatus(outer);
  assert.equal(process.getuid(),1000);assert.equal(process.getgid(),1000);
  for(const [ns,key] of [['net','PARENT_NET'],['ipc','PARENT_IPC'],['mnt','PARENT_MNT']]){
    assert.match(process.env[key],new RegExp(`^${ns}:\\[\\d+\\]$`));
    assert.notEqual(readlinkSync(`/proc/self/ns/${ns}`),process.env[key],`host ${ns} namespace`);
  }
  assert.deepEqual(readdirSync('/sys/class/net'),['lo']);
  const nets=networkInterfaces();assert.deepEqual(Object.keys(nets),['lo']);
  assert.ok(nets.lo.some(x=>x.address==='127.0.0.1')&&nets.lo.every(x=>x.internal&&['127.0.0.1','::1'].includes(x.address)));
  assert.equal(text('/proc/net/route').trim().split('\n').length,1);
  assert.ok(text('/proc/net/ipv6_route').trim().split('\n').filter(Boolean).every(s=>s.trim().split(/\s+/).at(-1)==='lo'));
  const mounts=text('/proc/self/mountinfo').trim().split('\n').map(row=>{
    const [l,r]=row.split(' - '), a=l.split(' ');return {at:a[4],opts:a[5].split(','),type:r.split(' ')[0]};
  });
  for(const at of ['/','/fixture']){const m=mounts.filter(x=>x.at===at);assert.equal(m.length,1,at);assert.ok(m[0].opts.includes('ro'),`${at} is writable`);}
  for(const at of ['/tmp','/dev/shm']){const m=mounts.filter(x=>x.at===at);assert.equal(m.length,1,at);assert.equal(m[0].type,'tmpfs');assert.ok(m[0].opts.includes('rw'));}
  const denied=(p,mode)=>{try{accessSync(p,mode);}catch(e){if(['ENOENT','EACCES','EROFS'].includes(e.code))return;throw e;}throw Error(`Unexpected access to ${p}`);};
  for(const path of ['/fixture/.git','/run/docker.sock','/var/run/docker.sock','/var/run/containerd/containerd.sock'])denied(path,constants.F_OK);
  for(const path of ['/','/fixture','/etc/hosts','/etc/hostname','/etc/resolv.conf','/home','/work','/var/tmp'])denied(path,constants.W_OK);
  for(const key of Object.keys(process.env))assert.ok(['PATH','HOME','LANG','TMPDIR','REVIEW_SHA','REVIEW_TREE','RUN_ID','RUN_ATTEMPT','REPO_ID','PIN_REPLAY','PARENT_NET','PARENT_IPC','PARENT_MNT','IMAGE_MANIFEST','IMAGE_CONFIG'].includes(key),`unexpected environment variable: ${key}`);
  assert.match(process.env.REVIEW_SHA,/^[0-9a-f]{40}$/);assert.match(process.env.REVIEW_TREE,/^[0-9a-f]{40}$/);assert.match(process.env.RUN_ID,/^[1-9]\d*$/);assert.equal(process.env.RUN_ATTEMPT,'1');assert.equal(process.env.REPO_ID,'1499324423');
  assert.deepEqual([process.platform,process.arch,process.env.HOME,process.env.TMPDIR],['linux','x64','/tmp','/tmp']);
  const image={platform:'linux/amd64',manifest:'sha256:ee15712262f017b8157421b212b12099146645f44b1bc5c0514cbbe6a229b1d0',config:'sha256:a0d7b2b49ffa0e99787a00b7ec2af46eca58020082713f002ca9f0f1cfd1a017'};
  assert.deepEqual([process.env.IMAGE_MANIFEST,process.env.IMAGE_CONFIG],[image.manifest,image.config]);
  const node={path:'/usr/bin/node',version:'v26.13.0',sha:'0adde40d1b7dfa57c8bc83cbc319758c3ec6ebba21363bb2fa752ea6b267ad1b'};
  const chrome={path:'/ms-playwright/chromium-1248/chrome-linux64/chrome',version:'156.0.8078.80',sha:'1bcad71ad1bff85955db13c6d8dd9f32374934d5a5cb079b526c46fb51f9bd97'};
  assert.deepEqual([realpathSync(process.execPath),process.version,digest(readFileSync(node.path))],[node.path,node.version,node.sha]);
  assert.deepEqual([realpathSync(chrome.path),digest(readFileSync(chrome.path))],[chrome.path,chrome.sha]);
  assert.equal(execFileSync(chrome.path,['--version'],{encoding:'utf8',timeout:6000}).trim(),`Google Chrome for Testing ${chrome.version}`);
  const args=['--headless=new','--remote-debugging-pipe','--no-startup-window','--disable-extensions','--user-data-dir=/tmp/chrome','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-component-update','--disable-sync','--no-proxy-server'];
  const diagnostic=startupDiagnostic();
  let child;
  try { child=spawn(chrome.path,args,{stdio:['ignore','ignore','pipe','pipe','pipe']}); }
  catch { throw diagnostic.fail(); }
  let startup=true;
  try{
    diagnostic.observe(child);
    const pipe=new Pipe(child), contexts=[];let pass=0,fail=0;
    const version=await pipe.send('Browser.getVersion');assert.equal(version.product,`Chrome/${chrome.version}`);
    diagnostic.mark('version-checked');
    const browserPid=child.pid;
    const processes=async()=>{
      const rows=(await pipe.send('SystemInfo.getProcessInfo')).processInfo;
      assert.deepEqual(rows.filter(p=>p.type==='browser').map(p=>p.id),[browserPid]);return rows;
    };
    assert.equal(readlinkSync(`/proc/${browserPid}/exe`),chrome.path);
    const launched=text(`/proc/${browserPid}/cmdline`).split('\0').filter(Boolean);
    assert.deepEqual(launched,[chrome.path,...args]);
    assert.deepEqual((await processes()).filter(p=>p.type==='renderer'),[],'unexpected renderer before dedicated target');
    const pageTargets=async()=>(await pipe.send('Target.getTargets')).targetInfos.filter(t=>['page','background_page','webview','iframe'].includes(t.type));
    assert.deepEqual(await pageTargets(),[],'unexpected pre-attestation page');
    diagnostic.mark('browser-identity-checked');
    const {browserContextId:attestationContext}=await pipe.send('Target.createBrowserContext');
    diagnostic.mark('context-created');
    const {targetId:sandboxID}=await pipe.send('Target.createTarget',{url:'chrome://sandbox',browserContextId:attestationContext});
    diagnostic.mark('sandbox-target-created');
    const {sessionId:sandboxSession}=await pipe.send('Target.attachToTarget',{targetId:sandboxID,flatten:true});
    diagnostic.mark('sandbox-session-attached');
    const sandbox=pageAPI(pipe,sandboxSession);
    const proof=await waitFor(()=>sandbox.ev(()=>{
      const t=document.body?.innerText??'';
      return location.href==='chrome://sandbox/'&&/Layer 1 Sandbox\s+Namespace/i.test(t)&&/PID namespaces\s+Yes/i.test(t)&&/Network namespaces\s+Yes/i.test(t)&&/Seccomp-BPF sandbox\s+Yes/i.test(t)?{layer1:'Namespace',pid:'Yes',network:'Yes',seccompBpf:'Yes'}:null;
    }),'strict Chromium sandbox attestation');
    diagnostic.mark('sandbox-page-checked');
    const pages=await pageTargets();
    assert.equal(pages.length,1);assert.deepEqual([pages[0].targetId,pages[0].browserContextId,pages[0].url],[sandboxID,attestationContext,'chrome://sandbox/']);
    const renderers=(await processes()).filter(p=>p.type==='renderer');
    assert.equal(renderers.length,1,'ambiguous live renderer for dedicated target');
    const rendererPid=renderers[0].id;
    assert.ok(Number.isSafeInteger(rendererPid)&&rendererPid>1&&rendererPid!==browserPid&&rendererPid!==process.pid);
    assert.ok(text(`/proc/${rendererPid}/cmdline`).split('\0').includes('--type=renderer'));
    const renderer=text(`/proc/${rendererPid}/status`);safeStatus(renderer);
    assert.equal(pidChain(renderer)[0],String(rendererPid));assert.ok(pidChain(renderer).length>pidChain(outer).length,'renderer lacks deeper PID namespace');
    const outerFilters=number(outer,'Seccomp_filters'),rendererFilters=number(renderer,'Seccomp_filters');
    assert.ok(rendererFilters>outerFilters,'renderer lacks a filter beyond the OCI base');
    let parent=number(renderer,'PPid');
    for(let depth=0;parent!==browserPid&&parent>1&&depth<12;depth++)parent=number(text(`/proc/${parent}/status`),'PPid');
    assert.equal(parent,browserPid,'renderer is not descended from the current pipe browser');
    const procEvidence=(body,pid)=>{
      const chain=pidChain(body);assert.equal(chain[0],String(pid));
      return {pid,pidChain:chain,seccompMode:number(body,'Seccomp'),seccompFilters:number(body,'Seccomp_filters'),capEff:field(body,'CapEff'),noNewPrivs:number(body,'NoNewPrivs')};
    };
    const proc={outer:procEvidence(outer,process.pid),renderer:procEvidence(renderer,rendererPid)};
    diagnostic.mark('renderer-checked');
    await pipe.send('Target.disposeBrowserContext',{browserContextId:attestationContext});
    startup=false;
    diagnostic.stop();
    emit({kind:'run',schema:1,repoID:process.env.REPO_ID,run:process.env.RUN_ID,attempt:1,reviewed:process.env.REVIEW_SHA,tree:process.env.REVIEW_TREE,inputs:hashes,image,node,chrome:{...chrome,product:version.product},isolation:{net:'new, lo-only',ipc:'private',root:'read-only',fixture:'read-only',uid:process.getuid(),outerFilters,rendererFilters,rendererPid,browserPid,rendererNamespaceDepth:pidChain(renderer).length,outerNamespaceDepth:pidChain(outer).length,proof,proc}});
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    origin=`http://127.0.0.1:${server.address().port}`;
    async function setup(lang,w,h,opt={}){
      // Only one browser context is live at a time. Never reuse fixture state.
      while(contexts.length)await pipe.send('Target.disposeBrowserContext',{browserContextId:contexts.pop()});
      const {browserContextId}=await pipe.send('Target.createBrowserContext');contexts.push(browserContextId);
      const {targetId}=await pipe.send('Target.createTarget',{url:'about:blank',browserContextId});
      const {sessionId}=await pipe.send('Target.attachToTarget',{targetId,flatten:true});
      let error;
      pipe.handlers.push(m=>{if(m.sessionId!==sessionId)return;
        if(m.method==='Runtime.exceptionThrown'){error=m.params.exceptionDetails.text;unexpected.push('browser runtime exception');}
        if(m.method==='Network.requestWillBeSent'&&!m.params.request.url.startsWith(`${origin}/`))unexpected.push('non-loopback browser request');
      });
      const p=pageAPI(pipe,sessionId);await p.send('Page.enable');await p.send('Runtime.enable');await p.send('Network.enable');await p.send('Page.bringToFront');
      await p.send('Page.addScriptToEvaluateOnNewDocument',{source:`(${track.toString()})();`});await p.resize(w,h);
      const q=new URLSearchParams({lang,stock:opt.stock?'1':'0',blocked:opt.blocked?'1':'0'});
      const nav=await p.send('Page.navigate',{url:`${origin}/?${q}`});assert.ok(!nav.errorText,nav.errorText);
      await waitFor(()=>p.ev(()=>document.getElementById('test-return')!==null),'client loaded');await p.frame();
      const state=p.state;p.state=async()=>{if(error)throw Error(error);if(unexpected.length)throw Error(unexpected.join(', '));return state();};
      return p;
    }
    for(const [id,w,h] of cases)for(const lang of ['en','he']){
      const notes=[];
      try{await exercise(id,lang,w,h,setup,notes);assert.deepEqual(unexpected,[]);pass++;emit({kind:'case',id,lang,verdict:'PASS',notes});}
      catch(e){fail++;emit({kind:'case',id,lang,verdict:'FAIL',reason:String(e.message),notes});}
    }
    emit({kind:'totals',expected:12,pass,fail,unexpected});assert.equal(pass,12);assert.equal(fail,0);assert.deepEqual(unexpected,[]);
  }catch(error){
    if(startup)throw diagnostic.fail(child);
    throw error;
  }finally{
    child.kill();server.closeAllConnections();server.close();
  }
}
main().catch(e=>{if(e!==chromeStartupFailed)emit({kind:'fatal',reason:e.message});process.exitCode=1;});
