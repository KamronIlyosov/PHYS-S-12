// Optional CHECK_SHOTS=1 saves desktop, phone and failure screenshots next to this script.
// Optional CHECK_FULL=1 also runs the comparison to completion. No changes to the site.
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const source=process.argv[2] || pathToFileURL(path.join(__dirname,'../index.html')).href;
const target=new URL(source);
const readJson=f=>JSON.parse(fs.readFileSync(path.join(__dirname,'research',f),'utf8'));
const field=readJson('field.json'), ml=readJson('ml.json');
const shots=process.env.CHECK_SHOTS==='1';
const errors=[],warnings=new Set();
const screenshot=(p,name)=>p.screenshot({path:path.join(__dirname,'check-'+name+'.png'),timeout:10000});
let physics, step='startup';
function mark(label){step=label;console.log('•',label)}
function verify(cond,info){assert.ok(cond,step+' — '+info)}
function numbers(t){return (t.match(/\d+(?:\.\d+)?/g)||[]).map(Number)}
async function pausePaint(p){await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))}
async function ready(browser,phone){
  const p=await browser.newPage({
    viewport:phone?{width:390,height:844}:{width:1366,height:895},
    isMobile:phone, hasTouch:phone, deviceScaleFactor:1, acceptDownloads:true,
    reducedMotion:'no-preference'
  });
  const report=m=>{errors.push(m);console.error('[page]',m)};
  p.setDefaultTimeout(14000);
  p.on('pageerror',e=>report(e.stack||String(e)));
  p.on('crash',()=>report('Browser page crashed'));
  p.on('console',m=>{
    if(m.type()==='error')report(m.text());
    if(m.type()==='warning')warnings.add(m.text().slice(0,250));
  });
  p.on('response',r=>{if(r.status()>=400)report('HTTP '+r.status()+' '+r.url())});
  p.on('requestfailed',r=>{
    const reason=r.failure()?.errorText;
    if(reason!=='net::ERR_ABORTED')report(reason+' '+r.url());
  });
  const response=await p.goto(target.href,{waitUntil:'load',timeout:30000});
  if(response)verify(response.ok(),'page unavailable');
  await p.waitForFunction(()=>document.querySelector('#verdict')?.textContent.trim() &&
    document.querySelectorAll('#grid button').length>=648 &&
    document.querySelector('#mlTable')?.textContent.trim() &&
    document.querySelector('#viewport canvas')?.width>100);
  await p.evaluate(()=>document.fonts.ready.then(()=>true));
  await pausePaint(p);
  return p;
}
async function width(p){
  const state=await p.evaluate(()=>({page:document.documentElement.scrollWidth,
      local:document.documentElement.clientWidth,
      images:[...document.images].filter(im=>im.complete&&!im.naturalWidth).map(im=>im.src),
      badText:document.body.innerText.match(/\b(?:NaN|undefined|\[object Object\])\b/g),
      badAnchors:[...document.querySelectorAll('a[href^="#"]')].map(x=>x.hash).filter(x=>x&&!document.getElementById(x.slice(1)))}));
  verify(state.page<=state.local+2, 'horizontal page overflow '+JSON.stringify(state));
  assert.deepEqual(state.images,[]);assert.deepEqual(state.badAnchors,[]);assert.equal(state.badText,null);
}
async function scene(p){
  const canvas=p.locator('#viewport canvas').first();
  await canvas.waitFor({state:'visible'});
  // Independently verify that the displayed scene isn't an empty rectangle.
  const png=await canvas.screenshot({timeout:12000});
  const contrast=await p.evaluate(async b64=>{
    const im=new Image(); im.src='data:image/png;base64,'+b64; await im.decode();
    const c=document.createElement('canvas'); c.width=80; c.height=60;
    const ctx=c.getContext('2d');ctx.drawImage(im,0,0,80,60);
    const d=ctx.getImageData(10,10,60,40).data;
    const sz=new Set();for(let j=0;j<d.length;j+=4)sz.add((d[j]>>3)*1024+(d[j+1]>>3)*32+(d[j+2]>>3));
    return sz.size;
  },png.toString('base64'));
  verify(contrast>8,'scene may be blank, coarse colors '+contrast);
  return png;
}
async function pose(p,r,a,mass,settings={}){
  const expected={...physics.params,...settings,r,a,mass};
  const got=await p.evaluate(()=>{
    const get=id=>document.getElementById(id);
    return {
      input:Object.fromEntries(['r','a','mass','mu','cd','mis','foot','shifts','error'].map(k=>[k,+get(k).value])),
      output:['rv','av','massv'].map(k=>get(k).textContent),
      verdict:get('verdict').textContent.trim(),threshold:get('threshold').textContent.trim(),
      explain:get('explain').textContent.trim(), tag:get('result').outerHTML.slice(0,220)
    };
  });
  for(const [k,v] of Object.entries(got.input))assert.equal(v,+expected[k],step+' #'+k);
  for(const [j,v] of [r,a,mass].entries())verify(numbers(got.output[j]).includes(v),'output mismatched '+got.output[j]);
  const ref=physics.check(field,expected);
  verify(got.verdict&&got.threshold&&got.explain,JSON.stringify(got));
  const pattern={pass:/pass|clear|stable|hold|below|meets|stays/i,fail:/fail|above|moves|miss|alignment|outside|exceed|overload|shift|does not|insufficient|slid|too light|reject/i,unknown:/unclear|uncertain|unresolved|unknown|limit|inconclusive|indeterminate|overlap|missing|undecid|insufficient|marginal|unverified/i};
  verify(pattern[ref.state].test(got.verdict+' '+got.tag),'expected '+ref.state+' '+JSON.stringify(got));
  if(!ref.alignment&&Number.isFinite(ref.hi)){
    const measured=numbers(got.threshold);
    verify(measured.some(n=>Math.abs(n-ref.hi)<.11),'upper '+ref.hi+' not found in '+got.threshold);
  }
}
async function validateGrid(p,mass,error){
  await p.locator('#gridMass').selectOption(String(mass));
  await p.locator('#gridErr').selectOption(String(error));
  await pausePaint(p);
  const grid=await p.locator('#grid button').evaluateAll(el=>el.map(b=>({
    cls:b.className, data:{...b.dataset}, label:b.getAttribute('aria-label')||b.title||''})));
  assert.equal(grid.length,648);
  const ref=physics.search(field,{...physics.params,mass,error});
  const counts=await p.innerText('#counts');
  for(const v of Object.values(ref.counts))verify(numbers(counts).includes(v),'expected '+JSON.stringify(ref.counts)+' in '+counts);
  // Compare color/state for each placement when state is exposed in DOM metadata.
  let compared=0;
  for(const [i,button] of grid.entries()){
    const k=+(button.data.i??button.data.index??button.data.id??i);
    const code=(button.data.state||button.data.status||button.cls).match(/\b(pass|fail|unknown)\b/i)?.[1];
    if(code&&ref.all[k]){assert.equal(code.toLowerCase(),ref.all[k].state,step+' cell '+k);compared++}
  }
  console.log('  grid',counts.replace(/\s+/g,' '),'metadata checked',compared);
  return ref;
}
function csvRows(text){
  const rows=[]; let row=[],str='',quoted=false;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){
      if(quoted&&text[i+1]==='"'){str+='"';i++}else quoted=!quoted;
    }else if(!quoted&&(c===','||c==='\n'||c==='\r')){
      row.push(str);str='';
      if(c!==','){
        if(row.some(x=>x.trim()))rows.push(row);row=[];
        if(c==='\r'&&text[i+1]==='\n')i++;
      }
    }else str+=c;
  }
  if(str||row.length)rows.push([...row,str]);
  assert.equal(quoted,false);
  return rows;
}
async function download(p,selector){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click(selector)]);
  assert.equal(await d.failure(),null);
  const bytes=fs.readFileSync(await d.path());
  console.log('  received',d.suggestedFilename(),bytes.length,'bytes');
  return bytes;
}
async function verifyCSV(p,reference,mass,error){
  const payload=await download(p,'#export');
  const [columns,...rows]=csvRows(payload.toString('utf8').replace(/^\ufeff/,''));
  assert.equal(rows.length,648);
  const col=re=>columns.findIndex(c=>re.test(c.trim()));
  const r=col(/reach|radius|^r(?:_|$)/i),a=col(/bearing|angle|^a(?:_|$)/i),
    s=col(/status|result|verdict|state|outcome|decision|class/i),
    m=col(/^(?:object[_ ]?)?mass(?:[ _(]|$)/i),e=col(/^(?:position[_ ]?|center[_ ]?)?error/i);
  verify(r>=0&&a>=0&&s>=0,'CSV headers '+JSON.stringify(columns));
  const seen=new Set();
  for(const row of rows){
    assert.equal(row.length,columns.length);
    const id=physics.poseID(+row[r],+row[a]),ref=reference.all[id];
    verify(ref&&ref.r===+row[r]&&ref.a===+row[a],'off-grid CSV pose '+row);
    verify(!seen.has(id),'duplicate row '+id);seen.add(id);
    const state=row[s].trim().toLowerCase().replace(/unresolved|inconclusive|indeterminate|uncertain/,'unknown');
    assert.equal(state,ref.state,'CSV status at pose '+id);
    if(m>=0)assert.equal(+row[m],mass);
    if(e>=0)assert.equal(+row[e],error);
  }
}
async function testML(p){
  for(const rays of [12,24,48]){
    await p.selectOption('#rays',String(rays));
    let previous;
    for(const stress of [false,true]){
      await p.selectOption('#pad',String(+stress));
      const table=await p.innerText('#mlTable');
      const expected=ml.rows.filter(r=>r.rays===rays&&r.stress===stress);
      verify(expected.length===5&&table.length>25,'missing model rows');
      verify(previous!==table,'allowance left table unchanged');
      previous=table;
      for(const row of expected){
        verify([1,2,3,4].some(d=>table.includes(row.maeLow.toFixed(d))),
          'expected lower-map MAE '+row.maeLow+' in '+table);
      }
    }
  }
}
async function runDesktop(p){
  mark('Initial state and rendered scene');
  await pose(p,330,30,15);await width(p);
  if(shots)await screenshot(p,'desktop');
  const orbit=await scene(p);
  mark('Camera presets, drag, pause and expansion');
  await p.click('#plan');
  await p.waitForFunction(()=>document.querySelector('#plan').getAttribute('aria-pressed')==='true');
  await p.waitForTimeout(800);
  verify(!orbit.equals(await scene(p)),'top view looks unchanged');
  await p.click('#orbit');
  await p.waitForFunction(()=>document.querySelector('#orbit').getAttribute('aria-pressed')==='true');
  const box=await p.locator('#viewport canvas').first().boundingBox();
  await p.mouse.move(box.x+box.width*.53,box.y+box.height*.58);await p.mouse.down();
  await p.mouse.move(box.x+box.width*.65,box.y+box.height*.54,{steps:6});await p.mouse.up();
  await p.click('#recenter');
  const playback=await p.getAttribute('#toggleFlow','aria-label');
  await p.click('#toggleFlow');assert.notEqual(await p.getAttribute('#toggleFlow','aria-label'),playback);
  await p.click('#toggleFlow');assert.equal(await p.getAttribute('#toggleFlow','aria-label'),playback);
  const normal=await p.locator('#stage').boundingBox();
  await p.click('#expand');await p.waitForTimeout(450);
  const expanded=await p.locator('#stage').boundingBox();
  verify(expanded.width>normal.width+10||expanded.height>normal.height+10,'expand control did not grow stage');
  await p.click('#expand');
  mark('Presets, simulator optimization and keyboard control');
  await p.click('[data-preset=straight]');await pose(p,374,0,15);
  await p.click('[data-preset=angled]');await pose(p,330,30,15);
  await p.click('#optimize');await pose(p,330,240,15);
  verify((await p.innerText('#optNote')).trim(),'missing optimizer feedback');
  await p.click('#resetAll');await pose(p,330,30,15);
  await p.locator('#r').press('ArrowRight');await p.locator('#a').press('End');
  await p.locator('#mass').press('End');await pose(p,341,355,60);
  await p.click('#resetAll');for(let i=0;i<3;i++)await p.locator('#a').press('ArrowLeft');
  await pose(p,330,15,15);
  mark('Advanced settings, impossible geometry and nominal-only optimizer');
  await p.click('#resetAll');await p.click('#advanced summary');
  await p.selectOption('#mis','2');await pose(p,330,30,15,{mis:2});
  if(await p.isEnabled('#optimize')){
    await p.click('#optimize');
    verify((await p.innerText('#optNote')).trim(),'missing no-solution feedback');
    await pose(p,330,30,15,{mis:2});
  }
  if(!await p.locator('#advanced').evaluate(el=>el.open))await p.click('#advanced summary');
  for(const [id,val] of Object.entries({mis:'0',mu:'0.20',cd:'1.3',error:'10',foot:'20',shifts:'0'})){
    await p.selectOption('#'+id,val);
  }
  const alt={mu:.2,cd:1.3,error:10,foot:20,shifts:false};
  await pose(p,330,30,15,alt);
  const best=physics.search(field,{...physics.params,...alt}).best;
  await p.click('#optimize');await pose(p,best.r,best.a,15,alt);
  await p.click('#resetAll');await pose(p,330,30,15);
  mark('Comparison playback and stop');
  await p.click('#watch');await p.locator('#show').waitFor({state:'visible'});
  await p.waitForFunction(()=>document.querySelector('#line').textContent.trim().length>0);
  await p.click('#skip');await p.locator('#show').waitFor({state:'hidden'});
  if(process.env.CHECK_FULL==='1'){
    await p.click('#watch');await p.locator('#show').waitFor({state:'visible'});
    await p.locator('#show').waitFor({state:'hidden',timeout:41000});
  }
  await p.click('#resetAll');
  mark('Four placement controls');
  const pairs=p.locator('#pairs button');
  assert.equal(await pairs.count(),4);
  const observed=new Set();
  for(let i=0;i<4;i++){
    await pairs.nth(i).click();
    const r=+(await p.inputValue('#r')),a=+(await p.inputValue('#a'));
    await pose(p,r,a,15);observed.add(r+'/'+a);
  }
  assert.deepEqual([...observed].sort(),['330/0','330/30','374/0','374/30']);
  mark('All 648 placements and updated CSV against physics.mjs');
  await validateGrid(p,15,5);
  const ref=await validateGrid(p,10,10);
  await verifyCSV(p,ref,10,10);
  const gridButtons=p.locator('#grid button');
  const pick=gridButtons.last();
  await pick.click();verify((await p.innerText('#picked')).trim(),'grid selection empty');
  await p.click('#load');await pose(p,418,355,10,{error:10});
  mark('Selected placement survives a grid input change');
  await p.locator('#grid button').nth(233).click();
  await p.selectOption('#gridMass','30');
  const selected=await p.innerText('#picked');
  verify(selected.includes('363 mm')&&selected.includes('85°'),selected);
  mark('Color edge sensitivity');
  await p.selectOption('#edges','1');
  verify((await p.innerText('#mlTable')).includes('25/28'),'missing bracketed count');
  await p.selectOption('#edges','0');
  mark('All six reconstruction views against ml.json');
  await testML(p);
  mark('Source package and method details');
  await p.locator('#method summary').nth(1).click();
  verify(await p.locator('#method .formula').isVisible(),'formula hidden after disclosure');
  const archive=await download(p,'a.file[download]');
  assert.equal(archive.readUInt32LE(0),0x04034b50);
  verify(archive.length>5000&&archive.includes(Buffer.from('ml.py'))&&archive.includes(Buffer.from('physics.py')),'research package incomplete');
  await width(p);
}
async function runMobile(p){
  mark('Phone layout, taps, settings and placement');
  await width(p);await pose(p,330,30,15);
  if(shots)await screenshot(p,'phone');
  await p.tap('[data-preset=straight]');await pose(p,374,0,15);
  await p.tap('#optimize');await pose(p,330,240,15);
  await p.tap('#advanced summary');
  await p.selectOption('#mis','2');await pose(p,330,240,15,{mis:2});
  await p.tap('#resetAll');await pose(p,330,30,15);
  await validateGrid(p,5,0);
  await p.locator('#grid button').last().tap();
  await p.tap('#load');await pose(p,418,355,5,{error:0});
  await p.setViewportSize({width:360,height:780});
  await pausePaint(p);await width(p);
  await p.setViewportSize({width:768,height:1024});
  await pausePaint(p);await width(p);
}
(async()=>{
  physics=await import(pathToFileURL(path.join(__dirname,'src/physics.mjs')).href);
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||undefined,
    args:['--enable-unsafe-swiftshader','--disable-background-networking','--disable-extensions']});
  let current;
  try{
    for(const phone of [false,true]){
      mark(phone?'Load mobile':'Load desktop');
      current=await ready(browser,phone);
      await (phone?runMobile:runDesktop)(current);
      await current.close();current=null;
    }
    assert.deepEqual(errors,[]);
    console.log('All simulator checks passed.');
  }catch(err){
    if(shots&&current)await screenshot(current,'failure').catch(()=>{});
    console.error('Failure during',step);throw err;
  }finally{
    if(warnings.size)console.warn('Browser warnings:',[...warnings]);
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
