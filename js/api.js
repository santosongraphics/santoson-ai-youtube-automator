'use strict';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function jfetch(url, opts, retries = 2){
  const r = await fetch(url, opts);
  if ((r.status === 429 || r.status === 503) && retries) { await sleep((3 - retries) * 4000); return jfetch(url, opts, retries - 1); }
  const text = await r.text(); let j = {}; try { j = JSON.parse(text); } catch (e) {}
  if (!r.ok) {
    const m = j.error?.message || r.statusText;
    if (r.status === 429 || /quota/i.test(m)) throw new Error('API limit reached. Wait and retry, or check your quota in Google Cloud / AI Studio. (' + m + ')');
    if (r.status === 401) throw new Error('Your Google sign-in expired. Reconnect on My Channels.');
    if (r.status === 403) throw new Error('Permission missing: ' + m);
    throw new Error(m);
  }
  return j;
}

/* ---------- Google sign-in (token flow, no password, no client secret) ---------- */
const SCOPES = {
  read:['https://www.googleapis.com/auth/youtube.readonly','See channel and video data'],
  upload:['https://www.googleapis.com/auth/youtube.upload','Upload videos'],
  manage:['https://www.googleapis.com/auth/youtube.force-ssl','Edit details, thumbnails, playlists and comments'],
  analytics:['https://www.googleapis.com/auth/yt-analytics.readonly','Read private Analytics'],
  revenue:['https://www.googleapis.com/auth/yt-analytics-monetary.readonly','Read revenue reports']
};
let tokens = {}; try { tokens = JSON.parse(sessionStorage.getItem('ayta.tok')) || {}; } catch (e) {}
const saveTokens = () => sessionStorage.setItem('ayta.tok', JSON.stringify(tokens));
const tokenFor = (id = S.active) => tokens[id] && tokens[id].exp > Date.now() ? tokens[id] : null;
const can = (perm, id) => !!tokenFor(id)?.scopes.includes(SCOPES[perm][0]);
function loadGIS(){
  if (window.google?.accounts) return Promise.resolve();
  return new Promise((res, rej) => document.head.append(h('script',{src:'https://accounts.google.com/gsi/client', onload:res, onerror:() => rej(new Error('Could not load Google sign-in. Check your connection or ad blocker.'))})));
}
async function signIn(perms){
  const clientId = S.settings.clientId || CFG.googleClientId;
  if (!clientId) throw new Error('Add a Google OAuth client ID in Settings first.');
  await loadGIS();
  const resp = await new Promise((res, rej) => google.accounts.oauth2.initTokenClient({
    client_id:clientId, scope:perms.map(p => SCOPES[p][0]).join(' '), include_granted_scopes:true, prompt:'select_account consent',
    callback:r => r.error ? rej(new Error(r.error_description || r.error)) : res(r), error_callback:e => rej(new Error(e.message || 'Sign-in window closed'))
  }).requestAccessToken());
  const t = {token:resp.access_token, exp:Date.now() + (resp.expires_in - 60) * 1000, scopes:resp.scope.split(' ')};
  const me = await jfetch('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true', {headers:{Authorization:'Bearer ' + t.token}});
  if (!me.items?.length) throw new Error('That Google account has no YouTube channel.');
  const id = me.items[0].id; tokens[id] = t; saveTokens(); return id;
}
async function disconnect(id){
  if (tokens[id]) { try { await loadGIS(); google.accounts.oauth2.revoke(tokens[id].token); } catch (e) {} delete tokens[id]; saveTokens(); }
}

/* ---------- YouTube Data + Analytics ---------- */
async function yt(path, params = {}, opts = {}){
  const t = tokenFor(), key = S.settings.ytKey || CFG.youtubeApiKey;
  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  Object.entries(params).forEach(([k,v]) => v != null && u.searchParams.set(k,v));
  const headers = {...opts.headers};
  if (opts.auth || (!key && t)) { if (!t) throw new Error('Sign in with Google on My Channels to do this.'); headers.Authorization = 'Bearer ' + t.token; }
  else if (key) u.searchParams.set('key', key);
  else throw new Error('Add a YouTube API key in Settings, or sign in with Google.');
  return jfetch(u, {...opts, headers});
}
const isoSecs = d => { const m = /P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || '') || []; return (+m[1]||0)*86400 + (+m[2]||0)*3600 + (+m[3]||0)*60 + (+m[4]||0); };
function parseChannelInput(raw){
  const s = decodeURIComponent(raw.trim());
  let m;
  if ((m = s.match(/(UC[\w-]{22})/))) return {id:m[1]};
  if ((m = s.match(/@([^\/?#\s]+)/))) return {forHandle:'@' + m[1]};
  if ((m = s.match(/\/user\/([^\/?#]+)/))) return {forUsername:m[1]};
  if ((m = s.match(/\/c\/([^\/?#]+)/))) return {query:m[1]};
  if (/^[\w.-]+$/.test(s)) return {forHandle:'@' + s};
  throw new Error('Paste a channel link like https://www.youtube.com/@yourname');
}
async function fetchChannel(input, maxVideos = 100){
  let q = typeof input === 'string' ? parseChannelInput(input) : input;
  if (q.query) { const s = await yt('search', {part:'snippet', type:'channel', q:q.query, maxResults:1}); if (!s.items?.length) throw new Error('Channel not found'); q = {id:s.items[0].snippet.channelId}; }
  const r = await yt('channels', {part:'snippet,statistics,contentDetails,brandingSettings,topicDetails', ...q});
  const c = r.items?.[0]; if (!c) throw new Error('Channel not found. Use the @handle link from the channel page.');
  const ids = []; let page;
  while (ids.length < maxVideos) {
    let p; try { p = await yt('playlistItems', {part:'contentDetails', playlistId:c.contentDetails.relatedPlaylists.uploads, maxResults:50, pageToken:page}); } catch (e) { if (/not.*found|cannot be found/i.test(e.message)) break; throw e; }
    ids.push(...p.items.map(i => i.contentDetails.videoId)); page = p.nextPageToken; if (!page) break;
  }
  const videos = [];
  for (let i = 0; i < ids.length; i += 50) {
    const v = await yt('videos', {part:'snippet,statistics,contentDetails', id:ids.slice(i,i+50).join(',')});
    videos.push(...v.items.map(x => ({id:x.id, title:x.snippet.title, at:x.snippet.publishedAt, desc:x.snippet.description.slice(0,600), tags:(x.snippet.tags||[]).slice(0,20), secs:isoSecs(x.contentDetails.duration), views:+x.statistics.viewCount||0, likes:x.statistics.likeCount == null ? null : +x.statistics.likeCount, comments:x.statistics.commentCount == null ? null : +x.statistics.commentCount, thumb:x.snippet.thumbnails.medium?.url})));
  }
  const st = c.statistics;
  return {id:c.id, title:c.snippet.title, handle:c.snippet.customUrl, desc:c.snippet.description, country:c.snippet.country, created:c.snippet.publishedAt, avatar:c.snippet.thumbnails.default?.url,
    keywords:c.brandingSettings?.channel?.keywords || '', banner:!!c.brandingSettings?.image?.bannerExternalUrl, topics:(c.topicDetails?.topicCategories||[]).map(u => u.split('/').pop()),
    subs:st.hiddenSubscriberCount ? null : +st.subscriberCount, views:+st.viewCount, count:+st.videoCount, uploads:c.contentDetails.relatedPlaylists.uploads, videos, fetchedAt:Date.now()};
}
async function analytics(params){
  if (!can('analytics')) throw new Error('Analytics permission not granted for this channel.');
  const u = new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  Object.entries({ids:'channel==' + S.active, startDate:daysAgo(28), endDate:today(), ...params}).forEach(([k,v]) => u.searchParams.set(k,v));
  const r = await jfetch(u, {headers:{Authorization:'Bearer ' + tokenFor().token}});
  const names = r.columnHeaders.map(c => c.name);
  return (r.rows || []).map(row => Object.fromEntries(row.map((v,i) => [names[i], v])));
}
// Resumable upload with progress. Returns the new video resource.
async function uploadVideo(file, resource, notify, onProgress){
  if (!can('upload')) throw new Error('Upload permission not granted. Reconnect on My Channels with "Upload videos" ticked.');
  const auth = 'Bearer ' + tokenFor().token;
  const start = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=' + notify, {method:'POST', headers:{Authorization:auth, 'Content-Type':'application/json', 'X-Upload-Content-Type':file.type || 'video/*', 'X-Upload-Content-Length':file.size}, body:JSON.stringify(resource)});
  if (!start.ok) throw new Error((await start.json().catch(() => ({}))).error?.message || 'Upload could not start');
  const url = start.headers.get('Location');
  const send = from => new Promise((res, rej) => { const x = new XMLHttpRequest(); x.open('PUT', url); x.setRequestHeader('Authorization', auth); if (from) x.setRequestHeader('Content-Range', `bytes ${from}-${file.size-1}/${file.size}`);
    x.upload.onprogress = e => onProgress((from + e.loaded) / file.size); x.onload = () => x.status < 300 ? res(JSON.parse(x.responseText)) : rej(new Error('Upload failed (' + x.status + ') ' + x.responseText.slice(0,200))); x.onerror = () => rej(new Error('network')); x.send(file.slice(from)); });
  let from = 0;
  for (let tries = 0; ; tries++) {
    try { return await send(from); } catch (e) {
      if (e.message !== 'network' || tries >= 3) throw e;
      await sleep(3000);
      const s = await fetch(url, {method:'PUT', headers:{Authorization:auth, 'Content-Range':'bytes */' + file.size}});
      if (s.ok) return s.json();
      const range = s.headers.get('Range'); from = range ? +range.split('-')[1] + 1 : 0;
    }
  }
}

/* ---------- Gemini ---------- */
const G = 'https://generativelanguage.googleapis.com';
const gkey = () => { if (!S.settings.geminiKey) throw new Error('Add your Gemini API key in Settings first (free at aistudio.google.com).'); return S.settings.geminiKey; };
let modelCache;
async function models(){
  if (!modelCache) modelCache = (await jfetch(G + '/v1beta/models?pageSize=1000', {headers:{'x-goog-api-key':gkey()}})).models.filter(m => m.supportedGenerationMethods?.includes('generateContent')).map(m => m.name.replace('models/',''));
  return modelCache;
}
const isTextModel = m => /^gemini/.test(m) && !/image|banana|tts|live|audio|embed|transcribe|robot|computer|omni/.test(m);
async function textModel(){
  if (S.settings.model !== 'auto') return S.settings.model;
  const all = (await models()).filter(isTextModel);
  return ['gemini-flash-latest','gemini-3.8-flash','gemini-3.5-flash','gemini-3.5-flash-lite','gemini-flash-lite-latest'].find(m => all.includes(m)) || all.find(m => /flash/.test(m)) || all[0];
}
async function generate(model, body){
  return jfetch(`${G}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {method:'POST', headers:{'x-goog-api-key':gkey(), 'Content-Type':'application/json'}, body:JSON.stringify(body)});
}
const b64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result.split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
async function filePart(file, status = () => {}){
  const type = file.type || 'application/octet-stream';
  if (file.size < 14e6 && !type.startsWith('video') && !type.startsWith('audio')) return {inline_data:{mime_type:type, data:await b64(file)}};
  if (file.size > 2e9) throw new Error('File is over 2 GB. Export a smaller copy.');
  status('Uploading ' + file.name + ' for analysis…');
  const start = await fetch(G + '/upload/v1beta/files', {method:'POST', headers:{'x-goog-api-key':gkey(), 'X-Goog-Upload-Protocol':'resumable', 'X-Goog-Upload-Command':'start', 'X-Goog-Upload-Header-Content-Length':file.size, 'X-Goog-Upload-Header-Content-Type':type, 'Content-Type':'application/json'}, body:JSON.stringify({file:{display_name:file.name}})});
  const url = start.headers.get('X-Goog-Upload-URL'); if (!url) throw new Error('Gemini refused the file upload. Check your key.');
  let f = (await jfetch(url, {method:'POST', headers:{'X-Goog-Upload-Offset':'0', 'X-Goog-Upload-Command':'upload, finalize'}, body:file})).file;
  for (let i = 0; f.state === 'PROCESSING' && i < 120; i++) { status('Gemini is processing ' + file.name + '…'); await sleep(5000); f = await jfetch(G + '/v1beta/' + f.name, {headers:{'x-goog-api-key':gkey()}}); }
  if (f.state && f.state !== 'ACTIVE') throw new Error('Gemini could not process this file.');
  return {file_data:{mime_type:f.mimeType, file_uri:f.uri}};
}
function system(){
  const c = channel(), b = c?.brand || {};
  return `You are the strategy engine of a YouTube growth platform. Today is ${today()}.
Be blunt, specific and practical. Ground every claim in the evidence supplied; if evidence is missing say so. Never invent metrics, sources or private data. Never guarantee views, subscribers, monetization or revenue, and reject spam, sub-for-sub, bought views, misleading metadata and mass-produced or copied content.
How YouTube recommendations work: each viewer is matched to videos they are likely to choose and be satisfied by. Signals include click-through from impressions, watch time, retention, likes, shares, comments, "not interested" and surveys. Shorts depend on viewers choosing to watch rather than swiping away, and on completion and replays. Tags matter very little. There is no universal best posting time.
Packaging limits: title max 100 characters (aim under 70, key words first); description max 5000 (first two lines matter); tags max 500 characters total; 3 to 5 hashtags; thumbnail text 2 to 5 words that add to the title instead of repeating it.
Monetization facts: ad revenue needs 1,000 subscribers plus 4,000 long-form watch hours in 12 months or 10M Shorts views in 90 days; applications from 1 February 2027 need 8,000 hours or 20M Shorts views. Views from ad campaigns do not count.
${c ? 'Channel: ' + c.title + (c.niche ? ' | niche: ' + c.niche : '') : ''}
${Object.values(b).some(Boolean) ? 'Brand profile (never overrides accuracy, disclosure or policy): ' + JSON.stringify(b) : ''}`;
}
// Ask for structured JSON. opts: {files:[File], search:bool, status:fn}
async function ai(prompt, shape, opts = {}){
  const model = await textModel(), parts = [];
  for (const f of opts.files || []) parts.push(await filePart(f, opts.status));
  parts.push({text:prompt + '\n\nReply with ONLY a JSON object in this shape (values describe what to put there):\n' + JSON.stringify(shape)});
  opts.status?.('Thinking…');
  const useSearch = opts.search && S.settings.search;
  const body = {system_instruction:{parts:[{text:system()}]}, contents:[{role:'user', parts}]};
  if (useSearch) body.tools = [{google_search:{}}]; else body.generationConfig = {responseMimeType:'application/json'};
  let r;
  try { r = await generate(model, body); }
  catch (e) { if (!useSearch) throw e; toast('Web search unavailable on this key; continuing without it.'); delete body.tools; body.generationConfig = {responseMimeType:'application/json'}; r = await generate(model, body); }
  const cand = r.candidates?.[0];
  const text = (cand?.content?.parts || []).filter(p => !p.thought).map(p => p.text || '').join('');
  if (!text) throw new Error('The AI returned nothing (' + (cand?.finishReason || r.promptFeedback?.blockReason || 'unknown') + '). Try again.');
  let data; try { data = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { data = {result:text}; }
  const sources = (cand.groundingMetadata?.groundingChunks || []).filter(c => c.web).map(c => c.web);
  return {data, sources, model};
}
// Run an AI task and keep it as a reviewable draft.
async function aiDraft(kind, title, prompt, shape, opts){
  const r = await ai(prompt, shape, opts);
  const d = {id:uid(), kind, title, channelId:S.active, at:Date.now(), status:'draft', ...r};
  S.drafts.unshift(d); if (S.drafts.length > 150) S.drafts.length = 150; log('AI created: ' + title); save(); return d;
}
