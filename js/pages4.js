'use strict';
/* ---------- Promote ---------- */
PAGES.promote = root => {
  root.append(h('h1',null,'Promotion & Ads Manager'), note('Ad-campaign views do not count toward the watch-hour or Shorts-view thresholds. Never buy views or subscribers. Share where the topic is genuinely welcome.'));
  if (needChannel(root)) return;
  const c = channel(), prog = statusLine();
  const f = form([{name:'id',label:'Video to promote',options:c.videos.map(v => [v.id,v.title])},{name:'where',label:'Target countries and language',value:'Nigeria, English'},{name:'budget',label:'Daily ad budget with currency (0 for free promotion only)',value:'0'}]);
  root.append(card('Promotion kit for every platform', f, row(button('Build the kit', async () => { const v = f.values(), vid = c.videos.find(x => x.id === v.id); await aiDraft('promote','Promotion: ' + vid.title, `Promote https://youtu.be/${vid.id} ("${vid.title}": ${vid.desc.slice(0,300)}) to the right audience in ${v.where}. Daily ad budget: ${v.budget}. Write native copy for each platform, not copies of each other.`,
    {video_id:vid.id,ideal_viewer:'',platforms:{whatsapp:'',facebook:'',instagram:'',tiktok:'',x:'max 250 chars',linkedin:'',telegram:'',reddit:'title, and which community types; obey each rule',pinterest:'',threads:''},seven_day_schedule:[{day:1,actions:['']}],collaboration_ideas:[''],google_ads_funnel:{campaign_type:'',goal:'',locations:[''],audience_segments:[''],keywords_and_placements:[''],headlines_30_chars:[''],long_headlines_90_chars:[''],descriptions_90_chars:[''],budget_and_bidding:'',remarketing_step:'',stop_or_scale_rules:['']}}, {status:prog.set}); route(); },'go')), prog));
  const d = draftsFor('promote').find(x => x.data.platforms);
  if (d) {
    const url = 'https://youtu.be/' + d.data.video_id, P = d.data.platforms, e = encodeURIComponent;
    const share = {whatsapp:t => 'https://wa.me/?text=' + e(t), facebook:() => 'https://www.facebook.com/sharer/sharer.php?u=' + e(url), x:t => 'https://twitter.com/intent/tweet?text=' + e(t), linkedin:() => 'https://www.linkedin.com/sharing/share-offsite/?url=' + e(url), telegram:t => `https://t.me/share/url?url=${e(url)}&text=${e(t)}`, reddit:() => 'https://www.reddit.com/submit?url=' + e(url), pinterest:t => `https://pinterest.com/pin/create/button/?url=${e(url)}&description=${e(t)}`, threads:t => 'https://www.threads.net/intent/post?text=' + e(t)};
    const g = d.data.google_ads_funnel || {};
    root.append(card('Share now (you press post on each platform)', Object.entries(P).map(([k,text]) => { const full = String(text).includes(url) ? String(text) : text + '\n' + url; return h('div',{class:'item'}, h('b',null,pretty(k)), h('p',{style:'white-space:pre-wrap'},full), row(h('button',{type:'button',class:'sm',onclick:() => copy(full)},'Copy'), share[k] ? h('a',{class:'btn sm',href:share[k](full),target:'_blank',rel:'noopener'},'Open ' + pretty(k)) : null)); })),
      card('Google Ads', h('p',null,'Create the campaign in your own Google Ads account using this plan.'), row(h('button',{type:'button',onclick:() => download('google-ads-plan.csv', csv(Object.entries(g).flatMap(([k,v]) => [].concat(v).map(x => [k,x]))),'text/csv')},'Download plan (CSV)'), link('https://ads.google.com/','Open Google Ads'))));
  }
  const r = form([{name:'source',label:'Source material (script, transcript or summary of a video)',type:'textarea',rows:6}]), p2 = statusLine();
  root.append(card('Repurpose one video', r, row(button('Repurpose', async () => { const t = r.values().source; if (!t) throw new Error('Paste the source.'); await aiDraft('promote','Repurposed content','Turn this into other formats, each adding value for its platform and keeping context and attribution.\n' + t, {shorts_ideas:[{hook:'',script:''}],community_post:'',newsletter:'',blog_article:'',quote_graphics:[''],aspect_ratio_notes:''}, {status:p2.set}); route(); })), p2));
  showDrafts(root,'promote');
};

/* ---------- generic records ---------- */
function records(title, key, cols, {hint, scope = true, extra, after} = {}){
  const list = S[key].filter(x => !scope || x.channelId === S.active);
  const f = form(cols);
  return card(title, hint ? h('p',{class:'muted'},hint) : null, f, row(h('button',{type:'button',class:'go',onclick:async () => { const v = f.values(); if (!v[cols[0].name]) return toast(cols[0].label + ' is required', true);
    const rec = {id:uid(), channelId:S.active, at:today()}; for (const [k,val] of Object.entries(v)) if (Array.isArray(val)) { if (val[0]) { await idb('readwrite', s => s.put(val[0], rec.id)); rec[k] = val[0].name; } } else rec[k] = val;
    S[key].unshift(rec); save(); log('Added to ' + title + ': ' + v[cols[0].name]); route(); }},'Add'),
    list.length ? h('button',{type:'button',onclick:() => download(key + '.csv', csv([cols.map(c=>c.label), ...list.map(x => cols.map(c => x[c.name]))]),'text/csv')},'Export CSV') : null),
    list.length ? [field({name:'q',label:'Search'}), table([...cols.map(c => c.label), ''], list.map(x => [...cols.map(c => c.type === 'file' ? (x[c.name] ? h('button',{type:'button',class:'sm',onclick:async () => { const b = await idb('readonly', s => s.get(x.id)); if (b) download(x[c.name], b); }},x[c.name]) : '') : c.options ? h('select',{onchange:e => { x[c.name] = e.target.value; save(); route(); }}, c.options.map(o => h('option',{selected:o === x[c.name]},o))) : x[c.name]),
      h('div',null, extra?.(x), h('button',{type:'button',class:'sm',onclick:() => { if (!confirm('Delete this record?')) return; S[key] = S[key].filter(y => y !== x); idb('readwrite', s => s.delete(x.id)); save(); route(); }},'✕'))]))] : null, after?.(list));
}
function searchable(node){ node.querySelector('[name=q]')?.addEventListener('input', e => node.querySelectorAll('tr').forEach((tr,i) => { if (i) tr.hidden = !tr.textContent.toLowerCase().includes(e.target.value.toLowerCase()); })); return node; }

/* ---------- Monetization & business ---------- */
PAGES.money = root => {
  root.append(h('h1',null,'Monetization & Business'));
  if (needChannel(root)) return;
  const c = channel(), next = today() < '2027-02-01';
  const long = c.ypp?.hours ?? '', shorts = c.ypp?.shorts ?? '';
  const f = form([{name:'hours',label:'Qualified long-video watch hours, last 12 months (from Studio → Earn)',type:'number',value:long},{name:'shorts',label:'Qualified Shorts views, last 90 days',type:'number',value:shorts},{name:'target',label:'Date you want to apply',type:'date',value:next ? '2027-01-31' : daysAgo(-90)}]);
  const out = h('div');
  const calc = () => {
    const v = f.values(), H = +v.hours || 0, Sh = +v.shorts || 0, subs = c.subs || 0; c.ypp = {hours:v.hours, shorts:v.shorts}; save();
    const late = v.target >= '2027-02-01', needH = late ? 8000 : 4000, needS = late ? 2e7 : 1e7, days = Math.max(1, Math.ceil((Date.parse(v.target) - Date.now())/864e5));
    const up = c.videos.filter(x => ageDays(x) <= 90).length;
    const goal = (label, have, need) => h('div',null, h('div',{class:'field-head'}, h('span',null,label), h('b',null, `${num(have)} / ${num(need)}`)), h('div',{class:'bar'}, h('i',{style:`width:${Math.min(100,have/need*100)}%`})), h('p',{class:'muted'}, have >= need ? 'Met.' : `Need ${num((need-have)/days)} per day for ${days} days.`));
    out.replaceChildren(h('h3',null,`Ads tier for an application on ${v.target}`), goal('Subscribers',subs,1000), goal('Watch hours (route 1)',H,needH), goal('or Shorts views (route 2)',Sh,needS),
      h('h3',null,'Fan funding tier (not ads)'), goal('Subscribers',subs,500), goal('Public uploads, 90 days',up,3), goal('Watch hours',H,3000), goal('or Shorts views',Sh,3e6));
  };
  f.addEventListener('change', calc);
  root.append(card('YouTube Partner Program progress', note(next ? 'The bar for ads doubles on 1 February 2027. An application sent after that needs 8,000 hours or 20 million Shorts views.' : 'New ads applications need 8,000 hours or 20 million Shorts views.', true),
    f, row(can('analytics') ? button('Estimate from my Analytics', async () => { const a = await analytics({startDate:daysAgo(365),metrics:'estimatedMinutesWatched,views',dimensions:'creatorContentType'}), b = await analytics({startDate:daysAgo(90),metrics:'views',dimensions:'creatorContentType'});
      const short = x => /short/i.test(x.creatorContentType); f.querySelector('[name=hours]').value = Math.round(a.filter(x => !short(x)).reduce((s,x) => s + x.estimatedMinutesWatched, 0)/60); f.querySelector('[name=shorts]').value = b.filter(short).reduce((s,x) => s + x.views, 0); calc(); toast('Estimate only. Studio → Earn shows the qualified figures.'); }) : null), out,
    h('h3',null,'Also required'), ['2-Step Verification on the Google account','No active Community Guidelines strikes','Advanced features enabled','AdSense for YouTube linked','Your country is in the Partner Program','Original content: not reused or mass-produced'].map((t,i) => h('label',null, h('input',{type:'checkbox',checked:!!c.checks?.[i],onchange:e => { (c.checks ||= {})[i] = e.target.checked; save(); }}), t)),
    h('p',null, link('https://support.google.com/youtube/answer/72851','Official requirements'), ' · ', link('https://support.google.com/youtube/answer/12843009','2027 changes')), h('p',{class:'muted'},'Rules checked 17 December 2026. No tool can guarantee approval or a timeline; review usually takes about a month after you qualify.')));
  calc();
  const s = form([{name:'brand',label:'Brand or sponsor'},{name:'offer',label:'What you offer and your rate'}]), prog = statusLine();
  root.append(card('Sponsorship and income ideas', s, row(
    button('Draft pitch and media kit', async () => { const v = s.values(); await aiDraft('money','Sponsor pitch: ' + (v.brand || 'general'), `Draft a media kit and outreach for ${v.brand || 'suitable brands'}. Offer: ${v.offer}. Use only these real numbers.\n${evidence(c,15)}`, {email_subject:'',email:'',media_kit:{about:'',audience:'',stats:[''],packages:['']},proposal:'',follow_up:''}, {status:prog.set}); route(); },'go'),
    button('Suggest revenue streams', async () => { await aiDraft('money','Revenue opportunities', 'Suggest affiliate, product, service and membership opportunities that fit.\n' + evidence(c,20), {opportunities:[{type:'',idea:'',fit:'',first_step:'',disclosure_needed:''}]}, {status:prog.set}); route(); })), prog));
  root.append(searchable(records('Sponsorship pipeline','leads',[{name:'name',label:'Company'},{name:'contact',label:'Contact'},{name:'value',label:'Value',type:'number'},{name:'status',label:'Status',options:['Lead','Contacted','Negotiating','Won','Lost']},{name:'next',label:'Next step date',type:'date'}])));
  root.append(searchable(records('Revenue and cost records','money',[{name:'item',label:'Video or item'},{name:'type',label:'Type',options:['Ads','Sponsorship','Affiliate','Membership','Product','Cost']},{name:'amount',label:'Amount',type:'number'},{name:'category',label:'Content category'},{name:'date',label:'Date',type:'date',value:today()}],
    {hint:'One currency for all entries.', after:list => { if (!list.length) return null; const sum = fn => list.filter(fn).reduce((a,x) => a + (+x.amount||0), 0), inc = sum(x => x.type !== 'Cost'), cost = sum(x => x.type === 'Cost');
      const cats = [...new Set(list.map(x => x.category || 'Uncategorised'))].map(k => { const of = x => (x.category||'Uncategorised') === k; return [k, sum(x => of(x) && x.type !== 'Cost'), sum(x => of(x) && x.type === 'Cost')]; });
      return h('div',null, h('div',{class:'stats'}, stat('Income',num(inc),'user','Your entries'), stat('Costs',num(cost),'user','Your entries'), stat('Profit',num(inc-cost),'user','Your entries'), stat('Margin', inc ? Math.round((inc-cost)/inc*100) + '%' : 'n/a','user','Your entries')), table(['Category','Income','Cost'], cats)); }})));
  const fc = form([{name:'videos',label:'Videos per month',type:'number',value:'12'},{name:'views',label:'Average views per new video',type:'number',value:String(Math.round(median(c.videos.slice(0,20).map(v=>v.views))))},{name:'conv',label:'New subscribers per 1,000 views (assumption)',type:'number',value:'5'},{name:'rpm',label:'Revenue per 1,000 views once monetized (assumption)',type:'number',value:'0.5'},{name:'cost',label:'Cost per video',type:'number',value:'0'}]), fo = h('div');
  const run = () => { const v = fc.values(); fo.replaceChildren(table(['Scenario','Views in 6 months','Subscribers gained','Possible revenue','Production cost'], [['Low',.5],['Expected',1],['High',2]].map(([n,m]) => { const views = v.videos*6*v.views*m; return [n, num(views), num(views/1000*v.conv), num(views/1000*v.rpm), num(v.videos*6*v.cost)]; }))); };
  fc.addEventListener('input', run); run();
  root.append(card('Growth scenarios', tag('est','Estimate from your assumptions, not a promise'), fc, fo, h('p',{class:'muted'},'Low and High are half and double the views you enter. This is a range for planning, not a confidence interval.')));
  showDrafts(root,'money');
};

/* ---------- Assets & rights ---------- */
PAGES.assets = root => {
  root.append(h('h1',null,'Asset & Rights Library'), note('Records help you prove permission. They do not clear copyright or stop Content ID claims.'));
  const flagged = S.assets.filter(a => a.channelId === S.active && (!a.license || (a.expires && a.expires < today())));
  if (flagged.length) root.append(note('Missing or expired rights: ' + flagged.map(a => a.name).join(', '), true));
  root.append(searchable(records('Assets','assets',[{name:'name',label:'Asset name'},{name:'type',label:'Type',options:['Footage','Image','Music','Graphic','Voiceover','Font','Other']},{name:'source',label:'Source link or creator'},{name:'license',label:'Licence and permitted use'},{name:'attribution',label:'Attribution text'},{name:'obtained',label:'Date obtained',type:'date'},{name:'expires',label:'Expires',type:'date'},{name:'used',label:'Used in videos'},{name:'proof',label:'Proof document',type:'file'}])));
};
PAGES.compliance = root => {
  root.append(h('h1',null,'Pre-publish Compliance'), note('A risk assistant, not legal advice or a YouTube decision.'));
  const f = form([{name:'title',label:'Title'},{name:'description',label:'Description',type:'textarea'},{name:'script',label:'Script or claims made',type:'textarea'},{name:'thumb',label:'Thumbnail',type:'file',accept:'image/*'},{name:'deal',label:'Paid sponsorship, gifts or affiliate links?',options:['None','Sponsored','Affiliate links','Gifted product']}]), prog = statusLine();
  root.append(card('Scan before publishing', f, row(button('Check risks', async () => { const v = f.values(); await aiDraft('compliance','Compliance: ' + (v.title || 'draft'), `Flag risks under YouTube's policies. Commercial relationship: ${v.deal}. Title: ${v.title}\nDescription: ${v.description}\nScript: ${v.script}`, {overall_risk:'low|medium|high',flags:[{item:'',why_flagged:'',what_to_verify:'',fix:''}],disclosure:'',music_footage_privacy_permissions:[''],sensitive_content_for_human_review:['']}, {files:v.thumb,status:prog.set}); route(); },'go')), prog));
  const c = channel() || S;
  root.append(card('My checklist', ['I own or licensed all music, footage and images','People shown gave permission','Sponsorship and affiliate links are disclosed','Title and thumbnail match the video','AI or altered realistic content is disclosed','Made-for-kids answer is correct','No private information is visible'].map((t,i) => h('label',null, h('input',{type:'checkbox'}), t))));
  showDrafts(root,'compliance');
};
