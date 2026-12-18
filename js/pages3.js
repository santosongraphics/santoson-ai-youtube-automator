'use strict';
/* ---------- Publishing ---------- */
PAGES.publish = root => {
  root.append(h('h1',null,'Publishing Center'));
  if (needChannel(root)) return;
  let meta = {}; try { meta = JSON.parse(sessionStorage.getItem('ayta.meta')) || {}; } catch (e) {}
  if (!can('upload')) root.append(note('Uploading is locked: sign in on My Channels and tick "Upload videos". You can still prepare details and export them.', true));
  const f = form([{name:'video',label:'Video file',type:'file',accept:'video/*'},{name:'thumb',label:'Thumbnail (JPG or PNG under 2 MB)',type:'file',accept:'image/jpeg,image/png'},
    {name:'title',label:'Title (max 100)',value:meta.title||''},{name:'description',label:'Description (max 5000)',type:'textarea',rows:7,value:meta.description||''},{name:'tags',label:'Tags, comma separated (max 500)',value:meta.tags||''},
    {name:'category',label:'Category',options:[['22','People & Blogs'],['27','Education'],['24','Entertainment'],['28','Science & Technology'],['26','Howto & Style'],['25','News & Politics'],['20','Gaming'],['10','Music'],['23','Comedy'],['17','Sports'],['1','Film & Animation'],['19','Travel & Events']]},
    {name:'privacy',label:'Visibility',options:['private','unlisted','public']},{name:'when',label:'Or schedule to go public at (your local time)',type:'datetime-local'},
    {name:'kids',label:'Made for kids?',options:[['','Choose…'],['no','No'],['yes','Yes']]},{name:'synthetic',label:'Contains realistic altered or AI-generated content?',options:[['','Choose…'],['no','No'],['yes','Yes, disclose it']]},
    {name:'lang',label:'Video language code',value:'en'},{name:'recorded',label:'Recording date (optional)',type:'date'},{name:'license',label:'Licence',options:[['youtube','Standard'],['creativeCommon','Creative Commons']]},
    {name:'embed',label:'Allow embedding',options:['yes','no']},{name:'notify',label:'Notify subscribers',options:[['true','yes'],['false','no']]},{name:'playlist',label:'Add to playlist',options:[['','None']]}]);
  const prog = statusLine(), preview = h('div'), bar = h('i',{style:'width:0'});
  root.append(card('New upload', f, row(
    can('manage') ? button('Load my playlists', async () => { const r = await yt('playlists',{part:'snippet',mine:true,maxResults:50},{auth:true}); f.querySelector('[name=playlist]').replaceChildren(h('option',{value:''},'None'), ...r.items.map(p => h('option',{value:p.id},p.snippet.title))); }) : null,
    h('button',{type:'button',class:'go',onclick:() => showPreview()},'Preview before sending'),
    h('button',{type:'button',onclick:() => { const v = f.values(); download('video-details.txt', `TITLE\n${v.title}\n\nDESCRIPTION\n${v.description}\n\nTAGS\n${v.tags}`); }},'Export details only')), preview, prog, h('div',{class:'bar'},bar)));
  function showPreview(){
    const v = f.values(), file = v.video[0], errs = [];
    if (!file) errs.push('Choose a video.'); if (!v.title || v.title.length > 100) errs.push('Title must be 1 to 100 characters.'); if (new TextEncoder().encode(v.description).length > 5000) errs.push('Description is too long.'); if (/[<>]/.test(v.title + v.description)) errs.push('YouTube rejects < and > in titles and descriptions.');
    if (v.tags.length > 500) errs.push('Tags are over 500 characters.'); if (!v.kids) errs.push('Answer "Made for kids".'); if (!v.synthetic) errs.push('Answer the AI disclosure question.'); if (v.when && new Date(v.when) <= new Date()) errs.push('Schedule time must be in the future.');
    if (v.thumb[0]?.size > 2e6) errs.push('Thumbnail is over 2 MB.');
    if (errs.length) return preview.replaceChildren(note(errs.join(' '), true));
    const key = [S.active, file.name, file.size].join('|'), dup = S.uploads.find(u => u.key === key && u.status === 'Uploaded');
    const ok = h('input',{type:'checkbox'});
    preview.replaceChildren(card('Check before it goes to YouTube', dup ? note('This same file was already uploaded on ' + dup.at.slice(0,10) + '. Uploading again creates a duplicate.', true) : null,
      table(['Field','Value'], [['Channel',channel().title],['File',file.name],['Title',v.title],['Description',v.description],['Tags',v.tags],['Visibility',v.when ? 'Private until ' + new Date(v.when).toLocaleString() : v.privacy],['Made for kids',v.kids],['AI disclosure',v.synthetic]]),
      S.settings.approval ? h('label',null, ok, 'I have reviewed this and I approve the upload') : null,
      row(button('Upload to YouTube', async () => {
        if (S.settings.approval && !ok.checked) throw new Error('Tick the approval box first.');
        if (PAGES.publish.busy) throw new Error('An upload is already running.');
        const rec = {id:uid(), key, channelId:S.active, title:v.title, at:new Date().toISOString(), status:'Uploading'}; S.uploads.unshift(rec); save(); PAGES.publish.busy = true;
        try {
          const resource = {snippet:{title:v.title, description:v.description, tags:v.tags.split(',').map(t=>t.trim()).filter(Boolean), categoryId:v.category, defaultLanguage:v.lang, defaultAudioLanguage:v.lang},
            status:{privacyStatus:v.when ? 'private' : v.privacy, publishAt:v.when ? new Date(v.when).toISOString() : undefined, selfDeclaredMadeForKids:v.kids === 'yes', containsSyntheticMedia:v.synthetic === 'yes', license:v.license, embeddable:v.embed === 'yes'}};
          const done = await uploadVideo(file, resource, v.notify, p => { bar.style.width = (p*100).toFixed(1) + '%'; prog.set('Uploading ' + Math.round(p*100) + '%'); });
          rec.status = 'Uploaded'; rec.videoId = done.id; save(); log('Uploaded video: ' + v.title);
          const warn = [];
          if (v.recorded) await yt('videos',{part:'recordingDetails'},{auth:true,method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:done.id, recordingDetails:{recordingDate:v.recorded + 'T00:00:00Z'}})}).catch(e => warn.push('Recording date: ' + e.message));
          if (v.thumb[0]) { try { const r = await fetch('https://www.googleapis.com/upload/youtube/v3/thumbnails/set?uploadType=media&videoId=' + done.id, {method:'POST', headers:{Authorization:'Bearer ' + tokenFor().token, 'Content-Type':v.thumb[0].type}, body:v.thumb[0]}); if (!r.ok) throw new Error((await r.json()).error.message); } catch (e) { warn.push('Thumbnail: ' + e.message); } }
          if (v.playlist) await yt('playlistItems',{part:'snippet'},{auth:true,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snippet:{playlistId:v.playlist, resourceId:{kind:'youtube#video', videoId:done.id}}})}).catch(e => warn.push('Playlist: ' + e.message));
          sessionStorage.removeItem('ayta.meta'); prog.set('Uploaded. ' + warn.join(' ')); toast('Upload complete'); if (warn.length) toast(warn.join(' '), true);
          prog.append(' ', link('https://studio.youtube.com/video/' + done.id + '/edit', 'Open in Studio'));
        } catch (e) { rec.status = 'Failed: ' + e.message; save(); throw e; } finally { PAGES.publish.busy = false; }
      },'go'))));
  }
  const c = channel(), sel = form([{name:'id',label:'Video',options:c.videos.slice(0,100).map(v => [v.id,v.title])}]), ed = h('div'), p2 = statusLine();
  root.append(card('Refresh or edit a published video', h('p',{class:'muted'},'Changing a video that already performs well can hurt it. Know the reason before you apply.'), sel, row(
    button('Load details', async () => { const id = sel.values().id, r = await yt('videos',{part:'snippet',id}); const sn = r.items[0].snippet;
      const e = form([{name:'title',label:'Title',value:sn.title},{name:'description',label:'Description',type:'textarea',rows:6,value:sn.description},{name:'tags',label:'Tags',value:(sn.tags||[]).join(', ')}]);
      ed.replaceChildren(e, row(button('Suggest a refresh', async () => { const d = await ai(`Should this published video be refreshed? Flag outdated links or time-sensitive claims. Current: ${JSON.stringify(e.values())}. Views: ${c.videos.find(v=>v.id===id)?.views}, age days ${Math.round(ageDays(c.videos.find(v=>v.id===id)))}.`, {recommendation:'keep | refresh',reason:'',outdated_items:[''],title:'',description:'',tags:['']}, {status:p2.set}); p2.set(''); ed.append(card('Suggestion (not applied)', render(d.data))); }),
        button('Apply changes to YouTube', async () => { const v = e.values(); if (!confirm('Update this video on YouTube?\n\n' + v.title)) return;
          await yt('videos',{part:'snippet'},{auth:true,method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({id, snippet:{...sn, title:v.title, description:v.description, tags:v.tags.split(',').map(t=>t.trim()).filter(Boolean)}})});
          S.experiments.unshift({id:uid(), channelId:S.active, at:today(), type:'Metadata change', hypothesis:'Refreshed: ' + v.title, variants:sn.title + ' → ' + v.title, result:''}); log('Updated video metadata: ' + v.title); toast('Updated and recorded in Experiments'); },'go'))); })), ed, p2));
  root.append(card('Upload history', S.uploads.length ? table(['When','Title','Status','Video'], S.uploads.map(u => [u.at.slice(0,16).replace('T',' '), u.title, u.status === 'Uploading' && !PAGES.publish.busy ? 'Interrupted: check YouTube Studio' : u.status, u.videoId ? link('https://youtu.be/' + u.videoId,'Open') : ''])) : h('p',{class:'muted'},'No uploads from this browser yet.')));
};

/* ---------- Community and audience ---------- */
PAGES.community = root => {
  root.append(h('h1',null,'Community Center'));
  if (needChannel(root)) return;
  const c = channel(), prog = statusLine();
  const list = (c.comments || []);
  root.append(card('Comments', row(
    button('Load latest comments', async () => { const r = await yt('commentThreads',{part:'snippet',allThreadsRelatedToChannelId:S.active,maxResults:100,order:'time',textFormat:'plainText'});
      c.comments = r.items.map(i => { const t = i.snippet.topLevelComment; return {id:t.id, video:i.snippet.videoId, who:t.snippet.authorDisplayName, text:t.snippet.textDisplay, likes:t.snippet.likeCount, at:t.snippet.publishedAt, replies:i.snippet.totalReplyCount}; }); c.commentsAt = Date.now(); save(); route(); },'go'),
    list.length ? button('Sort and draft replies', async () => { const d = await ai(`Classify each comment and draft a short, human reply in the channel voice for those worth answering. Never argue, never promise, leave sensitive ones for the owner.\n${JSON.stringify(list.slice(0,50).map(x => ({id:x.id,text:x.text.slice(0,400)})))}`, {items:[{id:'',type:'question|praise|feedback|spam|complaint|sensitive|request',priority:'high|normal|low',reply:'or empty'}]}, {status:prog.set});
      (d.data.items||[]).forEach(i => S.replies[i.id] = {...S.replies[i.id], ...i}); save(); route(); }) : null,
    list.length ? button('Audience report', async () => { await aiDraft('community','Audience intelligence', `Analyze these public comments. Personas are hypotheses; quote evidence.\n${JSON.stringify(list.map(x => x.text.slice(0,300)))}`, {sentiment_summary:'',recurring_questions_faq:[{question:'',answer_draft:''}],frustrations:[''],interests_and_requests:[''],objections:[''],emotional_motivations:[''],viewer_personas:[{name:'',wants:'',evidence_quotes:['']}],content_idea_backlog:[{idea:'',from_which_comments:''}],community_posts_and_polls:['']}, {status:prog.set}); route(); }) : null), prog,
    !list.length ? h('p',{class:'muted'},'No comments loaded.') : [...list].sort((a,b) => (S.replies[b.id]?.priority === 'high') - (S.replies[a.id]?.priority === 'high')).map(x => { const r = S.replies[x.id] || {};
      const t = h('textarea',{rows:2, style:'min-height:52px', onchange:e => { S.replies[x.id] = {...r, reply:e.target.value}; save(); }}, r.reply || '');
      return h('div',{class:'item'}, h('div',null, h('b',null,x.who), ' ', r.type ? tag(r.type === 'sensitive' || r.type === 'complaint' ? 'est' : 'ai', r.type) : null, r.status ? tag('private', r.status) : null), h('p',null,x.text), t,
        row(can('manage') ? button('Approve and post reply', async () => { if (!t.value.trim()) throw new Error('Write a reply first.'); if (S.settings.approval && !confirm('Post this reply publicly?\n\n' + t.value)) return;
          await yt('comments',{part:'snippet'},{auth:true,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({snippet:{parentId:x.id, textOriginal:t.value}})}); S.replies[x.id] = {...r, reply:t.value, status:'Replied'}; log('Replied to ' + x.who); save(); route(); },'sm') : h('button',{type:'button',class:'sm',onclick:() => copy(t.value)},'Copy reply'),
          can('manage') ? button('Hold for review', async () => { if (!confirm('Hide this comment pending review?')) return; await yt('comments/setModerationStatus',{id:x.id,moderationStatus:'heldForReview'},{auth:true,method:'POST'}); S.replies[x.id] = {...r,status:'Held'}; log('Held comment by ' + x.who); save(); route(); },'sm') : null,
          link('https://www.youtube.com/watch?v=' + x.video + '&lc=' + x.id, 'View'))); })));
  showDrafts(root,'community');
};

/* ---------- Analytics, retention, experiments ---------- */
PAGES.analytics = root => {
  root.append(h('h1',null,'Analytics & Reports'));
  if (needChannel(root)) return;
  const c = channel(), out = h('div'), prog = statusLine();
  const shot = form([{name:'files',label:'Screenshots of YouTube Studio Analytics (Reach, Engagement, Audience)',type:'file',accept:'image/*',multiple:true}]);
  root.append(card('Read my screenshots', h('p',{class:'muted'},'Best source for impressions, click-through rate and "when your viewers are online". No sign-in needed.'), shot, row(button('Analyze screenshots', async () => { const files = shot.values().files; if (!files.length) throw new Error('Choose screenshots.'); const d = await aiDraft('analytics','Screenshot analysis', `Read these analytics screenshots. Transcribe only visible numbers; write "not visible" otherwise. Then diagnose.\n${evidence(c,15)}`, {numbers_read:[{metric:'',value:'',period:''}],diagnosis:[''],best_days_and_times_shown:'',next_video_to_make:'',actions:[''],experiments_to_run:[''],unreadable_or_missing:['']}, {files,status:prog.set}); c.analyticsNote = JSON.stringify(d.data).slice(0,2500); save(); route(); },'go')), prog));
  if (!can('analytics')) root.append(note('Private metrics are unavailable. Sign in on My Channels with "Read private Analytics" to see watch time, retention and traffic sources.'));
  else {
    const f = form([{name:'start',label:'From',type:'date',value:daysAgo(28)},{name:'end',label:'To',type:'date',value:today()}]);
    const p = statusLine();
    root.append(card('Private report', f, row(button('Load report', async () => {
      const {start,end} = f.values(), base = {startDate:start,endDate:end}, m = 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,subscribersLost,likes,comments,shares';
      p.set('Loading…');
      const len = Math.round((Date.parse(end)-Date.parse(start))/864e5)+1, prevEnd = new Date(Date.parse(start)-864e5).toISOString().slice(0,10), prevStart = new Date(Date.parse(start)-len*864e5).toISOString().slice(0,10);
      const [tot, prev, days, traffic, top] = await Promise.all([analytics({...base,metrics:m}), analytics({startDate:prevStart,endDate:prevEnd,metrics:m}), analytics({...base,metrics:'views,estimatedMinutesWatched,subscribersGained',dimensions:'day',sort:'day'}), analytics({...base,metrics:'views,estimatedMinutesWatched',dimensions:'insightTrafficSourceType',sort:'-views'}), analytics({...base,metrics:'views,estimatedMinutesWatched,averageViewPercentage,subscribersGained',dimensions:'video',sort:'-views',maxResults:25})]);
      const imp = await analytics({...base,metrics:'videoThumbnailImpressions,videoThumbnailImpressionsClickRate'}).catch(() => null);
      const rev = can('revenue') ? await analytics({...base,metrics:'estimatedRevenue'}).catch(() => null) : null;
      const t = tot[0] || {}, q = prev[0] || {}, title = id => c.videos.find(v => v.id === id)?.title || id;
      const delta = k => q[k] ? ((t[k]-q[k])/q[k]*100) : null;
      const alerts = ['views','estimatedMinutesWatched','subscribersGained','averageViewPercentage'].map(k => [k,delta(k)]).filter(([,d]) => d != null && Math.abs(d) >= 25).map(([k,d]) => `${pretty(k)} ${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(0)}% on the previous period`);
      const s = (l,k,fmt=num) => { const d = delta(k); return stat(l + (d == null ? '' : ` (${d>0?'+':''}${d.toFixed(0)}%)`), t[k] == null ? 'Unavailable' : fmt(t[k]), 'private','Analytics'); };
      const report = {period:start + ' to ' + end, totals:t, previous:q, traffic, top:top.map(x => ({...x,title:title(x.video)})), impressions:imp?.[0] || 'unavailable', revenue:rev?.[0]?.estimatedRevenue ?? 'unavailable'};
      p.set('');
      out.replaceChildren(card('Period ' + report.period, alerts.map(a => note(a)), h('div',{class:'stats'}, s('Views','views'), s('Watch hours','estimatedMinutesWatched', v => num(v/60)), s('Avg view (sec)','averageViewDuration'), s('Avg % viewed','averageViewPercentage'), s('Subscribers gained','subscribersGained'), s('Subscribers lost','subscribersLost'), s('Shares','shares'),
          stat('Impressions', num(imp?.[0]?.videoThumbnailImpressions),'private','Analytics'), stat('Click-through rate %', imp?.[0] ? num(imp[0].videoThumbnailImpressionsClickRate) : 'Unavailable','private','Analytics'), stat('Est. revenue (USD)', rev?.[0] ? num(rev[0].estimatedRevenue) : 'Unavailable','private','Analytics')),
        lineChart(days.map(d => d.views), 'Daily views'), lineChart(days.map(d => d.estimatedMinutesWatched), 'Daily watch minutes'),
        h('h3',null,'Traffic sources'), table(['Source','Views','Watch hours'], traffic.map(x => [pretty(x.insightTrafficSourceType.toLowerCase()), num(x.views), num(x.estimatedMinutesWatched/60)])),
        h('h3',null,'Top videos'), table(['Video','Views','Avg % viewed','Subs'], top.map(x => [link('https://youtu.be/'+x.video, title(x.video)), num(x.views), num(x.averageViewPercentage), num(x.subscribersGained)])),
        row(button('Explain changes and suggest tests', async () => { await aiDraft('analytics','Performance report ' + report.period, 'Explain this private analytics report. Frame causes as hypotheses with the data behind each.\n' + JSON.stringify(report), {headline:'',what_changed:[''],likely_causes:[{cause:'',data:'',confidence:''}],category_comparison:[''],experiments:[{change:'',hypothesis:'',measure:''}],evergreen_and_refresh_candidates:['']}); route(); },'go'),
          h('button',{type:'button',onclick:() => download('report.csv', csv([['date','views','minutes','subscribers'], ...days.map(d => [d.day,d.views,d.estimatedMinutesWatched,d.subscribersGained])]),'text/csv')},'Download CSV'),
          h('button',{type:'button',onclick:() => window.print()},'Print / save PDF'))));
    },'go')), p, out));
    const r = form([{name:'id',label:'Video',options:c.videos.map(v => [v.id,v.title])},{name:'script',label:'Its script (optional, to map drop-offs)',type:'textarea',rows:3}]), o2 = h('div');
    root.append(card('Audience retention', r, row(button('Show retention', async () => { const v = r.values(); const rows = await analytics({startDate:'2006-01-01',dimensions:'elapsedVideoTimeRatio',metrics:'audienceWatchRatio',filters:'video==' + v.id});
      if (!rows.length) throw new Error('YouTube has no retention data for this video yet (it needs more views).');
      const secs = c.videos.find(x => x.id === v.id).secs, ratios = rows.map(x => x.audienceWatchRatio);
      const drops = ratios.map((x,i) => i ? {at:Math.round(rows[i].elapsedVideoTimeRatio*secs), drop:ratios[i-1]-x} : null).filter(Boolean).sort((a,b) => b.drop-a.drop).slice(0,5);
      o2.replaceChildren(lineChart(ratios,'Share of viewers watching through the video'), h('p',null,'Biggest drops near: ' + drops.map(d => d.at + ' s').join(', ')),
        row(button('Explain and improve', async () => { await aiDraft('analytics','Retention: ' + c.videos.find(x=>x.id===v.id).title, `Retention ratios from start to end (length ${secs}s): ${ratios.map(x=>x.toFixed(2)).join(',')}. Script: ${v.script || 'not given'}. Offer possible explanations only.`, {strong_sections:[''],drop_offs:[{seconds:0,possible_reason:''}],hook_and_pacing_changes:[''],clip_candidates:['']}); route(); }))); })), o2));
  }
  const x = form([{name:'type',label:'Test type',options:['Title','Thumbnail','Hook','Format','Duration','Call to action']},{name:'hypothesis',label:'Hypothesis'},{name:'variants',label:'Variants'},{name:'period',label:'Test period'}]);
  const ex = S.experiments.filter(e => e.channelId === S.active);
  root.append(card('Experiments and learning log', h('p',{class:'muted'},'Title and thumbnail A/B tests run natively in YouTube Studio ("Test and compare"). Record them here. Small samples prove nothing.'), x,
    row(h('button',{type:'button',class:'go',onclick:() => { const v = x.values(); if (!v.hypothesis) return toast('Write the hypothesis', true); S.experiments.unshift({id:uid(),channelId:S.active,at:today(),result:'',...v}); save(); route(); }},'Record test'), ex.length ? button('Recommend follow-up tests', async () => { await aiDraft('analytics','Follow-up tests','Recommend next tests from this log. Mind timing, audience and sample size.\n' + JSON.stringify(ex.slice(0,30)), {learned:[''],not_proven:[''],next_tests:['']}); route(); }) : null),
    ex.length ? table(['Date','Type','Hypothesis','Variants','Result'], ex.map(e => [e.at, e.type, e.hypothesis, e.variants, h('input',{value:e.result,placeholder:'Result and sample size',onchange:ev => { e.result = ev.target.value; save(); }})])) : null));
  showDrafts(root,'analytics');
};
