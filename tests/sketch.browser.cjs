const assert = require('node:assert/strict');
const deck = require('../src/data.json');
const button = (p, name) => p.getByRole('button', { name, exact: typeof name === 'string' });
const surface = (p) => p.getByRole('application', { name: '分子结构画布' });
const bonds = (p) => surface(p).locator('[data-bond]');
async function visible(p, name) {
  const buttonBox = await button(p, name).boundingBox();
  const { width, height } = p.viewportSize();
  assert(
    buttonBox &&
      buttonBox.y >= 0 &&
      buttonBox.y + buttonBox.height <= height + 1 &&
      buttonBox.x >= 0 &&
      buttonBox.x + buttonBox.width <= width + 1,
    name,
  );
  assert(
    await button(p, name).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }),
    name + ' must be tappable',
  );
}

module.exports = async function checkSketch(browser, base, errors, navigateMobile) {
  const p = await browser.newPage({ viewport: { width: 1360, height: 880 } });
  p.setDefaultTimeout(7000);
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('dialog', (dlg) => dlg.accept());
  await p.addInitScript(
    (ids) => localStorage.setItem('drug_cards_disabled', JSON.stringify(ids)),
    deck.filter((c) => c.id !== 'mas-Aspirin').map((c) => c.id),
  );
  await p.goto(base);
  await button(p, /经典模式/).click();
  await surface(p).waitFor();
  const rect = await surface(p).boundingBox();
  const point = (dx, dy) => [rect.x + rect.width / 2 + dx, rect.y + rect.height / 2 + dy];
  const drag = async (a, b) => {
    await p.mouse.move(...point(...a));
    await p.mouse.down();
    await p.mouse.move(...point(...b), { steps: 5 });
    await p.mouse.up();
  };
  const pick = async (name) => button(p, name).click();
  // Build aspirin entirely with clicks and drags. No SMILES or private editor API.
  await pick('苯环');
  await p.mouse.click(...point(0, 0));
  assert.equal(await bonds(p).count(), 6);
  await pick('提交验证');
  await p.getByText('结构不匹配').waitFor();
  await pick('单键');
  await drag([38, -22], [76, -44]);
  await drag([76, -44], [76, -88]);
  await drag([76, -88], [114, -110]);
  await drag([38, 22], [76, 44]);
  await drag([76, 44], [114, 22]);
  await pick('双键');
  await drag([76, -88], [38, -110]);
  await drag([76, 44], [76, 88]);
  await pick('O');
  for (const pt of [
    [76, -44],
    [38, -110],
    [76, 88],
    [114, 22],
  ])
    await p.mouse.click(...point(...pt));
  assert.equal(await bonds(p).count(), 13);
  await pick('自动整理');
  await pick('提交验证');
  await p.getByText('回答正确！').waitFor();
  await p.getByText('点击或拖动开始绘制').waitFor();
  assert.equal(await bonds(p).count(), 0);
  await p.close();
  console.log('OK mouse-drawn aspirin, retry, layout, verification and reset on the same card');

  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  m.setDefaultTimeout(7000);
  m.on('pageerror', (e) => errors.push(e.message));
  m.on('dialog', (dlg) => dlg.accept());
  const tap = (name) => button(m, name).tap();
  await m.goto(base);
  await navigateMobile(m, '经典模式');
  await m.getByLabel('选择题型').selectOption('master');
  await surface(m).waitFor();
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [844, 390],
    [390, 844],
  ]) {
    await m.setViewportSize({ width, height });
    await visible(m, '提交验证');
    await visible(m, '跳过，看答案');
    await visible(m, '苯环');
    await visible(m, '绘图指南');
    await visible(m, '全屏绘制');
    await visible(m, '常用基团');
    await visible(m, '更多元素');
    assert((await surface(m).boundingBox()).height > 130);
  }
  await tap('苯环');
  await surface(m).tap();
  assert.equal(await bonds(m).count(), 6);
  const session = await m.context().newCDPSession(m);
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', [
    { x: 135, y: 350, id: 0 },
    { x: 235, y: 350, id: 1 },
  ]);
  await touch('touchMove', [
    { x: 95, y: 350, id: 0 },
    { x: 275, y: 350, id: 1 },
  ]);
  await touch('touchEnd', []);
  await m.getByText('180%').waitFor();
  assert.equal(await bonds(m).count(), 6);
  await tap('常用基团');
  await button(m.getByRole('dialog'), '羧基').tap();
  await m.getByText('羧基', { exact: true }).waitFor();
  await tap('全部工具');
  await button(m.getByRole('dialog'), '虚楔键').tap();
  await m.getByText('虚楔键', { exact: true }).waitFor();
  await tap('清空画布');
  assert.equal(await bonds(m).count(), 0);
  await tap('撤销');
  assert.equal(await bonds(m).count(), 6);
  await tap('重做');
  assert.equal(await bonds(m).count(), 0);
  await tap('全屏绘制');
  await visible(m, '退出全屏');
  await tap('退出全屏');
  await tap('返回主页');
  console.log('OK touch, pinch without stray atoms, undo/redo, full screen and small viewports');

  await navigateMobile(m, '模拟考试');
  await tap('全选');
  await m.getByRole('spinbutton').nth(0).fill('1');
  await m.getByRole('spinbutton').nth(1).fill('2');
  await tap(/开始考试/);
  await tap('下一题');
  await tap('苯环');
  await surface(m).tap();
  await visible(m, '下一题');
  await tap('下一题');
  assert.equal(await bonds(m).count(), 0);
  await tap('五元环');
  await surface(m).tap();
  await tap('上一题');
  assert.equal(await bonds(m).count(), 6);
  await m.reload();
  await navigateMobile(m, '模拟考试');
  await tap(/继续上次考试/);
  await surface(m).waitFor();
  assert.equal(await bonds(m).count(), 6);
  await tap('下一题');
  assert.equal(await bonds(m).count(), 5);
  await tap('完成考试');
  await m.getByText('考试完成').waitFor();
  // The results heading can appear before React mounts the lazy-loaded sketches.
  const sketches = m.getByRole('img', { name: '你画的结构' });
  await sketches.nth(1).waitFor({ state: 'visible' });
  assert.equal(await sketches.count(), 2);
  assert.equal(await sketches.nth(0).locator('[data-bond]').count(), 6);
  assert.equal(await sketches.nth(1).locator('[data-bond]').count(), 5);
  await m.close();
  console.log('OK exam sketch isolation, reload and comparison after submission');
};
