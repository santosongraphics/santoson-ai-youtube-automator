'use strict';
const PAGES = {};
const isShort = () => S.settings.format === 'short';
const fmtName = () => isShort() ? 'YouTube Shorts (vertical, up to 3 minutes)' : 'long-form video (16:9)';
const statusLine = () => { const el = h('p',{class:'muted','aria-live':'polite'}); el.set = t => el.textContent = t; return el; };
function needChannel(root){
  if (channel()) return false;
  root.append(card('Connect a channel first', h('p',null,'Every report starts from your channel link.'), h('a',{class:'btn',href:'#/channels'},'Go to My Channels')));
  return true;
}
function showDrafts(root, kind){ const box = h('div',null, draftsFor(kind).map(draftCard)); root.append(box); return box; }

/* ---------- channel facts computed from public data ---------- */
const median = a => { if (!a.length) return 0; const s = [...a].sort((x,y) => x-y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m-1]+s[m])/2; };
const ageDays = v => Math.max(1, (Date.now() - Date.parse(v.at)) / 864e5);
const isShortVideo = v => v.secs > 0 && v.secs <= 180;
const ofFormat = c => c.videos.filter(v => isShortVideo(v) === isShort());
function health(c){
  const v = c.videos, recent = v.filter(x => ageDays(x) <= 90), older = v.filter(x => ageDays(x) > 7);
  const gaps = v.slice(0,20).map((x,i,a) => i ? (Date.parse(a[i-1].at) - Date.parse(x.at)) / 864e5 : null).filter(x => x != null);
  const spread = gaps.length > 2 ? median(gaps.map(g => Math.abs(g - median(gaps)))) / Math.max(median(gaps),1) : 1;
  const eng = median(older.filter(x => x.views > 0 && x.likes != null).map(x => (x.likes + (x.comments||0)) / x.views * 100));
  const recentMed = median(v.filter(x => ageDays(x) > 7 && ageDays(x) <= 120).map(x => x.views)), allMed = median(older.map(x => x.views));
  const cl = n => Math.round(Math.max(0, Math.min(1, n)) * 100);
  const f = [
    ['Upload frequency', 25, cl(recent.length / 24), recent.length + ' uploads in 90 days (24 or more scores full)'],
    ['Consistency', 15, cl(1 - spread), 'How even the gaps between your last 20 uploads are'],
    ['Engagement', 20, cl(eng / 6), eng.toFixed(1) + '% median likes + comments per view (6% scores full)'],
    ['Momentum', 25, cl(allMed ? recentMed / allMed / 1.5 : 0), 'Median views of recent videos against the channel median'],
    ['Packaging basics', 10, cl(v.length ? v.filter(x => x.title.length <= 70 && x.desc.length > 150).length / v.length : 0), 'Share with a title of 70 characters or less and a real description'],
    ['Channel identity', 5, cl(((c.desc?.length > 100) + !!c.keywords + c.banner) / 3), 'Description, channel keywords and banner']];
  return {score: Math.round(f.reduce((s,x) => s + x[1]*x[2]/100, 0)), factors:f};
}
function postingTimes(c){
  const vids = ofFormat(c).filter(v => ageDays(v) > 3), pool = vids.length >= 6 ? vids : c.videos.filter(v => ageDays(v) > 3);
  const med = median(pool.map(v => v.views)) || 1;
  const group = key => { const g = {}; pool.forEach(v => { const k = key(new Date(v.at)); (g[k] ||= []).push(v.views / med); }); return Object.entries(g).map(([k,a]) => ({k, n:a.length, score:median(a)})).sort((a,b) => (b.n >= 3) - (a.n >= 3) || b.score - a.score); };
  return {n:pool.length, days:group(d => ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][d.getDay()]), hours:group(d => { const h0 = Math.floor(d.getHours()/3)*3; return String(h0).padStart(2,'0') + ':00 to ' + String((h0+3)%24).padStart(2,'0') + ':00'; })};
}
function evidence(c, n = 40){
  const med = median(c.videos.map(v => v.views));
  return JSON.stringify({channel:{title:c.title, description:c.desc.slice(0,900), keywords:c.keywords, topics:c.topics, country:c.country, created:c.created, subscribers:c.subs, totalViews:c.views, videoCount:c.count, medianViews:med},
    healthFactors:health(c).factors.map(f => ({name:f[0], score:f[2], detail:f[3]})),
    videos:c.videos.slice(0,n).map(v => ({id:v.id, title:v.title, published:v.at, seconds:v.secs, format:isShortVideo(v)?'short':'long', views:v.views, likes:v.likes, comments:v.comments, timesMedian:+(v.views/(med||1)).toFixed(2), description:v.desc.slice(0,160), tags:v.tags.slice(0,6)}))});
}
const videoTable = (vids) => table(['','Video','Views','Likes','Published'], vids.map(v => [h('img',{class:'thumb',src:v.thumb,alt:'',loading:'lazy'}), link('https://youtu.be/' + v.id, v.title), num(v.views), num(v.likes), v.at.slice(0,10)]));

/* ---------- Overview ---------- */
PAGES.overview = root => {
  const c = channel();
  if (!c) root.append(h('div',{class:'hero'}, h('div',null, h('h1',null,'Run your channel from evidence'), h('p',null,'Paste your channel link. Get a strict audit, the reasons growth is slow, your next video, and the titles, scripts and promotion to go with it.'),
    row(h('a',{class:'btn',href:'#/settings'},'1. Add your free keys'), h('a',{class:'btn',href:'#/channels'},'2. Connect your channel'))), h('img',{src:'img/logo.webp',alt:'Santoson logo'})));
  else {
    const hl = health(c), pt = postingTimes(c);
    root.append(h('h1',null,c.title), h('p',{class:'muted'},'Public data read ' + new Date(c.fetchedAt).toLocaleString()),
      h('div',{class:'stats'}, stat('Subscribers', num(c.subs),'public','Public'), stat('Total views', num(c.views),'public','Public'), stat('Videos', num(c.count),'public','Public'), stat('Channel health /100', hl.score,'est','Estimate'), stat('Best day so far', pt.days[0]?.k || 'No data','est','Estimate')),
      card('Recommended next actions', h('ul',null,
        h('li',null, link0('#/audit', c.audit ? 'Re-read your growth diagnosis' : 'Run the strict channel audit')),
        h('li',null, link0('#/content','Find your next video')),
        h('li',null, link0('#/videolab','Check a finished video before you upload it')),
        h('li',null, link0('#/money','See how far you are from monetization')),
        [...hl.factors].sort((a,b) => a[2]-b[2]).slice(0,2).map(f => h('li',null,'Weak spot: ' + f[0] + '. ' + f[3] + '.')))));
  }
  const upcoming = S.calendar.filter(e => e.date >= today() && e.channelId === S.active).sort((a,b) => a.date.localeCompare(b.date)).slice(0,5);
  const open = S.tasks.filter(t => t.stage !== 'Published').slice(0,5);
  root.append(h('div',{class:'grid'},
    card('Upcoming content', upcoming.length ? h('ul',null, upcoming.map(e => h('li',null, e.date + ': ' + e.title))) : h('p',{class:'muted'},'Nothing planned. Build a calendar in Strategy.')),
    card('Active tasks', open.length ? h('ul',null, open.map(t => h('li',null, t.title + ' (' + t.stage + (t.due && t.due < today() ? ', overdue' : '') + ')'))) : h('p',{class:'muted'},'No open projects.')),
    card('Recent reports', S.drafts.length ? h('ul',null, S.drafts.slice(0,6).map(d => h('li',null, d.title + ' (' + d.status + ')'))) : h('p',{class:'muted'},'No reports yet.'))));
};
function link0(href, text){ return h('a',{href},text); }

/* ---------- Channels and permissions ---------- */
function storeChannel(data){
  const old = S.channels.find(c => c.id === data.id);
  if (old) Object.assign(old, data); else S.channels.push(data);
  S.active = data.id; save();
}
PAGES.channels = root => {
  const url = form([{name:'url',label:'Your channel link',ph:'https://www.youtube.com/@yourname', type:'url'}]);
  const boxes = Object.entries(SCOPES).map(([k,[,text]]) => h('label',null, h('input',{type:'checkbox', value:k, checked:k === 'read' || k === 'analytics'}), text));
  const prog = statusLine();
  const missing = [!S.settings.ytKey && !CFG.youtubeApiKey && !tokenFor() && 'a YouTube Data API key (needed to scan a channel link)', !S.settings.geminiKey && 'a Gemini API key (needed for the AI audit)'].filter(Boolean);
  root.append(h('h1',null,'My Channels'), missing.length ? note('Before scanning you still need: ' + missing.join(' and ') + '. Add them in Settings, press Save, then come back. Step-by-step help is in the Setup guide.', true) : null, missing.length ? h('a',{class:'btn',href:'#/settings'},'Open Settings') : null, h('div',{class:'grid'},
    card('Public audit (read-only)', h('p',{class:'muted'},'A link shows only what anyone can see. It gives no permission to change anything and no private analytics.'), url, row(button('Scan channel', async () => {
      prog.set('Reading channel and videos…'); const d = await fetchChannel(url.values().url); storeChannel(d); log('Scanned ' + d.title); location.hash = '#/audit';
    },'go')), prog),
    card('Connect with Google (full features)', h('p',{class:'muted'},'Tick only what you need. You sign in on Google; this site never sees your password.'), boxes, row(button('Sign in with Google', async () => {
      const perms = ['read', ...boxes.map(b => b.querySelector('input')).filter(i => i.checked && i.value !== 'read').map(i => i.value)];
      const id = await signIn(perms); S.active = id; storeChannel(await fetchChannel({id})); log('Connected with permissions: ' + perms.join(', ')); route();
    },'go')))));
  root.append(card('Your channels', S.channels.length ? S.channels.map(c => h('div',{class:'item'},
    h('div',{class:'field-head'}, h('b',null, c.title + (c.id === S.active ? ' (active)' : '')), tag(tokenFor(c.id) ? 'private' : 'public', tokenFor(c.id) ? 'Signed in' : 'Public only')),
    h('ul',null, Object.entries(SCOPES).map(([k,[,text]]) => h('li',{class:can(k,c.id)?'':'muted'}, (can(k,c.id) ? '✔ ' : '✖ ') + text + (can(k,c.id) ? '' : ' (not granted: sign in and tick it)')))),
    field({name:'niche',label:'Niche (filled by the audit, edit if wrong)',value:c.niche||''}),
    row(h('button',{type:'button',onclick:e => { c.niche = e.target.closest('.item').querySelector('[name=niche]').value; S.active = c.id; save(); route(); }},'Use this channel'),
      button('Refresh data', async () => { S.active = c.id; storeChannel(await fetchChannel({id:c.id})); route(); }),
      button('Disconnect Google', async () => { await disconnect(c.id); log('Disconnected ' + c.title); route(); }),
      h('button',{type:'button',onclick:() => { if (!confirm('Remove this channel and its stored data?')) return; disconnect(c.id); S.channels = S.channels.filter(x => x !== c); S.drafts = S.drafts.filter(d => d.channelId !== c.id); if (S.active === c.id) S.active = S.channels[0]?.id || null; save(); route(); }},'Remove')))) : h('p',{class:'muted'},'None yet.')));
};

/* ---------- Audit ---------- */
PAGES.audit = root => {
  root.append(h('h1',null,'Channel audit'));
  if (needChannel(root)) return;
  const c = channel(), hl = health(c), sorted = [...c.videos].filter(v => ageDays(v) > 7).sort((a,b) => b.views - a.views), pt = postingTimes(c);
  const ups = d => c.videos.filter(v => ageDays(v) <= d).length;
  root.append(card('Health score: ' + hl.score + '/100', tag('est','Heuristic, not a YouTube metric'), table(['Factor','Weight','Score','What it measures'], hl.factors.map(f => [f[0], f[1] + '%', h('div',null,h('div',{class:'bar'},h('i',{style:'width:' + f[2] + '%'})), f[2] + ''), f[3]]))),
    h('div',{class:'stats'}, stat('Uploads, 30 days', ups(30),'public','Public'), stat('Uploads, 90 days', ups(90),'public','Public'), stat('Shorts in sample', c.videos.filter(isShortVideo).length,'public','3 min or less'), stat('Long videos in sample', c.videos.filter(v => !isShortVideo(v)).length,'public','Public')));
  const prog = statusLine();
  root.append(card('Strict growth diagnosis', h('p',null,'Finds why the channel is not growing fast, detects the niche and audience, and gives orders in priority.'),
    note('Without private Analytics the reasons are hypotheses from visible patterns. Add Analytics screenshots on the Analytics page for stronger evidence.'),
    row(button('Run the audit', async () => {
      const d = await aiDraft('audit', 'Audit: ' + c.title, 'Audit this channel harshly and honestly. Evidence (public YouTube data):\n' + evidence(c, 60) + (c.analyticsNote ? '\nOwner analytics summary: ' + c.analyticsNote : ''),
        {detected_niche:'short string', target_audience:{who:'',wants:'',pain_points:['']}, verdict:'3 blunt sentences', why_growth_is_slow:[{reason:'',evidence:'cite videos or numbers',confidence:'high|medium|low'}], strengths:[''], weaknesses:[''], opportunities:[''], title_thumbnail_and_topic_patterns:{what_works:[''],what_fails:['']}, branding_fixes:{channel_description:'rewritten',channel_keywords:['']}, directives_in_priority_order:[{order:1,do_this:'',by_when:'',how_to_measure:''}], stop_doing:['']}, {status:prog.set});
      if (d.data.detected_niche) c.niche = d.data.detected_niche; c.audit = d.id; save(); route();
    },'go')), prog));
  showDrafts(root,'audit');
  root.append(card('Top performers', videoTable(sorted.slice(0,6))), card('Lowest performers (older than 7 days)', videoTable(sorted.slice(-6).reverse())),
    card('Best days and times from your own uploads', tag('est','Test these, they are not rules'), h('p',{class:'muted'}, `Based on ${pt.n} videos, your local time. 1.0 means your median views. Groups with fewer than 3 videos are weak evidence.`),
      h('div',{class:'grid'}, table(['Day','Score','Videos'], pt.days.map(d => [d.k, d.score.toFixed(2), d.n])), table(['Time','Score','Videos'], pt.hours.map(d => [d.k, d.score.toFixed(2), d.n])))));
};

/* ---------- Research ---------- */
PAGES.research = root => {
  root.append(h('h1',null,'Research Studio'));
  if (needChannel(root)) return;
  const c = channel(), prog = statusLine();
  const f = form([{name:'topic',label:'Topic or idea',ph:'What do you want to research or validate?',value:sessionStorage.getItem('ayta.topic')||''}]);
  f.addEventListener('input', () => sessionStorage.setItem('ayta.topic', f.values().topic));
  root.append(card('Topic research and validation', f, row(
    button('Research topic', async () => { const t = f.values().topic || c.niche || c.title; await aiDraft('research','Research: ' + t, `Research "${t}" for a ${fmtName()} channel. Use web search. Channel evidence:\n${evidence(c,25)}`, {summary:'',keyword_themes:[''],audience_questions:[''],content_gaps:[''],related_and_emerging:[''],angles:[{angle:'',why:'',evidence:''}],source_links:['']}, {search:true,status:prog.set}); route(); },'go'),
    button('Validate this idea', async () => { const t = f.values().topic; if (!t) throw new Error('Type the idea first.'); await aiDraft('research','Validation: ' + t, `Should this channel make "${t}"? Compare with its history. Evidence:\n${evidence(c,40)}`, {verdict:'make it | change it | skip it',opportunity_score_0_to_100:0,score_inputs:[''],uncertainty:'',relevance:'',competition_and_saturation:'',freshness:'',similar_past_videos:[''],better_angles:[''],follow_up_videos:[''],risks:[''],validation_steps:['']}, {search:true,status:prog.set}); route(); })), prog));

  const comp = form([{name:'url',label:'Competitor channel link',ph:'https://www.youtube.com/@competitor'}]);
  const mine = S.competitors.filter(x => x.owner === S.active);
  root.append(card('Competitor monitoring', comp, row(button('Add competitor', async () => { const d = await fetchChannel(comp.values().url, 30); if (S.competitors.some(x => x.id === d.id && x.owner === S.active)) throw new Error('Already tracked'); S.competitors.push({...d, owner:S.active, newIds:[]}); save(); route(); },'go'),
    mine.length ? button('Check for new uploads', async () => { let n = 0; for (const x of mine) { const d = await fetchChannel({id:x.id}, 30); const seen = new Set(x.videos.map(v => v.id)); d.videos.forEach(v => { if (!seen.has(v.id)) n++; }); x.newIds = d.videos.filter(v => !seen.has(v.id)).map(v => v.id); Object.assign(x, d); } save(); toast(n + ' new upload(s) since last check'); route(); }) : null,
    mine.length ? button('Compare and find gaps', async () => { await aiDraft('research','Competitor gap report', `Compare my channel with competitors. Learn patterns, never copy scripts or footage.\nMINE:${evidence(c,25)}\nCOMPETITORS:${mine.map(x => evidence(x,20)).join('\n')}`, {frequency_and_engagement_comparison:[''],new_topics_formats_and_series:[''],title_patterns:[''],their_outliers_and_why:[''],content_gaps_i_can_own:[''],how_to_differ:['']}, {status:prog.set}); route(); }) : null),
    mine.map(x => { const med = median(x.videos.map(v => v.views)) || 1, out = x.videos.filter(v => v.views > med * 2).slice(0,5);
      return h('div',{class:'item'}, h('div',{class:'field-head'}, h('b',null,x.title), h('button',{type:'button',class:'sm',onclick:() => { S.competitors = S.competitors.filter(y => y !== x); save(); route(); }},'Remove')),
        h('p',{class:'muted'}, `${num(x.subs)} subscribers · ${x.videos.filter(v => ageDays(v) <= 30).length} uploads in 30 days · median ${num(med)} views · ${(x.newIds||[]).length} new since last check`),
        out.length ? h('ul',null, out.map(v => h('li',null, link('https://youtu.be/' + v.id, v.title), ` (${(v.views/med).toFixed(1)}× their normal)`))) : null); })));
  showDrafts(root,'research');
};

/* ---------- Strategy ---------- */
PAGES.strategy = root => {
  root.append(h('h1',null,'Strategy Planner'));
  if (needChannel(root)) return;
  const c = channel(), prog = statusLine();
  const f = form([{name:'weeks',label:'Weeks to plan',options:['2','4','8'],value:'4'},{name:'capacity',label:'Videos you can honestly make per week',type:'number',value:'3'},{name:'goal',label:'Goal',value:'Grow subscribers and watch time'}]);
  root.append(card('Build content calendar', f, row(button('Generate calendar', async () => {
    const v = f.values(), pt = postingTimes(c);
    const d = await aiDraft('strategy', `${v.weeks}-week strategy`, `Plan ${v.weeks} weeks from ${today()} at ${v.capacity} videos/week. Goal: ${v.goal}. Current format focus: ${fmtName()}. Observed best days: ${pt.days.slice(0,3).map(x=>x.k).join(', ')}; hours: ${pt.hours.slice(0,2).map(x=>x.k).join(', ')}.\n${evidence(c,30)}`,
      {content_pillars:[{name:'',why:''}],series_and_campaigns:[''],livestream_and_community_post_ideas:[''],cadence:'',calendar:[{date:'YYYY-MM-DD',time:'HH:MM',title:'',format:'short|long|live|post',pillar:'',reason:'audience need or observed winner'}]}, {status:prog.set});
    (d.data.calendar || []).forEach(e => S.calendar.push({id:uid(), channelId:S.active, assignee:'', approved:false, ...e})); save(); route();
  },'go')), prog));
  const items = S.calendar.filter(e => e.channelId === S.active).sort((a,b) => String(a.date).localeCompare(b.date));
  const ed = (e,k,type) => h('input',{type:type||'text', value:e[k]||'', onchange:ev => { e[k] = ev.target.value; save(); }});
  root.append(card('Calendar (edit, approve, assign, reschedule)', items.length ? table(['Date','Time','Title','Format','Assignee','OK',''], items.map(e => [ed(e,'date','date'), ed(e,'time','time'), h('div',null, ed(e,'title'), h('div',{class:'muted'},e.reason||'')), e.format, ed(e,'assignee'), h('input',{type:'checkbox',checked:e.approved,onchange:ev => { e.approved = ev.target.checked; save(); log('Calendar approval: ' + e.title); }}), h('button',{type:'button',class:'sm',onclick:() => { S.calendar = S.calendar.filter(x => x !== e); save(); route(); }},'✕')])) : h('p',{class:'muted'},'Empty.'),
    row(h('button',{type:'button',onclick:() => { S.calendar.push({id:uid(),channelId:S.active,date:today(),title:'New item',format:S.settings.format}); save(); route(); }},'Add item'),
      h('button',{type:'button',onclick:() => download('calendar.ics', ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//ayta//EN', ...items.flatMap(e => ['BEGIN:VEVENT','UID:' + e.id + '@ayta','DTSTAMP:' + today().replace(/-/g,'') + 'T000000Z','DTSTART:' + String(e.date).replace(/-/g,'') + 'T' + (e.time||'09:00').replace(':','') + '00','SUMMARY:' + String(e.title).replace(/[\n,;]/g,' '),'END:VEVENT']),'END:VCALENDAR'].join('\r\n'), 'text/calendar')},'Export to phone calendar'))));
  showDrafts(root,'strategy');
};

/* ---------- Content studio + Audience ---------- */
PAGES.content = root => {
  root.append(h('h1',null,'AI Content Studio'), note('Scripts are drafts. Add your own experience, facts and voice; templated or mass-produced videos can be refused monetization.'));
  const c = channel(), prog = statusLine();
  if (c) root.append(card('What should I make next?', row(button('Tell me my next video', async () => {
    await aiDraft('content','Next video', `Choose the ONE next ${fmtName()} this channel should make, plus 4 backups. Use web search for what is current.\n${evidence(c,40)}`, {next_video:{title:'',why_this_one:'',evidence:[''],hook_first_5_seconds:'',outline:[''],thumbnail_text:'',best_day_and_time_to_test:''},backup_ideas:[{title:'',angle:'',hook:''}]}, {search:true,status:prog.set}); route(); },'go')), prog));
  const f = form([{name:'topic',label:'Topic'},{name:'kind',label:'Format',options:['Explainer','Tutorial','Story','List','Interview','Review','Commentary','Vlog']},{name:'len',label:'Length',value:isShort()?'45 seconds':'8 minutes'},{name:'mine',label:'Your own experience, research and sources (this makes it original)',type:'textarea'}]);
  const p2 = statusLine();
  root.append(card('Ideas, outline and full script', f, row(button('Write draft', async () => { const v = f.values(); if (!v.topic) throw new Error('Enter a topic.'); await aiDraft('content','Script: ' + v.topic, `Write a ${v.len} ${v.kind} ${fmtName()} about "${v.topic}". Use the creator material and mark [ADD YOUR EXAMPLE] where real experience is needed.\nMATERIAL: ${v.mine}`, {hooks:[''],angle:'',outline:[''],full_script:'spoken words with [visual] cues and transitions',call_to_action:'',question_for_audience:'',facts_to_verify:['']}, {status:p2.set}); route(); },'go')), p2));
  showDrafts(root,'content');
};
