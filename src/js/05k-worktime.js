/* ---------- Min arbetstid: ramtid från schemat, egna uppgifter och tidbank ---------- */
const WT_PRESETS=[["Arbetslagsmöte",60],["Ämneskonferens",60],["APT",60],["Mentorstid",40],["Rastvakt",20],["Elevhälsomöte",60],["Gemensam planering",60],["Pedagogisk lunch",30]];
const wtSave=c=>{state.worktime=c;commit()};
function wtPanel(){if(!(state.schedule||[]).length&&!state.worktime)return `<section class="panel"><div class="panel-h"><h2>Min arbetstid</h2></div><p class="small muted" style="margin:0">När ditt schema finns här räknar Lärarbordet ut hur mycket av din reglerade arbetstid (ramtiden) schemat tar. Importera schemat först.</p></section>`;
 const vs=wtVariants();const sel=vs.find(v=>v.monday===ui.wtWeek)||vs[0]||{monday:fmtD(mondayOf(TODAY)),label:""};const w=wtWeek(state,sel.monday);const c=wtConf();
 const max=Math.max(w.target/5,...w.days.map(d=>d.span),60);const bal=wtBalance(state);
 const bars=w.days.map(d=>`<div class="wt-day"><span class="wt-d">${cap(DAY[d.day]).slice(0,3)}</span>${d.from==null?`<span class="small muted">Inget i schemat</span>`:`<span class="wt-bar" title="${mTime(d.from)}–${mTime(d.to)}"><i style="width:${d.work/max*100}%"></i>${d.lunch?`<i class="l" style="width:${d.lunch/max*100}%"></i>`:""}</span><span class="small num">${mTime(d.from)}–${mTime(d.to)}</span><b class="num">${hm(d.work)}</b>`}</div>`).join("");
 const pct=Math.min(100,w.total/w.target*100);
 return `<section class="panel" id="wtpanel"><div class="panel-h"><h2>Min arbetstid</h2><span class="sp"></span>${vs.length>1?`<select class="inline" id="wtweek" aria-label="Vecka">${vs.map(v=>`<option value="${v.monday}" ${v.monday===sel.monday?"selected":""}>${esc(v.label)}</option>`).join("")}</select>`:""}<button class="btn" data-a="wt-settings">Egna uppgifter och avtal…</button><button class="btn ghost" data-a="wt-print">Skriv ut</button></div>
 <p class="small muted" style="margin:0 0 10px">Från din första till din sista bundna tid varje dag: lektioner och egna uppgifter med fast tid. ${c.lunch?`${c.lunch} min lunch dras av på dagar längre än ${hm(c.lunchFrom)}.`:""}</p>
 <div class="wt-days">${bars}</div>
 <div class="wt-sum"><div><span class="small muted">Bunden tid i schemat</span><b class="num">${hm(w.bound)}</b></div><div><span class="small muted">Egna uppgifter utan fast tid</span><b class="num">${hm(w.other)}</b></div><div><span class="small muted">Ramtid per vecka (${c.grad} %)</span><b class="num">${hm(w.target)}</b></div>
  <div class="${w.left<0?"over":""}"><span class="small muted">${w.left>=0?"Kvar att lägga ut":"Över ramtiden"}</span><b class="num">${hm(Math.abs(w.left))}</b></div></div>
 <div class="yearbar" style="margin:10px 0 4px"><i style="width:${pct}%;${w.left<0?"background:var(--bad)":""}"></i></div>
 <p class="small muted" style="margin:0">${w.teach?`Undervisning ${hm(w.teach)} per vecka. `:""}Förtroendetid utöver ramtiden: ungefär ${hm(w.trust)} per vecka, för för- och efterarbete som du förlägger själv.</p>
 <div class="wt-bank"><div><h3 style="margin:0">Tidbank</h3><span class="small muted">Övertid och tid du behöver jobba ikapp.</span></div><span class="sp"></span>
  <div class="wt-bal ${bal<0?"neg":bal>0?"pos":""}"><span class="small">${bal>0?"Till godo":bal<0?"Att jobba ikapp":"Saldo"}</span><b class="num">${bal?hm(Math.abs(bal)):"0 min"}</b></div>
  <button class="btn" data-a="wt-log" data-v="early">Gick tidigare</button><button class="btn" data-a="wt-log" data-v="over">Stannade längre</button><button class="btn ghost" data-a="wt-bank">Visa alla</button></div>
 ${trustBlock()}</section>`}
/* Förtroendetid: logga tid själv eller med tidtagaruret */
function trustBlock(){const t=trustSummary();const run=ui.trustStart?Math.round((Date.now()-ui.trustStart)/60000):null;const ahead=t.done-t.expected;
 return `<div class="wt-trust"><div class="wt-trust-h"><div><h3 style="margin:0">Förtroendetid</h3><span class="small muted">För- och efterarbete som du förlägger själv.</span></div><span class="sp"></span>
  ${run!=null?`<span class="wt-run num">⏱ ${hm(run)}</span><button class="btn pri" data-a="trust-stop">Stoppa och spara</button>`:`<button class="btn" data-a="trust-start">⏱ Starta tidtagning</button>`}<button class="btn" data-a="trust-log">+ Logga tid</button><button class="btn ghost" data-a="trust-list">Visa alla</button></div>
  <div class="wt-sum"><div><span class="small muted">Den här veckan</span><b class="num">${hm(t.week)}</b><span class="small muted">av ungefär ${hm(t.weekTarget)}</span></div>
   <div><span class="small muted">Hittills i läsåret</span><b class="num">${hm(t.done)}</b><span class="small muted">av ${hm(t.year)}</span></div>
   <div class="${ahead<0?"over":""}"><span class="small muted">Jämfört med ${t.from&&state.year&&t.from>state.year.start?"tiden sedan du började logga":"hur långt läsåret har kommit"}</span><b class="num">${ahead>=0?"+":"−"}${hm(Math.abs(ahead))}</b><span class="small muted">${ahead>=0?"före":"efter"}</span></div></div>
  <div class="yearbar" style="margin:8px 0 0"><i style="width:${Math.min(100,t.done/(t.year||1)*100)}%"></i><b style="left:${Math.min(100,t.expected/(t.year||1)*100)}%" class="wt-mark" title="Så långt har läsåret kommit"></b></div></div>`}
function trustLogModal(id,min){const w=(state.worktime=state.worktime||{});const log=(w.trust=w.trust||[]);const e=id?log.find(x=>x.id===id):{id:uid(),date:fmtD(TODAY),min:min||0,what:TRUST_KINDS[0],note:""};
 modal(id?"Ändra förtroendetid":"Logga förtroendetid",`<div class="row"><div class="f"><label for="tld">Datum</label><input type="date" id="tld" value="${e.date}"></div><div class="f"><label for="tlw">Vad</label><select id="tlw">${TRUST_KINDS.map(k=>`<option ${e.what===k?"selected":""}>${k}</option>`).join("")}</select></div></div>
  <div class="row"><div class="f"><label for="tlh">Timmar</label><input type="number" id="tlh" min="0" value="${Math.floor((+e.min||0)/60)}"></div><div class="f"><label for="tlm">Minuter</label><input type="number" id="tlm" min="0" max="59" step="5" value="${(+e.min||0)%60}"></div></div>
  <div class="f"><label for="tln">Anteckning</label><input type="text" id="tln" value="${esc(e.note||"")}" placeholder="t.ex. rättade nationella prov"></div>
  <div class="actions">${id?`<button class="btn danger" id="tldel">Ta bort</button>`:""}<span class="sp"></span><button class="btn" data-a="close">Avbryt</button><button class="btn pri" id="tlok">Spara</button></div>`,m=>{
  m.querySelector("#tlok").onclick=()=>{const mm=Math.max(0,(parseInt(val("tlh"))||0)*60+(parseInt(val("tlm"))||0));if(!mm){toast("Skriv hur lång tid det gäller.");return}
   Object.assign(e,{date:val("tld")||fmtD(TODAY),what:val("tlw"),min:mm,note:val("tln").trim()});if(!id)log.push(e);closeModal();commit();toast(`${hm(mm)} förtroendetid sparad.`)};
  const d=m.querySelector("#tldel");if(d)d.onclick=()=>{w.trust=log.filter(x=>x.id!==id);closeModal();commit()}})}
function trustListModal(){const log=((state.worktime||{}).trust||[]).slice().sort((a,b)=>a.date<b.date?1:-1);const t=trustSummary();
 modal("Förtroendetid",`<p style="margin:0">Hittills i läsåret <b>${hm(t.done)}</b> av ${hm(t.year)}.</p>
  ${Object.keys(t.byKind).length?`<div class="chips">${Object.entries(t.byKind).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<span class="chip">${esc(k)}: ${hm(v)}</span>`).join("")}</div>`:""}
  ${log.length?`<div class="list">${log.map(e=>`<button class="li" data-tl="${e.id}" style="text-align:left"><span class="what"><b>${shortD(e.date)}</b> · ${esc(e.what||"")}${e.note?`<br><span class="small muted">${esc(e.note)}</span>`:""}</span><b class="num">${hm(e.min)}</b></button>`).join("")}</div>`:`<p class="small muted" style="margin:0">Inget loggat än.</p>`}
  <div class="actions"><span class="sp"></span><button class="btn pri" data-a="close">Stäng</button></div>`,m=>m.querySelectorAll("[data-tl]").forEach(b=>b.onclick=()=>trustLogModal(b.dataset.tl)))}
/* Egna uppgifter och avtalets siffror */
function wtSettings(){const c=JSON.parse(JSON.stringify(wtConf()));
 const row=(t,i)=>`<div class="wt-task" data-i="${i}"><input type="text" data-k="name" value="${esc(t.name||"")}" placeholder="Uppgift" aria-label="Uppgift">
  <select data-k="day" aria-label="Dag"><option value="0" ${+t.day===0?"selected":""}>Varje dag</option>${[1,2,3,4,5].map(d=>`<option value="${d}" ${+t.day===d?"selected":""}>${cap(DAY[d])}</option>`).join("")}<option value="-1" ${+t.day===-1?"selected":""}>Ingen fast tid</option></select>
  ${+t.day===-1?`<span class="wt-min"><input type="number" min="0" step="5" data-k="min" value="${+t.min||0}" aria-label="Minuter per vecka"> min/vecka</span>`:`<span class="wt-min"><input class="tm" data-k="start" value="${esc(t.start||"")}" placeholder="tt:mm" aria-label="Börjar">–<input class="tm" data-k="end" value="${esc(t.end||"")}" placeholder="tt:mm" aria-label="Slutar"></span>`}
  <button class="btn small ghost" data-del="${i}" aria-label="Ta bort">×</button></div>`;
 modal("Min arbetstid",`<p style="margin:0" class="small">Lägg till det som inte står i lektionsschemat: möten, mentorstid, rastvakt och liknande. En uppgift med fast tid kan göra din dag längre. Uppgifter utan fast tid räknas för sig.</p>
  <div id="wtl" style="display:grid;gap:6px"></div>
  <div class="chips">${WT_PRESETS.map(([n,m])=>`<button class="chip" data-pre="${esc(n)}" data-m="${m}">+ ${esc(n)}</button>`).join("")}<button class="chip" data-pre="">+ Annan uppgift</button></div>
  <details><summary><b>Avtal och tjänst</b> <span class="small muted">(${c.grad} %, ${c.regl} h reglerad tid på ${c.adagar} dagar)</span></summary>
  <div class="row" style="margin-top:8px"><div class="f"><label for="wtg">Tjänstgöringsgrad (%)</label><input type="number" id="wtg" min="1" max="100" value="${c.grad}"></div><div class="f"><label for="wtr">Reglerad arbetstid (h/år)</label><input type="number" id="wtr" value="${c.regl}"></div><div class="f"><label for="wta">A-dagar</label><input type="number" id="wta" value="${c.adagar}"></div></div>
  <div class="row"><div class="f"><label for="wtf">Förtroendetid (h/år)</label><input type="number" id="wtf" value="${c.fortroende}"></div><div class="f"><label for="wtlu">Lunch som inte räknas (min)</label><input type="number" id="wtlu" min="0" step="5" value="${c.lunch}"></div><div class="f"><label for="wtlf">Dras av när dagen är minst (h)</label><input type="number" id="wtlf" min="0" step="0.5" value="${c.lunchFrom/60}"></div></div>
  <p class="small muted" style="margin:0">Standard är ferietjänst enligt Bilaga M till AB: 1 767 h per år, varav 1 360 h reglerad arbetstid på 194 A-dagar och 407 h förtroendetid. Har skolan ett lokalt avtal, ändra siffrorna här.</p></details>
  <div class="actions"><span class="sp"></span><button class="btn" data-a="close">Avbryt</button><button class="btn pri" id="wtok">Spara</button></div>`,m=>{
  const draw=()=>{const l=m.querySelector("#wtl");l.innerHTML=c.tasks.length?c.tasks.map(row).join(""):`<p class="small muted" style="margin:0">Inga egna uppgifter än.</p>`;
   l.querySelectorAll(".wt-task").forEach(el=>{const t=c.tasks[+el.dataset.i];el.querySelectorAll("[data-k]").forEach(f=>f.onchange=()=>{const k=f.dataset.k;t[k]=k==="start"||k==="end"?normTime(f.value):k==="day"||k==="min"?+f.value:f.value;if(k==="day")draw()})});
   l.querySelectorAll("[data-del]").forEach(b=>b.onclick=()=>{c.tasks.splice(+b.dataset.del,1);draw()})};draw();
  m.querySelectorAll("[data-pre]").forEach(b=>b.onclick=()=>{c.tasks.push({id:uid(),name:b.dataset.pre,day:b.dataset.pre==="Rastvakt"?0:1,start:"",end:"",min:+b.dataset.m||0});draw();const ins=m.querySelectorAll(".wt-task input[data-k=name]");const last=ins[ins.length-1];if(last)last.focus()});
  m.querySelector("#wtok").onclick=()=>{const num=(id,d)=>{const v=parseFloat(val(id));return isFinite(v)&&v>=0?v:d};
   const bad=c.tasks.find(t=>+t.day!==-1&&((t.start||t.end)&&(tMin(t.start)==null||tMin(t.end)==null||tMin(t.end)<=tMin(t.start))));
   if(bad){toast(`Kontrollera tiderna för ${bad.name||"uppgiften"}: skriv tt:mm, och sluttiden ska vara efter starttiden.`);return}
   c.grad=Math.min(100,num("wtg",100))||100;c.regl=num("wtr",1360);c.adagar=num("wta",194)||194;c.fortroende=num("wtf",407);c.lunch=num("wtlu",30);c.lunchFrom=Math.round(num("wtlf",5)*60);
   const keep=(state.worktime||{}).log;state.worktime=Object.assign(c,keep?{log:keep}:{});closeModal();commit()}})}
/* Logga övertid eller tid att jobba ikapp. Kan räkna mot schemats slut eller början den dagen. */
function wtLogModal(type,id){const log=((state.worktime=state.worktime||{}).log=(state.worktime.log||[]));const e=id?log.find(x=>x.id===id):{id:uid(),date:fmtD(TODAY),type:type||"early",min:0,note:""};
 modal(id?"Ändra i tidbanken":"Tidbanken",`<div class="row"><div class="f"><label for="wld">Datum</label><input type="date" id="wld" value="${e.date}"></div>
  <div class="f"><label for="wlt">Vad</label><select id="wlt">${Object.entries(WT_LOG).map(([k,v])=>`<option value="${k}" ${e.type===k?"selected":""}>${v.l}</option>`).join("")}</select></div></div>
  <div class="row"><div class="f"><label for="wlh">Timmar</label><input type="number" id="wlh" min="0" value="${Math.floor((+e.min||0)/60)}"></div><div class="f"><label for="wlm">Minuter</label><input type="number" id="wlm" min="0" max="59" step="5" value="${(+e.min||0)%60}"></div>
  <div class="f"><label for="wlk" id="wlkl">…eller jag gick kl.</label><input class="tm" id="wlk" placeholder="tt:mm"></div></div>
  <p class="small muted" style="margin:0" id="wlinfo"></p>
  <div class="f"><label for="wln">Anteckning</label><input type="text" id="wln" value="${esc(e.note||"")}" placeholder="t.ex. föräldramöte, tandläkare"></div>
  <div class="actions">${id?`<button class="btn danger" id="wldel">Ta bort</button>`:""}<span class="sp"></span><button class="btn" data-a="close">Avbryt</button><button class="btn pri" id="wlok">Spara</button></div>`,m=>{
  const info=m.querySelector("#wlinfo");
  const upd=()=>{const d=wtDay(state,val("wld"));const t=val("wlt");const early=t==="early";m.querySelector("#wlkl").textContent=early?"…eller jag gick kl.":t==="over"?"…eller jag gick kl.":"…eller tid kl.";
   info.textContent=d&&d.from!=null?`Enligt schemat: ${mTime(d.from)}–${mTime(d.to)} den dagen. Skriv när du gick, så räknas skillnaden ut.`:"Inget i schemat den dagen. Skriv timmar och minuter."};
  const calc=()=>{const d=wtDay(state,val("wld"));const k=tMin(normTime(val("wlk")));if(!d||d.from==null||k==null)return;const diff=Math.abs(d.to-k);m.querySelector("#wlh").value=Math.floor(diff/60);m.querySelector("#wlm").value=diff%60;
   const t=k<d.to?"early":"over";m.querySelector("#wlt").value=t;info.textContent=`Schemat slutar ${mTime(d.to)}. Du gick ${mTime(k)}: ${hm(diff)} ${t==="early"?"tidigare":"senare"}.`};
  m.querySelector("#wld").onchange=upd;m.querySelector("#wlt").onchange=upd;m.querySelector("#wlk").onchange=calc;upd();
  m.querySelector("#wlok").onclick=()=>{const min=Math.max(0,(parseInt(val("wlh"))||0)*60+(parseInt(val("wlm"))||0));if(!min){toast("Skriv hur lång tid det gäller.");return}
   Object.assign(e,{date:val("wld")||fmtD(TODAY),type:val("wlt"),min,note:val("wln").trim()});if(!id)log.push(e);closeModal();commit();toast(`${WT_LOG[e.type].l}: ${hm(min)}. Saldo ${hm(wtBalance(state))}.`)};
  const del=m.querySelector("#wldel");if(del)del.onclick=()=>{state.worktime.log=log.filter(x=>x.id!==id);closeModal();commit()}})}
function wtBankModal(){const log=((state.worktime||{}).log||[]).slice().sort((a,b)=>a.date<b.date?1:-1);const bal=wtBalance(state);
 modal("Tidbank",`<div class="wt-bal ${bal<0?"neg":bal>0?"pos":""}" style="align-self:flex-start"><span class="small">${bal>0?"Till godo":bal<0?"Att jobba ikapp":"Saldo"}</span><b class="num">${bal?hm(Math.abs(bal)):"0 min"}</b></div>
  ${log.length?`<div class="list">${log.map(e=>`<button class="li" data-wl="${e.id}" style="text-align:left"><span class="what"><b>${shortD(e.date)}</b> · ${esc(WT_LOG[e.type]?WT_LOG[e.type].l:e.type)}${e.note?`<br><span class="small muted">${esc(e.note)}</span>`:""}</span><b class="num" style="color:${WT_LOG[e.type]&&WT_LOG[e.type].sign>0?"var(--ok)":"var(--bad)"}">${WT_LOG[e.type]&&WT_LOG[e.type].sign>0?"+":"−"}${hm(e.min)}</b></button>`).join("")}</div>`:`<p class="small muted" style="margin:0">Inget loggat än.</p>`}
  <p class="small muted" style="margin:0">Övertid och kompledighet regleras i ditt avtal och med din rektor. Tidbanken är ditt eget underlag.</p>
  <div class="actions"><button class="btn" data-a="wt-log" data-v="comp">Tog ut ledigt</button><button class="btn" data-a="wt-log" data-v="catchup">Jobbade ikapp</button><span class="sp"></span><button class="btn pri" data-a="close">Stäng</button></div>`,m=>m.querySelectorAll("[data-wl]").forEach(b=>b.onclick=()=>wtLogModal(null,b.dataset.wl)))}
/* Utskrift: underlag för samtal med rektor */
function wtPrint(){const vs=wtVariants();const c=wtConf();const bal=wtBalance(state);
 const wk=(vs.length?vs:[{monday:fmtD(mondayOf(TODAY)),label:""}]).map(v=>{const w=wtWeek(state,v.monday);
  return `<h2>${esc(v.label||"Vecka "+isoWeek(parseD(v.monday)))}</h2><table><thead><tr><th>Dag</th><th>Från–till</th><th>Lunch</th><th>Bunden tid</th></tr></thead><tbody>${w.days.map(d=>`<tr><td>${cap(DAY[d.day])}</td><td>${d.from==null?"–":mTime(d.from)+"–"+mTime(d.to)}</td><td>${d.lunch?hm(d.lunch):"–"}</td><td>${hm(d.work)}</td></tr>`).join("")}</tbody></table>
  <p>Bunden tid ${hm(w.bound)} + egna uppgifter utan fast tid ${hm(w.other)} = <b>${hm(w.total)}</b> av ramtiden ${hm(w.target)} per vecka. ${w.left>=0?`Kvar att lägga ut: <b>${hm(w.left)}</b>.`:`<b>${hm(-w.left)} över ramtiden.</b>`} Undervisning ${hm(w.teach)}.</p>`}).join("");
 const tasks=c.tasks.length?`<h2>Egna uppgifter</h2><ul>${c.tasks.map(t=>`<li>${esc(t.name||"Uppgift")}: ${+t.day===-1?hm(+t.min||0)+" per vecka":(+t.day===0?"varje dag":DAY[t.day])+" "+esc(t.start||"")+"–"+esc(t.end||"")}</li>`).join("")}</ul>`:"";
 docPreview("Min arbetstid",()=>docWrap("Min arbetstid",`<h1>Min arbetstid</h1><div class="meta">${shortD(fmtD(TODAY))} · tjänstgöringsgrad ${c.grad} % · ${c.regl} h reglerad tid på ${c.adagar} A-dagar · ${c.fortroende} h förtroendetid</div>${wk}${tasks}${(()=>{const t=trustSummary();return `<h2>Förtroendetid</h2><p>Hittills i läsåret ${hm(t.done)} av ${hm(t.year)}${Object.keys(t.byKind).length?": "+Object.entries(t.byKind).map(([k,v])=>esc(k)+" "+hm(v)).join(", "):""}.</p>`})()}<h2>Tidbank</h2><p>Saldo: <b>${bal>=0?"+":"−"}${hm(Math.abs(bal))}</b> ${bal>0?"till godo":bal<0?"att jobba ikapp":""}</p>`),"")}
