// Test : parties simulées en mode local (BroadcastChannel). Lancer : python3 -m http.server 8765 depuis la racine du dépôt, puis N=3 MODE=98 COP=1 node tests/bot.mjs
import { chromium } from 'playwright';
const N = +(process.env.N || 3);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
const errors = [];
const pages = [];
for (let i = 0; i < N; i++) {
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`p${i} pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(`p${i} console: ${m.text()}`); });
  pages.push(p);
}
const base = 'http://localhost:8765/index.html?local';
const names = ['Léa', 'Max', 'Inès', 'Tom', 'Zoé', 'Sam'];
await pages[0].goto(base);
await pages[0].fill('#nm', names[0]);
await pages[0].click('[data-a=create]');
await pages[0].waitForTimeout(300);
const code = await pages[0].evaluate(() => window.__tg.S.code);
console.log('code', code);
for (let i = 1; i < N; i++) {
  await pages[i].goto(base + '#' + code);
  await pages[i].fill('#nm', names[i]);
  await pages[i].click('[data-a=join]');
  await pages[i].waitForTimeout(300);
}
if (process.env.MODE === '98') { await pages[0].click('[data-a=gmode][data-v="98"]'); await pages[0].waitForTimeout(100); if (process.env.COP) { await pages[0].click('[data-a=copOpt][data-v="1"]'); await pages[0].waitForTimeout(100); } }
await pages[0].click('[data-a=mood][data-v="2"]');
if (process.env.MODE !== '98') await pages[0].click('[data-a=rounds][data-v="5"]');
await pages[0].waitForTimeout(200);
await pages[0].screenshot({ path: '/tmp/tg-shots/lobby.png', fullPage: true });
await pages[0].click('[data-a=start]');

// bot: click something sensible on each page
async function botStep(p, i) {
  return p.evaluate(() => {
    const vis = el => el && !el.disabled && el.offsetParent !== null;
    const ov = document.querySelector('#ov');
    if (ov && !ov.hidden) { const b = [...ov.querySelectorAll('[data-a]')]; const x = b[Math.random() < .2 ? b.length - 1 : 0]; x.click(); return 'ov'; }
    const modal = document.querySelector('#modal');
    if (modal && !modal.hidden) { modal.querySelector('[data-a=closeModal]')?.click() || modal.click(); return 'modal'; }
    const rx = document.querySelector('#rx');
    if (rx) { if (rx.dataset.st === 'go' || Math.random() < .05) { rx.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return 'rxtap'; } return 'rxwait'; }
    const chd = document.querySelector('#chd');
    if (chd) { if (Math.random() < .15) { document.querySelector('[data-pd=chStop]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return 'chstop'; } return 'chwait'; }
    const passes = [...document.querySelectorAll('[data-pd=pass]')];
    if (passes.length) { passes[Math.floor(Math.random() * passes.length)].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return 'pass'; }
    // rule input
    const rule = document.querySelector('#rule'); if (rule && !rule.value) { document.querySelector('[data-a=rulePreset]').click(); }
    const S = window.__tg.S;
    let btns = [...document.querySelectorAll('#main [data-a]')].filter(vis);
    // in shop: buy sometimes, then ready
    if (S && S.phase === 'shop') {
      const buy = btns.filter(b => b.dataset.a === 'buy');
      if (buy.length && Math.random() < .5) { buy[Math.floor(Math.random() * buy.length)].click(); return 'buy'; }
      const r = btns.find(b => b.dataset.a === 'ready' && !b.classList.contains('w')); if (r) { r.click(); return 'ready'; }
      // maybe use bag item
      const me = S.players.find(p => p.id === window.__tg.me.pid);
      const usable = Object.entries(me.items).filter(([k, n]) => n > 0 && ['curse', 'tax', 'crown', 'vengeance'].includes(k));
      if (usable.length && Math.random() < .5) {
        document.querySelector('[data-a=bag]').click();
        const u = document.querySelector('[data-a=useSel]'); if (u) { u.click();
          const t = document.querySelector('[data-a=useTarget]'); if (t) t.click();
          const c = document.querySelector('#crown'); if (c) { c.value = 'Test règle'; document.querySelector('[data-a=useCrown]').click(); } }
        return 'use';
      }
      return 'shopidle';
    }
    if (!btns.length) return 'idle';
    // prefer non-adjust buttons with some probability for dist
    const send = btns.find(b => ['allocSend', 'dfSend', 'ruleSend'].includes(b.dataset.a));
    if (send && Math.random() < .6) { send.click(); return send.dataset.a; }
    const b = btns[Math.floor(Math.random() * btns.length)]; b.click(); return b.dataset.a;
  });
}
const t0 = Date.now();
let stuck = 0, lastPk = -1, phases = new Set(), cards = new Set(), mgs = new Set();
while (Date.now() - t0 < 240000) {
  const st = await pages[0].evaluate(() => { const S = window.__tg.S; return { phase: S.phase, pk: S.pk, round: S.round, k: S.turn?.k || (S.auto ? 'auto' + S.auto.stage : S.g ? 'g98' : undefined), step: S.turn?.step || S.auto?.step || S.g?.step, mg: S.mg?.k }; });
  phases.add(st.phase); if (st.k) cards.add(st.k + ':' + st.step); if (st.mg) mgs.add(st.mg);
  if (st.phase === 'end') break;
  if (st.pk === lastPk) stuck++; else { stuck = 0; lastPk = st.pk; }
  if (stuck > 60 && st.mg !== 'bomb') { console.log('FORCE at', JSON.stringify(st)); await pages[0].evaluate(() => { document.querySelector('[data-a=menu]').click(); document.querySelector('[data-a=force]').click(); }); stuck = 0; }
  for (let i = 0; i < N; i++) await botStep(pages[i], i);
  await pages[0].waitForTimeout(60);
}
const fin = await pages[0].evaluate(() => window.__tg.S);
console.log('phase final', fin.phase, 'round', fin.round, 'time', Math.round((Date.now() - t0) / 1000) + 's');
console.log('cards seen', [...cards].sort().join(' '));
console.log('mgs', [...mgs].join(','));
console.log('players', fin.players.map(p => `${p.name} bu:${p.drunk} donné:${p.given} pièces:${p.coins} items:${JSON.stringify(p.items)}`).join('\n'));
console.log('titles', JSON.stringify(fin.titles));
console.log('log tail', fin.log.slice(-12).map(l => l.t).join('\n'));
// consistency: every client sees same pk
for (let i = 1; i < N; i++) { const pk = await pages[i].evaluate(() => window.__tg.S.pk); console.log('p' + i + ' pk', pk, 'host', fin.pk); }
await pages[0].screenshot({ path: '/tmp/tg-shots/end.png', fullPage: true });
await pages[1].screenshot({ path: '/tmp/tg-shots/end1.png', fullPage: true });
console.log('ERRORS', errors.length, errors.slice(0, 15).join('\n'));
await browser.close();
