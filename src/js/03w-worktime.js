/* ---------- arbetstid: ramtid räknad från schemat ----------
   Ferietjänst enligt Bilaga M (AB): 1 767 h per år, varav 1 360 h reglerad arbetstid på 194 A-dagar
   och 407 h förtroendearbetstid. Värdena går att ändra eftersom lokala avtal kan skilja sig. */
const WT_DEF={grad:100,regl:1360,adagar:194,fortroende:407,lunch:30,lunchFrom:300,tasks:[]};
function wtConf(s){s=s||state;return Object.assign({},WT_DEF,s.worktime||{},{tasks:((s.worktime||{}).tasks)||[]})}
const tMin=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t||""));return m?+m[1]*60+ +m[2]:null};
const mTime=m=>String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");
const hm=m=>{m=Math.round(m);const neg=m<0;m=Math.abs(m);const h=Math.floor(m/60),r=m%60;return (neg?"−":"")+(h?h+" h":"")+(h&&r?" ":"")+(r||!h?r+" min":"")};
/* Reglerad tid per vecka i minuter: 1360 h fördelat på 194 dagar = 38,8 veckor */
function wtTarget(s){const c=wtConf(s);return c.regl*60*(c.grad/100)/(c.adagar/5)}
function wtTrustWeek(s){const c=wtConf(s);return c.fortroende*60*(c.grad/100)/(c.adagar/5)}
/* En vecka: för varje dag första och sista bundna tid (lektioner + egna uppgifter med tid) */
function wtWeek(s,monday){s=s||state;const c=wtConf(s);const mon=mondayOf(parseD(monday||fmtD(TODAY)));
 const days=[1,2,3,4,5].map(d=>{const date=addDays(mon,d-1);
  const items=(s.schedule||[]).filter(sl=>+sl.day===d&&slotRunsInWeek(sl,date,s)&&tMin(sl.start)!=null&&tMin(sl.end)!=null).map(sl=>({from:tMin(sl.start),to:tMin(sl.end),kind:"lektion",name:(s.courses.find(x=>x.id===sl.courseId)||{}).name||"Lektion"}))
   .concat(c.tasks.filter(t=>(+t.day===d||+t.day===0)&&tMin(t.start)!=null&&tMin(t.end)!=null).map(t=>({from:tMin(t.start),to:tMin(t.end),kind:"uppgift",name:t.name||"Uppgift"})));
  if(!items.length)return {day:d,date:fmtD(date),from:null,to:null,span:0,lunch:0,work:0,lessons:0,items:[]};
  const from=Math.min(...items.map(i=>i.from)),to=Math.max(...items.map(i=>i.to));const span=Math.max(0,to-from);
  const lunch=span>=c.lunchFrom?Math.min(c.lunch,span):0;
  return {day:d,date:fmtD(date),from,to,span,lunch,work:span-lunch,lessons:items.filter(i=>i.kind==="lektion").length,teach:items.filter(i=>i.kind==="lektion").reduce((n,i)=>n+i.to-i.from,0),items}});
 const loose=c.tasks.filter(t=>!(tMin(t.start)!=null&&tMin(t.end)!=null)).map(t=>({name:t.name||"Uppgift",min:Math.max(0,+t.min||0)}));
 const bound=days.reduce((n,d)=>n+d.work,0),other=loose.reduce((n,t)=>n+t.min,0),target=wtTarget(s);
 return {monday:fmtD(mon),days,loose,bound,other,total:bound+other,target,left:target-bound-other,teach:days.reduce((n,d)=>n+(d.teach||0),0),trust:wtTrustWeek(s)}}
/* Veckor som ser olika ut (A/B-veckor, jämna/udda): de närmaste varianterna med etikett */
function wtVariants(s){s=s||state;const out=[];const seen=new Set();const n=(s.rotation&&s.rotation.n)||0;
 const hasPar=(s.schedule||[]).some(x=>x.weeks==="jamna"||x.weeks==="udda");
 for(let i=0;i<12&&out.length<8;i++){const mon=addDays(mondayOf(TODAY),i*7);
  const sig=(s.schedule||[]).filter(sl=>slotRunsInWeek(sl,mon,s)).map(x=>x.id).sort().join(",");if(seen.has(sig))continue;seen.add(sig);
  const parts=[];if(n&&(s.schedule||[]).some(x=>parseRot(x.weeks)))parts.push(ROT_L[rotWeek(mon,n,s)-1]+"-vecka");if(hasPar)parts.push(isoWeek(mon)%2?"udda vecka":"jämn vecka");
  out.push({monday:fmtD(mon),label:(parts.length?cap(parts.join(", "))+" · ":"")+"v."+isoWeek(mon)})}
 return out}
/* Tidbank: övertid och tid att jobba ikapp. Positivt saldo = tid till godo, negativt = tid att jobba in. */
const WT_LOG={over:{l:"Övertid / stannade längre",sign:1},catchup:{l:"Jobbade ikapp",sign:1},early:{l:"Gick tidigare",sign:-1},comp:{l:"Tog ut ledigt (komp)",sign:-1}};
function wtBalance(s,from,to){const c=wtConf(s);return ((s||state).worktime&&(s||state).worktime.log||[]).filter(e=>(!from||e.date>=from)&&(!to||e.date<=to)).reduce((n,e)=>n+(WT_LOG[e.type]?WT_LOG[e.type].sign:0)*Math.abs(+e.min||0),0)}
/* Planerat slut eller början en viss dag enligt schema och egna uppgifter */
function wtDay(s,date){const w=wtWeek(s,date);return w.days.find(d=>d.date===date)||null}
/* Förtroendetid: loggad tid mot årets förtroendetid, fördelat efter hur långt läsåret har kommit */
const TRUST_KINDS=["Planering","Rättning och bedömning","Efterarbete","Elev- och föräldrakontakt","Kompetensutveckling","Annat"];
const weekdaysBetween=(a,b)=>{let n=0;for(let d=parseD(a);fmtD(d)<=b;d=addDays(d,1)){const g=d.getDay();if(g&&g<6)n++}return n};
function trustSummary(s,today){s=s||state;const c=wtConf(s);const t=today||fmtD(TODAY);const log=((s.worktime||{}).trust)||[];
 const yr=s.year||{};const inYear=e=>(!yr.start||e.date>=yr.start)&&(!yr.end||e.date<=yr.end);
 const year=c.fortroende*60*(c.grad/100);const tot=weekdaysBetween(yr.start,yr.end)||1;/* jämför från dagen du började logga, så att den som börjar mitt i läsåret inte ser ett stort underskott */
 const first=log.filter(inYear).map(e=>e.date).sort()[0];const from=first&&(!yr.start||first>yr.start)?fmtD(mondayOf(parseD(first))):yr.start;
 const gone=from&&t>=from?Math.min(tot,weekdaysBetween(from,yr.end&&t>yr.end?yr.end:t)):0;
 const mon=fmtD(mondayOf(parseD(t))),sun=fmtD(addDays(parseD(mon),6));
 const done=log.filter(inYear).reduce((n,e)=>n+(+e.min||0),0);const week=log.filter(e=>e.date>=mon&&e.date<=sun).reduce((n,e)=>n+(+e.min||0),0);
 const byKind={};log.filter(inYear).forEach(e=>{byKind[e.what||"Annat"]=(byKind[e.what||"Annat"]||0)+(+e.min||0)});
 return {year,done,from,expected:year*gone/tot,week,weekTarget:wtTrustWeek(s),byKind}}
