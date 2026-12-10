// Buzzstride Team Board: PDF work report (A4, colour, Metricool-style)
// Cover → Summary with KPIs vs previous period → charts → clients / team → detail tables → photo gallery.
const INK=[9,11,3],LIME=[209,251,1],PAPER=[247,249,238],LINE=[226,230,212],MUTE=[100,103,90],MUTE2=[150,154,138],WHITE=[255,255,255],DEEP=[27,30,16],
  LG1=[244,255,184],LG2=[221,247,194],RED=[214,64,36],GREEN=[38,128,52];
const CAT_COL={oth:[255,146,92],cre:[160,198,0],ugc:[64,168,235],ai:[236,108,186],plan:[240,174,40],acc:[60,182,110],del:[140,108,236]};
const CAT_TINT={oth:[255,234,220],cre:[240,255,186],ugc:[222,242,255],ai:[255,231,246],plan:[255,243,210],acc:[226,247,231],del:[238,232,255]};
const ST={done:['Done',[60,182,110],WHITE],doing:['In progress',[240,174,40],INK],todo:['To do',[226,230,212],INK],late:['Late',[214,64,36],WHITE]};
const W=210,H=297,M=14,CW=W-2*M;

/* ---------- small helpers ---------- */
const pad=n=>String(n).padStart(2,'0');
const ds=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const dObj=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,(m||1)-1,d||1)};
const addD=(s,k)=>{const d=dObj(s);d.setDate(d.getDate()+k);return ds(d)};
const nDays=(a,b)=>Math.round((dObj(b)-dObj(a))/864e5)+1;
const monthsIn=(a,b)=>{const o=[];let d=dObj(a.slice(0,7)+'-01');const e=dObj(b);while(d<=e){o.push(`${d.getFullYear()}-${pad(d.getMonth()+1)}`);d=new Date(d.getFullYear(),d.getMonth()+1,1)}return o};
const lastOfMonth=s=>{const d=dObj(s);return ds(new Date(d.getFullYear(),d.getMonth()+1,0))};
const isFullMonth=(a,b)=>a.slice(8)==='01'&&b===lastOfMonth(a);
const fLong=s=>dObj(s).toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
const fShort=s=>dObj(s).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const fDay=s=>dObj(s).toLocaleDateString('en-GB',{weekday:'short',day:'numeric',month:'short'});
const hm=t=>t?new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):'–';
const hfmt=ms=>{const m=Math.round((ms||0)/6e4);return `${Math.floor(m/60)}h ${pad(m%60)}m`};
const num=n=>Number(n||0).toLocaleString('en-PK');
export function periodLabel(a,b){if(a===b)return dObj(a).toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  if(isFullMonth(a,b))return dObj(a).toLocaleDateString('en-GB',{month:'long',year:'numeric'});
  const A=dObj(a),B=dObj(b);return `${fShort(a)}${A.getFullYear()!==B.getFullYear()?' '+A.getFullYear():''} – ${fLong(b)}`}
function prevRange(a,b){if(isFullMonth(a,b)){const d=dObj(a);const p=new Date(d.getFullYear(),d.getMonth()-1,1);const pa=ds(p);return[pa,lastOfMonth(pa)]}
  const n=nDays(a,b);return[addD(a,-n),addD(a,-1)]}
const units=t=>{const tg=Math.max(1,+t.target||1);return{tg,n:t.status==='done'?tg:Math.min(tg,Math.max(0,+t.doneN||0))}};
const OKCH=new Set('“”‘’–—…•€'.split(''));
function T(s){s=String(s??'');let o='',drop=0;for(const ch of s){const c=ch.codePointAt(0);if(c<256||OKCH.has(ch))o+=ch;else if(c>=0x600&&c<=0x6FF)drop++}o=o.replace(/\s+/g,' ').trim();if(drop>2)o=(o?o+' ':'')+'[Urdu text]';return o}
const wifiMs=sl=>{let t=0;for(let i=1;i<sl.length;i++){const d=sl[i]-sl[i-1];if(d<=12*60e3)t+=d}return sl.length?t+2*60e3:0};
const delta=(c,p)=>p?Math.round((c-p)/p*100):(c?null:0);

function loadJsPDF(){if(window.jspdf)return Promise.resolve(window.jspdf);
  return new Promise((res,rej)=>{const s=document.createElement('script');s.src='./jspdf.min.js?v=4.2.1';s.onload=()=>res(window.jspdf);s.onerror=()=>rej(new Error('Could not load the PDF tool. Check the internet.'));document.head.appendChild(s)})}
const IMC=new Map();
function img(src,max=260,type='png'){if(!src)return Promise.resolve(null);const k=src.slice(0,80)+src.length+max+type;if(IMC.has(k))return IMC.get(k);
  const p=new Promise(r=>{const i=new Image();i.onload=()=>{try{const s=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.width*s));c.height=Math.max(1,Math.round(i.height*s));const x=c.getContext('2d');if(type==='jpeg'){x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height)}x.drawImage(i,0,0,c.width,c.height);r({d:c.toDataURL(type==='jpeg'?'image/jpeg':'image/png',.82),w:c.width,h:c.height,f:type==='jpeg'?'JPEG':'PNG'})}catch(e){r(null)}};i.onerror=()=>r(null);i.src=src});
  IMC.set(k,p);return p}
async function grab(F,col,months){const out=[];for(let i=0;i<months.length;i+=10){try{const s=await F.getDocs(F.query(F.collection(F.db,col),F.where('month','in',months.slice(i,i+10))));s.forEach(d=>out.push({id:d.id,...d.data()}))}catch(e){console.warn('report: could not read',col,e?.code||e)}}return out}

/* ---------- numbers ---------- */
function crunch(raw,a,b,client){const inR=d=>d&&d>=a&&d<=b,cf=x=>!client||x.client===client;
  const tDay=t=>t.due||(t.doneAt?ds(new Date(t.doneAt)):'');
  const S={tasks:raw.tasks.filter(t=>cf(t)&&inR(tDay(t))),logs:raw.logs.filter(l=>cf(l)&&inR(l.date)),ups:raw.ups.filter(u=>cf(u)&&inR(u.date)),
    dsp:raw.dsp.filter(p=>cf(p)&&inR(p.date)),disp:raw.disp.filter(p=>cf(p)&&inR(p.date)),inv:raw.inv.filter(v=>cf(v)&&inR(v.date)),
    att:raw.att.filter(r=>inR(String(r.id).slice(0,10))),lv:raw.lv.filter(r=>inR(r.date||String(r.id).slice(0,10)))};
  let ud=0,ut=0;for(const t of S.tasks){const u=units(t);ud+=u.n;ut+=u.tg}
  const ppl=new Set([...S.logs.map(l=>l.by),...S.ups.map(u=>u.by),...S.tasks.filter(t=>t.status==='done').map(t=>t.by||t.who)].filter(Boolean));
  const days=new Set([...S.logs.map(l=>l.date),...S.ups.map(u=>u.date),...S.disp.map(p=>p.date),...S.tasks.filter(t=>t.doneAt).map(t=>ds(new Date(t.doneAt)))]);
  S.k={tasks:S.tasks.length,done:S.tasks.filter(t=>t.status==='done').length,ud,ut,pct:ut?Math.round(ud/ut*100):0,pieces:S.logs.reduce((s,l)=>s+(+l.n||0),0),
    entries:S.logs.length,ups:S.ups.length,parcels:S.disp.reduce((s,p)=>s+(+p.count||0),0),lists:S.dsp.length,people:ppl.size,days:days.size};
  return S}

/* ---------- the builder ---------- */
export async function buildReport(ctx,o,progress=()=>{}){
  progress('Loading the PDF tool…');const {jsPDF}=await loadJsPDF();
  const [pa,pb]=prevRange(o.from,o.to),months=monthsIn(pa,o.to),F=ctx.F;
  progress('Collecting the data…');
  const [tasks,logs,ups,dsp,disp,att0,lv,inv,wf0,pf]=await Promise.all([grab(F,'tasks',months),grab(F,'worklog',months),grab(F,'uploads',months),grab(F,'dspPhotos',months),grab(F,'dispatch',months),
    o.sec.team?grab(F,'attendance',monthsIn(o.from,o.to)):[],o.sec.team?grab(F,'leaves',monthsIn(o.from,o.to)):[],o.sec.bill&&ctx.canBill?grab(F,'invoices',monthsIn(o.from,o.to)):[],o.sec.team?grab(F,'wifiseen',monthsIn(o.from,o.to)):[],o.sec.team?grab(F,'phoneseen',monthsIn(o.from,o.to)):[]]);
  const wfm=new Map();for(const w of [...wf0,...pf]){const e=wfm.get(w.id);if(e)e.slots=[...(e.slots||[]),...(w.slots||[])];else wfm.set(w.id,{...w,slots:[...(w.slots||[])]})}const wf=[...wfm.values()];
  // office Wi-Fi checker minutes are the most reliable record: merge them into attendance
  const am=new Map(att0.map(r=>[r.id,{...r}]));for(const w of wf){const sl=[...new Set((w.slots||[]).map(Number).filter(Boolean))].sort((a,b)=>a-b);if(!sl.length)continue;const r=am.get(w.id);
    if(r){r.in=Math.min(r.in||sl[0],sl[0]);r.last=Math.max(r.last||0,sl[sl.length-1]);r.wslots=sl}else am.set(w.id,{id:w.id,u:w.u,date:w.date,month:w.month,in:sl[0],last:sl[sl.length-1],wslots:sl})}
  const att=[...am.values()];
  const raw={tasks,logs,ups,dsp,disp,att,lv,inv},C=crunch(raw,o.from,o.to,o.client),P=crunch(raw,pa,pb,o.client);
  const members=ctx.members,clients=ctx.clients,mName=u=>T(members[u]?.name||u||'–'),cName=id=>T(clients[id]?.name||id||'–'),catName=k=>T(ctx.catName(k));
  const who=o.client?cName(o.client):'All clients',period=periodLabel(o.from,o.to),single=o.from===o.to,len=nDays(o.from,o.to);
  const kind=single?'Daily report':isFullMonth(o.from,o.to)?'Monthly report':'Work report';

  progress('Preparing logos and photos…');
  const logoSrc=id=>{const s=clients[id]?.logo;return s&&/^(data:image\/|lg-[a-z0-9-]+\.png$)/.test(s)?s:''};
  const usedClients=[...new Set([...C.tasks,...C.logs,...C.ups,...C.disp,...C.dsp,...C.inv].map(x=>x.client).filter(Boolean))];
  if(o.client&&!usedClients.includes(o.client))usedClients.push(o.client);
  const LG={};await Promise.all(usedClients.map(async id=>{LG[id]=await img(logoSrc(id),200)}));
  const AV={};await Promise.all(Object.keys(members).map(async u=>{const p=members[u]?.photo;AV[u]=p&&/^data:image\//.test(p)?await img(p,160,'jpeg'):null}));
  const BZ=await img('logo.png',256);

  const doc=new jsPDF({unit:'mm',format:'a4',compress:true});
  doc.setProperties({title:`${kind} · ${who} · ${period}`,subject:'Buzzstride Team Board work report',author:'Buzzstride Digital',creator:'Buzzstride Team Board'});
  const GS=op=>new doc.GState({opacity:op});
  const font=(sz,st='normal',col=INK)=>{doc.setFont('helvetica',st);doc.setFontSize(sz);doc.setTextColor(...col)};
  const fit=(s,w)=>{s=T(s);if(doc.getTextWidth(s)<=w)return s;while(s.length>1&&doc.getTextWidth(s+'…')>w)s=s.slice(0,-1);return s.trimEnd()+'…'};
  const fill=c=>doc.setFillColor(...c),stroke=c=>doc.setDrawColor(...c);
  const rr=(x,y,w,h,r,c)=>{fill(c);doc.roundedRect(x,y,w,h,r,r,'F')};
  const put=(im,x,y,w,h)=>{if(im)try{doc.addImage(im.d,im.f,x,y,w,h,undefined,'FAST')}catch(e){}};
  const clipRound=(x,y,w,h,r,fn)=>{doc.saveGraphicsState();doc.roundedRect(x,y,w,h,r,r,null);doc.clip();doc.discardPath();fn();doc.restoreGraphicsState()};
  const cover=(im,x,y,w,h)=>{if(!im)return;const s=Math.max(w/im.w,h/im.h),iw=im.w*s,ih=im.h*s;put(im,x+(w-iw)/2,y+(h-ih)/2,iw,ih)};
  const avatar=(u,cx,cy,r)=>{const im=AV[u];if(im){doc.saveGraphicsState();doc.circle(cx,cy,r,null);doc.clip();doc.discardPath();cover(im,cx-r,cy-r,2*r,2*r);doc.restoreGraphicsState()}
    else{fill(LIME);doc.circle(cx,cy,r,'F');font(r*2.2,'bold',INK);doc.text(T(members[u]?.name||u||'?').slice(0,1).toUpperCase(),cx,cy+r*.38,{align:'center'})}};
  const clogo=(id,x,y,s)=>{const im=LG[id];if(im){clipRound(x,y,s,s,s*.22,()=>cover(im,x,y,s,s))}else{rr(x,y,s,s,s*.22,LG2);font(s*1.6,'bold',INK);doc.text(cName(id).slice(0,1),x+s/2,y+s*.68,{align:'center'})}};
  let y=0;
  const chrome=()=>{fill(INK);doc.rect(0,0,W,17,'F');fill(LIME);doc.rect(0,17,W,1.1,'F');put(BZ,M,3.6,9.6,9.6);
    font(10.5,'bold',WHITE);doc.text('buzzstride',M+12.5,8.6);font(6.6,'normal',[168,171,156]);doc.text('TEAM BOARD  ·  '+kind.toUpperCase(),M+12.5,12.6);
    font(9.5,'bold',LIME);doc.text(fit(who,92),W-M,8.6,{align:'right'});font(7.8,'normal',[214,218,200]);doc.text(fit(period,92),W-M,12.6,{align:'right'});y=27};
  const page=()=>{doc.addPage();chrome()};
  const need=h=>{if(y+h>H-17)page()};
  const sec=(title,sub)=>{need(26);fill(LIME);doc.roundedRect(M,y,3.4,10,1.4,1.4,'F');font(15,'bold',INK);doc.text(T(title),M+6.5,y+7.2);
    if(sub){font(8.2,'normal',MUTE);doc.text(fit(sub,CW-8),M+6.5,y+12.6)}y+=sub?18:14};
  const note=s=>{font(7.6,'italic',MUTE2);doc.text(fit(s,CW),M,y+3);y+=6};

  /* ===== cover ===== */
  fill(INK);doc.rect(0,0,W,H,'F');
  doc.setGState(GS(.13));fill(LIME);doc.circle(W+6,-6,96,'F');doc.setGState(GS(.07));doc.circle(-26,H-58,72,'F');doc.setGState(GS(1));
  doc.setGState(GS(.22));fill(LIME);for(let i=0;i<9;i++)for(let j=0;j<5;j++)doc.circle(W-M-2-i*5,64+j*5,.55,'F');doc.setGState(GS(1));
  put(BZ,M,M+2,20,20);font(17,'bold',WHITE);doc.text('buzzstride',M+25,M+11.5);font(8.5,'normal',[168,171,156]);doc.text('digital agency  ·  Team Board',M+25,M+17.5);
  rr(M,84,40,9,4.5,LIME);font(8.5,'bold',INK);doc.text(kind.toUpperCase(),M+20,89.9,{align:'center'});
  font(38,'bold',WHITE);if(single||isFullMonth(o.from,o.to)){doc.text(single?'Daily':'Monthly',M,114);doc.text('work report',M,129)}else{doc.text('Work',M,114);doc.text('report',M,129)}
  rr(M,144,30,30,7,WHITE);if(o.client)clogo(o.client,M+3,147,24);else{put(BZ,M+3,147,24,24)}
  font(22,'bold',LIME);const wl=doc.splitTextToSize(T(who),CW-40);doc.text(wl.slice(0,2),M+37,o.client?156:156);
  font(9,'normal',[200,204,188]);doc.text(o.client?'Client report':`${usedClients.length} client${usedClients.length===1?'':'s'} in this report`,M+37,wl.length>1?172:164);
  font(13,'bold',WHITE);doc.text(T(period),M,190);font(8.5,'normal',[168,171,156]);doc.text(`Compared with ${T(periodLabel(pa,pb))}`,M,196.5);
  // tilted lime band, like the app
  const by1=222,by2=207,bh=15;fill(LIME);doc.lines([[W+20,by2-by1],[0,bh],[-(W+20),by1-by2],[0,-bh]],-10,by1,[1,1],'F',true);
  const ang=Math.atan((by1-by2)/(W+20))*180/Math.PI;font(10,'bold',INK);
  doc.text('SOCIAL CREATIVES  ·  UGC VIDEOS  ·  AI VIDEOS  ·  PLANNING  ·  DELIVERY  ·  BUILT FOR TOMORROW  ·  SOCIAL CREATIVES',-4,by1+9.6,{angle:ang});
  const teas=[[C.k.done,'tasks done'],[C.k.pieces,'pieces of work logged'],[C.k.ups,'screenshots & photos'],[C.k.parcels,'parcels dispatched']];
  teas.forEach(([v,l],i)=>{const x=M+i*(CW/4);font(24,'bold',LIME);doc.text(num(v),x,250);font(7.8,'normal',[200,204,188]);doc.text(doc.splitTextToSize(l,CW/4-6),x,256)});
  stroke([60,64,48]);doc.setLineWidth(.3);doc.line(M,272,W-M,272);
  font(7.8,'normal',[150,154,138]);doc.text(`Prepared by Buzzstride Digital  ·  buzzstridedigital.com`,M,279);
  doc.text(`Generated ${new Date().toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})}`,W-M,279,{align:'right'});

  /* ===== summary ===== */
  page();
  sec('Summary',`${period}  ·  arrows compare with ${periodLabel(pa,pb)}`);
  const tiles=[
    {l:'Tasks done',v:num(C.k.done),s:`of ${num(C.k.tasks)} tasks planned`,d:delta(C.k.done,P.k.done),bg:LG1},
    {l:'Completion',v:C.k.pct+'%',s:`${num(C.k.ud)} of ${num(C.k.ut)} pieces`,d:C.k.ut&&P.k.ut?C.k.pct-P.k.pct:null,pts:true,bg:INK,dark:true},
    {l:'Work logged',v:num(C.k.pieces),s:`${num(C.k.entries)} entries by the team`,d:delta(C.k.pieces,P.k.pieces),bg:LG2},
    {l:'Uploads',v:num(C.k.ups),s:'screenshots and photos',d:delta(C.k.ups,P.k.ups),bg:CAT_TINT.ugc},
    {l:'Parcels',v:num(C.k.parcels),s:`${num(C.k.lists)} dispatch list photo${C.k.lists===1?'':'s'}`,d:delta(C.k.parcels,P.k.parcels),bg:CAT_TINT.del},
    {l:'Active',v:num(C.k.people),s:`people  ·  ${C.k.days} active day${C.k.days===1?'':'s'}`,d:delta(C.k.people,P.k.people),bg:CAT_TINT.oth}];
  const tw=(CW-2*5)/3,th=28;
  tiles.forEach((t,i)=>{const x=M+(i%3)*(tw+5),yy=y+Math.floor(i/3)*(th+5);rr(x,yy,tw,th,4,t.bg);
    font(7.2,'bold',t.dark?LIME:MUTE);doc.text(t.l.toUpperCase(),x+5,yy+7.4);font(22,'bold',t.dark?WHITE:INK);doc.text(t.v,x+5,yy+18.6);
    font(7.4,'normal',t.dark?[190,194,176]:MUTE);doc.text(fit(t.s,tw-10),x+5,yy+24.2);
    if(t.d!==null&&t.d!==undefined){const up=t.d>=0,txt=(up?'+':'')+t.d+(t.pts?' pts':'%');font(7,'bold');const pw=doc.getTextWidth(txt)+8.5,px=x+tw-pw-4,py=yy+3.6;
      rr(px,py,pw,5.6,2.8,t.d===0?(t.dark?DEEP:WHITE):up?(t.dark?LIME:[214,245,200]):[255,222,214]);const col=t.d===0?MUTE:up?(t.dark?INK:GREEN):RED;fill(col);
      if(t.d>0)doc.triangle(px+2.4,py+3.9,px+5.2,py+3.9,px+3.8,py+1.6,'F');else if(t.d<0)doc.triangle(px+2.4,py+1.7,px+5.2,py+1.7,px+3.8,py+4,'F');else doc.rect(px+2.4,py+2.5,2.8,.6,'F');
      font(7,'bold',col);doc.text(txt,px+6.4,py+4)}});
  y+=2*th+5+8;

  // completion ring + highlights
  need(56);const ry=y,rw=60;rr(M,ry,rw,52,4,PAPER);font(9,'bold',INK);doc.text('Task completion',M+5,ry+8);
  const cx=M+rw/2,cy=ry+29,R0=13;doc.setLineWidth(5.2);stroke([226,230,212]);doc.circle(cx,cy,R0,'S');
  if(C.k.pct>0){stroke([150,190,0]);doc.setLineCap('round');const n=Math.max(6,Math.ceil(C.k.pct*.9)),pts=[];for(let i=0;i<=n;i++){const a=-Math.PI/2+2*Math.PI*Math.min(.9999,C.k.pct/100)*i/n;pts.push([cx+R0*Math.cos(a),cy+R0*Math.sin(a)])}
    doc.lines(pts.slice(1).map((p,i)=>[p[0]-pts[i][0],p[1]-pts[i][1]]),pts[0][0],pts[0][1],[1,1],'S',false);doc.setLineCap('butt')}
  font(15,'bold',INK);doc.text(C.k.pct+'%',cx,cy+2,{align:'center'});font(6.6,'normal',MUTE);doc.text('done',cx,cy+6,{align:'center'});
  font(7.2,'normal',MUTE);doc.text(`${num(C.k.ud)} done  ·  ${num(Math.max(0,C.k.ut-C.k.ud))} left`,cx,ry+48.5,{align:'center'});
  const hx=M+rw+5,hw=CW-rw-5;rr(hx,ry,hw,52,4,INK);fill(LIME);doc.circle(hx+7,ry+7.6,1.6,'F');font(9.5,'bold',LIME);doc.text('Highlights',hx+11,ry+8.8);
  const byDay={},byClient={},byPerson={};
  for(const l of C.logs){byDay[l.date]=(byDay[l.date]||0)+(+l.n||0);byClient[l.client]=(byClient[l.client]||0)+(+l.n||0);byPerson[l.by]=(byPerson[l.by]||0)+(+l.n||0)}
  for(const t of C.tasks.filter(t=>t.status==='done')){const d=t.doneAt?ds(new Date(t.doneAt)):t.due;byDay[d]=(byDay[d]||0)+1;byClient[t.client]=(byClient[t.client]||0)+1;const p=t.by||t.who;if(p)byPerson[p]=(byPerson[p]||0)+1}
  const top=o=>Object.entries(o).filter(([k])=>k&&k!=='undefined').sort((a,b)=>b[1]-a[1])[0];
  const hl=[];const bd=top(byDay),bc=top(byClient),bp=top(byPerson);
  if(bd&&!single)hl.push(`Busiest day: ${fDay(bd[0])}, with ${bd[1]} pieces of work and tasks done.`);
  if(bc&&!o.client)hl.push(`Most work went to ${cName(bc[0])}: ${bc[1]} pieces and tasks.`);
  if(bp)hl.push(`Top performer: ${mName(bp[0])}, with ${bp[1]} pieces and tasks.`);
  if(C.k.ut)hl.push(`${C.k.pct}% of planned work is finished${P.k.ut?` (${C.k.pct-P.k.pct>=0?'+':''}${C.k.pct-P.k.pct} points vs before)`:''}.`);
  if(C.k.parcels)hl.push(`${num(C.k.parcels)} parcels went out${P.k.parcels?`, ${delta(C.k.parcels,P.k.parcels)>=0?'up':'down'} ${Math.abs(delta(C.k.parcels,P.k.parcels))}% on before`:''}.`);
  if(!hl.length)hl.push('No work was recorded in this period yet.');
  let hy=ry+16;for(const h of hl.slice(0,4)){font(8.2,'normal',WHITE);const ls=doc.splitTextToSize(T(h),hw-16).slice(0,2);fill(LIME);doc.rect(hx+6,hy-2.3,1.6,1.6,'F');doc.text(ls,hx+10,hy);hy+=ls.length*3.9+2.4}
  y=ry+52+9;

  // work by day
  if(!single){const days=[];if(len<=62){for(let i=0;i<len;i++)days.push(addD(o.from,i))}
    const keyOf=len<=62?(d=>d):(d=>d.slice(0,7)),labels=len<=62?days:monthsIn(o.from,o.to);
    const a1=labels.map(()=>0),a2=labels.map(()=>0),ix=new Map(labels.map((k,i)=>[k,i]));
    for(const l of C.logs){const i=ix.get(keyOf(l.date));if(i!==undefined)a1[i]+=+l.n||0}
    for(const t of C.tasks.filter(t=>t.status==='done')){const d=t.doneAt?ds(new Date(t.doneAt)):t.due,i=ix.get(keyOf(d));if(i!==undefined)a2[i]+=1}
    need(70);sec(len<=62?'Work by day':'Work by month','Pieces of work logged and tasks finished');
    const cx0=M+9,cw=CW-9,ch=44,cy0=y,mx=Math.max(1,...a1.map((v,i)=>v+a2[i])),step=Math.max(1,Math.ceil(mx/4)),top=step*4;
    font(6.6,'normal',MUTE2);stroke(LINE);doc.setLineWidth(.2);
    for(let g=0;g<=4;g++){const gy=cy0+ch-ch*g/4;doc.line(cx0,gy,cx0+cw,gy);doc.text(String(step*g),cx0-2,gy+1.1,{align:'right'})}
    const bw=cw/labels.length,bar=Math.min(9,bw*.62),every=labels.length>40?5:labels.length>20?2:1;
    labels.forEach((k,i)=>{const x=cx0+bw*i+(bw-bar)/2,h1=ch*a1[i]/top,h2=ch*a2[i]/top;
      if(h1>0){fill(INK);doc.rect(x,cy0+ch-h1,bar,h1,'F')}if(h2>0){fill([160,198,0]);doc.rect(x,cy0+ch-h1-h2,bar,h2,'F')}
      if(i%every===0||i===labels.length-1){font(6.2,'normal',MUTE);doc.text(len<=62?String(dObj(k).getDate()):dObj(k+'-01').toLocaleDateString('en-GB',{month:'short'}),x+bar/2,cy0+ch+4,{align:'center'})}});
    const ly=cy0+ch+9;fill(INK);doc.rect(M+9,ly-2.4,3,3,'F');font(7.4,'normal',MUTE);doc.text('Work logged (pieces)',M+13.5,ly);fill([160,198,0]);doc.rect(M+52,ly-2.4,3,3,'F');doc.text('Tasks finished',M+56.5,ly);
    y=ly+8}

  const catRows=ctx.CATS.map(c=>({label:catName(c.k),c1:CAT_COL[c.k]||INK,c2:[200,204,188],v:[C.logs.filter(l=>l.cat===c.k).reduce((s,l)=>s+(+l.n||0),0),C.tasks.filter(t=>t.cat===c.k&&t.status==='done').length],
    icon:(x,yy,s)=>{rr(x,yy,s,s,1.8,CAT_TINT[c.k]||LG2);fill(CAT_COL[c.k]||INK);doc.circle(x+s/2,yy+s/2,s*.2,'F')}})).filter(r=>r.v[0]||r.v[1]);
  if(catRows.length){need(30);sec('Work by type','Pieces logged (colour) and tasks finished (grey) for each kind of work');
    const mx=Math.max(1,...catRows.flatMap(r=>r.v));const lw=56,bx=M+lw+4,bwid=CW-lw-18;
    for(const r of catRows){need(11);const yy=y;r.icon(M,yy+.6,7.4);font(8.2,'bold',INK);doc.text(fit(r.label,lw-10),M+10,yy+5.2);
      r.v.forEach((v,j)=>{const by=yy+1+j*3.8,bl=bwid*v/mx;fill(j?r.c2:r.c1);if(bl>0)doc.roundedRect(bx,by,Math.max(1.2,bl),2.9,1.2,1.2,'F');else{fill(LINE);doc.rect(bx,by,1,2.9,'F')}font(6.8,'bold',MUTE);doc.text(String(v),bx+Math.max(1.2,bl)+1.6,by+2.4)});y+=10.4}
    y+=4}

  /* ===== tables ===== */
  const rowsMax=o.rows||0;
  function table(cols,rows,opt={}){const rh=opt.rh||8,tot=rows.length,list=rowsMax?rows.slice(0,rowsMax):rows;
    const head=()=>{fill(INK);doc.roundedRect(M,y,CW,7.4,2,2,'F');doc.rect(M,y+3,CW,4.4,'F');let x=M;font(6.9,'bold',LIME);
      for(const c of cols){const tx=c.al==='r'?x+c.w-2.6:x+2.6;doc.text(c.h.toUpperCase(),tx,y+4.9,{align:c.al==='r'?'right':'left'});x+=c.w}y+=7.4};
    need(7.4+rh*Math.min(3,list.length||1));head();
    if(!list.length){fill(PAPER);doc.rect(M,y,CW,rh,'F');font(8,'italic',MUTE2);doc.text(opt.empty||'Nothing in this period.',M+3,y+rh/2+1.2);y+=rh+6;return}
    list.forEach((r,ri)=>{if(y+rh>H-17){page();head()}fill(ri%2?WHITE:PAPER);doc.rect(M,y,CW,rh,'F');let x=M;
      cols.forEach((c,ci)=>{const v=r[ci],ty=y+rh/2+1.25;
        if(c.t==='client'){if(v){clogo(v,x+2,y+(rh-5.2)/2,5.2);font(7.8,'bold',INK);doc.text(fit(cName(v),c.w-10),x+8.6,ty)}}
        else if(c.t==='person'){if(v){avatar(v,x+4.6,y+rh/2,2.6);font(7.8,'normal',INK);doc.text(fit(mName(v),c.w-10),x+8.6,ty)}}
        else if(c.t==='cat'){if(v){fill(CAT_COL[v]||INK);doc.circle(x+3.6,y+rh/2,1.25,'F');font(7.6,'normal',INK);doc.text(fit(catName(v),c.w-7),x+6.2,ty)}}
        else if(c.t==='pill'){const s=ST[v]||ST.todo;font(6.6,'bold',s[2]);const pw=Math.min(c.w-4,doc.getTextWidth(s[0])+5);rr(x+2,y+(rh-4.6)/2,pw,4.6,2.3,s[1]);doc.text(s[0],x+2+pw/2,y+rh/2+.85,{align:'center'})}
        else{font(7.8,c.b?'bold':'normal',c.mute?MUTE:INK);const s=fit(v,c.w-5.2);doc.text(s,c.al==='r'?x+c.w-2.6:x+2.6,ty,{align:c.al==='r'?'right':'left'})}
        x+=c.w});y+=rh});
    if(opt.total){fill(LG1);doc.rect(M,y,CW,rh,'F');let x=M;opt.total.forEach((v,ci)=>{const c=cols[ci];font(7.8,'bold',INK);if(v!=null&&v!=='')doc.text(fit(v,c.w-5),c.al==='r'?x+c.w-2.6:x+2.6,y+rh/2+1.25,{align:c.al==='r'?'right':'left'});x+=c.w});y+=rh}
    if(tot>list.length){y+=1;note(`+ ${tot-list.length} more not shown. Choose "All rows" when you export to see everything.`)}else y+=6}

  // clients (all-client report)
  if(!o.client){const ids=usedClients.slice().sort((a,b)=>(clients[a]?.order??99)-(clients[b]?.order??99)||cName(a).localeCompare(cName(b)));
    const rows=ids.map(id=>{const t=C.tasks.filter(x=>x.client===id);let d=0,u=0;for(const x of t){const q=units(x);d+=q.n;u+=q.tg}
      return [id,`${t.filter(x=>x.status==='done').length} / ${t.length}`,u?Math.round(d/u*100)+'%':'–',String(C.logs.filter(x=>x.client===id).reduce((s,l)=>s+(+l.n||0),0)),String(C.ups.filter(x=>x.client===id).length),String(C.disp.filter(x=>x.client===id).reduce((s,p)=>s+(+p.count||0),0))]});
    if(ids.length){need(40);sec('Clients',`Work for each client in ${period}`);
      table([{h:'Client',w:62,t:'client'},{h:'Tasks done',w:26,al:'r'},{h:'Completion',w:24,al:'r',b:1},{h:'Logged',w:24,al:'r'},{h:'Uploads',w:22,al:'r'},{h:'Parcels',w:24,al:'r'}],rows,
        {rh:8.6,total:['Total',`${C.k.done} / ${C.k.tasks}`,C.k.pct+'%',String(C.k.pieces),String(C.k.ups),String(C.k.parcels)]})}}

  // team
  {const ids=Object.keys(members).filter(u=>!members[u]?.admin||C.logs.some(l=>l.by===u)||C.ups.some(x=>x.by===u)||C.tasks.some(t=>(t.by||t.who)===u&&t.status==='done'))
     .filter(u=>!o.client||C.logs.some(l=>l.by===u)||C.ups.some(x=>x.by===u)||C.tasks.some(t=>t.who===u||t.by===u))
     .sort((a,b)=>(members[a]?.order??9)-(members[b]?.order??9)||mName(a).localeCompare(mName(b)));
   if(ids.length){need(40);sec('Team',o.client?`Who worked on ${who}`:'Work by each person');
     table([{h:'Person',w:52,t:'person'},{h:'Role',w:44,mute:1},{h:'Tasks done',w:24,al:'r'},{h:'Logged',w:20,al:'r',b:1},{h:'Uploads',w:20,al:'r'},{h:'Parcels',w:22,al:'r'}],
       ids.map(u=>[u,T(members[u]?.title||members[u]?.role||''),`${C.tasks.filter(t=>(t.by||t.who)===u&&t.status==='done').length} / ${C.tasks.filter(t=>t.who===u).length}`,
         String(C.logs.filter(l=>l.by===u).reduce((s,l)=>s+(+l.n||0),0)),String(C.ups.filter(x=>x.by===u).length),String(C.disp.filter(p=>p.by===u).reduce((s,p)=>s+(+p.count||0),0))]),{rh:8.6})}}

  // attendance
  if(o.sec.team&&!o.client){const ids=Object.keys(members).filter(u=>!members[u]?.admin).sort((a,b)=>(members[a]?.order??9)-(members[b]?.order??9));
    const today=ds(new Date()),OFF=ctx.OFFICE,wds=[];for(let i=0;i<len;i++){const d=addD(o.from,i);if(d<=today&&OFF[dObj(d).getDay()])wds.push(d)}
    const rows=ids.map(u=>{let pr=0,late=0,tot=0,si=0,so=0,no=0;const lvN=C.lv.filter(r=>String(r.id).endsWith('_'+u)||r.u===u||r.by===u).length;
      for(const r of C.att.filter(r=>String(r.id).slice(11)===u)){if(!r.in)continue;pr++;const a=new Date(r.in),mi=a.getHours()*60+a.getMinutes();si+=mi;if(mi>9*60+15)late++;
        const day=String(r.id).slice(0,10),end=Math.max(r.out||0,r.last||0,r.in);if(r.wslots?.length||day<today||r.out){tot+=r.wslots?.length?wifiMs(r.wslots):Math.max(0,end-r.in);const b=new Date(end);so+=b.getHours()*60+b.getMinutes();no++}}
      const ab=Math.max(0,wds.length-pr-lvN),tm=v=>{const h=Math.floor(v/60),m=v%60;return `${h%12||12}:${pad(m)} ${h<12?'AM':'PM'}`};
      return [u,String(pr),String(late),String(lvN),String(ab),pr?tm(Math.round(si/pr)):'–',no?tm(Math.round(so/no)):'–',hfmt(tot)]});
    need(40);sec('Attendance',`Office days in this period: ${wds.length}  ·  late means after 9:15 AM  ·  office time counts minutes seen on the office Wi-Fi when the checker is on`);
    table([{h:'Person',w:44,t:'person'},{h:'Present',w:18,al:'r',b:1},{h:'Late',w:14,al:'r'},{h:'Leave',w:15,al:'r'},{h:'Absent',w:16,al:'r'},{h:'Avg in',w:24,al:'r'},{h:'Avg out',w:24,al:'r'},{h:'Office time',w:27,al:'r',b:1}],rows,{rh:8.6})}

  // tasks
  if(o.sec.tasks){const today=ds(new Date());const rows=C.tasks.slice().sort((a,b)=>(a.due||'').localeCompare(b.due||'')||String(a.title).localeCompare(String(b.title)))
      .map(t=>{const u=units(t),st=t.status==='done'?'done':(t.due&&t.due<today)?'late':u.n>0?'doing':'todo';return [t.due?fShort(t.due):'–',T(t.title)+(u.tg>1?` (${u.n}/${u.tg})`:''),t.client,t.cat,t.who,st,t.pf?String(t.pf):'']});
    need(40);sec('Tasks',`${C.k.done} of ${C.k.tasks} tasks done`);
    table([{h:'Due',w:15,mute:1},{h:'Task',w:52,b:1},...(o.client?[]:[{h:'Client',w:30,t:'client'}]),{h:'Type',w:o.client?38:27,t:'cat'},{h:'Person',w:o.client?34:24,t:'person'},{h:'Status',w:o.client?28:21,t:'pill'},{h:'Proofs',w:o.client?15:13,al:'r'}],
      rows.map(r=>o.client?[r[0],r[1],r[3],r[4],r[5],r[6]]:r),{empty:'No tasks in this period.'})}

  // work log
  if(o.sec.logs){const rows=C.logs.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.at||0)-(b.at||0)).map(l=>[fShort(l.date),l.by,...(o.client?[]:[l.client]),l.cat,String(+l.n||0),T(l.note||'')+((l.ups||[]).length?`  [${l.ups.length} screenshot${l.ups.length>1?'s':''}]`:'')]);
    need(40);sec('Work logged',`${num(C.k.pieces)} pieces in ${num(C.k.entries)} entries`);
    table([{h:'Date',w:15,mute:1},{h:'Person',w:o.client?36:30,t:'person'},...(o.client?[]:[{h:'Client',w:32,t:'client'}]),{h:'Type',w:o.client?38:30,t:'cat'},{h:'Count',w:14,al:'r',b:1},{h:'Note',w:o.client?79:61}],rows,{empty:'Nobody logged work in this period.'})}

  // parcels
  if(o.sec.parcels){const keys=[...new Set([...C.disp.map(p=>p.date+'|'+p.client),...C.dsp.map(p=>p.date+'|'+p.client)])].sort();
    const rows=keys.map(k=>{const[d,c]=k.split('|'),r=C.disp.find(p=>p.date===d&&p.client===c);return [fDay(d),c,String(+r?.count||0),String(C.dsp.filter(p=>p.date===d&&p.client===c).length),r?.by||C.dsp.find(p=>p.date===d&&p.client===c)?.by||'']});
    if(rows.length||!o.client||ctx.parcelClients?.includes(o.client)){need(40);sec('Parcels & dispatch',`${num(C.k.parcels)} parcels  ·  ${num(C.k.lists)} list photos`);
      table([{h:'Day',w:34,mute:1},{h:'Client',w:54,t:'client'},{h:'Parcels',w:24,al:'r',b:1},{h:'Photos',w:22,al:'r'},{h:'Sent by',w:48,t:'person'}],rows,{rh:8.6,empty:'No dispatch lists in this period.',total:rows.length?['Total','',String(C.k.parcels),String(C.k.lists),'']:null})}}

  // billing
  if(o.sec.bill&&ctx.canBill){const rows=C.inv.slice().sort((a,b)=>(a.date||'').localeCompare(b.date||'')).map(v=>[fShort(v.date),v.client,v.kind==='paid'?'Payment received':'Invoice sent','Rs '+num(v.amount),T(v.note||'')]);
    const sent=C.inv.filter(v=>v.kind!=='paid').reduce((s,v)=>s+(+v.amount||0),0),got=C.inv.filter(v=>v.kind==='paid').reduce((s,v)=>s+(+v.amount||0),0);
    need(40);sec('Billing',`Invoices sent Rs ${num(sent)}  ·  payments received Rs ${num(got)}`);
    table([{h:'Date',w:18,mute:1},{h:'Client',w:50,t:'client'},{h:'Entry',w:34},{h:'Amount',w:30,al:'r',b:1},{h:'Note',w:50}],rows,{rh:8.6,empty:'No billing entries in this period.'})}

  // gallery
  if(o.sec.gallery){const items=[...C.ups.map(u=>({t:u.thumb,c:u.client,by:u.by,d:u.date,cap:u.title||catName(u.cat)})),...C.dsp.map(p=>({t:p.thumb,c:p.client,by:p.by,d:p.date,cap:'Dispatch list'}))]
      .filter(x=>x.t&&/^data:image\//.test(x.t)).sort((a,b)=>(a.d||'').localeCompare(b.d||''));
    const max=rowsMax?Math.max(8,rowsMax):120,list=items.slice(0,max);
    if(list.length){progress('Adding photos…');page();sec('Screenshots & photos',`${items.length} uploads in this period`);
      const cols=4,g=4,tw2=(CW-(cols-1)*g)/cols,ih=tw2*.78,cellH=ih+12;let i=0;
      for(const it of list){const im=await img(it.t,300,'jpeg');const c=i%cols;if(c===0)need(cellH+2);const x=M+c*(tw2+g),yy=y;
        rr(x,yy,tw2,cellH,3,PAPER);if(im)clipRound(x,yy,tw2,ih,3,()=>cover(im,x,yy,tw2,ih));
        font(7,'bold',INK);doc.text(fit(it.cap,tw2-4),x+2,yy+ih+4.4);font(6.3,'normal',MUTE);doc.text(fit(`${o.client?'':cName(it.c)+' · '}${mName(it.by)} · ${fShort(it.d)}`,tw2-4),x+2,yy+ih+8.6);
        i++;if(i%cols===0)y+=cellH+g}
      if(i%cols)y+=cellH+g;if(items.length>list.length)note(`+ ${items.length-list.length} more photos are in the app.`)}}

  // closing note
  if(y+24<=H-17){rr(M,y+2,CW,18,4,LG1);font(8.6,'bold',INK);doc.text('About this report',M+5,y+9);font(7.4,'normal',MUTE);
  doc.text(doc.splitTextToSize('Numbers come straight from the Buzzstride Team Board: tasks and their status, work each person logged with screenshots, dispatch list photos, and office check-ins. "Pieces" means single deliverables such as one post or one video.',CW-10),M+5,y+13.4)}

  // page numbers
  const n=doc.getNumberOfPages();for(let p=2;p<=n;p++){doc.setPage(p);stroke(LINE);doc.setLineWidth(.25);doc.line(M,H-11.5,W-M,H-11.5);
    font(7,'normal',MUTE2);doc.text(`Buzzstride Team Board  ·  ${who}  ·  ${period}`,M,H-7);doc.text(`Page ${p} of ${n}`,W-M,H-7,{align:'right'})}
  progress('Saving the PDF…');
  const safe=s=>T(s).replace(/[^A-Za-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const fname=`Buzzstride-${safe(kind)}-${safe(who)}-${safe(single?o.from:isFullMonth(o.from,o.to)?dObj(o.from).toLocaleDateString('en-GB',{month:'short',year:'numeric'}):o.from+'-to-'+o.to)}.pdf`;
  return {doc,fname,pages:n,stats:C.k}}
