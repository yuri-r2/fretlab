// Every performance version, in every key, plus the path, preview, and recall player.
const {chromium}=require('playwright');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const tmp=path.join(os.tmpdir(),'pocket-fluency.html');
const source=fs.readFileSync(path.join(__dirname,'..','index.html'),'utf8')
  .replace('/* ---------- boot ---------- */','const hits=[],actual=pluck;pluck=(...args)=>{hits.push(args[0]);return actual(...args);};window.course={hits,NECK,OPEN,S,P,autoBlocks,neckDemo,exStat,exDraw,exFeedback,exOpen,exPause,exStart};');
fs.writeFileSync(tmp,source);
(async()=>{
  const b=await chromium.launch();
  try{
    const p=await b.newPage({viewport:{width:1440,height:960}});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.goto(pathToFileURL(tmp).href);
    const result=await p.evaluate(()=>{
      const {NECK,OPEN,S,autoBlocks}=window.course;
      const problems=[],check=(v,msg)=>{if(!v)problems.push(msg);};
      const pitch=n=>OPEN[n.s]+n.f;
      let total=0;
      for(const e of NECK)for(let k=0;k<12;k++){
        const scores=e.steps.map(s=>s.build(k));
        scores.forEach(({ev,L},v)=>{
          total++;
          const id=e.id+' key '+k+' part '+v;
          check(L===16&&ev.length>=12,id+' length');
          for(let i=0;i<ev.length;i++){
            const hit=ev[i], f=hit.n.map(n=>n.f), midi=hit.n.map(pitch);
            check(hit.t+hit.d===(ev[i+1]?.t??16),id+' gap');
            check(!!hit.harmony===(hit.t%4===0),id+' downbeat backing');
            check(new Set(hit.n.map(n=>n.s)).size===f.length&&Math.max(...f)-Math.min(...f)<=4,id+' reach');
            check(hit.n.every(n=>n.lab&&n.f>=1&&n.f<=20),id+' labels & frets');
            if(hit.x==='/')check(ev[i-1].n[0].s===hit.n[0].s,id+' slide crosses strings');
            if(e.id==='neck_octaves'&&f.length===2)check(midi[1]-midi[0]===12,id+' octave');
            if(e.id==='neck_sixths'&&f.length===2)check([8,9].includes(midi[1]-midi[0]),id+' sixth');
            if(e.id==='neck_thirds'&&hit.harmony){
              check((midi[0]-hit.harmony[2])%12===0,id+' third');
              if(v===2)check(Math.abs(midi[0]-pitch(ev.at(i-1).n[0]))===1,id+' approach');
            }
            if(e.id==='neck_inversions'&&f.length===3)check(midi.map(m=>(m-k+120)%12).sort().join()==='0,4,7',id+' major triad');
            if(e.id==='neck_shimmer'&&hit.n.length===3)check(midi[2]%12===(k+12-(hit.t>=14?1:0))%12,id+' top note');
          }
        });
        if(e.id==='neck_twins')check(new Set(scores.map(x=>x.ev.map(h=>pitch(h.n[0])).join())).size===1,'register mismatch '+k);
      }
      for(const minutes of [5,10,15,20,45,90]){
        S.ui.planMinutes=minutes;
        const plan=autoBlocks();
        check(plan.reduce((a,x)=>a+x.m,0)===minutes&&plan.at(-1).recall&&plan.at(-1).ex===plan[0].ex&&plan.at(-1).step===plan[0].step&&plan.every(x=>x.ex.startsWith('neck_')&&x.m>0&&x.m<=6),'session '+minutes);
      }
      return {total,problems};
    });
    assert.deepEqual(result,{total:288,problems:[]});
    await p.click('#neckBars [data-neck-bar="2"]');
    assert.equal(await p.locator('#neckBars [aria-pressed=true]').getAttribute('data-neck-bar'),'2');
    await p.click('#neckToday [data-demo]');
    assert.equal(await p.evaluate(()=>!!course.neckDemo.bus),true);
    await p.click('.tab[data-tab=learn]');
    assert.equal(await p.evaluate(()=>course.neckDemo.bus),null);
    assert.equal(await p.locator('#neckPath [data-neck]').count(),24);
    await p.click('[data-demo=neck_shimmer]');
    await p.click('[data-neck=neck_shimmer][data-version="2"]');
    assert.equal(await p.evaluate(()=>course.neckDemo.bus),null);
    const tab=await p.locator('#pCanvas').boundingBox();
    assert.ok(tab.y+tab.height<=900,'study fits in a laptop viewport');
    await p.check('#pRecall');
    assert.equal(await p.isVisible('#pBoard'),false);
    assert.equal(await p.isChecked('#pGuide'),false);
    assert.equal(await p.isChecked('#pHarmony'),true);
    const audio=await p.evaluate(()=>{
      const a=course;
      a.S.ui.exopts.count=false;
      a.hits.length=0;a.exStart();
      const hits=a.hits.splice(0);
      a.exPause();
      return hits;
    });
    assert.deepEqual(audio,await p.evaluate(()=>course.P.ev[0].harmony),'only backing pitches play in recall');
    await p.click('#pListen');
    assert.ok(await p.isVisible('#pBoard'));
    await p.click('#pPlay');
    assert.equal(await p.isVisible('#pBoard'),false);
    await p.uncheck('#pRecall');
    assert.equal(await p.isChecked('#pGuide'),true);
    await p.selectOption('#pKey','5');
    await p.evaluate(()=>{const a=course;a.P.bpm=a.P.ex.steps[2].goal;a.exFeedback('clean');a.exFeedback('clean');});
    await p.click('#pBack');
    assert.match(await p.innerText('#neckCount'),/1 of 24/);
    await p.click('.tab[data-tab=progress]');
    assert.match(await p.innerText('#neckProgress'),/F 1\/3/);
    for(const width of [360,390,768,1280]){
      await p.setViewportSize({width,height:844});
      for(const tab of ['today','learn','progress']){
        await p.click('.tab[data-tab='+tab+']');
        assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,tab+' overflows at '+width);
      }
    }
    await p.setViewportSize({width:390,height:844});
    await p.click('.tab[data-tab=learn]');
    await p.click('[data-neck=neck_shimmer][data-version="2"]');
    await p.click('#pPlay');
    await p.waitForFunction(()=>document.querySelector('#pCanvas').getBoundingClientRect().bottom<=innerHeight,null,{timeout:3000});
    assert.ok(await p.evaluate(()=>document.querySelector('#pCanvas').getBoundingClientRect().top>document.querySelector('.tabs').getBoundingClientRect().bottom),'notation clears the sticky tabs on a phone');
    await p.click('#pPlay');
    assert.deepEqual(errors,[]);
    console.log('24 parts in 12 keys, interval geometry, downbeats, transfers, backing, recall and responsive routes\nOK');
  }finally{await b.close();fs.unlinkSync(tmp);}
})().catch(e=>{console.error(e);process.exitCode=1;});
