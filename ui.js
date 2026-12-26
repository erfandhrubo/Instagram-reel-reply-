// Copyright (c) 2026 erfandhrubo (@irfandhrubo10). All rights reserved. See LICENSE
(() => {
  'use strict';
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const el=(tag,props,parent=document.body)=>parent.appendChild(Object.assign(document.createElement(tag),props));
  const tabs=['home','automations','analytics','replies','settings'];
  const icons={home:'⌂',automations:'✦',analytics:'▥',replies:'◌',settings:'⚙'};
  const labels={home:'Overview',automations:'Automations',analytics:'Analytics',replies:'Reply history',settings:'Settings'};
  const tab=new URLSearchParams(location.search).get('tab')||'home';
  const bar=el('div',{id:'bar'});
  const go=t=>{if(!tabs.includes(t))return;bar.classList.add('run');const main=$('main');if(main)main.classList.add('skeleton');location.href='/?tab='+encodeURIComponent(t)};
  // Add a consistent mobile navigation pill while leaving the server-rendered desktop sidebar intact.
  const nav=el('nav',{id:'mobile-nav','aria-label':'Main navigation'});
  nav.innerHTML=tabs.map(t=>`<a href="/?tab=${t}" data-tab="${t}" class="${tab===t?'on':''}" ${tab===t?'aria-current="page"':''}><span aria-hidden="true">${icons[t]}</span>${labels[t]}</a>`).join('')+'<a href="#" id="more" aria-label="More actions"><span aria-hidden="true">＋</span>More</a>';
  const menu=el('div',{id:'menu',hidden:true,role:'menu','aria-label':'Quick actions'});
  const menuItem=(label,fn)=>el('button',{type:'button',textContent:label,role:'menuitem',onclick:()=>{menu.hidden=true;fn()}},menu);
  menuItem('↻  Check Instagram now',()=>{const f=el('form',{method:'post',action:'/check'});f.requestSubmit()});
  menuItem('＋  Create an automation',()=>go('automations'));
  menuItem('☰  Open navigation',()=>openDrawer());
  const scrim=el('div',{id:'drawer-scrim'}),drawer=el('aside',{id:'mobile-drawer','aria-label':'Navigation drawer'});
  drawer.innerHTML='<div class="brand"><span class="brand-mark">✦</span>Reel Reply</div><p class="eyebrow">Workspace</p>';
  tabs.forEach(t=>el('a',{href:'/?tab='+t,textContent:labels[t],style:'display:block;padding:12px;color:var(--text);border-radius:10px'},drawer));
  el('button',{type:'button',className:'secondary',textContent:'Close menu',onclick:closeDrawer},drawer);
  function openDrawer(){menu.hidden=true;drawer.classList.add('open');scrim.classList.add('open');document.body.style.overflow='hidden'}
  function closeDrawer(){drawer.classList.remove('open');scrim.classList.remove('open');document.body.style.overflow=''}
  scrim.addEventListener('click',closeDrawer);
  $('#more').addEventListener('click',e=>{e.preventDefault();menu.hidden=!menu.hidden;$('#more').setAttribute('aria-expanded',String(!menu.hidden))});
  let holdTimer;$('#more').addEventListener('pointerdown',()=>{holdTimer=setTimeout(()=>{menu.hidden=false},480)});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>$('#more').addEventListener(n,()=>clearTimeout(holdTimer)));
  document.addEventListener('pointerdown',e=>{if(!menu.hidden&&!e.target.closest('#menu,#more'))menu.hidden=true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){menu.hidden=true;closeDrawer()}});
  // Horizontal swipes switch adjacent tabs. Inputs, buttons, links and the left OS back edge are excluded.
  let sx=null,sy=0;addEventListener('touchstart',e=>{const t=e.touches[0];sx=t.clientX<28||e.target.closest('input,textarea,select,button,a,nav,details')?null:t.clientX;sy=t.clientY},{passive:true});
  addEventListener('touchend',e=>{if(sx===null)return;const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;if(Math.abs(dx)>105&&Math.abs(dx)>Math.abs(dy)*1.6){const i=tabs.indexOf(tab),next=tabs[i-Math.sign(dx)];if(next)go(next)}sx=null},{passive:true});
  // Restore scroll independently per tab and collapse the page title after scrolling.
  const scrollKey='reelreply-scroll-'+tab;let saved=+(sessionStorage.getItem(scrollKey)||0),last=scrollY,settle;
  requestAnimationFrame(()=>{if(saved>0)scrollTo(0,saved)});
  addEventListener('scroll',()=>{const h=$('.page-head h1');if(h)h.classList.toggle('small-title',scrollY>36);const delta=Math.max(-1,Math.min(1,(scrollY-last)/28));last=scrollY;const cards=$$('.g section');cards.forEach(c=>c.style.translate=`0 ${delta*.18}px`);clearTimeout(settle);settle=setTimeout(()=>cards.forEach(c=>c.style.translate=''),120);sessionStorage.setItem(scrollKey,String(scrollY))},{passive:true});
  // In-page search on lists. Search filters complete cards without changing server data.
  if(['replies','automations'].includes(tab)){
    const wrap=el('div',{id:'search-wrap'}),input=el('input',{id:'search',type:'search',placeholder:tab==='replies'?'Search replies…':'Search automations…','aria-label':'Search this page'},wrap),toggle=el('button',{id:'search-toggle',type:'button',textContent:'⌕','aria-label':'Open search'},wrap);
    const cards=()=>$$('.searchable');const filter=()=>{const q=input.value.trim().toLowerCase();cards().forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(q));};
    toggle.onclick=()=>{wrap.classList.toggle('open');if(wrap.classList.contains('open'))input.focus();else{input.value='';filter()}};input.addEventListener('input',filter);input.addEventListener('keydown',e=>{if(e.key==='Escape'){input.value='';filter();wrap.classList.remove('open');toggle.focus()}});
  }
  // Save controls are disabled until a value changes; inline helper text explains why.
  $$('form[action="/save"],form[action="/auto"]').forEach(form=>{
    const button=$('button:not([name="delete"])',form);if(!button)return;
    const snapshot=()=>[...form.elements].filter(x=>x.name!=='id').map(x=>x.type==='checkbox'?String(x.checked):x.value).join('\u001f');
    const initial=snapshot();button.disabled=true;const hint=el('small',{className:'save-hint',textContent:'Save is disabled because nothing has changed yet.'},button.parentNode);
    const update=()=>{const dirty=snapshot()!==initial;button.disabled=!dirty;hint.textContent=dirty?'Your changes are ready to save.':'Save is disabled because nothing has changed yet.'};
    form.addEventListener('input',update);form.addEventListener('change',update);
  });
  // Clear progress feedback on submit and never claim success before the server responds.
  addEventListener('submit',e=>{const form=e.target;if(!(form instanceof HTMLFormElement))return;const button=e.submitter;if(button){button.classList.add('busy');button.dataset.original=button.textContent;button.textContent=button.name==='delete'?'Deleting…':'Saving…';button.setAttribute('aria-busy','true')}bar.classList.add('run')});
  // Hold-to-confirm destructive actions; cancellation does not submit the form.
  $$('button[name="delete"]').forEach(button=>{button.textContent='Hold to delete';button.setAttribute('aria-label','Press and hold to delete this automation');let timer,complete=false;const cancel=()=>{clearTimeout(timer);if(!complete)button.classList.remove('holding')};button.addEventListener('click',e=>{if(!complete)e.preventDefault()});button.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;complete=false;button.classList.add('holding');timer=setTimeout(()=>{complete=true;button.form.requestSubmit(button)},950)});['pointerup','pointerleave','pointercancel'].forEach(n=>button.addEventListener(n,cancel));button.addEventListener('contextmenu',e=>e.preventDefault())});
  // Small magnetic response on mouse/trackpad only; touch interactions stay predictable.
  if(matchMedia('(pointer:fine)').matches)$$('main button:not(:disabled)').forEach(button=>{button.addEventListener('pointermove',e=>{const r=button.getBoundingClientRect();button.style.translate=`${(e.clientX-r.x-r.width/2)/22}px ${(e.clientY-r.y-r.height/2)/22}px`});button.addEventListener('pointerleave',()=>button.style.translate='')});
  // Refresh read-only pages only while idle; preserve current scroll across the refresh.
  if(['home','analytics','replies'].includes(tab))setInterval(()=>{if(!document.hidden&&menu.hidden&&!drawer.classList.contains('open')&&!$('input:focus,textarea:focus,select:focus'))location.reload()},60000);
})();
