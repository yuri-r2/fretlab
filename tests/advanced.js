const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const source = fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8').replace('/* ---------- boot ---------- */','window.__A = { S, EX, ADVANCED_STUDIES, ESSENTIALS, focusEx, exOpen, exSetSelection, skipExercise, exStat, exDueList, P, AU, exForecast, exUpcoming, exDraw, exStart, exStop, exSched, exSync, exPos, innerMoves, quartalMoves, vNotes, rtBlocks, UNITS, R, routineBlock };\n/* ---------- boot ---------- */');
const tmp = path.join(os.tmpdir(),'fretlab-advanced.html');fs.writeFileSync(tmp,source);
(async()=>{
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('file://'+tmp+'#library');
  const result=await page.evaluate(()=>{
   const {S,EX,ADVANCED_STUDIES,ESSENTIALS,focusEx,exOpen,skipExercise,exStat,exDueList,innerMoves,quartalMoves,vNotes,rtBlocks}=window.__A,failures=[];
   const check=(ok,msg)=>{if(!ok)failures.push(msg);};
   check(ADVANCED_STUDIES.length===5 && ADVANCED_STUDIES.every(e=>e.steps.length===4),'five complete four-step studies');
   const pedals=EX.find(e=>e.id==='adv_pedals'),final=pedals.steps[3],example=final.build(0),tuning=[64,59,55,50,45,40];
   check(!final.create&&!final.observe&&final.goal>pedals.steps[1].goal,'the final pedal study uses technical feedback and a higher tempo goal');
   check(example.L===16&&example.ev.some(e=>e.d===.25)&&example.ev.some(e=>e.n.length>1),'the final study combines sixteenths and simultaneous voices');
   check(example.ev.every((e,i)=>e.t+e.d===(example.ev[i+1]?.t??example.L)),'the written rhythm fills four bars without gaps or overlaps');
   for(let bar=0;bar<4;bar++){
    const events=example.ev.filter(e=>e.t>=bar*4&&e.t<(bar+1)*4),pcs=[[0,2,4,7,11],[9,1,4,8,11],[5,9,11,4],[11,2,9,4]][bar];
    check(events.filter(e=>e.acc).map(e=>e.t-bar*4).join()==='0,1.5,3','3–3–2 accents in bar '+bar);
    for(const offset of [0,1.5]){const pinch=events.find(e=>e.t===bar*4+offset);check(pinch.n.length===2&&pinch.n.some(n=>n.s===0&&n.f===0)&&pinch.n.some(n=>n.s>=3),'bass and high E pinch in bar '+bar);}
    check(events.at(-1).n.map(n=>n.s).sort().join()==='0,1,2','upper chord resolves the bar on beat 4');
    const high=events.flatMap(e=>e.n.filter(n=>n.s===0).map(n=>({t:e.t,hold:n.hold})));
    check(high.every((n,i)=>n.t+n.hold===(high[i+1]?.t??(bar+1)*4)),'the guide sustains high E until its next attack in bar '+bar);
    check(events.every(e=>e.n.every(n=>pcs.includes((tuning[n.s]+n.f)%12)&&e.grip.f[5-n.s]===n.f)),'notes match the harmony and displayed grip in bar '+bar);
    check(events.some((e,i)=>i&&e.n.length===1&&events[i-1].n.length===1&&Math.abs(e.n[0].s-events[i-1].n[0].s)>1),'each bar includes a written string skip');
   }
   check(!/record|invent|your phone/i.test(final.d+' '+final.criteria),'the technical study has no off-screen writing or recording requirement');
   check(rtBlocks('writer').filter(b=>b.t==='Your inner melody'||b.t==='Develop a motif').every(b=>EX.find(e=>e.id===b.ex()).steps[b.step].create),'writing blocks still open creative tasks');
   check(ESSENTIALS.slice(0,4).every(x=>x.id.startsWith('neck_')),'the default path starts with fretboard parts');
   check(focusEx().id==='neck_octaves','fresh focus is an original octave study');
   for(let key=0;key<12;key++){
    const moves=innerMoves(key),notes=moves.map(m=>vNotes(m,'std'));
    check(notes.every(n=>n[0].midi%12===key && (n.at(-1).midi-key+120)%12===2),'fixed outer voices '+key);
    for(let i=1;i<4;i++)check(notes[i].filter((n,j)=>n.midi!==notes[i-1][j].midi).length===1,'exactly one moving voice '+key+' '+i);
    const expected=[[5,10,3],[7,0,5],[9,2,7],[7,0,5]];
    quartalMoves(key).forEach((m,i)=>check(vNotes(m,'std').map(n=>(n.midi-key+120)%12).join()===expected[i].join(),'Dorian fourth-stack spelling '+key+' '+i));
   }
   const id=ESSENTIALS[0].id;exOpen(id,0);const before=JSON.stringify(exStat(id));skipExercise(id);
   check(!exStat(id).done.some(Boolean) && JSON.stringify(exStat(id))===before,'skipping does not manufacture completion or tempo records');
   check(focusEx().id===ESSENTIALS[1].id,'skipping advances the recommendation');
   check(!exDueList().some(x=>x.e.id===id),'skipped exercises are excluded from automatic reviews');
   skipExercise(id);check(focusEx().id===id && !exStat(id).done.some(Boolean),'undo restores the recommendation without marking it complete');
   return failures;
  });assert.deepEqual(result,[]);
  await page.evaluate(()=>window.__A.exOpen('neck_octaves',0));
  await page.click('#pSkip');
  assert.equal(await page.locator('#exPlayer').isVisible(),false,'skipping closes the player');
  assert.equal(await page.locator('#essCard [data-openex="neck_octaves"]').count(),0,'the skipped study disappears from the path');
  assert.equal(await page.locator('#skippedExercises').getAttribute('open'),null,'the skipped folder stays closed');
  assert.equal(await page.locator('#skippedList [data-skipped-ex]').count(),0,'skipped titles are absent until the folder is opened');
  const skipBox=await page.locator('#essCard [data-skipex]').boundingBox(),practiceBox=await page.locator('#essCard .ess-actions [data-openex]').boundingBox();
  assert.ok(skipBox.width<70 && Math.abs(skipBox.y+skipBox.height/2-practiceBox.y-practiceBox.height/2)<1,'Skip is compact and beside Practice');
  await page.waitForTimeout(1600);await page.reload();
  assert.equal(await page.evaluate(()=>window.__A.S.exskip.includes('neck_octaves')),true,'skip survives reload');
  await page.evaluate(()=>{
   const a=window.__A;
   for(const id of ['sweeps','majcaged','rh_odd','cagedarp'])a.skipExercise(id);
   a.S.exfav.push('neck_octaves','sweeps');
   a.S.exlog.push({id:'neck_octaves',s:0,k:0,r:'clean',t:Date.now(),b:80});
  });
  await page.click('.tab[data-tab="library"]');await page.click('#view-library [data-go="exercises"]');
  for(const id of ['neck_octaves','sweeps','majcaged','rh_odd','cagedarp'])assert.equal(await page.locator('#exList [data-ex="'+id+'"], #exRecent [data-ex="'+id+'"], #exRecent [data-res="'+id+'"]').count(),0,'hidden from normal lists and recents: '+id);
  await page.fill('#exSearch','Octaves with a backbeat');
  assert.equal(await page.locator('#exList [data-ex="neck_octaves"]').count(),0,'search excludes skipped studies');
  await page.click('.tab[data-tab="today"]');
  assert.equal(await page.locator('#rtFocus option[value="neck_octaves"], #upNext [data-openex="neck_octaves"]').count(),0,'Today excludes skipped studies');
  assert.deepEqual(await page.evaluate(()=>['auto','quick','deep','writer'].flatMap(key=>window.__A.rtBlocks(key)).filter(b=>window.__A.S.exskip.includes(typeof b.ex==='function'?b.ex():b.ex)).map(b=>b.ex)),[],'every practice plan excludes skipped exercises');
  await page.click('.tab[data-tab="progress"]');
  assert.equal(await page.locator('#exHist [data-res="neck_octaves"], #exHistFilter option[value="neck_octaves"]').count(),0,'history hides skipped exercise rows without deleting records');
  assert.equal(await page.evaluate(()=>window.__A.S.exlog.some(x=>x.id==='neck_octaves')),true,'history data is retained');
  await page.click('.tab[data-tab="library"]');await page.click('#view-library [data-go="rhythm"]');
  assert.equal(await page.locator('#rEx [data-ex="rh_odd"]').count(),0,'Rhythm hides skipped exercises');
  await page.click('#libraryNav [data-go="explorer"]');await page.selectOption('#xScale','major');
  assert.equal(await page.locator('#xEx [data-ex="majcaged"]').count(),0,'Scales hides skipped exercises');
  await page.click('#libraryNav [data-go="voicings"]');
  await page.evaluate(()=>window.__A.skipExercise('adv_pedals'));
  assert.equal(await page.locator('#chordCards [data-study="adv_pedals"]').count(),0,'related-study links hide skipped exercises');
  await page.evaluate(()=>window.__A.skipExercise('adv_pedals'));
  await page.click('.tab[data-tab="learn"]');
  const lesson=await page.evaluate(()=>{const u=window.__A.UNITS.find(u=>u.practice.some(p=>p.ex==='cagedarp'));return {id:u.id,index:u.practice.findIndex(p=>p.ex==='cagedarp')};});
  await page.click('#theoryShelf summary');await page.click('#lnUnits [data-unit="'+lesson.id+'"]');await page.click('#lnTabs [data-v="practice"]');
  assert.equal(await page.locator('#lnPractice [data-prac="'+lesson.index+'"]').count(),0,'lesson practice links hide skipped exercises');
  await page.click('.tab[data-tab="library"]');await page.click('#skippedExercises summary');
  assert.equal(await page.locator('#skippedExercises').evaluate(n=>n.open),true,'the skipped folder opens');
  await page.locator('#skippedList [data-skipped-ex]').first().waitFor();
  assert.equal(await page.locator('#skippedList [data-skipped-ex]').count(),5,'skipped exercises are accessible in their folder');
  await page.locator('#skippedList [data-skipex="neck_octaves"]').click();
  assert.equal(await page.locator('#skippedList [data-skipped-ex="neck_octaves"]').count(),0,'Restore removes the exercise from the skipped folder');
  assert.equal(await page.locator('#essCard [data-openex="neck_octaves"]').count(),2,'Restore returns the study pill and practice action');
  assert.equal(await page.evaluate(()=>window.__A.S.exfav.includes('neck_octaves') && window.__A.S.exlog.some(x=>x.id==='neck_octaves')),true,'Restore retains favorites and history');
  for(const id of ['sweeps','majcaged','rh_odd','cagedarp'])await page.locator('#skippedList [data-skipex="'+id+'"]').click();
  assert.match(await page.locator('#skippedList').textContent(),/No skipped exercises/,'the empty folder is clear');
  await page.evaluate(()=>window.__A.ESSENTIALS.forEach(x=>window.__A.skipExercise(x.id)));
  assert.equal(await page.locator('#essCard .esspill').count(),0,'all skipped featured studies disappear');
  assert.match(await page.locator('#essCard').textContent(),/All featured studies are skipped/,'skipping everything is not reported as completion');
  await page.evaluate(()=>window.__A.ESSENTIALS.forEach(x=>window.__A.skipExercise(x.id)));
  await page.evaluate(()=>window.__A.exOpen('neck_octaves',0));await page.click('.tab[data-tab="library"]');
  await page.click('#essCard [data-skipex="neck_octaves"]');
  assert.equal(await page.evaluate(()=>location.hash),'#library','skipping a cached exercise keeps the current page');
  await page.click('#view-library [data-go="exercises"]');
  assert.equal(await page.locator('#exPlayer').isVisible(),false,'a cached skipped player does not reopen when returning to Exercises');
  await page.evaluate(()=>window.__A.skipExercise('neck_octaves'));
  await page.evaluate(()=>{const a=window.__A;Object.assign(a.R,{key:'quick',blocks:[{tool:'exercises',ex:'adv_inner',m:2,t:'Current study'},{tool:'exercises',ex:'adv_inner',m:2,t:'Same study again'},{tool:'exercises',ex:'adv_motif',m:2,t:'Next study'}],idx:0,running:true,paused:false,waiting:false});a.routineBlock();});
  await page.click('#pPlay');await page.click('#pSkip');
  assert.equal(await page.evaluate(()=>window.__A.R.activeEx),'adv_motif','skipping the current session exercise advances to an available block');
  assert.equal(await page.evaluate(()=>window.__A.P.running),false,'skipping stops the outgoing playback');
  assert.equal(await page.evaluate(()=>window.__A.R.blocks.some(b=>b.ex==='adv_inner')),false,'skipped exercises disappear from the entire active plan');
  await page.evaluate(()=>window.__A.skipExercise('adv_inner'));await page.click('#rpStop');
  await page.evaluate(()=>window.__A.exOpen('triads',0));await page.check('#pKeyCycle');await page.check('#pLadder');await page.click('#pBpm');await page.fill('#pBpmIn','80');await page.press('#pBpmIn','Enter');
  assert.match(await page.evaluate(()=>window.__A.exUpcoming(window.__A.P.viewPos,window.__A.exForecast()).text),/84 bpm/,'editing a paused tempo refreshes the inline tempo cue immediately');
  const transition=await page.evaluate(()=>{
   const {S,P,AU,exOpen,exStart,exStop,exForecast,exDraw,exPos,exSched,exSync}=window.__A,failures=[],check=(ok,msg)=>{if(!ok)failures.push(msg);};
   exOpen('triads',0);Object.assign(S.ui.exopts,{loop:true,count:false,keycycle:true,ladder:true});P.bpm=80;exStart();clearInterval(P.timer);cancelAnimationFrame(P.frame);
   let now=AU.ctx.currentTime;Object.defineProperty(AU.ctx,'currentTime',{configurable:true,get:()=>now});
   const old=P.keyPc,bus=P.bus,boundary=P.startT+P.L*60/P.bpm,next=exForecast()[0];
   check(next.data.keyPc===(old+5)%12 && next.bpm===84,'key and tempo preview match the next loop');
   now=boundary-P.bar*60/P.bpm;const pos=exPos(),cv=document.getElementById('pCanvas'),g=cv.getContext('2d'),draws=[],fill=g.fillText;
   g.fillText=function(t,x,y){draws.push({t:String(t),x,y});return fill.apply(this,arguments);};exDraw(pos);g.fillText=fill;
   check(P.loopQueue.length===0,'visual preparation begins before audio lookahead');
   check(!document.getElementById('pUpcoming') && draws.some(d=>d.t.includes('84 bpm')&&d.t.includes('in 4 beats')&&d.y===cv.clientHeight-10),'the final bar has an inline key/tempo countdown in the tablature');
   const edge=Math.round(Math.min(cv.clientWidth*.28,190))+(P.L-pos)*P.ppb,first=next.data.ev[0];
   check(first.n.every(n=>draws.some(d=>d.t===String(n.f)&&Math.abs(d.x-edge)<1 && Math.abs(d.y-(128+n.s*27+.5))<1)),'the approaching loop contains the actual new-key fret numbers');
   now=boundary-.12;exSched();now=boundary+.001;exSync();
   check(P.keyPc===next.data.keyPc && P.bpm===next.bpm,'preview and audio arrive at the same key/tempo');
   check(P.previous.keyPc===old && P.bus===bus,'previous-key notation and sounding audio survive the boundary');
   exStop();return failures;
  });assert.deepEqual(transition,[]);
  const selectedPreview=await page.evaluate(()=>{
   const a=window.__A,{P,S,AU}=a;a.exOpen('triads',0);Object.assign(S.ui.exopts,{loop:true,count:false,keycycle:true,ladder:true});P.bpm=80;a.exSetSelection([.5,2]);a.exStart();clearInterval(P.timer);cancelAnimationFrame(P.frame);
   const boundary=P.startT+2*60/80,now=boundary-.25*60/80;Object.defineProperty(AU.ctx,'currentTime',{configurable:true,get:()=>now});
   const next=a.exForecast()[0],g=document.getElementById('pCanvas').getContext('2d'),draws=[],fill=g.fillText;g.fillText=function(t,x,y){draws.push({t:String(t),x,y});return fill.apply(this,arguments);};a.exDraw(a.exPos());g.fillText=fill;
   const first=next.data.ev.find(e=>e.t>=.5),x=Math.round(Math.min(g.canvas.clientWidth*.28,190))+(.25+first.t-.5)*P.ppb;
   return {key:next.data.keyPc,x,frets:first.n.every(n=>draws.some(d=>d.t===String(n.f)&&Math.abs(d.x-x)<1&&Math.abs(d.y-(128+n.s*27+.5))<1)),cue:draws.some(d=>d.t.includes('84 bpm')&&d.y===g.canvas.clientHeight-10)};
  });
  assert.ok(selectedPreview.frets&&selectedPreview.cue,'a selected passage shows its next-key frets and tempo inside the tablature: '+JSON.stringify(selectedPreview));
  const selectedBox=await page.locator('#pCanvas').boundingBox();await page.mouse.click(selectedBox.x+selectedPreview.x,selectedBox.y+180);
  assert.equal(await page.evaluate(()=>window.__A.P.keyPc),selectedPreview.key,'clicking the next selected loop adopts the key actually shown');
  assert.deepEqual(await page.evaluate(()=>window.__A.P.range),[.5,2]);
  await page.evaluate(()=>{const a=window.__A;delete a.AU.ctx.currentTime;a.exSetSelection(null);a.exStop();});
  const jump=await page.evaluate(()=>{const a=window.__A;a.P.viewPos=a.P.L-2;a.exDraw(a.P.viewPos);return {key:a.exForecast()[0].data.keyPc,x:Math.round(Math.min(document.getElementById('pCanvas').clientWidth*.28,190))+2*a.P.ppb};});
  const bounds=await page.locator('#pCanvas').boundingBox();await page.mouse.click(bounds.x+jump.x,bounds.y+80);
  assert.equal(await page.evaluate(()=>window.__A.P.keyPc),jump.key,'clicking upcoming notation prepares that key');assert.equal(await page.evaluate(()=>window.__A.P.viewPos),0,'the first future note becomes the start position');
  for(const colorScheme of ['light','dark']){
   await page.emulateMedia({colorScheme});
   const colors=await page.evaluate(()=>{const cs=getComputedStyle(document.documentElement),v=k=>cs.getPropertyValue('--'+k).trim();return {bg:v('bg'),pairs:['root','d3','d5','d7','good','warn','bad','accent'].map(k=>[k,v(k),v(k+'-ink')]),surfaces:['bg','surface','surface-2'].map(k=>[v(k),v('muted')])};});
   assert.equal(colors.bg,colorScheme==='light'?'#fafafa':'#08090b');
   const lum=h=>h.slice(1).match(/../g).map(n=>parseInt(n,16)/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0),ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
   colors.pairs.forEach(([name,bg,fg])=>assert.ok(ratio(bg,fg)>=7,name+' marker contrast '+colorScheme));colors.surfaces.forEach(([bg,fg])=>assert.ok(ratio(bg,fg)>=7,'muted text '+colorScheme));
   for(const width of [1440,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,'player fits '+width);}
  }
  assert.deepEqual(errors,[]);console.log('Advanced voice leading and modal harmony, transfer tasks, hidden skipped exercises and folder restoration, early key/tempo preparation, future notation, contrast and layouts\nOK');
 }finally{await browser.close();fs.unlinkSync(tmp);}
})().catch(e=>{console.error(e);process.exitCode=1});
