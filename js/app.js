'use strict';
const NAV = [['Start',[['overview','Overview Dashboard'],['channels','My Channels'],['audit','Channel Audit']]],
  ['Create',[['videolab','Video Lab'],['scriptlab','Script Lab'],['research','Research Studio'],['strategy','Strategy Planner'],['content','AI Content Studio'],['production','Production Studio'],['brand','Brand Voice']]],
  ['Publish and grow',[['publish','Publishing Center'],['promote','Promotion & Ads'],['community','Community Center'],['analytics','Analytics & Reports']]],
  ['Business',[['money','Monetization'],['assets','Assets & Rights'],['compliance','Compliance'],['workflow','Workflow Automation'],['team','Team & Agency'],['settings','Settings & Security']]]];
function route(){
  const id = location.hash.replace('#/','') || 'overview', main = document.getElementById('page');
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', a.hash === '#/' + id));
  const pick = document.getElementById('channelPick');
  pick.replaceChildren(...(S.channels.length ? S.channels.map(c => h('option',{value:c.id,selected:c.id === S.active},c.title)) : [h('option',{value:''},'No channel yet')]));
  document.querySelectorAll('[data-format]').forEach(b => { b.classList.toggle('on', b.dataset.format === S.settings.format); b.setAttribute('aria-pressed', b.dataset.format === S.settings.format); });
  const y = main.dataset.id === id ? scrollY : 0; main.dataset.id = id; main.replaceChildren();
  try { (PAGES[id] || PAGES.overview)(main); } catch (e) { console.error(e); main.append(note('This page hit an error: ' + e.message, true)); }
  document.title = (NAV.flatMap(g => g[1]).find(x => x[0] === id)?.[1] || 'Home') + ' · ' + CFG.appName;
  document.body.classList.remove('open'); scrollTo(0,y);
}
(function start(){
  // YouTube API data must not be kept more than 30 days without refreshing.
  const old = Date.now() - 30*864e5;
  S.channels.forEach(c => { if (c.fetchedAt < old) Object.assign(c, {videos:[], subs:null, views:null, count:null}); if (c.commentsAt < old) c.comments = []; });
  S.competitors.forEach(c => { if (c.fetchedAt < old) Object.assign(c, {videos:[], subs:null}); });
  document.getElementById('nav').replaceChildren(...NAV.map(([g,items]) => h('div',null, h('b',null,g), items.map(([id,t]) => h('a',{href:'#/' + id},t)))));
  document.querySelectorAll('[data-name]').forEach(e => e.textContent = CFG.appName);
  document.getElementById('channelPick').addEventListener('change', e => { S.active = e.target.value || null; save(); route(); });
  document.querySelectorAll('[data-format]').forEach(b => b.addEventListener('click', () => { S.settings.format = b.dataset.format; save(); route(); }));
  document.getElementById('menu').addEventListener('click', () => document.body.classList.toggle('open'));
  addEventListener('hashchange', route);
  addEventListener('beforeunload', e => { if (PAGES.publish.busy) e.preventDefault(); });
  route();
})();
