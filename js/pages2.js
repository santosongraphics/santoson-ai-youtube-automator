'use strict';
/* ---------- shared packaging ---------- */
const PACK_SHAPE = {thumbnail_caption:'2 to 5 words', thumbnail_caption_alternatives:['','',''], titles:['best first, max 70 chars','','','',''], description:'ready to paste, strong first two lines, chapters if long, CTA', hashtags:['#'], tags:['under 500 chars total'], category:'YouTube category', audience_setting:'Made for kids yes/no and why', video_language:'', suggested_location:'or "none"', best_day_and_time:'and why', pinned_comment:''};
function studioPanel(d){
  const p = d.data.packaging || d.data; if (!p.titles && !p.title_options) return null;
  const meta = {title:(p.titles || p.title_options || [''])[0], description:[p.description || '', (p.hashtags||[]).join(' ')].filter(Boolean).join('\n\n'), tags:[].concat(p.tags||[]).join(', ')};
  const box = (k, label, max, type) => { const count = h('span',{class:'muted'}); const el = field({name:k,label,type,value:meta[k],rows:k === 'description' ? 8 : 3}); const i = el.querySelector('[name]');
    const upd = () => { meta[k] = i.value; count.textContent = i.value.length + '/' + max; count.style.color = i.value.length > max ? '#ff7a80' : ''; }; i.addEventListener('input',upd); upd();
    return h('div',null, el, h('div',{class:'row'}, count, h('button',{type:'button',class:'sm',onclick:() => copy(i.value)},'Copy'))); };
  return card('Video details, ready for YouTube Studio', box('title','Title (required)',100), box('description','Description',5000,'textarea'), box('tags','Tags (comma separated)',500,'textarea'),
    h('p',{class:'muted'}, `Language: ${p.video_language || 'set in Studio'} · Location: ${p.suggested_location || 'none'} · Category: ${p.category || ''} · Audience: ${p.audience_setting || ''}. In Studio also check licence, embedding, "notify subscribers" and Shorts remixing.`),
    row(h('button',{type:'button',class:'go',onclick:() => { sessionStorage.setItem('ayta.meta', JSON.stringify(meta)); location.hash = '#/publish'; }},'Send to Publishing Center')));
}
function thumbPromptCard(caption0){
  const f = form([{name:'caption',label:'Thumbnail caption',value:caption0||''},{name:'ratio',label:'Aspect ratio',options:[['16:9','16:9 (long videos)'],['9:16','9:16 (Shorts)']],value:isShort()?'9:16':'16:9'},{name:'about',label:'What the video is about, style, colours, who should appear'}]);
  const out = h('div'), prog = statusLine();
  return card('Thumbnail image prompt generator', f, row(
    button('Generate prompt', async () => { const v = f.values(); if (!v.caption) throw new Error('Enter the caption.'); const r = await ai(`Write an image-generator prompt for a ${v.ratio} YouTube thumbnail with the exact text "${v.caption}". Video: ${v.about || 'see channel'}. One clear focal point, high contrast, readable on a phone, truthful to the video, no other creators' likeness or logos.`, {prompt:'one detailed paragraph',negative_prompt:'',layout_notes:''}, {status:prog.set});
      const t = h('textarea',{rows:7}, r.data.prompt || r.data.result || ''); prog.set('');
      out.replaceChildren(t, h('p',{class:'muted'}, 'Avoid: ' + (r.data.negative_prompt||'') + ' · ' + (r.data.layout_notes||'')), row(h('button',{type:'button',onclick:() => copy(t.value)},'Copy prompt'),
        button('Try to create the image here', async () => { const all = await models(); const m = all.find(x => /nano-banana/.test(x)) || all.filter(x => /image/.test(x)).pop(); if (!m) throw new Error('Your key has no image model. Paste the prompt into any image generator.');
          const g = await generate(m, {contents:[{parts:[{text:t.value + ' Aspect ratio ' + v.ratio}]}], generationConfig:{responseModalities:['TEXT','IMAGE'], imageConfig:{aspectRatio:v.ratio}}});
          const part = g.candidates?.[0]?.content?.parts?.find(p => p.inlineData || p.inline_data); if (!part) throw new Error('No image returned. Image models may need billing enabled.');
          const d = part.inlineData || part.inline_data, src = `data:${d.mimeType||d.mime_type};base64,${d.data}`;
          out.append(h('img',{class:'preview',src,alt:'Generated thumbnail'}), row(h('a',{class:'btn',href:src,download:'thumbnail.png'},'Download image'))); })));
    },'go')), prog, out);
}
async function readScript(file){
  if (!file) return {text:''};
  const n = file.name.toLowerCase();
  if (n.endsWith('.pdf')) return {text:'', file};
  if (!n.endsWith('.docx')) return {text:await file.text()};
  // .docx is a zip: pull out word/document.xml
  const buf = new Uint8Array(await file.arrayBuffer()), dv = new DataView(buf.buffer);
  let e = buf.length - 22; while (e >= 0 && dv.getUint32(e,true) !== 0x06054b50) e--;
  let p = dv.getUint32(e+16,true);
  for (let i = 0; i < dv.getUint16(e+10,true); i++) {
    const method = dv.getUint16(p+10,true), size = dv.getUint32(p+20,true), nl = dv.getUint16(p+28,true), off = dv.getUint32(p+42,true);
    const name = new TextDecoder().decode(buf.subarray(p+46, p+46+nl));
    if (name === 'word/document.xml') {
      const start = off + 30 + dv.getUint16(off+26,true) + dv.getUint16(off+28,true); let data = buf.subarray(start, start+size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      const xml = new DOMParser().parseFromString(new TextDecoder().decode(data),'application/xml');
      return {text:[...xml.getElementsByTagName('w:p')].map(pa => [...pa.getElementsByTagName('w:t')].map(t => t.textContent).join('')).join('\n')};
    }
    p += 46 + nl + dv.getUint16(p+30,true) + dv.getUint16(p+32,true);
  }
  throw new Error('Could not read that Word file.');
}

/* ---------- Part A: video lab ---------- */
PAGES.videolab = root => {
  root.append(h('h1',null,'Video Lab'), h('p',null,`Upload the finished video, its thumbnail and its script. All three are judged together. Mode: ${fmtName()}.`));
  const f = form([{name:'video',label:'Video file',type:'file',accept:'video/*'},{name:'thumb',label:'Thumbnail image',type:'file',accept:'image/*'},{name:'script',label:'Script of this video',type:'textarea',rows:7},{name:'file',label:'or upload the script (.txt, .md, .docx, .pdf)',type:'file',accept:'.txt,.md,.srt,.docx,.pdf'}]);
  const prog = statusLine(), prev = h('div',{class:'grid'});
  f.addEventListener('change', () => { const v = f.values(); prev.replaceChildren(...[v.video[0] && h('video',{src:URL.createObjectURL(v.video[0]),controls:true}), v.thumb[0] && h('img',{class:'preview',src:URL.createObjectURL(v.thumb[0]),alt:'Your thumbnail'})].filter(Boolean)); });
  root.append(card('Your content', f, prev, row(button('Analyze all three', async () => {
    const v = f.values(), sc = await readScript(v.file[0]), script = v.script || sc.text;
    const files = [v.video[0], v.thumb[0], sc.file].filter(Boolean);
    if (!files.length && !script) throw new Error('Add at least a video, thumbnail or script.');
    await aiDraft('videolab','Video Lab: ' + (v.video[0]?.name || v.thumb[0]?.name || 'script'), `Critically analyze this ${fmtName()} before publishing. Attached: ${[v.video[0]&&'the video',v.thumb[0]&&'the thumbnail',sc.file&&'the script PDF'].filter(Boolean).join(', ') || 'no files'}. Judge only what is attached and say what is missing. Script:\n${script || '(none typed)'}`,
      {verdict:'publish | fix first, then why',score_0_to_100:0,video_review:{hook_first_seconds:'',pacing:'',audio_and_visuals:'',likely_drop_off_points:['with timestamps']},thumbnail_review:{clarity_on_phone:'',emotion_and_focal_point:'',problems:['']},script_review:{strengths:[''],weaknesses:['']},match_between_title_promise_thumbnail_and_video:'',fixes_in_priority_order:[''],policy_and_copyright_flags:[''],packaging:PACK_SHAPE}, {files, status:prog.set});
    route();
  },'go')), prog));
  const ds = draftsFor('videolab'); if (ds[0]) add(root, studioPanel(ds[0]));
  root.append(thumbPromptCard(ds[0]?.data.packaging?.thumbnail_caption));
  showDrafts(root,'videolab');
};
/* ---------- Part B: script lab ---------- */
PAGES.scriptlab = root => {
  root.append(h('h1',null,'Script Lab'), h('p',null,`Give a script. Get a verdict, a corrected script ready to record, and the full packaging. Mode: ${fmtName()}.`));
  const c = channel();
  const f = form([{name:'niche',label:'Your niche',value:c?.niche||''},{name:'file',label:'Upload script (.txt, .md, .docx, .pdf)',type:'file',accept:'.txt,.md,.docx,.pdf'},{name:'script',label:'or paste it',type:'textarea',rows:10}]);
  const prog = statusLine();
  root.append(card('Your script', f, row(button('Judge and rewrite', async () => {
    const v = f.values(), sc = await readScript(v.file[0]), script = v.script || sc.text;
    if (!script && !sc.file) throw new Error('Upload or paste a script.');
    await aiDraft('scriptlab','Script Lab: ' + (v.file[0]?.name || script.slice(0,40)), `Niche: ${v.niche || 'detect it'}. Critically judge this script for a ${fmtName()}, then rewrite it for a strong hook and retention in the creator's voice. Keep their facts; flag doubtful ones instead of inventing.\nSCRIPT:\n${script || '(attached PDF)'}`,
      {verdict:'',score_before_0_to_100:0,problems:[{problem:'',fix:''}],improved_script:'the complete rewritten script with [visual] cues',facts_to_verify:[''],packaging:PACK_SHAPE}, {files:sc.file?[sc.file]:[], status:prog.set});
    route();
  },'go')), prog));
  const ds = draftsFor('scriptlab'); if (ds[0]) add(root, studioPanel(ds[0]));
  root.append(thumbPromptCard(ds[0]?.data.packaging?.thumbnail_caption));
  showDrafts(root,'scriptlab');
};

/* ---------- Production ---------- */
const seek = (v,t) => new Promise(r => { v.onseeked = r; v.currentTime = t; });
const loadVideo = file => new Promise((res, rej) => { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.onloadeddata = () => res(v); v.onerror = () => rej(new Error('This browser cannot open that video format. Use MP4 (H.264).')); v.src = URL.createObjectURL(file); });
async function qualityCheck(file, status){
  const v = await loadVideo(file), out = [], add1 = (check, ok, detail) => out.push([check, ok, detail]);
  const w = v.videoWidth, hh = v.videoHeight, dur = v.duration;
  add1('Opens and decodes', true, file.type + ', ' + (file.size/1e6).toFixed(1) + ' MB');
  add1('Resolution', Math.min(w,hh) >= 1080, w + '×' + hh);
  add1('Aspect ratio for ' + (isShort()?'Shorts':'long video'), isShort() ? hh >= w : Math.abs(w/hh - 16/9) < .05, (w/hh).toFixed(2));
  if (isShort()) add1('Shorts length', dur <= 180, Math.round(dur) + ' s');
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36; const x = cv.getContext('2d', {willReadFrequently:true});
  let black = [], frozen = [], last;
  const n = Math.min(60, Math.max(10, Math.floor(dur)));
  for (let i = 0; i < n; i++) {
    const t = (i + .5) * dur / n; status('Checking frames ' + (i+1) + '/' + n); await seek(v,t); x.drawImage(v,0,0,64,36);
    const d = x.getImageData(0,0,64,36).data; let lum = 0, diff = 0;
    for (let p = 0; p < d.length; p += 4) { lum += d[p]*.3 + d[p+1]*.59 + d[p+2]*.11; if (last) diff += Math.abs(d[p]-last[p]); }
    if (lum / (d.length/4) < 12) black.push(Math.round(t));
    if (last && diff / (d.length/4) < .6) frozen.push(Math.round(t));
    last = d;
  }
  add1('Black frames (sampled)', !black.length, black.length ? 'near ' + black.join(', ') + ' s' : 'none found');
  add1('Frozen or repeated picture (sampled)', frozen.length < 3, frozen.length ? 'near ' + frozen.join(', ') + ' s' : 'none found');
  if (file.size < 4e8) {
    status('Checking audio…');
    try {
      const ac = new AudioContext(), a = await ac.decodeAudioData(await file.arrayBuffer()), d = a.getChannelData(0), step = a.sampleRate >> 1;
      let clip = 0, quiet = [], sum = 0;
      for (let i = 0; i < d.length; i += step) { let e = 0, m = 0; for (let j = i; j < Math.min(i+step, d.length); j++) { const s = Math.abs(d[j]); e += s*s; if (s > .99) clip++; m++; } sum += e; if (Math.sqrt(e/m) < .004) quiet.push(Math.round(i / a.sampleRate)); }
      const db = 20 * Math.log10(Math.sqrt(sum/d.length) || 1e-6);
      add1('Silence', quiet.length < 4, quiet.length ? quiet.length/2 + ' s of near silence, from ' + quiet[0] + ' s' : 'none');
      add1('Audio clipping', clip / d.length < .001, (clip/d.length*100).toFixed(3) + '% of samples');
      add1('Loudness (approximate)', db > -26 && db < -9, db.toFixed(1) + ' dBFS average');
      ac.close();
    } catch (e) { add1('Audio', false, 'No readable audio track'); }
  } else add1('Audio', false, 'Not checked: file over 400 MB');
  URL.revokeObjectURL(v.src); return out;
}
async function cutShort(file, from, to, status){
  if (!(to > from) || to - from > 180) throw new Error('Choose a section up to 180 seconds.');
  const v = await loadVideo(file); v.muted = false;
  const cv = document.createElement('canvas'); cv.width = 720; cv.height = 1280; const x = cv.getContext('2d');
  const ac = new AudioContext(), dest = ac.createMediaStreamDestination(); ac.createMediaElementSource(v).connect(dest);
  const stream = cv.captureStream(30); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t));
  const type = ['video/mp4','video/webm;codecs=vp9,opus','video/webm'].find(t => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(stream, {mimeType:type, videoBitsPerSecond:5e6}), chunks = []; rec.ondataavailable = e => chunks.push(e.data);
  await seek(v, from); await ac.resume(); rec.start(); await v.play();
  await new Promise(done => { const draw = () => { const sw = Math.min(v.videoWidth, v.videoHeight*9/16); x.drawImage(v, (v.videoWidth-sw)/2, 0, sw, v.videoHeight, 0, 0, 720, 1280); status('Recording ' + Math.round(v.currentTime-from) + ' / ' + Math.round(to-from) + ' s. Keep this tab open.'); if (v.currentTime >= to || v.ended) done(); else requestAnimationFrame(draw); }; draw(); });
  await new Promise(r => { rec.onstop = r; rec.stop(); }); v.pause(); ac.close();
  return new Blob(chunks, {type});
}
function wav(pcm, rate){
  const head = new DataView(new ArrayBuffer(44)), s = (o,t) => [...t].forEach((c,i) => head.setUint8(o+i, c.charCodeAt(0)));
  s(0,'RIFF'); head.setUint32(4, 36+pcm.length, true); s(8,'WAVEfmt '); head.setUint32(16,16,true); head.setUint16(20,1,true); head.setUint16(22,1,true); head.setUint32(24,rate,true); head.setUint32(28,rate*2,true); head.setUint16(32,2,true); head.setUint16(34,16,true); s(36,'data'); head.setUint32(40,pcm.length,true);
  return new Blob([head, pcm], {type:'audio/wav'});
}
PAGES.production = root => {
  root.append(h('h1',null,'Production Studio'));
  const src = form([{name:'video',label:'Video for captions, clips and quality check',type:'file',accept:'video/*,audio/*'},{name:'lang',label:'Caption language',value:'same as spoken'}]);
  const prog = statusLine(), out = h('div');
  const file = () => { const f = src.values().video[0]; if (!f) throw new Error('Choose a video first.'); return f; };
  root.append(card('Captions, clips and quality check', src, row(
    button('Create captions (.srt)', async () => { const r = await ai(`Transcribe this into accurate SRT subtitles. Language: ${src.values().lang}.`, {srt:'full SRT file text',uncertain_words:['']}, {files:[file()],status:prog.set}); const t = h('textarea',{rows:14}, r.data.srt || r.data.result); prog.set('');
      out.replaceChildren(h('h3',null,'Captions: review before use'), t, h('p',{class:'muted'},'Check: ' + [].concat(r.data.uncertain_words||[]).join(', ')), row(h('button',{type:'button',onclick:() => download('captions.srt', t.value)},'Download .srt'))); }),
    button('Find Shorts moments', async () => { const fl = file(); await aiDraft('production','Clips: ' + fl.name, 'Find the best self-contained moments to turn into Shorts.', {clips:[{start_seconds:0,end_seconds:0,hook:'',title:'',why:''}],repeated_or_mismatched_footage:[''],on_screen_text_errors:['']}, {files:[fl],status:prog.set}); route(); }),
    button('Run quality check', async () => { const res = await qualityCheck(file(), prog.set); prog.set('Done.'); out.replaceChildren(h('h3',null,'Quality report'), table(['Check','Result','Detail'], res.map(r => [r[0], tag(r[1]?'private':'est', r[1]?'Pass':'Look'), r[2]])), row(h('button',{type:'button',onclick:() => download('quality-report.csv', csv([['Check','Pass','Detail'],...res]), 'text/csv')},'Download report'))); })), prog, out));
  const cut = form([{name:'from',label:'Start (seconds)',type:'number',value:'0'},{name:'to',label:'End (seconds)',type:'number',value:'30'}]), p2 = statusLine(), o2 = h('div');
  root.append(card('Cut a vertical 9:16 draft Short', h('p',{class:'muted'},'Uses the video chosen above and crops the centre. Recording runs in real time.'), cut, row(button('Cut Short', async () => { const v = cut.values(), b = await cutShort(file(), +v.from, +v.to, p2.set); p2.set('Ready.'); o2.replaceChildren(h('video',{src:URL.createObjectURL(b),controls:true,style:'max-height:420px'}), row(h('button',{type:'button',onclick:() => download('short-draft.' + (b.type.includes('mp4')?'mp4':'webm'), b)},'Download'))); })), p2, o2));
  const s = form([{name:'script',label:'Script',type:'textarea',rows:6},{name:'voice',label:'Voice',options:['Kore','Puck','Charon','Fenrir','Aoede','Leda','Orus','Zephyr']}]), p3 = statusLine(), o3 = h('div');
  root.append(card('Shot list and voiceover', s, row(
    button('Shot list and B-roll plan', async () => { const t = s.values().script; if (!t) throw new Error('Paste a script.'); await aiDraft('production','Shot list', 'Make a production plan for this script. Suggest footage search terms and licensed sources; do not claim any asset is cleared.\n' + t, {shot_list:[{section:'',visual:'',search_terms:'',possible_source:'',licence_to_check:''}],editing_instructions:[''],music_and_sound:['']}, {status:p3.set}); route(); },'go'),
    button('Generate voiceover', async () => { const v = s.values(); if (!v.script) throw new Error('Paste a script.'); const m = (await models()).filter(x => /tts/.test(x)).sort().pop(); if (!m) throw new Error('Your key has no text-to-speech model.'); p3.set('Generating voice…');
      const g = await generate(m, {contents:[{parts:[{text:v.script}]}], generationConfig:{responseModalities:['AUDIO'], speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:v.voice}}}}});
      const d = g.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData; if (!d) throw new Error('No audio returned.'); const raw = Uint8Array.from(atob(d.data), c => c.charCodeAt(0));
      const blob = /wav|mp3|mpeg/.test(d.mimeType) ? new Blob([raw],{type:d.mimeType}) : wav(raw, +(/rate=(\d+)/.exec(d.mimeType)?.[1] || 24000)); p3.set('Ready. Disclose realistic synthetic voices where YouTube requires it.');
      o3.replaceChildren(h('audio',{src:URL.createObjectURL(blob),controls:true}), row(h('button',{type:'button',onclick:() => download('voiceover.wav', blob)},'Download'))); })), p3, o3));
  const tr = form([{name:'text',label:'Title, description, subtitles (SRT) or script to localize',type:'textarea',rows:5},{name:'lang',label:'Target language and region',ph:'French (Côte d’Ivoire), Hausa, Yoruba, Portuguese (Brazil)…'}]), p4 = statusLine();
  root.append(card('Localization', tr, row(button('Translate and adapt', async () => { const v = tr.values(); if (!v.text || !v.lang) throw new Error('Give the text and language.'); await aiDraft('production','Localization: ' + v.lang, `Localize into ${v.lang}. Keep SRT timing if present. Adapt idioms, examples and calls to action.\n${v.text}`, {localized_text:'',adaptations_made:[''],native_speaker_should_check:['']}, {status:p4.set}); route(); })), p4));
  showDrafts(root,'production');
};
