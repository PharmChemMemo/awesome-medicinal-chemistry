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
 assert.deepEqual(errors,[]);
 } finally {await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
