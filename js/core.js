'use strict';
const CFG = window.APP_CONFIG || {};
const KEY = 'ayta.v1';
const blank = () => ({settings:{geminiKey:'',ytKey:'',clientId:'',model:'auto',format:'long',approval:true,search:true,role:'Owner',me:'Me'},channels:[],active:null,drafts:[],tasks:[],calendar:[],assets:[],leads:[],money:[],experiments:[],competitors:[],members:[],uploads:[],replies:{},log:[]});
let S = blank();
try { const saved = JSON.parse(localStorage.getItem(KEY)); if (saved) S = Object.assign(blank(), saved, {settings:Object.assign(blank().settings, saved.settings)}); } catch (e) {}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Browser storage is full or blocked. Export a backup in Settings.', true); } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2,7);
const today = () => new Date().toISOString().slice(0,10);
const daysAgo = n => new Date(Date.now() - n*864e5).toISOString().slice(0,10);
const num = n => n == null || n === '' || isNaN(n) ? 'Unavailable' : Intl.NumberFormat('en', {notation: Math.abs(n) >= 1e4 ? 'compact' : 'standard', maximumFractionDigits:1}).format(n);
function log(action){ S.log.unshift({at:new Date().toISOString(), who:S.settings.me, action}); S.log.length = Math.min(S.log.length, 500); save(); }
const channel = () => S.channels.find(c => c.id === S.active) || null;

// DOM builder. Text is always inserted as text, never as HTML.
function h(tag, attrs, ...kids){
  const e = document.createElement(tag);
  for (const [k,v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked' || k === 'files') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  add(e, kids); return e;
}
function add(e, kids){ for (const k of [].concat(kids)) { if (Array.isArray(k)) add(e,k); else if (k != null && k !== false) e.append(k.nodeType ? k : String(k)); } return e; }
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : null;
const link = (u, text) => safeUrl(u) ? h('a',{href:u,target:'_blank',rel:'noopener noreferrer'}, text || u) : h('span',null, text || u || '');
const card = (title, ...kids) => h('section',{class:'card'}, title ? h('h2',null,title) : null, kids);
const note = (text, bad) => h('div',{class:'note' + (bad?' bad':'')}, text);
const tag = (kind, text) => h('span',{class:'tag ' + kind}, text);
const stat = (label, value, kind, src) => h('div',{class:'stat'}, h('b',null,value), h('span',null,label), kind ? h('div',null,tag(kind, src)) : null);
const row = (...k) => h('div',{class:'row'}, k);
const table = (head, rows) => h('div',{class:'scroll'}, h('table',null, h('tr',null, head.map(x => h('th',null,x))), rows.map(r => h('tr',null, r.map(c => h('td',null,c))))));
function toast(msg, bad){ const t = h('div',{class:bad?'bad':'',role:'status'}, msg); document.getElementById('toast').append(t); setTimeout(() => t.remove(), bad ? 9000 : 3500); }
function copy(text){ navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy blocked by the browser', true)); }
function download(name, data, type){ const a = h('a',{href:URL.createObjectURL(data instanceof Blob ? data : new Blob([data],{type:type||'text/plain'})), download:name}); document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const csv = rows => rows.map(r => r.map(v => '"' + String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g,'""') + '"').join(',')).join('\n');
function button(text, fn, cls){
  return h('button',{type:'button',class:cls||'', onclick: async ev => {
    const b = ev.currentTarget, old = [...b.childNodes]; b.disabled = true; b.prepend(h('span',{class:'spin'}));
    try { const host = b.closest('.card') || b.parentElement; host.querySelectorAll('.errnote').forEach(n => n.remove()); await fn(b); }
    catch (e) { console.error(e); const m = friendly(e.message || String(e)); toast(m, true); log('Error: ' + m);
      const n = note('Problem: ' + m, true); n.classList.add('errnote'); (b.closest('.card') || b.parentElement).append(n); n.scrollIntoView({block:'nearest'}); }
    b.disabled = false; b.replaceChildren(...old);
  }}, text);
}
function field(f){
  let input;
  if (f.options) input = h('select',{name:f.name}, f.options.map(o => { const [v,t] = Array.isArray(o) ? o : [o,o]; return h('option',{value:v, selected: v === f.value},t); }));
  else if (f.type === 'textarea') input = h('textarea',{name:f.name, placeholder:f.ph, rows:f.rows}, f.value || '');
  else input = h('input',{name:f.name, type:f.type||'text', placeholder:f.ph, value: f.type === 'file' ? undefined : (f.value ?? ''), accept:f.accept, multiple:f.multiple});
  return h('label',null, f.label, input);
}
function form(fields){
  const el = h('div',null, fields.map(field));
  el.values = () => Object.fromEntries([...el.querySelectorAll('[name]')].map(i => [i.name, i.type === 'file' ? [...i.files] : i.value]));
  return el;
}
// Generic renderer for structured AI results.
const pretty = k => k.replace(/_/g,' ').replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./, c => c.toUpperCase());
function toText(v, d = 0){
  if (v == null) return '';
  if (typeof v !== 'object') return String(v);
  if (Array.isArray(v)) return v.map(x => typeof x === 'object' ? toText(x,d+1) : '- ' + x).join(d ? '\n' : '\n\n');
  return Object.entries(v).map(([k,x]) => pretty(k) + ':' + (typeof x === 'object' ? '\n' + toText(x,d+1) : ' ' + x)).join('\n');
}
function render(v){
  if (v == null || typeof v !== 'object') return h('p',{style:'white-space:pre-wrap'}, v == null ? '' : String(v));
  if (Array.isArray(v)) return v.every(x => typeof x !== 'object') ? h('ul',null, v.map(x => h('li',null,String(x)))) : h('div',null, v.map(x => h('div',{class:'item'}, render(x))));
  return h('div',null, Object.entries(v).map(([k,x]) => h('div',null, h('div',{class:'field-head'}, h('h3',null,pretty(k)), h('button',{type:'button',class:'sm',onclick:() => copy(toText(x))},'Copy')), render(x))));
}
// A saved result: preview, edit, approve or reject.
function draftCard(d){
  const body = h('div',null, d.edited != null ? render(d.edited) : render(d.data));
  const status = h('span',{class:'tag ' + (d.status === 'approved' ? 'private' : d.status === 'rejected' ? 'est' : 'ai')}, d.status);
  const set = s => { d.status = s; status.textContent = s; status.className = 'tag ' + (s === 'approved' ? 'private' : 'est'); log(s + ': ' + d.title); save(); };
  const edit = () => { const t = h('textarea',{rows:20}, d.edited ?? toText(d.data)); body.replaceChildren(t, row(h('button',{type:'button',class:'go',onclick:() => { d.edited = t.value; d.status = 'draft'; status.textContent = 'draft'; save(); body.replaceChildren(render(t.value)); log('Edited: ' + d.title); }},'Save edit'))); };
  const el = h('section',{class:'card'},
    h('h2',null,d.title), tag('ai','AI-generated, verify before use'), status, h('span',{class:'muted'}, new Date(d.at).toLocaleString() + ' · ' + d.model),
    body,
    d.sources?.length ? h('div',null, h('h3',null,'Web sources used'), h('ul',null, d.sources.map(s => h('li',null, link(s.uri, s.title))))) : null,
    row(h('button',{type:'button',onclick:() => set('approved')},'Approve'), h('button',{type:'button',onclick:() => set('rejected')},'Reject'), h('button',{type:'button',onclick:edit},'Edit'),
      h('button',{type:'button',onclick:() => copy(d.edited ?? toText(d.data))},'Copy all'),
      h('button',{type:'button',onclick:() => download(d.title.replace(/[^\w ]+/g,'').slice(0,60) + '.txt', d.edited ?? toText(d.data))},'Download'),
      h('button',{type:'button',onclick:() => { S.drafts = S.drafts.filter(x => x.id !== d.id); save(); el.remove(); }},'Delete')));
  return el;
}
const draftsFor = kind => S.drafts.filter(d => d.kind === kind && (!d.channelId || d.channelId === S.active));
function lineChart(points, label){
  if (points.length < 2) return h('p',{class:'muted'}, 'Not enough data to draw ' + label + '.');
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns,'svg'), max = Math.max(...points, 1);
  s.setAttribute('viewBox','0 0 600 150'); s.setAttribute('class','chart'); s.setAttribute('preserveAspectRatio','none'); s.setAttribute('role','img'); s.setAttribute('aria-label',label);
  const p = document.createElementNS(ns,'polyline');
  p.setAttribute('points', points.map((v,i) => (i*600/(points.length-1)).toFixed(1) + ',' + (145 - v/max*135).toFixed(1)).join(' '));
  p.setAttribute('fill','none'); p.setAttribute('stroke','#f4b82a'); p.setAttribute('stroke-width','2'); s.append(p);
  return h('div',null, h('div',{class:'muted'}, label + ' (peak ' + num(max) + ')'), s);
}
// Small IndexedDB store for licence documents.
function idb(mode, fn){ return new Promise((res, rej) => { const o = indexedDB.open('ayta',1); o.onupgradeneeded = () => o.result.createObjectStore('files'); o.onerror = () => rej(o.error); o.onsuccess = () => { const t = o.result.transaction('files',mode), q = fn(t.objectStore('files')); t.oncomplete = () => res(q.result); t.onerror = () => rej(t.error); }; }); }

// Turn Google's raw API errors into plain instructions.
function friendly(m){
  if (/API key not valid|API_KEY_INVALID/i.test(m)) return 'Google says the API key is not valid. Copy it again from Google Cloud (Credentials) and paste it in Settings. ' + m;
  if (/has not been used in project|is disabled|accessNotConfigured/i.test(m)) return 'The YouTube Data API v3 is not switched on for your Google Cloud project. In Google Cloud go to APIs & Services, Library, search "YouTube Data API v3" and press Enable, then wait a minute and retry. ' + m;
  if (/referer|referrer/i.test(m)) return 'Your API key is restricted to other website addresses. In Google Cloud edit the key and add this site address (' + location.origin + '/*) under website restrictions. ' + m;
  if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return 'The browser could not reach Google. Check your internet, disable ad blockers for this site, and retry.';
  return m;
}
