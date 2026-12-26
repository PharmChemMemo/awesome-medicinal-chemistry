const {chromium} = require('playwright-core');
const {strict: assert}=require('node:assert');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const server=http.createServer((req,res)=>{
 const file=new URL(req.url,"http://localhost").pathname
 const name='dist'+(file==='/'?'/index.html':decodeURIComponent(file));
 if(!name.startsWith('dist/')||name.includes('..')|| !fs.existsSync(name)){res.writeHead(404);res.end();return}
 const type={'.js':'application/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.webp':'image/webp','.png':'image/png'}[path.extname(name)]||'application/octet-stream';
 res.writeHead(200,{'content-type':type,'Cache-Control':'no-store'});res.end(fs.readFileSync(name));
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port+'/';
 const b=await chromium.launch({channel: 'chrome'});
 try {
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
 page.setDefaultTimeout(5500);
 await page.addInitScript(()=>{
  window.calls=[];window.mygo={platform:'android',call:async (method,...args)=>{
    window.calls.push([method,...args]);
    if(method==='Updates.Load')return JSON.stringify({drug_cards_major:'non-med',drug_cards_progress:'{"fam-Oxazepam":{"status":"mastered"}}',drug_cards_disabled:'["keep-me"]'});
    if(method==='Updates.Version')return '1.1.0';
    if(method==='Updates.Check')return '1.2.0';
    if(method==='Updates.Percent')return 45;
    if(method==='Updates.Install')return null;
  }};
 });
 await page.goto(base);
 await page.locator('img[src*="butterfly"]').first().waitFor();
 await page.getByText(/发现新版本 v1.2.0/).first().waitFor();
 assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
 await page.screenshot({path:'home.png'});
 assert(await page.locator('img[src*="butterfly"]').first().evaluate(img=>img.complete&&img.naturalWidth===360));
 assert.equal(await page.evaluate(()=>window.calls.filter(x=>x[0]==='Updates.Check').length),1);
 await page.getByRole('button',{name:'设置',exact:true}).click();
 await page.screenshot({path:'settings.png'});
 const auto=page.getByRole('checkbox',{name:'自动检查更新'});
 assert(await auto.isChecked());
 await page.locator('label').filter({has:auto}).click();
 assert(!(await auto.isChecked()));
 await page.reload();await page.waitForTimeout(950);
 assert.equal(await page.evaluate(()=>window.calls.filter(x=>x[0]==='Updates.Check').length),0);
 await page.getByRole('button',{name:'设置',exact:true}).click();
 assert(!(await auto.isChecked()));
 await page.getByText('立即检查',{exact:true}).click();
 await page.getByText('下载并更新',{exact:true}).click();
 await page.getByText(/已交给系统安装/).waitFor();
 const history=await page.evaluate(()=>window.calls);
 const install=history.find(x=>x[0]==='Updates.Install');
 assert.equal(install[1],'1.2.0');
 const snapshot=JSON.parse(install[2]);
 assert.equal(snapshot.drug_cards_auto_update,'false');
 assert.equal(snapshot.drug_cards_disabled,'["keep-me"]');
 assert.equal(JSON.parse(snapshot.drug_cards_progress)['fam-Oxazepam'].status,'mastered');
 console.log('OK native mock auto, off after reload, manual, one click, preserved history',history.map(x=>x[0]));
 await page.close();
 const web=await b.newPage({viewport:{width:1360,height:880},reducedMotion:'reduce'});
 web.setDefaultTimeout(5500);web.on('pageerror',e=>errors.push(e.message));
 await web.goto(base);
 await web.locator('img[src*="butterfly"]').first().waitFor();
 await web.screenshot({path:'desktop.png'});
 await web.getByRole('button',{name:'设置',exact:true}).click();
 await web.getByText(/已是最新/).waitFor();
 await web.route('**/version.json',route=>route.fulfill({json:{entry:'assets/index-new.js'}}));
 await web.getByText('立即检查',{exact:true}).click();
 await Promise.all([web.waitForEvent('load'), web.getByText('备份并刷新',{exact:true}).click()]);
 assert(await web.evaluate(()=>localStorage.getItem('drug_cards_before_update')));
 await web.getByRole('button',{name:'设置',exact:true}).click();
 await web.route('**/version.json',route=>route.abort());
 await web.getByText('立即检查',{exact:true}).click();
 await web.getByText(/暂时无法检查/).waitFor();
 console.log('OK web version check, new version, backup before reload and offline handling');
 const study=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 study.setDefaultTimeout(6500);
 study.on('pageerror',e=>errors.push(e.message));
 study.on('dialog',dialog=>dialog.accept());
 await study.goto(base);
 await study.evaluate(()=>{
   localStorage.setItem('drug_cards_auto_update','false');
   localStorage.setItem('drug_cards_major','med');
   localStorage.setItem('drug_cards_progress', JSON.stringify({
     'fam-Oxazepam':{status:'mastered',lastReviewed:1720},
     'fam-Temazepam':'known',
     'mas-Ch9-Cytarabine':{status:'mastered'},
   }));
   localStorage.setItem('drug_cards_disabled','["fam-Temazepam"]');
 });
 await study.reload();
 const click=name=>study.getByRole('button',{name,exact:typeof name==='string'}).click();
 await study.getByText('今日到期 1 张').waitFor();
 await click(/深度复习/);
 await click('开始复习');
 await click('轻松');
 await click('下一个');
 await study.getByText('今日到期 0 张').waitFor();
 await study.reload();
 await study.getByText('今日到期 0 张').waitFor();
 const saved=await study.evaluate(()=>JSON.parse(localStorage.drug_cards_progress));
 assert.equal(saved['fam-Oxazepam'].correctStreak,1);
 assert.equal(saved['fam-Oxazepam'].easeFactor,2.6);
 assert(saved['mas-Ch9-Cytarabine']);
 await click(/模拟考试/);
 await click('全选');
 await study.getByRole('spinbutton').nth(0).fill('1');
 await study.getByRole('spinbutton').nth(1).fill('1');
 await click(/开始考试/);
 const src=await study.locator('img[alt="Drug Structure"]').getAttribute('src');
 assert(src.includes('images_mono/'));
 const draft=await study.evaluate(()=>JSON.parse(localStorage.drug_cards_exam_med));
 assert.notEqual(draft.name[0].id,'fam-Temazepam');
 const answer=JSON.parse(fs.readFileSync('src/data.json')).find(c=>c.id===draft.name[0].id).cn;
 await study.getByRole('textbox').fill(answer);
 await click('下一题');
 await study.getByText('写出化学结构式').waitFor();
 await study.reload();
 await click(/模拟考试/);
 await click(/继续上次考试/);
 await click('上一题');
 assert.equal(await study.getByRole('textbox').inputValue(),answer);
 assert.equal(await study.locator('img[alt="Drug Structure"]').getAttribute('src'),src);
 await click('下一题');
 await click('标记已完成');
 await click('完成考试');
 await study.getByText(/药名答对 1 \/ 1/).waitFor();
 assert.equal(await study.evaluate(()=>localStorage.getItem('drug_cards_exam_med')),null);
 assert.deepEqual(await study.evaluate(()=>JSON.parse(localStorage.drug_cards_progress)),saved);
 console.log('OK legacy SM-2 migration, disabled drugs, review, exam resume and score');
 const ui=await b.newPage({viewport:{width:1360,height:960}});
 ui.setDefaultTimeout(7000);
 ui.on('pageerror',e=>errors.push(e.message));
 ui.on('request',request=>{ if (request.url().includes('resources.json')) errors.push('Unexpected 3D tables request'); });
 const enabled=['mas-Ch8-Aspirin','mas-Ch8-Acetaminophen'];
 const nonMed=JSON.parse(fs.readFileSync('src/非药化专业.json'));
 await ui.addInitScript(disabled=>{
   localStorage.setItem('drug_cards_disabled',JSON.stringify(disabled));
   localStorage.setItem('drug_cards_major','non-med');
   window.jsmeOnLoad=()=>{
     const JSME=window.JSApplet.JSME;
     window.JSApplet.JSME=new Proxy(JSME,{construct(target,args){
       window.editor=new target(...args);
       return window.editor;
     }});
   };
 },nonMed.filter(c=>!enabled.includes(c.id)).map(c=>c.id));
 await ui.goto(base);
 await ui.getByRole('button',{name:/经典模式/}).click();
 await ui.waitForFunction(()=>!!window.editor);
 const id=(await ui.locator('[id^=jsme_mas]').first().getAttribute('id')).slice(5);
 const correct=nonMed.find(c=>c.id===id);
 const wrong=correct.en==='Aspirin'?'CC(=O)Oc1ccc(C(O)=O)cc1':'CC(=O)Nc1ccccc1O';
 const draw=async value=>{
   await ui.evaluate(s=>window.editor.readGenericMolecularInput(s),value);
   await ui.waitForFunction(()=>window.editor.smiles().length>0);
   await ui.getByRole('button',{name:'提交验证'}).click();
 };
 await draw(wrong);
 await ui.getByText('结构不匹配').waitFor();
 await ui.getByText('再试一次').click();
 await draw(correct.smiles);
 await ui.getByText('回答正确！').waitFor();
 await ui.getByText('Card 2 / 2').waitFor();
 assert.equal(await ui.evaluate(id=>JSON.parse(localStorage.drug_cards_progress)[id].correctStreak,id),1);
 console.log('OK offline editor, constitutional isomer rejected, correct answer advances once');
 assert.deepEqual(errors,[]);
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
