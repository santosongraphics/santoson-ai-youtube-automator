'use strict';
const STAGES = ['Research','Script','Voiceover','Editing','Captions','Review','Publishing','Published'];
/* ---------- Workflow & automation ---------- */
const AGENTS = [
  ['Research agent', p => `Research the topic "${p}". Give evidence and angles.`, {findings:[''],audience_questions:[''],chosen_angle:'',why:''}, true],
  ['Strategy agent', p => `Decide format, promise, structure and timing for "${p}" using the research.`, {promise:'',format:'',structure:[''],publish_window:'',why:''}],
  ['Scripting agent', p => `Write the complete script for "${p}".`, {script:'',why_this_structure:''}],
  ['Production agent', () => 'Turn the script into a shot list, captions notes and edit instructions.', {shot_list:[''],edit_instructions:['']}],
  ['Packaging agent', () => 'Create the packaging.', PACK_SHAPE],
  ['Quality agent', () => 'Criticise everything above for accuracy, originality, policy risk and weak spots.', {pass:'yes|no',problems:[''],required_fixes:['']}]];
PAGES.workflow = root => {
  root.append(h('h1',null,'Workflow Automation'));
  if (needChannel(root)) return;
  const c = channel(), tasks = S.tasks.filter(t => t.channelId === S.active);
  const f = form([{name:'title',label:'Video idea'},{name:'format',label:'Template',options:['Long video','Short','Livestream']},{name:'assignee',label:'Assignee',options:['Me', ...S.members.map(m => m.name), 'AI agents']},{name:'due',label:'Due date',type:'date'}]);
  root.append(card('New project', f, row(h('button',{type:'button',class:'go',onclick:() => { const v = f.values(); if (!v.title) return toast('Name the video', true); S.tasks.unshift({id:uid(),channelId:S.active,stage:v.format === 'Short' ? 'Script' : 'Research',blocker:'',history:[{at:new Date().toISOString(),text:'Created'}],outputs:{},...v}); save(); log('Project created: ' + v.title); route(); }},'Create'))));
  const alerts = tasks.filter(t => t.stage !== 'Published' && (t.blocker || (t.due && t.due <= today()) || t.failed));
  if (alerts.length) root.append(note('Needs attention: ' + alerts.map(t => t.title + (t.failed ? ' (agent failed)' : t.blocker ? ' (blocked)' : ' (due)')).join(', '), true));
  tasks.forEach(t => {
    const prog = statusLine(), stamp = text => t.history.push({at:new Date().toISOString(), text});
    const done = Object.keys(t.outputs).length, next = AGENTS[done];
    const move = d => { const i = STAGES.indexOf(t.stage) + d; if (i < 0 || i >= STAGES.length) return; if (STAGES[i] === 'Published' && S.settings.approval && !confirm('Mark as approved and published?')) return; t.stage = STAGES[i]; stamp('Moved to ' + t.stage); save(); route(); };
    root.append(card(t.title, tag('user', t.stage), tag('public', t.format), tag('user', t.assignee + (t.due ? ' · due ' + t.due : '')), h('div',{class:'bar'}, h('i',{style:`width:${STAGES.indexOf(t.stage)/(STAGES.length-1)*100}%`})),
      field({name:'blocker',label:'Blocker or revision notes',value:t.blocker}),
      row(h('button',{type:'button',onclick:() => move(-1)},'← Send back'), h('button',{type:'button',onclick:() => move(1)},'Approve and advance →'),
        next ? button(t.failed ? 'Retry ' + next[0] : 'Run ' + next[0], async () => {
          if (done && S.settings.approval && !t.outputs[AGENTS[done-1][0]].approved) throw new Error('Approve the ' + AGENTS[done-1][0] + ' output first.');
          try { const prior = Object.entries(t.outputs).map(([k,o]) => k + ': ' + JSON.stringify(o.data)).join('\n'); const r = await ai(next[1](t.title) + `\nFormat: ${t.format}. Approved work so far:\n${prior}\n${evidence(c,15)}`, next[2], {search:next[3], status:prog.set}); t.outputs[next[0]] = {data:r.data, approved:false}; t.failed = false; stamp(next[0] + ' finished'); save(); route(); }
          catch (e) { t.failed = true; stamp(next[0] + ' failed: ' + e.message); save(); throw e; }
        },'go') : null,
        h('button',{type:'button',onclick:() => { if (!confirm('Delete project?')) return; S.tasks = S.tasks.filter(x => x !== t); save(); route(); }},'Delete')), prog,
      Object.entries(t.outputs).map(([k,o]) => h('details',{class:'item', open: !o.approved}, h('summary',null, k + (o.approved ? ' ✔ approved' : ' (awaiting approval)')), render(o.data), row(!o.approved ? h('button',{type:'button',onclick:() => { o.approved = true; stamp(k + ' approved'); save(); route(); }},'Approve') : null, h('button',{type:'button',onclick:() => { const names = Object.keys(t.outputs); names.slice(names.indexOf(k)).forEach(n => delete t.outputs[n]); stamp(k + ' rejected'); save(); route(); }},'Reject and redo')))),
      h('details',null, h('summary',null,'History'), h('ul',null, t.history.map(x => h('li',null, new Date(x.at).toLocaleString() + ': ' + x.text))))));
    root.lastChild.querySelector('[name=blocker]').addEventListener('change', e => { t.blocker = e.target.value; stamp('Note: ' + t.blocker); save(); });
  });
};

/* ---------- Brand profile ---------- */
PAGES.brand = root => {
  root.append(h('h1',null,'Brand Voice'));
  if (needChannel(root)) return;
  const c = channel(), b = c.brand || {};
  const f = form([['tone','Tone'],['audience','Audience'],['vocabulary','Words to use and avoid'],['values','Values'],['boundaries','Content boundaries'],['structure','Script structure, intro and outro'],['cta','Calls to action'],['thumbnails','Thumbnail rules, colours, visual references']].map(([name,label]) => ({name,label,type:'textarea',rows:2,value:b[name]||''})));
  root.append(card(c.title + ' profile', h('p',{class:'muted'},'Applied to every script, title, post and reply for this channel. Switch channels for another profile.'), f, row(h('button',{type:'button',class:'go',onclick:() => { c.brand = f.values(); save(); log('Brand profile approved'); toast('Saved'); }},'Save and approve'),
    button('Suggest from my channel', async () => { const r = await ai('Infer a brand profile from this channel.\n' + evidence(c,25), {tone:'',audience:'',vocabulary:'',values:'',boundaries:'',structure:'',cta:'',thumbnails:''}); Object.entries(r.data).forEach(([k,v]) => { const i = f.querySelector(`[name="${CSS.escape(k)}"]`); if (i) i.value = toText(v); }); toast('Review, edit, then save'); }))));
};

/* ---------- Team & agency ---------- */
PAGES.team = root => {
  root.append(h('h1',null,'Team & Agency Workspace'), note('This edition stores everything in this browser. Roles label who does what; they are not logins. Share work with the workspace export in Settings, and reports with the client report below.'));
  root.append(searchable(records('Team members and clients','members',[{name:'name',label:'Name'},{name:'role',label:'Role',options:['Owner','Manager','Researcher','Writer','Editor','Reviewer','Publisher','Client']},{name:'contact',label:'Email or phone'},{name:'client',label:'Client or workspace'}],{scope:false})));
  root.append(card('All channels', table(['Channel','Subscribers','Views','Health','Open projects','Upcoming'], S.channels.map(c => [c.title, num(c.subs), num(c.views), health(c).score, S.tasks.filter(t => t.channelId === c.id && t.stage !== 'Published').length, S.calendar.filter(e => e.channelId === c.id && e.date >= today()).length])),
    row(h('button',{type:'button',onclick:() => download('agency-report.csv', csv([['Channel','Subscribers','Views','Health'], ...S.channels.map(c => [c.title,c.subs,c.views,health(c).score])]),'text/csv')},'Agency report (CSV)'),
      channel() ? h('button',{type:'button',onclick:() => clientReport()},'Client review report (HTML)') : null)));
  root.append(card('Activity log', table(['When','Who','Action'], S.log.slice(0,100).map(l => [new Date(l.at).toLocaleString(), l.who, l.action]))));
};
function clientReport(){
  const c = channel(), esc = s => String(s ?? '').replace(/[&<>"]/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[x]));
  const items = S.calendar.filter(e => e.channelId === c.id && e.date >= today());
  download('client-report.html', `<!doctype html><meta charset="utf-8"><title>${esc(c.title)} report</title><body style="font-family:sans-serif;max-width:760px;margin:30px auto;padding:0 16px"><h1>${esc(c.title)}</h1><p>${today()} · Public data: ${num(c.subs)} subscribers, ${num(c.views)} views. Health estimate ${health(c).score}/100.</p><h2>Planned content</h2><ul>${items.map(e => `<li>☐ ${esc(e.date)}: ${esc(e.title)}</li>`).join('')}</ul><h2>Approved work</h2>${draftsFor('audit').concat(S.drafts.filter(d => d.channelId === c.id && d.kind !== 'audit')).filter(d => d.status === 'approved').map(d => `<h3>${esc(d.title)}</h3><pre style="white-space:pre-wrap">${esc(d.edited ?? toText(d.data))}</pre>`).join('') || '<p>None yet.</p>'}<p>Client comments:</p><p>______________________</p>`, 'text/html');
}

/* ---------- Settings & security ---------- */
PAGES.settings = root => {
  const s = S.settings;
  const f = form([{name:'geminiKey',label:'Gemini API key (required for AI)',type:'password',value:s.geminiKey},{name:'ytKey',label:'YouTube Data API key (for scanning a channel link)',type:'password',value:s.ytKey},{name:'clientId',label:'Google OAuth client ID (for sign-in, upload, Analytics)',value:s.clientId,ph:CFG.googleClientId ? 'Provided by this site' : ''},{name:'me',label:'Your name (for the activity log)',value:s.me},
    {name:'model',label:'AI model',options:[['auto','Automatic'], ...(s.model !== 'auto' ? [s.model] : [])],value:s.model},{name:'search',label:'Use Google Search for research',options:[['true','Yes'],['','No']],value:s.search ? 'true' : ''},{name:'approval',label:'Require my approval before uploads, replies and agent steps',options:[['true','Yes'],['','No']],value:s.approval ? 'true' : ''}]);
  root.append(h('h1',null,'Settings & Security'), card('Your keys', h('p',{class:'muted'},'Stored only in this browser and sent only to Google. Do not save them on a shared computer.'), f, row(
    h('button',{type:'button',class:'go',onclick:() => { const v = f.values(); Object.assign(s, {...v, geminiKey:v.geminiKey.trim(), ytKey:v.ytKey.trim(), clientId:v.clientId.trim(), search:!!v.search, approval:!!v.approval}); modelCache = null; save(); log('Settings changed'); toast('Saved'); }},'Save'),
    button('Test AI key and list models', async () => { s.geminiKey = f.values().geminiKey.trim(); modelCache = null; const all = (await models()).filter(isTextModel); f.querySelector('[name=model]').replaceChildren(h('option',{value:'auto'},'Automatic'), ...all.map(m => h('option',{value:m,selected:m === s.model},m))); save(); toast('Key works. ' + all.length + ' models available.'); })),
    h('p',null, link('https://aistudio.google.com/apikey','Get a Gemini key'), ' · ', link('https://console.cloud.google.com/apis/credentials','Get a YouTube key and OAuth client ID'), ' · ', h('a',{href:'guide.html',target:'_blank'},'Step-by-step guide'))));
  const imp = h('input',{type:'file',accept:'.json',onchange:async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!Array.isArray(d.channels)) throw new Error('Not a workspace file'); if (!confirm('Replace this browser’s workspace with the file?')) return; const keep = S.settings; S = Object.assign(blank(), d, {settings:keep}); save(); location.reload(); } catch (err) { toast(err.message, true); } }});
  root.append(card('Your data', h('p',{class:'muted'},'Exports never include keys. YouTube data older than 30 days is removed automatically; refresh to reload it. Proof documents stay in this browser and are not exported.'), row(h('button',{type:'button',onclick:() => download('workspace-' + today() + '.json', JSON.stringify({...S, settings:{}}), 'application/json')},'Export workspace')), h('label',null,'Import workspace', imp),
    row(button('Disconnect all Google access', async () => { for (const id of Object.keys(tokens)) await disconnect(id); toast('Disconnected'); }), h('button',{type:'button',onclick:() => { if (!confirm('Delete all data and keys from this browser?')) return; localStorage.removeItem(KEY); sessionStorage.clear(); indexedDB.deleteDatabase('ayta'); location.reload(); }},'Delete everything')),
    h('p',null, h('a',{href:'privacy.html'},'Privacy'), ' · ', h('a',{href:'terms.html'},'Terms'), ' · ', link('https://myaccount.google.com/permissions','Revoke in your Google Account'))));
};
