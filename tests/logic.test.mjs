// Tester för Lärarbordets logik. Kör: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import vm from "node:vm";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const gz = (n) => JSON.parse(gunzipSync(readFileSync(join(root, "data", n + ".json.gz"))).toString("utf8"));
const DATA = { catalog: gz("catalog"), crit: gz("crit") };

/* Laddar de DOM-fria modulerna (hjälpfunktioner, katalog, modell, logik) i en egen kontext */
function load() {
  const ctx = vm.createContext({ PB_DATA: DATA, console, TextDecoder, TextEncoder, structuredClone, crypto: globalThis.crypto, btoa, atob });
  const files = readdirSync(join(root, "src/js")).filter((f) => /^0(1|2|3)/.test(f)).sort();
  vm.runInContext(files.map((f) => readFileSync(join(root, "src/js", f), "utf8")).join("\n"), ctx);
  vm.runInContext("var state=exampleState();", ctx);
  /* värden från kontexten kopieras så att jämförelser fungerar mellan olika "realms" */
  const run = (code) => { const v = vm.runInContext(code, ctx); return v && typeof v === "object" ? JSON.parse(JSON.stringify(v)) : v; };
  run.ctx = ctx;
  return run;
}

test("veckonummer och veckoförskjutning", () => {
  const run = load();
  assert.equal(run('isoWeek(parseD("2026-11-19"))'), 47);
  assert.equal(run('isoWeek(parseD("2027-01-01"))'), 53);
  assert.equal(run('weekShift("2026-08-17","2027-08-16")'), 364);
  assert.equal(run('weekShift("2026-08-17","2027-08-18")') % 7, 0);
});

test("katalogen innehåller alla skolformer och ordagrant centralt innehåll", () => {
  const run = load();
  assert.deepEqual(run("FORMS.map(f=>f.id)"), ["GR", "GRAN", "GRANO", "GY", "GYOLD", "GYAN", "GYANOLD", "GYANO"]);
  assert.equal(run('subj("GRGRSVE01/7-9").areas.length'), 5);
  assert.equal(run('subj("GRGRSVE01/7-9").areas[0].name'), "Läsa och skriva");
  assert.match(run('subj("GRGRMAT01/7-9").areas[1].items[4].text'), /^Programmering/);
  assert.equal(run('subjTitle("GRGRSVE01/7-9")'), "Svenska åk 7–9");
});

test("täckning räknas ut från arbetsområden och manuella bockar", () => {
  const run = load();
  const s = run('covSummary("GRGRSVE01/7-9","all")');
  assert.equal(s.n, 25);
  assert.ok(s.covered > 0 && s.gap > 0);
  run('state.manual["GRGRSVE01/7-9~4.3"]=true');
  assert.equal(run('coverage("GRGRSVE01/7-9","all")["GRGRSVE01/7-9~4.3"].state'), "covered");
});

test("äldre sparfiler (v1) läses in och behåller ämnen som används", () => {
  const run = load();
  const old = { v: 1, courses: [{ id: "c1", name: "Sv", subjectId: "sv", groupId: "", color: "#000" }], units: [], events: [], groups: [], assessments: [], grades: {},
    subjects: { sv: { id: "sv", name: "Svenska", stage: "7–9", builtin: true, areas: [] }, x1: { id: "x1", name: "Eget", stage: "", areas: [] }, ma: { id: "ma", builtin: true, areas: [] } } };
  const d = run(`normalize(${JSON.stringify(old)})`);
  assert.equal(d.v, 2);
  assert.deepEqual(Object.keys(d.custom).sort(), ["sv", "x1"]);
  assert.equal(d.subjects, undefined);
  assert.deepEqual(d.lessons, []);
});

test("data läses ur en sparad html-fil", () => {
  const run = load();
  const html = '<!DOCTYPE html><html><body><script type="application/json" id="pbdata">' + JSON.stringify({ courses: [], mine: ["GRGRSVE01/7-9", "finns-inte"] }) + "</script></body></html>";
  const d = run(`parsePlanbok(${JSON.stringify(html)})`);
  assert.deepEqual(d.mine, ["GRGRSVE01/7-9"]);
  assert.throws(() => run('parsePlanbok("<html></html>")'));
});

test("nytt läsår flyttar datum en hel vecka i taget och arkiverar det gamla", () => {
  const run = load();
  const before = run("({c:state.courses.length,u:state.units.length,l:state.lessons.length,first:state.units[0].start})");
  run('var ny=rollover(state,{start:"2027-08-16",end:"2028-06-09",courses:true,lessons:true,groups:false,assessments:true,events:false})');
  assert.equal(run("ny.courses.length"), before.c);
  assert.equal(run("ny.units.length"), before.u);
  assert.ok(run('ny.units.every(u=>u.status==="planerad")'));
  assert.equal(run("ny.assessments.length"), 0, "bedömningar kräver att grupperna följer med");
  assert.equal(run("ny.groups.length"), 0);
  assert.deepEqual(run("ny.grades"), {});
  assert.equal(run('parseD(ny.units[0].start).getDay()'), run(`parseD("${before.first}").getDay()`));
  assert.ok(run("ny.lessons.every(l=>!l.done&&!l.note)"));
  run("applyNewYear(state,ny)");
  assert.equal(run("state.archive.length"), 1);
  assert.equal(run("state.archive[0].label"), "2026/27");
  assert.equal(run("yearLabel(state.year)"), "2027/28");
  run("switchYear(state,state.archive[0].id)");
  assert.equal(run("yearLabel(state.year)"), "2026/27");
  assert.equal(run("state.archive[0].label"), "2027/28");
  assert.ok(run("state.groups.length") > 0, "det gamla läsårets elever finns kvar");
});

test("delad kurs innehåller inga elever och kan importeras", () => {
  const run = load();
  const pkg = run('exportCourse(state,"c-sv")');
  const json = JSON.stringify(pkg);
  for (const name of run("state.groups[0].students.map(s=>s.name)")) assert.ok(!json.includes(name), "elevnamn får inte följa med");
  assert.ok(!json.includes('"grades"'));
  run("var s2=emptyState();");
  const c = run(`importCourse(s2,${json},"")`);
  assert.equal(run("s2.units.length"), pkg.units.length);
  assert.equal(run("s2.assessments.length"), 0);
  assert.ok(run("s2.mine.includes('GRGRSVE01/7-9')"));
  assert.equal(c.name, "Svenska 8B");
  assert.throws(() => run('importCourse(emptyState(),{type:"annat"})'));
});

test("lektionsserier hoppar över lov", () => {
  const run = load();
  const d = run('seriesDates(state,"2026-10-19","2026-11-06",[1,4])');
  assert.deepEqual(d, ["2026-10-19", "2026-10-22", "2026-11-02", "2026-11-05"]);
});

test("betygskriterier delas upp i aspekter per stadium och skolform", () => {
  const run = load();
  const sv = run('critFor("GRGRSVE01/7-9")');
  assert.deepEqual(sv.levels, ["E", "C", "A"]);
  assert.equal(sv.aspects.length, 5);
  assert.equal(sv.year, "9");
  assert.equal(run('critFor("GRGRSVE01/4-6").year'), "6");
  const gy = run('critFor(Object.keys(PLAN).find(k=>k.startsWith("MATE/")))');
  assert.ok(gy && gy.aspects.length >= 3);
  const old = run('critFor(Object.keys(PLAN).find(k=>k.startsWith("MAT/MATMAT01a")))');
  assert.ok(old && old.levels.includes("A"));
  assert.deepEqual(run('critFor("GRSAEST01/7-9").levels'), ["G", "F"]);
  assert.equal(run('aggregateAspects({0:"E",1:"C",2:"A"})'), "C");
  assert.equal(run("aggregateAspects({})"), null);
});

test("underlag per kriterium samlas per elev", () => {
  const run = load();
  const ev = run('aspectEvidence(state,"c-sv","s1")');
  assert.deepEqual(Object.keys(ev).sort(), ["0", "1"]);
  assert.equal(ev["0"].n, 1);
});

test("schema och kalendarium ställer in rätt lektioner", () => {
  const run = load();
  // Studiedag fredag v.48 (2026-11-27): engelska på fredagar ställs in
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-en2"),"2026-11-27").reason'), "Studiedag");
  // Friluftsdag torsdag v.49 för 8B: svenska på torsdagar ställs in
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-sv2"),"2026-12-03").type'), "aktivitet");
  // vanlig dag: ingen inställning
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-sv1"),"2026-11-16")'), null);
  // aktivitet för en annan grupp påverkar inte
  run('state.events.push({id:"x",title:"Utflykt 9A",start:"2026-11-16",end:"2026-11-16",type:"aktivitet",groups:["annan"],from:"",to:""})');
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-sv1"),"2026-11-16")'), null);
  // aktivitet med tid: bara pass som överlappar
  run('state.events.push({id:"y",title:"Föreläsning",start:"2026-11-18",end:"2026-11-18",type:"aktivitet",groups:[],from:"12:30",to:"13:30"})');
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-ma2"),"2026-11-18").reason'), "Föreläsning");
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-en1"),"2026-11-18")'), null);
  // manuellt inställd
  run('state.cancel["s-sv1|2026-11-23"]="Sjuk"');
  assert.equal(run('cancellation(state,state.schedule.find(x=>x.id==="s-sv1"),"2026-11-23").reason'), "Sjuk");
  // lov: höstlov v.44
  assert.equal(run('courseSlots(state,"c-sv","2026-10-26","2026-10-30").every(x=>x.cancel)'), true);
});

test("jämna och udda veckor", () => {
  const run = load();
  run('state.schedule.push({id:"jv",courseId:"c-sv",day:5,start:"14:00",end:"15:00",weeks:"jamna"})');
  const d = run('slotDates(state,state.schedule.find(x=>x.id==="jv"),"2026-11-16","2026-12-06")');
  assert.deepEqual(d, ["2026-11-27"], "v.48 är jämn");
  run('state.schedule.find(x=>x.id==="jv").weeks="udda"');
  assert.deepEqual(run('slotDates(state,state.schedule.find(x=>x.id==="jv"),"2026-11-16","2026-12-06")'), ["2026-11-20", "2026-12-04"], "v.47 och v.49 är udda");
});

test("kapacitet per arbetsområde och flytt av inställda lektioner", () => {
  const run = load();
  const k = run('unitCapacity(state,unit("u3"))');
  assert.ok(k.total > 0 && k.cancelled >= 0 && k.available === k.total - k.cancelled);
  // lägg en ej genomförd lektion på friluftsdagen och flytta fram
  run('state.lessons.push({id:"t1",unitId:"u4",date:"2026-12-03",time:"10:00",title:"Test",plan:"",note:"",done:false})');
  assert.equal(run('lessonCancel(state,state.lessons.find(l=>l.id==="t1")).reason'), "Friluftsdag");
  const moved = run('reflowLessons(state,"u4")');
  assert.ok(moved >= 1);
  assert.equal(run('lessonCancel(state,state.lessons.find(l=>l.id==="t1"))'), null);
  assert.ok(run('state.lessons.find(l=>l.id==="t1").date') > "2026-12-03");
});

test("nytt läsår tar med schemat till de nya kurserna", () => {
  const run = load();
  run('var ny=rollover(state,{start:"2027-08-16",end:"2028-06-09",courses:true,lessons:false,groups:true,assessments:false,events:true})');
  assert.equal(run("ny.schedule.length"), run("state.schedule.length"));
  assert.ok(run("ny.schedule.every(x=>ny.courses.some(c=>c.id===x.courseId))"));
  assert.ok(run('ny.events.filter(e=>e.type==="aktivitet").every(e=>e.groups.every(g=>ny.groups.some(x=>x.id===g)))'));
  assert.deepEqual(run("ny.cancel"), {});
});

test("kriteriematris ger betygssteg", () => {
  const run = load();
  assert.equal(run('markToGrade({})'), null);
  assert.equal(run('markToGrade({E:"g"})'), "E");
  assert.equal(run('markToGrade({E:"g",C:"y"})'), "D");
  assert.equal(run('markToGrade({E:"g",C:"g"})'), "C");
  assert.equal(run('markToGrade({E:"g",C:"g",A:"y"})'), "B");
  assert.equal(run('markToGrade({E:"g",C:"g",A:"g"})'), "A");
  assert.equal(run('markToGrade({E:"r"})'), "F");
  assert.equal(run('markToGrade({E:"y"})'), "F");
  assert.equal(run('markToGrade({E:"y"},"lokal")'), "2");
  assert.equal(run('markToGrade({E:"g",C:"g"},"lokal")'), "4");
});

test("täckning räknar bedömda arbetsområden och antal prov", () => {
  const run = load();
  run('unit("u6").status="bedomd"');
  const id = run('unit("u6").contentIds[0]');
  assert.equal(run(`coverage("GRGRMAT01/7-9","all")["${id}"].state`), "covered");
  assert.equal(run(`coverage("GRGRMAT01/7-9","all")["${id}"].assessed`), true);
  assert.ok(Array.isArray(run(`coverage("GRGRMAT01/7-9","all")["${id}"].tests`)));
});

test("kalendarium från inklistrade Excel-rader", () => {
  const run = load();
  const rows = run(`parseCalendarRows("Datum\\tSlut\\tNamn\\tTyp\\n2026-10-26\\t2026-10-30\\tHöstlov\\n3/12/2026\\t\\tFriluftsdag\\n2027-01-08;;Studiedag\\n15.1\\t\\tUtvecklingssamtal\\tHändelse",2027)`);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0], { title: "Höstlov", start: "2026-10-26", end: "2026-10-30", type: "lov" });
  assert.equal(rows[1].start, "2026-12-03");
  assert.equal(rows[1].type, "aktivitet");
  assert.equal(rows[2].type, "studiedag");
  assert.equal(rows[3].start, "2027-01-15");
  assert.equal(rows[3].type, "annat");
  const n = run("state.events.length");
  const r1 = run(`mergeEvents(state,parseCalendarRows("2030-01-01\\tTestdag\\tStudiedag"))`);
  assert.deepEqual(r1, { added: 1, updated: 0 });
  const r2 = run(`mergeEvents(state,parseCalendarRows("2030-01-01\\t2030-01-02\\tTestdag\\tStudiedag"))`);
  assert.deepEqual(r2, { added: 0, updated: 1 });
  assert.equal(run("state.events.length"), n + 1);
});

test("kriterier delas i delar och kunskapsmatrisen hämtar från uppgifter", () => {
  const run = load();
  const parts = run('critParts({E:"Eleven lyssnar. Eleven läser. Eleven väljer.",C:"Eleven lyssnar väl. Eleven läser väl. Eleven väljer väl.",A:"Eleven lyssnar mycket väl. Eleven läser mycket väl. Eleven väljer mycket väl."},["E","C","A"])');
  assert.equal(parts.length, 3);
  assert.equal(parts[1].C, "Eleven läser väl.");
  assert.equal(run('critParts({E:"En. Två.",C:"Bara en.",A:"A. B."},["E","C","A"]).length'), 1);
  assert.equal(run('partsToGrade({"0.0":{E:"g",C:"g"},"0.1":{E:"g"},"0.2":{E:"g",C:"g",A:"g"}},0,3)'), "C");
  run('var cr={levels:["E","C","A"],aspects:[{E:"Eleven lyssnar. Eleven läser.",C:"Eleven lyssnar väl. Eleven läser väl.",A:"Eleven lyssnar mycket väl. Eleven läser mycket väl."}]}');
  run('state.assessments.push({id:"k1",courseId:"c-en",groupId:"g8b",date:"2026-09-01",aspects:[0]},{id:"k2",courseId:"c-en",groupId:"g8b",date:"2026-10-01",aspects:[0]})');
  run('state.grades.k1={s1:{k:"E",asm:{"0":{E:"y"}}}};state.grades.k2={s1:{k:"C",asm:{"0.1":{E:"g",C:"g"}}}}');
  const d = run('derivedMarks(state,"c-en","s1",cr)');
  assert.equal(d["0.0"].E.m, "y");
  assert.equal(d["0.1"].E.m, "g");
  assert.equal(d["0.1"].C.m, "g");
});

test("processkoder tolkas och nytt läsår behåller elevernas anpassningar", () => {
  const run = load();
  assert.equal(run('procVal(" 1 234 ")'), "1234");
  assert.equal(run('procVal("Klar")'), "k");
  assert.equal(run('procVal("GF")'), "gf");
  assert.equal(run('procVal("of")'), "of");
  assert.equal(run('procVal("för hand")'), "för hand");
  run('group("g8b").students[0].adapt=["tid"]');
  run('var ny=rollover(state,{start:"2027-08-16",end:"2028-06-09",courses:true,lessons:false,groups:true,assessments:false,events:true})');
  assert.deepEqual(run("ny.groups[0].students[0].adapt"), ["tid"]);
  assert.deepEqual(run("ny.process"), []);
  run('state.process=undefined');
  assert.ok(run('snapshotYear(state).process.length===0'));
});

test("iCal: import av veckoschema och händelser, och export", () => {
  const run = load();
  const ics = "BEGIN:VCALENDAR\\nBEGIN:VEVENT\\nSUMMARY:Engelska 5\\nDTSTART;TZID=Europe/Stockholm:20261116T082000\\nDTEND;TZID=Europe/Stockholm:20261116T092000\\nRRULE:FREQ=WEEKLY\\nLOCATION:B12\\nEND:VEVENT\\nBEGIN:VEVENT\\nSUMMARY:Svenska 1\\nDTSTART:20261117T100000\\nDTEND:20261117T110000\\nEND:VEVENT\\nBEGIN:VEVENT\\nSUMMARY:Svenska 1\\nDTSTART:20261124T100000\\nDTEND:20261124T110000\\nEND:VEVENT\\nBEGIN:VEVENT\\nSUMMARY:Jullov\\nDTSTART;VALUE=DATE:20261221\\nDTEND;VALUE=DATE:20270108\\nEND:VEVENT\\nEND:VCALENDAR";
  const r = run(`splitICS(parseICS("${ics}"))`);
  assert.equal(r.slots.length, 2);
  assert.deepEqual([r.slots[0].day, r.slots[0].start, r.slots[0].end, r.slots[0].room], [1, "08:20", "09:20", "B12"]);
  assert.equal(r.slots[1].n, 2);
  assert.equal(r.events.length, 1);
  assert.deepEqual([r.events[0].start, r.events[0].end, r.events[0].type], ["2026-12-21", "2027-01-07", "lov"]);
  const out = run("buildICS(state)");
  assert.ok(out.startsWith("BEGIN:VCALENDAR") && out.includes("BEGIN:VEVENT") && out.includes("SUMMARY:Svenska 8B"));
});

test("schema från PDF: dagkolumner och lektioner", () => {
  const run = load();
  const items = [
    { str: "Måndag 16/11", x: 100, y: 50, w: 60 }, { str: "Tisdag 17/11", x: 250, y: 50, w: 60 }, { str: "Onsdag", x: 400, y: 50, w: 40 },
    { str: "Torsdag", x: 550, y: 50, w: 40 }, { str: "Fredag", x: 700, y: 50, w: 40 },
    { str: "08:00", x: 20, y: 100, w: 20 },
    { str: "08:20", x: 90, y: 100, w: 20 }, { str: "Engelska 5", x: 100, y: 112, w: 50 }, { str: "TE22a", x: 100, y: 124, w: 30 }, { str: "B12", x: 100, y: 136, w: 20 }, { str: "09:20", x: 150, y: 148, w: 20 },
    { str: "10:00-11:00", x: 240, y: 200, w: 50 }, { str: "Svenska 1 TE22a", x: 245, y: 212, w: 60 },
    { str: "13:00", x: 690, y: 300, w: 20 }, { str: "Mentorstid", x: 700, y: 312, w: 50 }, { str: "13:30", x: 740, y: 324, w: 20 },
  ];
  const r = run(`parsePdfSchedule(${JSON.stringify(items)})`);
  assert.equal(r.length, 3);
  assert.deepEqual(r[0], { day: 1, start: "08:20", end: "09:20", text: "Engelska 5 TE22a", room: "B12" });
  assert.deepEqual([r[1].day, r[1].start, r[1].end, r[1].text], [2, "10:00", "11:00", "Svenska 1 TE22a"]);
  assert.deepEqual([r[2].day, r[2].start, r[2].end], [5, "13:00", "13:30"]);
  assert.equal(run('guessCourse(state,"Matematik 8B sal C3")'), "c-ma");
});

test("process: förväntat antal ord per lektion", () => {
  const run = load();
  run('var pr={parts:["Disposition",{name:"Källor",kind:"text"}],cols:[{id:"a"},{id:"b"},{id:"c"},{id:"d"}],minWords:800,maxWords:1200}');
  assert.deepEqual(run("procParts(pr).map(x=>x.kind)"), ["check", "text"]);
  assert.equal(run("procExpected(pr,0)"), 200);
  assert.equal(run("procExpected(pr,3)"), 800);
  assert.equal(run("procClass2('150',procExpected(pr,0),null)"), "pbehind");
  assert.equal(run("procClass2('450',procExpected(pr,1),null)"), "pok");
  run('pr.count="lesson"');
  assert.equal(run("procExpected(pr,3)"), 200);
  assert.equal(run("procClass2('120',null,300)"), "plow");
  assert.equal(run("procClass2('gf',200,300)"), "pgf");
});

test("klockslag i 24-timmarsformat", () => {
  const run = load();
  assert.equal(run('normTime("820")'), "08:20");
  assert.equal(run('normTime("8.20")'), "08:20");
  assert.equal(run('normTime("1335")'), "13:35");
  assert.equal(run('normTime("14")'), "14:00");
  assert.equal(run('normTime("09:05")'), "09:05");
  assert.equal(run('normTime("25:00")'), "25:00");
});

test("schema från PDF på engelska med AM/PM", () => {
  const run = load();
  const items = [
    { str: "Monday", x: 100, y: 50, w: 40 }, { str: "Tuesday", x: 250, y: 50, w: 40 }, { str: "Wednesday", x: 400, y: 50, w: 50 },
    { str: "Thursday", x: 550, y: 50, w: 50 }, { str: "Friday", x: 700, y: 50, w: 40 },
    { str: "Torget", x: 100, y: 30, w: 30 },
    { str: "1:35 PM", x: 90, y: 100, w: 30 }, { str: "English 5", x: 100, y: 112, w: 50 }, { str: "2:15 PM", x: 150, y: 140, w: 30 },
    { str: "10:00 AM - 10:55 AM", x: 690, y: 200, w: 80 }, { str: "Swedish 1", x: 700, y: 212, w: 50 },
  ];
  const r = run(`parsePdfSchedule(${JSON.stringify(items)})`);
  assert.equal(r.length, 2);
  assert.deepEqual([r[0].day, r[0].start, r[0].end, r[0].text], [1, "13:35", "14:15", "English 5"]);
  assert.deepEqual([r[1].day, r[1].start, r[1].end, r[1].text], [5, "10:00", "10:55", "Swedish 1"]);
});

test("lösenordsskydd: kryptera och dekryptera", async () => {
  const run = load();
  const ctx = run.ctx;
  const k = await ctx.makeKey("hemligt");
  const env = await ctx.encryptText(JSON.stringify({ courses: [], hej: "å" }), k);
  assert.equal(env.format, "lararbordet-krypterad");
  assert.ok(!JSON.stringify(env).includes("hej"));
  const back = await ctx.decryptEnvelope(env, "hemligt");
  assert.equal(JSON.parse(back.text).hej, "å");
  await assert.rejects(() => ctx.decryptEnvelope(env, "fel"));
  assert.ok(ctx.readEnvelope("<html><script type=\"application/json\" id=\"pbdata\">" + JSON.stringify(env) + "</script></html>"));
  assert.equal(ctx.readEnvelope("{\"courses\":[]}"), null);
});

test("anpassad gymnasieskola finns med ämnen, kurser, ämnesområden och kriterier", () => {
  const run = load();
  const forms = run("FORMS.map(f=>f.id)");
  for (const f of ["GYAN", "GYANOLD", "GYANO"]) assert.ok(forms.includes(f), f);
  assert.equal(run('FORM_LABEL.GYAN'), "Anpassad gymnasieskola");
  const pid = run('FORMS.find(f=>f.id==="GYAN").subjects.find(s=>s.id==="ADMN").plans[0].id');
  assert.ok(run(`subj("${pid}").areas.length>0`));
  assert.deepEqual(run(`critFor("${pid}").levels`), ["E", "C", "A"]);
  const o = run('FORMS.find(f=>f.id==="GYANO").subjects[0].plans[0].id');
  assert.deepEqual(run(`critFor("${o}").levels`), ["G", "F"]);
  assert.equal(run('formOf("GRGRSVE01/7-9")'), "GR");
});

test("delat arbetsområde: inga elever, veckodagar följer med, matris följer med", () => {
  const run = load();
  const pkg = run('exportUnit(state,"u2")');
  const json = JSON.stringify(pkg);
  for (const name of run("state.groups[0].students.map(s=>s.name)")) assert.ok(!json.includes(name), "elevnamn får inte följa med");
  assert.ok(!json.includes('"grades"'));
  assert.ok(pkg.assessments.some((a) => a.aspects.length), "betygskriterierna följer med");
  const before = run("state.units.length");
  const r = run(`importUnit(state,${json},"c-sv","2027-03-03","g8b")`);
  assert.equal(run("state.units.length"), before + 1);
  assert.equal(r.unit.start, "2027-03-01", "börjar på måndagen samma vecka");
  const days = run(`lessonsOf("${r.unit.id}").map(l=>parseD(l.date).getDay())`);
  const orig = run('lessonsOf("u2").map(l=>parseD(l.date).getDay())');
  assert.deepEqual(days, orig);
  assert.equal(r.assessments, pkg.assessments.length);
  /* annat ämne: centralt innehåll och kriterier följer inte med */
  const r2 = run(`importUnit(state,${json},"c-ma","2027-04-05","")`);
  assert.equal(r2.unit.contentIds.length, 0);
  assert.equal(r2.assessments, pkg.assessments.length, "kursens elevgrupp används");
  assert.ok(run(`state.assessments.filter(a=>a.unitId==="${r2.unit.id}").every(a=>!a.aspects.length)`), "kriterier från ett annat ämne följer inte med");
  run('state.courses.push({id:"cx",name:"X",subjectId:"GRGRSVE01/7-9",groupId:"",color:"#000"})');
  assert.equal(run(`importUnit(state,${json},"cx","2027-04-05","")`).assessments, 0, "utan elevgrupp hoppas uppgifterna över");
  assert.throws(() => run('importUnit(state,{type:"lararbordet-kurs"},"c-sv")'));
});

test("ämnesanalys hittar elever under E och obedömt innehåll", () => {
  const run = load();
  const an = run('analyzeGroup(state,"g8b")');
  const sv = an.courses.find((c) => c.courseId === "c-sv");
  assert.ok(sv.below >= 1);
  assert.ok(sv.students.filter((s) => s.below).every((s) => s.median === "F" || s.last === "F"));
  assert.ok(sv.content.notAssessed > 0 && sv.content.notAssessed < sv.content.total);
  const anon = run('exportAnalysis(analyzeGroup(state,"g8b"),false)');
  for (const name of run("state.groups[0].students.map(s=>s.name)")) assert.ok(!JSON.stringify(anon).includes(name), "utan namn: bara initialer");
  const named = run('exportAnalysis(analyzeGroup(state,"g8b"),true)');
  const m = run(`mergeAnalyses(analyzeGroup(state,"g8b"),[${JSON.stringify(named)}])`);
  assert.equal(m.courses.length, an.courses.length * 2);
  assert.ok(m.risk[0].courses.length >= 2, "samma elev i flera ämnen räknas ihop");
});

test("täckning per klass", () => {
  const run = load();
  run('state.groups.push({id:"g9a",name:"9A",students:[]});state.courses.push({id:"c-sv9",name:"Svenska 9A",subjectId:"GRGRSVE01/7-9",groupId:"g9a",color:"#000"});state.units.push({id:"ux",courseId:"c-sv9",title:"X",start:"2026-09-01",end:"2026-09-20",status:"klar",contentIds:["GRGRSVE01/7-9~4.5"]})');
  const a = run('covSummary("GRGRSVE01/7-9","g:g9a")');
  const b = run('covSummary("GRGRSVE01/7-9","g:g8b")');
  const all = run('covSummary("GRGRSVE01/7-9","all")');
  assert.equal(a.covered, 1);
  assert.ok(b.covered > 1);
  assert.equal(all.covered, b.covered + 1);
  /* manuell avbockning för en klass gäller bara den klassen */
  run('state.manual["g9a|GRGRSVE01/7-9~4.6"]=true');
  assert.equal(run('covSummary("GRGRSVE01/7-9","g:g9a")').covered, 2);
  assert.equal(run('covSummary("GRGRSVE01/7-9","g:g8b")').covered, b.covered);
  assert.equal(run('covSummary("GRGRSVE01/7-9","all")').covered, all.covered + 1);
});

test("rullande schema: A/B/C-veckor och sammanslagning", () => {
  const run = load();
  run('state.rotation={n:3,start:"2026-08-17"}');
  assert.equal(run('rotWeek(parseD("2026-08-19"),3)'), 1);
  assert.equal(run('rotWeek(parseD("2026-08-24"),3)'), 2);
  assert.equal(run('rotWeek(parseD("2026-09-07"),3)'), 1, "börjar om efter tre veckor");
  assert.equal(run('rotWeek(parseD("2026-08-10"),3)'), 3, "veckan före A är C");
  run('state.schedule=[{id:"x",courseId:"c-sv",day:1,start:"08:00",end:"09:00",weeks:"r:3:2"}];state.removed={}');
  const d = run('slotDates(state,state.schedule[0],"2026-08-17","2026-09-30")');
  assert.deepEqual(d, ["2026-08-24", "2026-09-14"]);
  assert.equal(run('mergeWeeks("r:3:1","r:3:2")'), "r:3:1,2");
  assert.equal(run('mergeWeeks("r:3:1,2","r:3:3")'), "alla");
  assert.equal(run('mergeWeeks("jamna","udda")'), "alla");
  assert.equal(run('mergeWeeks("r:2:1","jamna")'), null);
  assert.equal(run('weeksLabel("r:3:1,3")'), "A och C-veckor (3-veckorsschema)");
  assert.equal(run('weeksLabel("r:2:2")'), "B-veckor");
});

test("arbetstid: dagens första och sista bundna tid, ramtid och saldo", () => {
  const run = load();
  run('state.schedule=[{id:"a",courseId:"c-sv",day:1,start:"08:10",end:"09:00",weeks:"alla"},{id:"b",courseId:"c-sv",day:1,start:"14:00",end:"15:30",weeks:"alla"},{id:"c",courseId:"c-sv",day:2,start:"10:00",end:"11:00",weeks:"alla"}]');
  run('state.worktime={tasks:[{name:"Arbetslagsmöte",day:2,start:"15:00",end:"16:00"},{name:"Rastvakt",day:-1,min:40}]}');
  const w = run('wtWeek(state,"2026-11-30")');
  assert.equal(w.days[0].from, 490); assert.equal(w.days[0].to, 930);
  assert.equal(w.days[0].lunch, 30, "lunch dras av på långa dagar");
  assert.equal(w.days[0].work, 410);
  assert.equal(w.days[1].from, 600); assert.equal(w.days[1].to, 960, "mötet förlänger dagen");
  assert.equal(w.days[1].lunch, 30);
  run(`state.schedule.push({id:"d",courseId:"c-sv",day:4,start:"08:00",end:"11:00",weeks:"alla"})`);
  assert.equal(run(`wtWeek(state,"2026-11-30")`).days[3].lunch, 0, "kortare dag än 5 h: ingen lunch");
  assert.equal(w.other, 40);
  assert.equal(Math.round(w.target), Math.round(1360 * 60 / 38.8), "35 h per vecka på heltid");
  run('state.worktime.grad=50');
  assert.equal(Math.round(run('wtTarget(state)')), Math.round(1360 * 60 / 38.8 / 2));
  run('state.worktime.log=[{date:"2026-11-30",type:"over",min:60},{date:"2026-12-01",type:"early",min:90}]');
  assert.equal(run("wtBalance(state)"), -30);
  run('state.worktime.trust=[{date:"2026-12-01",min:120,what:"Rättning och bedömning"},{date:"2026-11-02",min:60,what:"Planering"}]');
  const t = run('trustSummary(state,"2026-12-02")');
  assert.equal(t.week, 120); assert.equal(t.done, 180);
  assert.ok(t.expected > 0 && t.expected < t.year);
});

test("skolverksdata: inga ihopklistrade ord från bearbetningen av betygskriterierna", () => {
  const all = JSON.stringify(DATA.crit);
  // kända fel: fetstilsgränser och <br> som tog bort mellanslaget mellan två ord
  for (const bad of ["ändamålsenligaoch", "säkerhetenkla", "mycketgod", "med*enkla*", "*komplex*problem", "med säkerhetavancerad"])
    assert.ok(!all.includes(bad), "hittade " + bad);
  // varje fetstilsmarkering ska vara parad, annars syns en lös asterisk i appen
  for (const v of Object.values(DATA.crit)) for (const d of Object.values(v)) for (const ps of Object.values(d))
    for (const p of ps) assert.equal((p.match(/\*/g) || []).length % 2, 0, p.slice(0, 80));
});

test("skolverksdata: varje plan har namngivna områden med innehåll", () => {
  const seen = new Set();
  for (const f of DATA.catalog.forms) for (const s of f.subjects) for (const p of s.plans) {
    seen.add(p.id);
    assert.ok(p.areas.length && p.areas.every(a => a[0] && a[1].length && a[1].every(t => t.trim())), "tomt område i " + p.id);
  }
  assert.ok(seen.has("NATV/NATV1000X") && seen.has("GRGRSVE01/7-9"));
});

test("sparade kriteriedelar flyttas när Skolverkets text ger ny uppdelning", () => {
  const run = load();
  assert.equal(run('critParts(critFor("DAK/DAKKLA31a").aspects[0],critFor("DAK/DAKKLA31a").levels).length'), 5);
  assert.equal(run('critParts(critFor("SPE/SPETRA31").aspects[1],critFor("SPE/SPETRA31").levels).length'), 1);
  const s = run(`normalize({courses:[{id:"c1",subjectId:"DAK/DAKKLA31a"},{id:"c2",subjectId:"SPE/SPETRA31"}],
    assessments:[{id:"a1",courseId:"c1",aspects:[0]},{id:"a2",courseId:"c2",aspects:[1]}],
    grades:{a1:{s1:{asm:{"0":{E:"g",C:"y"}}}},a2:{s1:{k:"C",asp:{"1":"E"},asm:{"1.0":{E:"g"},"1.3":{E:"r"},"1.5":{C:"y"}}},s2:{asm:{"1":{A:"g"}}},
      s3:{k:"E",asp:{"1":"E"},asm:{"1.0":{E:"g"},"1.1":{E:"g"},"1.2":{E:"g"},"1.3":{E:"g"},"1.4":{E:"g"},"1.5":{E:"r"}}}}},
    archive:[{id:"y1",courses:[{id:"c9",subjectId:"DAK/DAKKLA31a"}],assessments:[],grades:{},kmat:{g9:{s9:{c9:{m:{},c:{"0":"Arkiv"}}}}}}],
    kmat:{g1:{s1:{c1:{m:{"0":{E:"g"}},c:{"0":"Bra"}},c2:{m:{"1.0":{E:"g"},"1.1":{E:"g"}},c:{"1.0":"Ett","1.2":"Två","1.4":"Ett"}}}}}})`);
  // ett helt kriterium blir fem delar med samma markering
  assert.deepEqual(Object.keys(s.grades.a1.s1.asm).sort(), ["0.0", "0.1", "0.2", "0.3", "0.4"]);
  assert.deepEqual(s.grades.a1.s1.asm["0.3"], { E: "g", C: "y" });
  assert.deepEqual(s.kmat.g1.s1.c1.m["0.4"], { E: "g" });
  assert.equal(s.kmat.g1.s1.c1.c["0.2"], "Bra");
  // sex delar blir en: olika markeringar blir "delvis", lika behålls, kommentarer läggs ihop
  assert.deepEqual(s.grades.a2.s1.asm, { "1": { E: "y", C: "y" } });
  assert.deepEqual(s.kmat.g1.s1.c2.m, { "1": { E: "g" } });
  assert.deepEqual(s.kmat.g1.s1.c2.c, { "1": "Ett / Två" });
  // kriteriets steg räknas om ur de flyttade delarna, det samlade omdömet (k) rörs inte
  assert.equal(s.grades.a2.s1.asp["1"], "F");
  assert.equal(s.grades.a2.s1.k, "C");
  assert.deepEqual(s.grades.a2.s3.asm, { "1": { E: "g" } });
  assert.equal(s.grades.a2.s3.asp["1"], "E");
  // arkiverade läsår flyttas med sina egna kurser
  assert.deepEqual(s.archive[0].kmat.g9.s9.c9.c, { "0.0": "Arkiv", "0.1": "Arkiv", "0.2": "Arkiv", "0.3": "Arkiv", "0.4": "Arkiv" });
  // det som redan passar rörs inte
  assert.deepEqual(s.grades.a2.s2.asm, { "1": { A: "g" } });
  const again = run("JSON.stringify(migrateCritKeys(" + JSON.stringify(s) + "))");
  assert.deepEqual(JSON.parse(again).grades, s.grades);
});

test("betygskriteriernas delar visar ingen lös asterisk, och meningsgränserna är oförändrade", () => {
  const run = load();
  assert.deepEqual(run('balanceBold(splitSent("Processen är *oformulerad. Eleven gör* något. Sen *bra*."))'),
    ["Processen är *oformulerad.*", "*Eleven gör* något.", "Sen *bra*."]);
  const r = run(`(()=>{let loose=[],moved=0;const all=CRIT();for(const k in all)for(const y in all[k])for(const l in all[k][y])for(const p of all[k][y][l]){
    const a=splitSent(p),b=balanceBold(a);if(a.length!==b.length||a.some((t,i)=>t.replace(/\\*/g,"").trim()!==b[i].replace(/\\*/g,"").trim()))moved++;
    for(const t of b)if(t.replace(/\\*([^*]+)\\*/g,"").includes("*"))loose.push(t)}return {loose:loose.slice(0,3),n:loose.length,moved}})()`);
  assert.equal(r.moved, 0);
  assert.equal(r.n, 0, JSON.stringify(r.loose));
  // och det som faktiskt visas: delarna från critParts för varje kriterium i alla planer
  const v = run(`(()=>{let loose=[],parts=0;for(const id of Object.keys(PLAN)){const cr=critFor(id);if(!cr)continue;
    for(const A of cr.aspects)for(const pt of critParts(A,cr.levels))for(const t of Object.values(pt)){parts++;if(String(t||"").replace(/\\*([^*]+)\\*/g,"").includes("*"))loose.push(id+": "+t)}}
    return {parts,n:loose.length,loose:loose.slice(0,3)}})()`);
  assert.ok(v.parts > 10000);
  assert.equal(v.n, 0, JSON.stringify(v.loose));
  assert.deepEqual(run('critParts({E:"Arbetet är *oformulerad. Eleven gör* något.",C:"Arbetet är *formulerad. Eleven gör* mer.",A:"Arbetet är *väl formulerad. Eleven gör* allt."},["E","C","A"])[0].E'), "Arbetet är *oformulerad.*");
});
