/* ---------- start ---------- */
if(location.protocol==="https:"&&"serviceWorker" in navigator){navigator.serviceWorker.register("sw.js").catch(()=>{})}
resetUndo();render();setSync();setTimeout(checkUpdate,1500);const narrow=window.matchMedia("(max-width: 700px)").matches;
if(IS_MOBILE_APP){location.hash="fil";render()}
else if(DESKTOP)loadBkConf().then(desktopInit);
else if(ENC_PENDING){lockedScreen();unlockStart()}
else if(FIRST&&narrow){FIRST_PHONE=true;location.hash="fil";render()}
else if(!DESKTOP&&canPick)HANDLE_READY.then(autoOpen).then(on=>{if(!on&&FIRST)welcomeModal()});
else if(FIRST)welcomeModal();
/* sparar också med jämna mellanrum, som en extra säkerhet om något sparande har missats */
/* sparar direkt om fliken stängs eller byts medan en ändring väntar */
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&dirty&&!READONLY&&(DESKTOP?filePath:fileHandle)){clearTimeout(saveT);saveFile(false)}});
setInterval(()=>{if(dirty&&!saving&&!READONLY&&(DESKTOP?filePath:fileHandle))saveFile(false)},45000);

/* tidtagaruret för förtroendetid: uppdatera visningen varje halvminut */
setInterval(()=>{const r=document.querySelector(".wt-run");if(r&&ui.trustStart)r.textContent="⏱ "+hm(Math.round((Date.now()-ui.trustStart)/60000))},30000);
