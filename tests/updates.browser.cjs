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
async function openNavigation(page) {
 await page.getByRole('button',{name:'打开导航'}).tap();
 const drawer=page.getByRole('dialog',{name:'主导航'});
 await drawer.waitFor();
 return drawer;
}

async function navigateMobile(page,name) {
 const drawer=await openNavigation(page);
 await drawer.getByRole('button',{name,exact:true}).tap();
 await drawer.waitFor({state:'hidden'});
}

async function checkDue(page,names,drawings) {
 for (const [label,count] of [['认药名到期',names],['画结构到期',drawings]]) {
   const button=page.getByRole('button',{name:new RegExp(label+'\\s*'+count+'\\s*张')});
   await button.waitFor();
 }
}

async function checkImageSettings(browser, base, errors) {
 const page = await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
 page.setDefaultTimeout(7000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>d.accept());
 const menu = page.getByRole('button',{name:'拟真模式',exact:true});
 const mono = page.getByRole('switch',{name:'黑白图像'});
 const rotate = page.getByRole('switch',{name:'随机旋转'});
 const fits = async () => {
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   for (const control of [mono, rotate]) {
     const box = await control.boundingBox();
     assert(box && box.x>=0 && box.x+box.width<=page.viewportSize().width);
     assert((await control.locator('..').boundingBox()).height>=44);
   }
 };
 await page.goto(base);
 await menu.waitFor();
 await page.evaluate(()=>localStorage.setItem('drug_cards_realistic','true'));
 await page.reload();
 await menu.tap();
 assert(await mono.isChecked() && await rotate.isChecked());
 for(const [width,height] of [[320,568],[375,812],[390,844],[844,390],[320,568]]) {
   await page.setViewportSize({width,height});
   await fits();
 }
 await mono.tap();
 assert(!await mono.isChecked() && await rotate.isChecked());
 await page.reload();
 await menu.tap();
 assert(!await mono.isChecked() && await rotate.isChecked());
 await page.keyboard.press('Escape');
 await mono.waitFor({state:'hidden'});

 for (const monochrome of [false,true]) {
   for (const randomRotation of [false,true]) {
     await navigateMobile(page,'模拟考试');
     await fits();
     assert(await mono.isChecked() && await rotate.isChecked());
     if (!monochrome) await mono.tap();
     if (!randomRotation) await rotate.tap();
     await page.getByRole('button',{name:'全选',exact:true}).tap();
     // Force a non-zero angle so the color-only and rotation-only cases are distinct.
     await page.evaluate(()=>{Math.random=()=>0.4});
     await page.getByRole('button',{name:/开始考试/}).tap();
     const image = page.getByAltText('Drug Structure');
     const src = await image.getAttribute('src');
     assert.equal(src.includes('/images_mono/'),monochrome,src);
     assert.equal(src.endsWith('_r90.svg'),randomRotation,src);
     await image.evaluate(img=>img.decode());
     await page.reload();
     await navigateMobile(page,'模拟考试');
     await page.getByRole('button',{name:/继续上次考试/}).tap();
     assert.equal(await image.getAttribute('src'),src);
     await page.reload();
   }
 }
 await menu.tap();
 assert(!await mono.isChecked() && await rotate.isChecked());
 await page.close();
 console.log('OK mobile display controls, legacy settings, four exam combinations and stable resume');
}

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
 await page.getByRole('heading',{name:'学习概览'}).waitFor();
 await page.getByText(/发现新版本 v1.2.0/).first().waitFor();
 assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
 await page.screenshot({path:'home.png'});
 const drawer=await openNavigation(page);
 const logo=drawer.locator('img[src*="butterfly"]');
 await logo.evaluate(img=>img.decode());
 assert.equal(await logo.evaluate(img=>img.naturalWidth),360);
 await drawer.getByText('Awesome Medicinal Chemistry',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.calls.filter(x=>x[0]==='Updates.Check').length),1);
 await drawer.getByRole('button',{name:'设置',exact:true}).tap();
 await page.screenshot({path:'settings.png'});
 const auto=page.getByRole('checkbox',{name:'自动检查更新'});
 assert(await auto.isChecked());
 await page.locator('label').filter({has:auto}).click();
 assert(!(await auto.isChecked()));
 await page.reload();await page.waitForTimeout(950);
 assert.equal(await page.evaluate(()=>window.calls.filter(x=>x[0]==='Updates.Check').length),0);
 await navigateMobile(page,'设置');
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
 await checkDue(study,1,0);
 await navigateMobile(study,'深度复习');
 await click('开始复习');
 await click('轻松');
 await click('下一个');
 await checkDue(study,0,0);
 await study.reload();
 await checkDue(study,0,0);
 const saved=await study.evaluate(()=>JSON.parse(localStorage.drug_cards_progress));
 assert.equal(saved['fam-Oxazepam'].correctStreak,1);
 assert(saved['fam-Oxazepam'].fsrs.stabilityFast > 0);
 assert.equal(saved['fam-Oxazepam'].history[0][1],4);
 assert(saved['mas-Ch9-Cytarabine']);
 await navigateMobile(study,'模拟考试');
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
 await study.getByRole('application',{name:'分子结构画布'}).waitFor();
 await study.reload();
 await navigateMobile(study,'模拟考试');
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
 console.log('OK legacy migration to FSRS-7, disabled drugs, review, exam resume and score');
 await study.evaluate(()=>{
   const data=JSON.parse(localStorage.drug_cards_progress);
   data['fam-Oxazepam'].nextReviewAt=Date.now()-1000;
   localStorage.setItem('drug_cards_progress',JSON.stringify(data));
 });
 await study.reload();
 await navigateMobile(study,'深度复习');
 await click('开始复习');
 await click('忘记了');
 await study.getByText('请根据上方结构选择正确的药物名称').waitFor();
 const readCard=()=>study.evaluate(()=>JSON.parse(localStorage.drug_cards_progress)['fam-Oxazepam']);
 const lapse=await readCard();
 assert.equal(lapse.correctStreak,0);
 assert.equal(lapse.reviewTempStage,0);
 assert(lapse.intervalDays > 0 && lapse.intervalDays < 1);
 assert.equal(lapse.history.length,2);
 await study.reload();
 await checkDue(study,1,0);
 await navigateMobile(study,'深度复习');
 await click('开始复习');
 await click('奥沙西泮');
 await click(/下一页/);
 await click('下一个');
 await click('熟悉');
 await click('下一个');
 await study.locator('button:has(img[src*="Oxazepam"])').click();
 await click(/下一页/);
 await click('下一个');
 await checkDue(study,0,0);
 const relearned=await readCard();
 assert.equal(relearned.nextReviewAt,lapse.nextReviewAt);
 assert.equal(relearned.correctStreak,0);
 assert.deepEqual(relearned.history,lapse.history);
 assert.equal(relearned.reviewTempStage,null);
 assert.equal(relearned.status,'mastered');
 console.log('OK lapse, reload, three relearning steps, FSRS schedule retained');
 const ui=await b.newPage({viewport:{width:1360,height:960}});
 ui.setDefaultTimeout(7000);
 ui.on('pageerror',e=>errors.push(e.message));
 ui.on('request',request=>{ if (request.url().includes('resources.json')) errors.push('Unexpected 3D tables request'); });
 const enabled=['mas-Ch8-Aspirin','mas-Ch8-Acetaminophen'];
 const nonMed=JSON.parse(fs.readFileSync('src/非药化专业.json'));
 await ui.addInitScript(disabled=>{
   localStorage.setItem('drug_cards_disabled',JSON.stringify(disabled));
   localStorage.setItem('drug_cards_major','non-med');
 },nonMed.filter(c=>!enabled.includes(c.id)).map(c=>c.id));
 await ui.goto(base);
 await ui.getByRole('button',{name:'课程知识点'}).click();
 await ui.getByText('70 个专题 · 116 种药物').waitFor();
 await ui.getByText('苗头、先导与候选化合物',{exact:true}).click();
 await ui.getByText(/苗头化合物（hit）/).waitFor();
 assert.equal(await ui.getByLabel('筛选知识点').locator('option').filter({hasText:'待核对'}).count(),0);
 await ui.getByLabel('筛选知识点').selectOption('熟悉');
 await ui.getByLabel('搜索知识点').fill('萘丁美酮');
 await ui.locator('summary').filter({hasText:'萘丁美酮'}).click();
 await ui.getByText(/6-MNA/).waitFor();
 await ui.getByRole('link',{name:'DailyMed · Nabumetone'}).waitFor();
 await ui.getByRole('button',{name:'重置筛选'}).click();
 await ui.getByLabel('搜索知识点').fill('aspirin');
 await ui.getByText('0 个专题 · 1 种药物').waitFor();
 await ui.locator('summary').filter({hasText:'阿司匹林'}).click();
 await ui.getByText(/乙酰水杨酸，羧基与乙酰氧基/).waitFor();
 await ui.getByText(/第八章 第11、13–16、18页/).waitFor();
 await ui.getByRole('button',{name:'本章药物'}).click();
 assert.match(await ui.getByLabel('章节目录').inputValue(),/^第八章 /);
 await ui.getByRole('button',{name:/阿司匹林/}).click();
 await ui.getByText(/乙酰水杨酸，羧基与乙酰氧基/).waitFor();
 await ui.getByText(/相关专题 ·/).click();
 await ui.getByText(/第三章 · Ⅰ相·水解/).waitFor();
 await ui.getByRole('button',{name:'关闭详情'}).click();
 await ui.getByRole('button',{name:'课程知识点'}).click();
 await ui.setViewportSize({width:375,height:812});
 await ui.getByLabel('知识点章节').selectOption('第十一章-2');
 assert.ok(await ui.locator('.work-content').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await ui.setViewportSize({width:1360,height:960});
 await ui.getByRole('combobox',{name:'切换专业'}).selectOption('med');
 await ui.getByRole('heading',{name:'学习概览'}).waitFor();
 assert.equal(await ui.getByRole('button',{name:'课程知识点'}).count(),0);
 await ui.getByRole('combobox',{name:'切换专业'}).selectOption('non-med');
 await ui.getByRole('button',{name:/经典模式/}).click();
 await ui.locator('[data-card]').waitFor();
 assert.equal(await ui.getByText(/【掌握】【结构】/).count(),0);
 await ui.getByRole('button',{name:'跳过，看答案'}).click();
 await ui.getByText('考点要求',{exact:true}).click();
 await ui.getByText(/【掌握】【结构】/).waitFor();
 await ui.getByRole('button',{name:'返回画布'}).click();
 console.log('OK course topics, pending notes, catalog, mobile, major switch and answer reveal');
 const id=await ui.locator('[data-card]').getAttribute('data-card');
 const correct=nonMed.find(c=>c.id===id);
 const wrong=correct.en==='Aspirin'?'CC(=O)Oc1ccc(C(O)=O)cc1':'CC(=O)Nc1ccccc1O';
 const draw=async value=>{
   await ui.evaluate(text=>{
     const clipboardData=new DataTransfer();
     clipboardData.setData('text/plain',text);
     document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData,bubbles:true,cancelable:true}));
   },value);
   await ui.locator('[data-bond]').first().waitFor();
   await ui.getByRole('button',{name:'提交验证'}).click();
 };
 await draw(wrong);
 await ui.getByText('结构不匹配').waitFor();
 await ui.getByText(/元素数量一致/).waitFor();
 await draw(correct.smiles);
 await ui.getByText('回答正确！').waitFor();
 await ui.getByText('Card 2 / 2').waitFor();
 const classic=await ui.evaluate(()=>JSON.parse(localStorage.drug_cards_progress));
 assert.equal(classic['draw:'+id].correctStreak,1);
 assert.equal(classic[id],undefined);
 console.log('OK offline editor, constitutional isomer rejected, correct answer advances once');
 // An existing name schedule survives a new drawing, a timer refresh, and a backup round trip.
 const split=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 split.setDefaultTimeout(8000);
 split.on('pageerror',e=>errors.push(e.message));
 split.on('dialog',dialog=>dialog.accept());
 const aspirin=nonMed.find(c=>c.id==='mas-Ch8-Aspirin');
 const previous={status:'mastered',learningStage:3,correctStreak:7,easeFactor:2.4,
   nextReviewAt:Date.now()+86400000,intervalDays:16,lastReviewed:Date.now()-86400000};
 await split.goto(base);
 await split.evaluate(({id,previous,disabled})=>{
   localStorage.setItem('drug_cards_major','non-med');
   localStorage.setItem('drug_cards_auto_update','false');
   localStorage.setItem('drug_cards_progress',JSON.stringify({[id]:previous}));
   localStorage.setItem('drug_cards_disabled',JSON.stringify(disabled));
 },{id:aspirin.id,previous,disabled:nonMed.filter(c=>c.id!==aspirin.id).map(c=>c.id)});
 await split.reload();
 const press=name=>split.getByRole('button',{name,exact:typeof name==='string'}).click();
 const progress=()=>split.evaluate(()=>JSON.parse(localStorage.drug_cards_progress));
 await checkDue(split,0,0);
 await navigateMobile(split,'深度复习');
 await press(/画结构/);
 await split.getByLabel('加入未练过的结构题（仅掌握药）').check();
 await press('开始复习');
 await split.getByRole('heading',{name:aspirin.cn}).waitFor();
 await press('对照自评');
 assert.deepEqual(await progress(),{[aspirin.id]:previous});
 await press('忘记了');
 await checkDue(split,0,1);
 const separate=await progress();
 assert.deepEqual(separate[aspirin.id],previous);
 assert.equal(separate['draw:'+aspirin.id].history[0][1],1);
 await split.reload();
 await navigateMobile(split,'深度复习');
 assert.equal(await split.getByRole('button',{name:/画结构/}).getAttribute('aria-pressed'),'true');
 await press('开始复习');
 await press('对照自评');
 await press('熟悉');
 await checkDue(split,0,0);
 const updated=await progress();
 assert.deepEqual(updated[aspirin.id],previous);
 assert.equal(updated['draw:'+aspirin.id].fsrs.reps,2);
 await navigateMobile(split,'设置');
 const [download]=await Promise.all([split.waitForEvent('download'),press('仅学习进度')]);
 const file=await download.path();
 assert.deepEqual(JSON.parse(fs.readFileSync(file)).data.progress,updated);
 const fresh=await b.newPage();
 fresh.on('dialog',dialog=>dialog.accept());
 await fresh.goto(base);
 await fresh.getByRole('button',{name:'设置',exact:true}).click();
 await fresh.locator('input[type=file]').setInputFiles(file);
 await fresh.locator('input[type=file]').waitFor({state:'detached',timeout:5000});
 assert.deepEqual(await fresh.evaluate(()=>JSON.parse(localStorage.drug_cards_progress)),updated);
 console.log('OK independent drawing, timed due refresh, old name schedule and backup round trip');
 await checkImageSettings(b,base,errors);
 await require('./sketch.browser.cjs')(b,base,errors,navigateMobile);
 assert.deepEqual(errors,[]);
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
