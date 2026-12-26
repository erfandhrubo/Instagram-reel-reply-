// Reel Reply v2 — Original project by Irfandhrubo10. Preserve attribution when adapting.
// Source: https://github.com/erfandhrubo/Instagram-reel-reply-
// Fill in config.json, then start.
const fs = require('fs');
const http = require('http');
const crypto = require('crypto');

const read = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
const write = (f, v) => fs.writeFileSync(f, JSON.stringify(v));
const stop = why => { console.error('config.json problem: ' + why); process.exit(1); };
let config;
try {
  config = JSON.parse(fs.readFileSync('config.json', 'utf8').replace(/^\uFEFF/, ''));
} catch (e) {
  stop(e.code === 'ENOENT' ? 'file not found next to index.js'
    : 'not valid JSON. Use straight quotes " and a comma between the two lines.'); // never print the file
}
config.token = String(config.token || '').trim();
config.password = String(config.password || '');
if (!config.token || config.token.startsWith('PASTE')) stop('token is missing');
if (config.password.length < 10) stop(`password has ${config.password.length} characters, needs 10 or more`);
const PORT = process.env.SERVER_PORT || config.port || 3000;
const API = 'https://graph.facebook.com/v26.0';
const OWNER = 'irfandhrubo10';

const settings = {
  on: true, mention: true, seconds: 60, perHour: 30, reels: 10, match: 'word', ignore: '',
  rules: 'discord = Join our Discord: https://discord.gg/ybmQtdPsYT\ntwitch, stream, live = I stream on Twitch: piratehunters10 🎮\nhi, hello, hey = Hey {user}! 👋 | Thanks for watching, {user}!',
  fallback: '',
  ...read('settings.json', {}),
};
const firstRun = !fs.existsSync('seen.json');
const seen = new Set(read('seen.json', []));
const history = read('history.json', []);
let sent = history.map(h => h.at).filter(t => Date.now() - t < 3600000);
const stats = read('stats.json', { media: [], points: [], followers: 0, posts: 0, days: {}, note: '' });
let lastStats = 0;
// turn the old rules text into automations once
if (!settings.autos) settings.autos = settings.rules.split('\n').filter(l => l.includes('=')).map((l, i) => {
  const [keys, ...r] = l.split('=');
  return { id: 'a' + i, name: keys.trim(), reel: '', keys: keys.trim(), reply: r.join('=').trim(), on: true };
});
let skipOld = firstRun;
const status = { account: '', checked: 'never', error: '', reels: [] };

async function api(path, params = {}, method = 'GET') {
  const url = new URL(API + path);
  url.search = new URLSearchParams({ ...params, access_token: config.token });
  const data = await (await fetch(url, { method, signal: AbortSignal.timeout(20000) })).json();
  if (data.error) throw new Error(`${path}: ${data.error.message} (code ${data.error.code})`);
  return data;
}

// Automations for a specific Reel win over "all Reels" ones. Empty keywords = every comment.
function match(text, user, reel = '') {
  const low = (text || '').toLowerCase();
  const words = low.split(/[^\p{L}\p{M}\p{N}]+/u);
  const hit = a => {
    const keys = a.keys.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
    return !keys.length || keys.some(k => settings.match === 'contains' || k.includes(' ') ? low.includes(k) : words.includes(k));
  };
  const list = settings.autos.filter(a => a.on && (!a.reel || a.reel === reel))
    .sort((a, b) => !!b.reel - !!a.reel || !!b.keys.trim() - !!a.keys.trim());
  const auto = list.find(hit);
  const options = (auto ? auto.reply : settings.fallback).split('|').map(x => x.trim()).filter(Boolean);
  if (!options.length) return null;
  const reply = options[crypto.randomInt(options.length)].replaceAll('{user}', () => user);
  return { reply: settings.mention ? `@${user} ${reply}` : reply, rule: auto ? auto.name : 'Default' };
}

// likes, comments, views and followers, every 5 minutes
async function collect(id) {
  if (Date.now() - lastStats < 300000) return;
  lastStats = Date.now();
  const me = await api(`/${id}`, { fields: 'followers_count,media_count' });
  const list = await api(`/${id}/media`, { fields: 'id,media_product_type,permalink,caption,like_count,comments_count', limit: 25 });
  stats.note = '';
  const media = [];
  for (const m of list.data.filter(x => x.media_product_type === 'REELS')) {
    let views = null;
    if (!stats.note) try {
      const r = await api(`/${m.id}/insights`, { metric: 'views' });
      views = r.data[0].values[0].value;
    } catch (e) { stats.note = 'Views unavailable: add instagram_manage_insights to your Meta configuration and make a new token.'; }
    media.push({ id: m.id, link: m.permalink, title: (m.caption || 'Reel').slice(0, 40), likes: m.like_count || 0, comments: m.comments_count || 0, views });
  }
  const sum = k => media.reduce((n, m) => n + (m[k] || 0), 0);
  Object.assign(stats, { media, followers: me.followers_count, posts: me.media_count });
  stats.points.push({ t: Date.now(), followers: me.followers_count, likes: sum('likes'), views: sum('views') });
  stats.points = stats.points.slice(-288);
  write('stats.json', stats);
}

async function check() {
  const list = await api('/me/assigned_instagram_accounts', { fields: 'id,username' });
  const ig = list.data.find(x => x.username === OWNER);
  if (!ig) throw new Error(`Token has no access to @${OWNER}`);
  status.account = ig.username;
  try { await collect(ig.id); } catch (e) { console.error(e.message); }
  const media = await api(`/${ig.id}/media`, { fields: 'id,media_product_type,permalink', limit: settings.reels });
  const reels = media.data.filter(m => m.media_product_type === 'REELS');
  const ignore = settings.ignore.toLowerCase().split(/[\s,@]+/);
  const found = [];
  let failure = '';
  for (const reel of reels) {
    const comments = await api(`/${reel.id}/comments`, { fields: 'id,text,username', limit: 50 });
    found.push({ link: reel.permalink, count: comments.data.length });
    for (const c of comments.data) {
      if (seen.has(c.id) || c.username === OWNER) continue;
      const user = c.username || '';
      const hit = skipOld || !settings.on || ignore.includes(user.toLowerCase()) ? null : match(c.text, user, reel.id);
      const reply = hit && hit.reply;
      if (reply) {
        sent = sent.filter(t => Date.now() - t < 3600000);
        if (sent.length >= settings.perHour) continue; // try again later
        try {
          await api(`/${c.id}/replies`, { message: reply }, 'POST');
        } catch (e) { failure = e.message; console.error(failure); continue; }
        sent.push(Date.now());
        history.unshift({ at: Date.now(), user, text: c.text, reply, reel: reel.permalink, rule: hit.rule });
        history.splice(1000);
        const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
        stats.days[day] = (stats.days[day] || 0) + 1;
        write('stats.json', stats);
        write('history.json', history);
        console.log(`Replied to ${user}`);
      }
      seen.add(c.id);
      write('seen.json', [...seen]);
    }
  }
  skipOld = false;
  write('seen.json', [...seen]);
  Object.assign(status, { reels: found, error: failure });
  console.log(`Checked ${reels.length} Reels, ${found.reduce((n, r) => n + r.count, 0)} comments visible`);
}

let busy = false, timer;
async function loop() {
  if (busy) return;
  busy = true; clearTimeout(timer);
  try { await check(); } catch (e) { status.error = e.message; console.error(e.message); }
  status.checked = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  busy = false;
  timer = setTimeout(loop, settings.seconds * 1000);
}

const esc = t => String(t ?? '').replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const hash = t => crypto.createHash('sha256').update(t).digest();
function allowed(req) {
  const pass = Buffer.from((req.headers.authorization || '').split(' ')[1] || '', 'base64')
    .toString().split(':').slice(1).join(':');
  return crypto.timingSafeEqual(hash(pass), hash(config.password));
}

const UI_CSS = fs.readFileSync('ui.css', 'utf8'), UI_JS = fs.readFileSync('ui.js', 'utf8');
const page = (body, tab = 'home') => {
  const titles = {
    home: ['Overview', 'Your Instagram reply workspace at a glance.'],
    automations: ['Automations', 'Create clear, reusable rules for the comments you want to answer.'],
    analytics: ['Analytics', 'Understand how your Reels and reply activity are performing.'],
    replies: ['Reply history', 'A searchable record of comments your automations have answered.'],
    settings: ['Settings', 'Control how often the bot checks, matches comments, and replies.'],
    about: ['About', 'Project information, original creator and source repository.'],
  };
  const [heading, description] = titles[tab] || titles.home;
  const connected = Boolean(status.account);
  const navItems = [
    ['home', '⌂', 'Overview'], ['automations', '✦', 'Automations'],
    ['analytics', '▥', 'Analytics'], ['replies', '◌', 'Reply history'], ['settings', '⚙', 'Settings'], ['about', 'ⓘ', 'About'],
  ];
  const links = navItems.map(([key, icon, label]) => `<a href="/?tab=${key}" class="${key === tab ? 'on' : ''}" ${key === tab ? 'aria-current="page"' : ''}><span class="nav-icon" aria-hidden="true">${icon}</span>${label}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0b0b10"><meta name="description" content="Reel Reply Instagram comment automation dashboard"><title>${esc(heading)} · Reel Reply</title>
<style>:root{color-scheme:dark}body{margin:0}${UI_CSS}</style></head><body><div id="app-shell">
<aside class="sidebar"><a class="brand" href="/" aria-label="Reel Reply home"><span class="brand-mark">✦</span><span>reel reply</span></a>
<div class="side-label">Workspace</div><nav class="side-nav" aria-label="Main navigation">${links}</nav>
<div class="sidebar-foot"><strong>Instagram automation</strong><small>Keep replies helpful, relevant and within platform limits.</small></div></aside>
<div class="workspace"><header class="topbar"><div class="topbar-left"><span class="eyebrow">Creator workspace</span></div><div class="top-account"><span class="status-dot ${connected ? '' : 'off'}"></span>${connected ? '@' + esc(status.account) : 'Instagram not connected'}</div></header>
<main class="content"><div class="page-head"><div><div class="eyebrow">Reel Reply / ${esc(heading)}</div><h1>${esc(heading)}</h1><p>${esc(description)}</p></div>${tab === 'home' ? '<div class="page-head-actions"><form method="post" action="/check"><button type="submit">↻ &nbsp;Check now</button></form></div>' : ''}</div>${body}</main></div></div>
<script>${UI_JS}</script></body></html>`;
};
const card = (label, v, icon = '•') => `<section><span><span class="metric-icon">${icon}</span> &nbsp;${esc(label)}</span><b>${esc(v)}</b></section>`;
function chart(title, values) {
  if (!values.length) return `<section class="chart-wrap"><h3>${esc(title)}</h3><div class="empty"><div class="empty-icon">▥</div><strong>Waiting for activity</strong><p>This chart will fill in as Reel Reply collects more data. Keep the bot running to build a useful trend.</p></div></section>`;
  const max = Math.max(...values, 1), w = 300 / values.length;
  return `<section class="chart-wrap"><h3>${esc(title)}</h3><svg viewBox="0 0 300 110" preserveAspectRatio="none" role="img" aria-label="${esc(title)} chart">${values.map((v, i) => `<rect x="${i * w}" y="${108 - v / max * 100}" width="${Math.max(1, w * .72)}" height="${Math.max(1, v / max * 100)}" fill="#e34b9f" opacity="${.45 + .5 * (i + 1) / values.length}"/>`).join('')}</svg><div class="chart-note">Peak ${esc(max)} · Latest ${esc(values[values.length - 1])}</div></section>`;
}
const autoForm = a => `<form method="post" action="/auto" class="automation-form"><input type="hidden" name="id" value="${esc(a.id)}">
<label>Automation name<small>Give this rule a name you will recognize later.</small><input name="name" value="${esc(a.name)}" placeholder="e.g. Discord community" maxlength="60" required></label>
<label>Apply to Reel<small>Choose one Reel, or leave this on All Reels.</small><select name="reel"><option value="">All Reels</option>${stats.media.map(m => `<option value="${esc(m.id)}" ${a.reel === m.id ? 'selected' : ''}>${esc(m.title)}</option>`).join('')}
${a.reel && !stats.media.some(m => m.id === a.reel) ? `<option value="${esc(a.reel)}" selected>Older Reel</option>` : ''}</select></label>
<label>Trigger keywords<small>Separate keywords with commas. A blank field matches every comment (use with care).</small><input name="keys" value="${esc(a.keys)}" placeholder="discord, community, server"></label>
<label>Reply message<small>Use {user} to insert their username. Separate alternate replies with |.</small><textarea name="reply" placeholder="Hey {user}! Thanks for commenting…" maxlength="2000" required>${esc(a.reply)}</textarea></label>
<label><input type="checkbox" name="on" ${a.on ? 'checked' : ''}> Automation is active</label>
<p><button type="submit">Save automation</button> ${a.id ? '<button type="submit" class="danger" name="delete" value="1" formnovalidate>Hold to delete</button>' : ''}</p></form>`;
const fix = e => /code 190/.test(e) ? 'Generate a new token and put it in config.json, then restart.'
  : /code (10|200)\b/.test(e) ? 'Add the missing permission in your Meta configuration, then make a new token.'
  : /code (4|17|32|613)\b/.test(e) ? 'Meta rate limit. Wait, and raise the check interval in Settings.'
  : /no access/.test(e) ? 'Select irfandhrubo10 when generating the token.' : 'Tap Check now. If it repeats, check the console.';
const views = {
  home: () => {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Dhaka' });
    const used = sent.filter(t => Date.now() - t < 3600000).length;
    const active = settings.autos.filter(a => a.on).length;
    const totalReplies = stats.days[today] || 0;
    return `${status.error ? `<section class="err"><b>Something needs attention</b><br>${esc(status.error)}<br><small><b>How to fix it:</b> ${esc(fix(status.error))}</small></section>` : ''}
<div class="g">${card('Replies today', totalReplies, '↗')}${card('Hourly capacity left', Math.max(0, settings.perHour - used), '◷')}${card('Followers', stats.followers, '◎')}${card('Active automations', active, '✦')}</div>
<section><div class="section-head"><div><h2>Bot status</h2><p>Connection and activity at a glance.</p></div><span class="badge ${status.account ? 'good' : 'warn'}">${status.account ? '● Connected' : '● Not connected'}</span></div>
<div class="reel-row"><span>Instagram account</span><b>${status.account ? '@' + esc(status.account) : 'Waiting for connection'}</b></div>
<div class="reel-row"><span>Automatic replies</span><span class="badge ${settings.on ? 'good' : 'off'}">${settings.on ? 'Enabled' : 'Paused'}</span></div>
<div class="reel-row"><span>Last check</span><span>${esc(status.checked)}</span></div>
<div class="reel-row"><span>Next check interval</span><span>Every ${esc(settings.seconds)} seconds</span></div>
${status.reels.length ? `<div class="reel-row"><span>Recent Reels checked</span><span>${status.reels.length}</span></div>` : ''}
</section>
<section><div class="section-head"><div><h2>Get started</h2><p>A simple checklist to get your comment replies running.</p></div></div>
<div class="reel-row"><span><b>1. Connect Instagram</b><br><small>Add a valid Meta access token in config.json.</small></span><span class="badge ${status.account ? 'good' : 'warn'}">${status.account ? 'Complete' : 'Required'}</span></div>
<div class="reel-row"><span><b>2. Create an automation</b><br><small>Choose trigger keywords and write a helpful reply.</small></span><a href="/?tab=automations">Set up →</a></div>
<div class="reel-row"><span><b>3. Preview your reply</b><br><small>Test a sample comment before enabling automation.</small></span><a href="/?tab=settings">Test →</a></div>
</section>
<section><div class="section-head"><div><h2>Recent activity</h2><p>Your latest automated comment replies.</p></div><a href="/?tab=replies">View history →</a></div>
${history.length ? history.slice(0, 4).map(h => `<div class="reel-row"><span><b>@${esc(h.user)}</b><br><small>${esc(h.text.slice(0, 72))}</small></span><span class="badge good">Replied</span></div>`).join('') : `<div class="empty"><div class="empty-icon">◌</div><strong>No replies yet</strong><p>When an automation replies to a comment, the activity will appear here. Start by creating your first rule.</p><div class="empty-actions"><a href="/?tab=automations"><button type="button">Create automation</button></a></div></div>`}
</section>`;
  },
  automations: () => `<section><div class="section-head"><div><h2>Create an automation</h2><p>One rule can match keywords and reply on selected Reels.</p></div><span class="badge">${settings.autos.length} total</span></div>${autoForm({ id: '', name: '', reel: '', keys: '', reply: '', on: true })}</section>
${settings.autos.length ? settings.autos.map(a => `<section class="rule-card searchable"><details><summary><span class="badge ${a.on ? 'good' : 'off'}">${a.on ? 'Active' : 'Paused'}</span><span class="rule-name">${esc(a.name || 'Untitled automation')}</span><span class="rule-meta">${history.filter(h => h.rule === a.name).length} replies</span></summary><div class="rule-body">${autoForm(a)}</div></details></section>`).join('') : `<section class="empty"><div class="empty-icon">✦</div><strong>Your first automation starts here</strong><p>Create a rule with a name, trigger keywords and a reply. You can target all Reels or select a specific one. Leave keywords blank only if you intentionally want to match every comment.</p></section>`}`,
  analytics: () => {
    const m = stats.media, sum = k => m.reduce((n, x) => n + (x[k] || 0), 0);
    const days = Object.keys(stats.days).sort().slice(-14);
    const rate = m.length && stats.followers ? ((sum('likes') + sum('comments')) / m.length / stats.followers * 100).toFixed(1) + '%' : '—';
    return `<div class="g">${card('Followers', stats.followers, '◎')}${card('Posts', stats.posts, '▤')}${card('Reel likes', sum('likes'), '♡')}${card('Reel comments', sum('comments'), '◌')}${card('Reel views', stats.note ? '—' : sum('views'), '▶')}${card('Avg. engagement / Reel', rate, '↗')}</div>
${stats.note ? `<section class="err">${esc(stats.note)}<br><small>Update the Instagram permissions on your Meta app, generate a fresh token, then restart Reel Reply.</small></section>` : ''}
${chart('Replies per day (last 14 active days)', days.map(d => stats.days[d]))}${chart('Followers over time', stats.points.map(p => p.followers))}${chart('Likes over time', stats.points.map(p => p.likes))}${chart('Views over time', stats.note ? [] : stats.points.map(p => p.views))}
<section><div class="section-head"><div><h2>Top Reels</h2><p>Recent Reels ranked by views, then likes.</p></div></div>
${m.length ? [...m].sort((a, b) => (b.views || b.likes) - (a.views || a.likes)).map(x => `<div class="reel-row"><span class="reel-title"><a href="${esc(x.link)}" target="_blank" rel="noopener">${esc(x.title)}</a></span><span class="reel-stats">♥ ${esc(x.likes)} · ◌ ${esc(x.comments)} · ▶ ${esc(x.views ?? '—')}</span></div>`).join('') : `<div class="empty"><div class="empty-icon">▥</div><strong>Analytics are warming up</strong><p>Reel statistics appear after the bot successfully connects and collects Instagram insights. Check your account connection and permissions.</p></div>`}</section>`;
  },
  replies: () => history.length ? history.slice(0, 100).map(h => `<section class="reply-item searchable"><div class="reply-copy"><div class="reply-user">@${esc(h.user)}</div><div class="comment">${esc(h.text)}</div><div class="reply">↳ ${esc(h.reply)}</div><div class="reply-meta">${new Date(h.at).toLocaleString('en-GB', { timeZone: 'Asia/Dhaka' })} · ${esc(h.rule)}${h.reel ? ` · <a href="${esc(h.reel)}" target="_blank" rel="noopener">Open Reel ↗</a>` : ''}</div></div><span class="badge good">Sent</span></section>`).join('') : `<section class="empty"><div class="empty-icon">◌</div><strong>Your reply history is empty</strong><p>Once the bot finds a matching comment and successfully sends a reply, you’ll see the original comment, the response, the automation used and its Reel here.</p><div class="empty-actions"><a href="/?tab=automations"><button type="button">Create your first automation</button></a><a href="/?tab=settings"><button type="button" class="secondary">Test a reply</button></a></div></section>`,
  about: () => `<section class="about-hero"><div class="brand-mark">✦</div><div><span class="eyebrow">Original project</span><h2>Reel Reply</h2><p>A creator-focused Instagram comment automation dashboard.</p></div></section>
<section><div class="section-head"><div><h2>Created by</h2><p>Original author and project maintainer.</p></div><span class="badge good">Original creator</span></div><div class="reel-row"><span>Creator</span><b>Irfandhrubo10</b></div><div class="reel-row"><span>GitHub</span><a href="https://github.com/erfandhrubo/Instagram-reel-reply-" target="_blank" rel="noopener noreferrer">View original repository ↗</a></div><div class="reel-row"><span>Project</span><b>Reel Reply</b></div></section>
<section><h3>Attribution notice</h3><p>This project is based on the original Reel Reply work by Irfandhrubo10. If you reuse, modify, or redistribute this source, please retain this creator credit and the link to the original repository in your own About page and documentation.</p><p class="about-note">Reel Reply is an independent community project and is not affiliated with or endorsed by Instagram or Meta.</p></section>`,
  settings: test => `<section><div class="section-head"><div><h2>Try a sample comment</h2><p>Preview the response your current rules would choose. This does not post anything to Instagram.</p></div><span class="badge">Safe preview</span></div><form method="post" action="/test"><label>Sample comment<input name="text" placeholder="e.g. hey, where can I join Discord?" required maxlength="1000"></label><button type="submit">Preview reply</button></form>
${test === undefined ? '' : `<p class="${test ? 'ok' : 'err'}">${test ? '✓ ' + esc(test.reply) : 'No reply would be sent. Add a matching automation or a default reply.'}</p>`}</section>
<section><div class="section-head"><div><h2>Reply behaviour</h2><p>Choose how the bot handles matching comments.</p></div></div><form method="post" action="/save">
<label><input type="checkbox" name="on" ${settings.on ? 'checked' : ''}> Enable automatic replies<small>Turn this off to pause sending replies without deleting your automations.</small></label>
<label><input type="checkbox" name="mention" ${settings.mention ? 'checked' : ''}> Mention the commenter<small>Adds @username at the start of the reply.</small></label>
<label>Default reply<small>Used when no automation matches. Leave empty to skip unmatched comments.</small><input name="fallback" value="${esc(settings.fallback)}" placeholder="Thanks for your comment, {user}!"></label>
<label>Keyword matching<select name="match"><option value="word" ${settings.match === 'word' ? 'selected' : ''}>Whole word</option><option value="contains" ${settings.match === 'contains' ? 'selected' : ''}>Contains phrase</option></select><small>Whole word avoids matching a keyword inside a longer word.</small></label>
<label>Ignored usernames<small>Separate usernames with spaces, commas or @. These accounts will never receive an automated reply.</small><input name="ignore" value="${esc(settings.ignore)}" placeholder="youraccount friend1"></label>
<div class="g">${field('Check interval (seconds)', 'seconds')}${field('Reply limit per hour', 'perHour')}${field('Recent Reels to scan (1–25)', 'reels')}</div>
<button type="submit">Save settings</button></form></section>
<section><h3>Safety and reliability</h3><p>Keep your Meta access token private. Use a reply limit that fits your account’s normal activity, and review your automation messages regularly so replies remain relevant and respectful.</p></section>`,
};
const field = (label, name) => `<label>${esc(label)}<input type="number" name="${esc(name)}" min="${name === 'seconds' ? 30 : 1}" max="${name === 'seconds' ? 3600 : name === 'perHour' ? 200 : 25}" value="${esc(settings[name])}" required></label>`;
const show = (tab, test) => page(views[tab](test), tab);

const clamp = (v, min, max, d) => Number.isFinite(+v) && v !== '' ? Math.min(max, Math.max(min, Math.round(+v))) : d;

http.createServer(async (req, res) => {
  const send = (html, code = 200) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); };
  const home = () => { res.writeHead(303, { Location: '/' }); res.end(); };
  if (!allowed(req)) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Reel Reply"' });
    return res.end('Password needed');
  }
  if (req.method !== 'POST') {
    const tab = new URL(req.url, 'http://x').searchParams.get('tab');
    return send(show(Object.hasOwn(views, tab) ? tab : 'home'));
  }
  let origin = '';
  try { origin = new URL(req.headers.origin).host; } catch {}
  if (origin !== req.headers.host) return send(page('Blocked'), 403);
  let body = '';
  for await (const chunk of req) { body += chunk; if (body.length > 30000) return req.destroy(); }
  const form = new URLSearchParams(body);
  if (req.url === '/check') { await loop(); return home(); }
  if (req.url === '/test') return send(show('settings', match(form.get('text'), 'friend')));
  if (req.url === '/auto') {
    const id = form.get('id'), i = settings.autos.findIndex(a => a.id === id);
    const a = { id: id || crypto.randomUUID(), name: (form.get('name') || '').trim(), reel: form.get('reel') || '',
      keys: form.get('keys') || '', reply: (form.get('reply') || '').trim(), on: form.has('on') };
    if (form.has('delete')) { if (i >= 0) settings.autos.splice(i, 1); }
    else if (i >= 0) settings.autos[i] = a; else settings.autos.push(a);
    write('settings.json', settings);
    res.writeHead(303, { Location: '/?tab=automations' }); return res.end();
  }
  if (req.url === '/save') {
    Object.assign(settings, {
      on: form.has('on'), mention: form.has('mention'),
      fallback: (form.get('fallback') || '').trim(), ignore: form.get('ignore') || '',
      match: form.get('match') === 'contains' ? 'contains' : 'word',
      seconds: clamp(form.get('seconds'), 30, 3600, 60),
      perHour: clamp(form.get('perHour'), 1, 200, 30),
      reels: clamp(form.get('reels'), 1, 25, 10),
    });
    write('settings.json', settings);
    res.writeHead(303, { Location: '/?tab=settings' }); return res.end();
  }
  home();
}).listen(PORT, '0.0.0.0', () => console.log(`Dashboard on port ${PORT}`));
loop();
