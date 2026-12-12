'use strict';
(async () => {
 const editorOnly=document.body.hasAttribute('data-editor-only');
 const byId=id=>document.getElementById(id);
 const storageKey=editorOnly?'teleprompter-offline-scenarios-v1':'teleprompter-network-scenarios-v1';
 const themeKey='teleprompter-theme-v1';
 const A=PrompterArchive;
 document.addEventListener('keydown',()=>document.body.dataset.input='keyboard',true);
 document.addEventListener('pointerdown',()=>document.body.dataset.input='pointer',true);
 const initial=()=>({items:[{id:crypto.randomUUID(),title:'Новый сценарий',text:'',lastActivityAt:Date.now()}],current:null});
 const invoke=window.__TAURI__?.core?.invoke, desktop=typeof invoke==='function';
 if(desktop){
  document.body.classList.add('desktop',/Mac/.test(navigator.platform)?'platform-mac':'platform-windows');
  if(editorOnly||document.body.classList.contains('platform-mac'))document.querySelector('.window-actions')?.remove();
  const appWindow=window.__TAURI__.window.getCurrentWindow();
  const actions={minimize:()=>appWindow.minimize(),maximize:()=>appWindow.toggleMaximize(),close:()=>appWindow.close()};
  document.querySelectorAll('[data-window-action]').forEach(button=>button.onclick=()=>actions[button.dataset.windowAction]().catch(()=>{}));
 }

 const V=PrompterVersions;
 const validLibrary=data=>Array.isArray(data?.items)&&data.items.length>0&&data.items.length<=10000&&data.items.every(x=>typeof x.id==='string'&&x.id.length>0&&x.id.length<=128&&typeof x.title==='string'&&x.title.length<=250&&typeof x.text==='string'&&new TextEncoder().encode(x.text).length<=2000000)&&new Set(data.items.map(x=>x.id)).size===data.items.length&&A.validMetadata(data)&&data.items.every(x=>PrompterBookmarks.valid(x.bookmarks)&&PrompterAnnotations.valid(x.annotations)&&PrompterTextFormats.valid(x.formats)&&V.valid(x.versions))&&V.totalBytes(data.items)<=V.byteLimit;
 let library,storageError=null,firstLaunch=false;
 if(desktop){try{const saved=await invoke('load_scenarios');if(saved&&!validLibrary(saved))throw Error('Некорректный файл сценариев');firstLaunch=saved==null;library=saved||initial()}catch(e){storageError=String(e);library=initial()}}
 else {try{const saved=JSON.parse(localStorage.getItem(storageKey));firstLaunch=saved==null;library=validLibrary(saved)?saved:initial()}catch{library=initial()}}
 if(!library.items.some(x=>x.id===library.current))library.current=library.items[0].id;
 for(const x of library.items)Object.assign(x,PrompterTextFormats.canonicalize(x.text,x.formats),PrompterAnnotations.canonicalize(x.text,x.annotations),PrompterBookmarks.canonicalize(x.text,x.bookmarks));
 const migrated=A.migrate(library,Date.now());
 const item=()=>library.items.find(x=>x.id===library.current);
 const versionHistory=V.create(()=>library.items,{budget:desktop?V.byteLimit:1_750_000});
 for(const s of library.items)versionHistory.sync(s);
 const versionWarnings=new Map();
 let sidebarView='scripts';
 const libraryMessage=t=>byId('library-message').textContent=t;
 let live=null;window.prompterSelected=()=>({...item()});
 const editHistory=new Map();
 const editorSnapshot=s=>({text:s.text,bookmarks:JSON.parse(JSON.stringify(s.bookmarks||[])),annotations:JSON.parse(JSON.stringify(s.annotations||[])),formats:JSON.parse(JSON.stringify(s.formats||[]))});
 for(const s of library.items)editHistory.set(s.id,{rows:[editorSnapshot(s)],index:0,at:0,typing:false});
 function rememberEdit(typing=false){const s=item(),next=editorSnapshot(s);let h=editHistory.get(s.id);if(!h){s.lastActivityAt=Date.now();h={rows:[next],index:0,at:0,typing:false};editHistory.set(s.id,h);return}if(JSON.stringify(h.rows[h.index])===JSON.stringify(next))return;s.lastActivityAt=Date.now();h.rows.splice(h.index+1);const now=Date.now();if(typing&&h.typing&&now-h.at<600&&h.index>0)h.rows[h.index]=next;else {h.rows.push(next);h.index++}while(h.rows.length>30||h.rows.length>2&&h.rows.reduce((n,x)=>n+x.text.length,0)>8000000){h.rows.shift();h.index--}h.at=now;h.typing=typing;}
 let pendingSave=null,saving=false;
 async function flushSave(){if(saving||!pendingSave||storageError)return;saving=true;while(pendingSave){const snapshot=pendingSave;pendingSave=null;try{await invoke('save_scenarios',{library:snapshot});byId('storage-status').textContent='Сохранено в приложении'}catch(e){byId('storage-status').textContent='Ошибка сохранения: '+String(e);libraryMessage('Не удалось сохранить библиотеку. Скачайте резервную копию в настройках.');pendingSave=null;break}}saving=false}
 function persist(options={}){if(!options.skipHistory)rememberEdit(options.typing===true);if(!storageError){const warning=versionHistory.observe(item(),{typing:options.typing===true,reason:options.typing?'Перед редактированием':'Перед изменением'});if(warning)versionWarnings.set(item().id,warning)}updateHistoryButtons();if(desktop){if(storageError){byId('storage-status').textContent='Не удалось открыть хранилище: '+storageError;return}pendingSave=JSON.parse(JSON.stringify(library));byId('storage-status').textContent='Сохранение…';flushSave()}else try{localStorage.setItem(storageKey,JSON.stringify(library));byId('storage-status').textContent='Сохранено в этом браузере'}catch{byId('storage-status').textContent='Не удалось сохранить — скачайте сценарий';libraryMessage('Не удалось сохранить библиотеку. Скачайте резервную копию в настройках.')}}
 if(desktop){byId('storage-status').textContent=storageError?'Хранилище недоступно':'Сохранено в приложении';document.querySelector('#editor-dialog > .hint').textContent='Изменения сохраняются в приложении. Чтобы обновить текст диктора, нажмите значок глаза.';document.querySelector('.scenario-details a').href=window.prompterLocalDisplayUrl||'http://127.0.0.1:8770/display.html'}
 if(storageError){alert('Не удалось прочитать сценарии приложения. Сохранение отключено, чтобы не повредить данные. '+storageError)}
 const scenarioDrag=ScenarioDrag.create({list:byId('script-list'),order:()=>library.items.map(x=>x.id),
  restore:ids=>{const rank=new Map(ids.map((id,i)=>[id,i]));library.items.sort((a,b)=>(rank.get(a.id)??ids.length)-(rank.get(b.id)??ids.length))},
  compatible:(id,target)=>{const a=library.items.find(x=>x.id===id),b=library.items.find(x=>x.id===target);return !!a&&!!b&&!a.archivedAt&&!b.archivedAt&&!!a.pinned===!!b.pinned},
  reorder:(id,target)=>reorder(id,target,false),persist,render:renderList});
 const ordered=()=>library.items.slice().sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
 function reorder(id,targetId,save=true){const from=library.items.findIndex(x=>x.id===id),to=library.items.findIndex(x=>x.id===targetId);if(from<0||to<0||from===to||!!library.items[from].pinned!==!!library.items[to].pinned)return;const [moved]=library.items.splice(from,1);library.items.splice(to,0,moved);if(save)persist()}
 function select(id){library.current=id;item().lastActivityAt=Date.now();render();persist()}
 let editorReturn=null;
 function openEditor({id,trigger,rowAction,field='editor'}={}){
  if(id)select(id);
  editorReturn={trigger,rowAction,id:item().id};
  const dialog=byId('editor-dialog');
  if(dialog.open){
   if(dialog.hasAttribute('data-version-history'))byId('versions-open').click();
   ribbonSelect(ribbonTabs[0]);
  }else dialog.showModal();
  const input=byId(field);
  input.focus({preventScroll:true});
  if(field==='script-title')input.select();
 }
 const icons={drag:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h2v2H8zm6 0h2v2h-2zM8 11h2v2H8zm6 0h2v2h-2zM8 17h2v2H8zm6 0h2v2h-2z"/></svg>',edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5 10.9-10.9 3.5 3.5L7.5 20H4zm12-12 1.4-1.4a2 2 0 0 1 2.8 0l.7.7a2 2 0 0 1 0 2.8L19.5 8z"/></svg>',show:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c5.2 0 9 4.6 10 7-1 2.4-4.8 7-10 7S3 14.4 2 12c1-2.4 4.8-7 10-7zm0 2c-3.9 0-6.9 3-7.9 5 1 2 4 5 7.9 5s6.9-3 7.9-5c-1-2-4-5-7.9-5zm0 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/></svg>'};
 let contextMenu=null,contextReturn=null;
 function closeContext(focus=false){contextMenu?.remove();contextMenu=null;if(focus)contextReturn?.focus()}
 function showContext(e,x,actions){closeContext();contextReturn=e.currentTarget.querySelector('.script-more');const menu=document.createElement('div');contextMenu=menu;menu.className='scenario-context';menu.setAttribute('role','menu');menu.setAttribute('aria-label','Действия со сценарием');for(const [key,label] of [['show','Показать на суфлёре'],['edit','Редактировать'],['pin',x.pinned?'Открепить':'Закрепить'],['download','Скачать в TXT'],['archive',x.archivedAt?'Вернуть в сценарии':'В архив'],['remove','Удалить']]){if(editorOnly&&key==='show')continue;const b=document.createElement('button');b.setAttribute('role','menuitem');b.disabled=actions[key].disabled;b.title=actions[key].title;b.className=key==='remove'?'destructive':key==='download'?'download-script':key==='archive'?'archive-script':'';b.innerHTML=actions[key].innerHTML;const span=document.createElement('span');span.textContent=label;b.append(span);b.onclick=()=>{closeContext();actions[key].click()};menu.append(b)}document.body.append(menu);const r=menu.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(e.clientX,innerWidth-r.width-8))+'px';menu.style.top=Math.max(8,Math.min(e.clientY,innerHeight-r.height-8))+'px';menu.querySelector('button:not(:disabled)')?.focus();menu.onkeydown=ev=>{if(ev.key==='Escape'){ev.preventDefault();closeContext(true)}if(['ArrowUp','ArrowDown'].includes(ev.key)){ev.preventDefault();const buttons=[...menu.querySelectorAll('button:not(:disabled)')],i=buttons.indexOf(document.activeElement);buttons[(i+(ev.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus()}}}
 document.addEventListener('pointerdown',e=>{if(contextMenu&&!contextMenu.contains(e.target))closeContext();for(const cluster of document.querySelectorAll('.script-overflow.expanded'))if(!cluster.contains(e.target)){cluster.querySelector('.script-more').dispatchEvent(new CustomEvent('prompter-close-actions'))}});window.addEventListener('resize',()=>closeContext());
 function renderList(){
  if(scenarioDrag.active)return;
  const archived=sidebarView==='archive',list=byId(archived?'archive-list':'script-list'),q=byId(archived?'archive-search':'script-search').value.trim().toLocaleLowerCase();byId('archive-count').textContent=library.items.filter(x=>x.archivedAt).length;list.replaceChildren();const filtered=ordered().filter(x=>!!x.archivedAt===archived&&(x.title+' '+x.text).toLocaleLowerCase().includes(q));
  const hasPinned=!archived&&filtered.some(x=>x.pinned);
  let lastPinned=null;
  for(const x of filtered){
   if(hasPinned&&lastPinned!==!!x.pinned){
    lastPinned=!!x.pinned;
    const heading=document.createElement('div');
    heading.className='script-group-heading';
    heading.textContent=x.pinned?'Закреплённые':'Остальные сценарии';
    list.append(heading);
   }
   const row=document.createElement('div');
   row.className='script-row';
   row.classList.toggle('selected',x.id===library.current);
   row.classList.toggle('is-pinned',!!x.pinned);
   row.dataset.id=x.id;
   const grip=document.createElement('button');grip.className='drag-handle';grip.innerHTML=icons.drag;grip.title='Перетащить или использовать стрелки для изменения порядка';grip.setAttribute('aria-label','Переместить: '+(x.title||'Без названия'));
   grip.onkeydown=e=>{if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;e.preventDefault();const group=ordered().filter(y=>!y.archivedAt&&!!y.pinned===!!x.pinned),i=group.findIndex(y=>y.id===x.id),target=group[i+(e.key==='ArrowUp'?-1:1)];if(target){reorder(x.id,target.id);renderList();[...list.querySelectorAll('.script-row')].find(r=>r.dataset.id===x.id)?.querySelector('.drag-handle')?.focus()}};
   grip.onpointerdown=e=>scenarioDrag.begin(e,row,x.id);if(archived){grip.disabled=true;grip.hidden=true}
   const choose=document.createElement('button');choose.className='script-select';choose.setAttribute(editorOnly?'aria-current':'aria-pressed',String(x.id===library.current));choose.setAttribute('aria-label',(editorOnly?'Открыть сценарий: ':'Выбрать сценарий: ')+(x.title||'Без названия'));const title=document.createElement('span');title.className='script-title';title.textContent=x.title||'Без названия';choose.title=title.textContent;choose.append(title);
   if(live&&live.id===x.id){const badge=document.createElement('span');badge.className='live-badge';badge.textContent=live.text===x.text&&JSON.stringify(live.annotations||[])===JSON.stringify(x.annotations||[])&&JSON.stringify(live.formats||[])===JSON.stringify(x.formats||[])?'НА СУФЛЁРЕ':'НА СУФЛЁРЕ · ИЗМЕНЁН';choose.append(badge)}
   choose.onclick=()=>editorOnly?openEditor({id:x.id,rowAction:'.script-select'}):select(x.id);choose.onkeydown=e=>{if(e.altKey&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();if(library.current!==x.id)select(x.id);move(e.key==='ArrowUp'?-1:1);const selected=list.querySelector('.selected .script-select');selected?.focus()}};
   const edit=document.createElement('button');edit.className='script-icon';edit.innerHTML=icons.edit;edit.title='Редактировать';edit.setAttribute('aria-label','Редактировать: '+(x.title||'Без названия'));edit.onclick=()=>openEditor({id:x.id,rowAction:'.script-more'});
   const show=document.createElement('button');show.hidden=editorOnly;show.className='script-icon show-script';show.innerHTML=icons.show;show.title='Показать на суфлёре';show.setAttribute('aria-label','Показать на суфлёре: '+(x.title||'Без названия'));show.disabled=byId('load').disabled;show.onclick=()=>{select(x.id);byId('load').click()};
   const pin=document.createElement('button');pin.className='script-icon pin-script';pin.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3l5 5-2 1-2 5 1 2-1.5 1.5-4-4-5.8 5.8-.7-.7 5.8-5.8-4-4L9.3 7l2 1 5-2z"/></svg>'; pin.title=x.pinned?'Открепить':'Закрепить';pin.setAttribute('aria-label',(x.pinned?'Открепить: ':'Закрепить: ')+(x.title||'Без названия'));pin.setAttribute('aria-pressed',String(!!x.pinned));pin.disabled=archived||!!storageError;pin.onclick=()=>{x.pinned=!x.pinned;x.lastActivityAt=Date.now();persist();renderList()};
   const remove=document.createElement('button');remove.className='script-icon destructive';remove.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5"/></svg>';remove.title='Удалить';remove.setAttribute('aria-label','Удалить: '+(x.title||'Без названия'));remove.onclick=()=>{select(x.id);byId('script-delete').click()};
   const cluster=document.createElement('div');cluster.className='script-overflow';const more=document.createElement('button');more.className='script-icon script-more';more.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>';more.title='Действия со сценарием';more.setAttribute('aria-label','Действия: '+(x.title||'Без названия'));more.setAttribute('aria-expanded','false');
   const download=document.createElement('button');download.className='script-icon download-script';download.title='Скачать в TXT';download.setAttribute('aria-label','Скачать в TXT: '+(x.title||'Без названия'));download.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11m-4-4 4 4 4-4M4 17v3h16v-3"/></svg>';download.onclick=()=>downloadScript(x).catch(error=>libraryMessage(String(error)));
   const archive=document.createElement('button');archive.className='script-icon archive-script';archive.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h18v5H3zM5 9v11h14V9M9 13h6"/>'+(archived?'<path d="m9 16 3-3 3 3m-3-3v6"/>':'')+'</svg>';archive.title=x.pinned?'Сначала открепите сценарий':archived?'Вернуть в сценарии':'В архив';archive.setAttribute('aria-label',(archived?'Вернуть в сценарии: ':'В архив: ')+(x.title||'Без названия'));archive.disabled=!!storageError||!!x.pinned;archive.onclick=()=>toggleArchive(x);
   const strip=document.createElement('div');strip.className='script-action-strip';strip.append(edit,pin,download,archive,remove);strip.inert=true;
   let clickOpened=false;
   const expand=()=>{strip.inert=false;cluster.classList.add('expanded');more.setAttribute('aria-expanded','true')},hide=()=>{strip.inert=true;clickOpened=false;cluster.classList.remove('expanded');more.setAttribute('aria-expanded','false')},collapse=()=>{if(!cluster.contains(document.activeElement))hide()};
   more.onclick=()=>{if(clickOpened)hide();else{clickOpened=true;expand()}};cluster.onfocusout=()=>setTimeout(collapse,0);more.addEventListener('prompter-close-actions',hide);cluster.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();more.focus();hide()}};cluster.append(strip,more);
   row.oncontextmenu=e=>{e.preventDefault();showContext(e,x,{show,edit,pin,download,archive,remove})};
   row.append(grip,choose,show,cluster);list.append(row)
  }
  if(!filtered.length){const p=document.createElement('p');p.className='library-empty';p.textContent=q?'Ничего не найдено':archived?'В архиве пока нет текстов':'Нет активных сценариев. Создайте новый или верните текст из архива.';list.append(p)}
 }
 window.prompterRichEditor=PrompterRichEditor.create(byId('editor'),{annotations:()=>item().annotations||[],formats:()=>item().formats||[],removed:ids=>{item().annotations=(item().annotations||[]).filter(m=>!ids.includes(m.id))}});
 const annotationUI=PrompterAnnotationUI.create({scenario:item,save:persist,readonly:()=>!!storageError});
 const formatUI=PrompterTextFormatUI.create({scenario:item,save:persist,readonly:()=>!!storageError,paint:()=>{annotationUI.clearSelection();annotationUI.render();renderList();renderSelected()}});
 const bookmarkUI=PrompterBookmarkUI.create({scenario:item,save:persist,readonly:()=>!!storageError});
 function setupDirection(){
  const M=PrompterAnnotations,editor=byId('editor'),ribbon=byId('editor-ribbon');
  const trigger=document.createElement('button');trigger.id='direction-open';trigger.type='button';trigger.title='Режиссёрская разметка';trigger.setAttribute('aria-label',trigger.title);trigger.setAttribute('aria-pressed','false');trigger.setAttribute('aria-controls','direction-tools');
  trigger.innerHTML='<svg class="menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4zM4 9h16M8 5l3 4m3-4 3 4m-8 5v3m4-3v3m4-3v3"/></svg>';
  trigger.innerHTML+='<span>Ещё</span>';
  byId('ribbon-marks-tools').append(trigger);
  const row=document.createElement('div');row.id='direction-tools';row.hidden=true;row.setAttribute('role','group');row.setAttribute('aria-label','Режиссёрская разметка');
  const status=document.createElement('span');status.className='direction-status';status.setAttribute('role','status');
  const message=text=>status.textContent=text;
  const position=m=>m.start+(m.after?m.quote.length:0);
  const colors={'pause-short':'#60a5fa','pause-long':'#22d3ee',emphasis:'#fbbf24','intonation-up':'#4ade80','intonation-down':'#c084fc'};
  function saveMarks(s,next,start,end){if(!M.valid(next))throw Error('Не удалось сохранить разметку.');s.annotations=next;annotationUI.clearSelection();annotationUI.render();renderList();renderSelected();persist();editor.focus({preventScroll:true});editor.setSelectionRange(start,end)}
  function add(kind){
   if(storageError)throw Error('Хранилище недоступно.');const s=item(),start=editor.selectionStart,end=editor.selectionEnd;
   let a=start,b=end;
   if(kind==='emphasis'){
    while(a<b&&/\s/u.test(s.text[a]))a++;while(b>a&&/\s/u.test(s.text[b-1]))b--;
    if(a>=b)throw Error('Выделите слова для логического акцента.');
   }else if(kind.startsWith('pause')){a=end;while(a<s.text.length&&/[\p{L}\p{M}\p{N}]/u.test(s.text[a-1]||'')&&/[\p{L}\p{M}\p{N}]/u.test(s.text[a]))a++;}
   let next=(s.annotations||[]).slice();const mark=M.create(s.text,a,M.directionLabels[kind],crypto.randomUUID(),kind,colors[kind],kind==='emphasis'?b:undefined);
   const duplicate=next.find(m=>!m.orphaned&&position(m)===position(mark)&&(m.kind===kind&&m.end===mark.end||m.kind.startsWith('pause')&&kind.startsWith('pause')));
   if(duplicate&&duplicate.kind===kind){next=next.filter(m=>m.id!==duplicate.id);message('Метка удалена.');}
   else {if(duplicate)next=next.filter(m=>m.id!==duplicate.id);if(next.length>=M.max)throw Error('Достигнут лимит меток (100).');next.push(mark);message(M.directionLabels[kind]+' · добавлено');}
   saveMarks(s,next,start,end);
  }
  function auto(){
   if(storageError)throw Error('Хранилище недоступно.');const s=item(),start=editor.selectionStart,end=editor.selectionEnd,next=(s.annotations||[]).slice();
   const suggestions=M.suggestDirection(s.text).filter(m=>start===end||m.start>=start&&m.start<end);let added=0,limited=false;
   for(const candidate of suggestions){
    if(next.some(m=>!m.orphaned&&position(m)===candidate.start&&(m.kind===candidate.kind||m.kind.startsWith('pause')&&candidate.kind.startsWith('pause'))))continue;
    if(next.length>=M.max){limited=true;break;}
    try{next.push(M.create(s.text,candidate.start,M.directionLabels[candidate.kind],crypto.randomUUID(),candidate.kind,colors[candidate.kind],candidate.end));added++;}catch{}
   }
   if(added)saveMarks(s,next,start,end);
   message((added?'Добавлено подсказок: '+added+' · проверьте перед записью':'Новых подсказок нет')+(limited?' · достигнут лимит 100 меток':''));
  }
  function button(label,title,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>{try{action()}catch(e){message(e.message)}};row.append(b);return b;}
  for(const [kind,label] of [['pause-short','/'],['pause-long','//'],['emphasis','◆ Акцент'],['intonation-up','↑'],['intonation-down','↓']])button(label,M.directionLabels[kind],()=>add(kind));
  button('Авто','Автоматическая разметка всего текста или выделения',auto);
  button('Очистить','Удалить только режиссёрские пометки',()=>{const s=item();if(storageError)throw Error('Хранилище недоступно.');if(!(s.annotations||[]).some(M.isDirection)){message('Режиссёрских пометок нет.');return}if(confirm('Удалить все режиссёрские пометки? Роли, закладки и оформление останутся.')){saveMarks(s,s.annotations.filter(m=>!M.isDirection(m)),editor.selectionStart,editor.selectionEnd);message('Пометки удалены.');}});
  row.append(status);ribbon.after(row);
  trigger.addEventListener('mousedown',e=>e.preventDefault());trigger.onclick=()=>{row.hidden=!row.hidden;trigger.setAttribute('aria-pressed',String(!row.hidden));if(!row.hidden)message('Паузы — у курсора, акцент — по выделению. Авто — подсказки по правилам.');};
  byId('editor-dialog').addEventListener('close',()=>{row.hidden=true;trigger.setAttribute('aria-pressed','false');});
  return add;
 }
 const addDirection=setupDirection();
 // Reviewed edits are one history step; refresh anchors against the new text.
 function applyReviewedEdit({id,original,edits,selection,backup=false},reading=false){
  const old=item();if(storageError)throw Error('Хранилище недоступно.');if(old.id!==id||old.text!==original)throw Error('Сценарий изменился. Обновите предпросмотр.');
  const P=PrompterPronunciation,text=P.apply(original,edits),map=P.mapper(edits),B=PrompterBookmarks,A=PrompterAnnotations,F=PrompterTextFormats;
  if(new TextEncoder().encode(text).length>2000000)throw Error('После правки текст слишком большой.');
  const bookmarks=(old.bookmarks||[]).map(m=>m.orphaned?{...m,start:Math.min(2000000,map(m.start))}:B.create(text,map(m.start),reading?Math.max(map(m.start),map(m.start+m.quote.length,'end')):map(m.start),m.label,m.id));
  const annotations=(old.annotations||[]).map(m=>{
   if(m.orphaned)return {...m,start:Math.min(1999999,map(m.start)),...(m.end===undefined?{}:{end:Math.min(2000000,Math.max(map(m.start)+1,map(m.end,'end')))})};
   const at=m.start+(m.after?m.quote.length:0);
   if(reading&&(m.kind==='role'||m.kind==='divider'||A.isDirection(m))&&edits.some(edit=>edit.start<at&&at<edit.end))throw Error('Правка пересекает границу роли, разделителя или режиссёрской метки. Измените часть фразы по одну сторону от метки.');
   const start=map(at),end=m.end===undefined?undefined:map(m.end,'end');
   if(reading&&end!==undefined&&(end<=start||edits.some(edit=>edit.start<m.end&&m.end<edit.end)))throw Error('Правка пересекает конец роли. Измените фразу внутри её границ.');
   return A.create(text,start,m.label,m.id,m.kind,m.color,end);
  });
  let last=0;const formats=F.normalize(text,(old.formats||[]).map(r=>{const start=Math.max(last,map(r.start)),end=map(r.end,'end');last=Math.max(last,end);return {...r,start,end}}).filter(r=>r.end>r.start));
  if(!B.valid(bookmarks)||!A.valid(annotations)||!F.valid(formats))throw Error('Не удалось сохранить привязки оформления.');
  if(reading&&backup){
   if(library.items.length>=10000)throw Error('В библиотеке нет места для копии исходника.');
   const copy={...editorSnapshot(old),id:crypto.randomUUID(),title:(old.title||'Без названия').slice(0,95)+' — исходник до ИИ',lastActivityAt:Date.now()};
   library.items.splice(library.items.indexOf(old)+1,0,copy);
   editHistory.set(copy.id,{rows:[editorSnapshot(copy)],index:0,at:0,typing:false});
  }
  Object.assign(old,{text,bookmarks,annotations,formats});render();persist();return {start:map(selection.start),end:map(selection.end,'end')};
 }
 window.prompterApplyPronunciation=applyReviewedEdit;
 window.prompterApplyReadingEdit=edit=>applyReviewedEdit(edit,true);
 const editorContext=PrompterEditorContext.create({scenario:item,annotations:annotationUI,addDirection,readonly:()=>!!storageError});
 const editorDialog=byId('editor-dialog');
 const ribbonTabs=[...editorDialog.querySelectorAll('[data-ribbon-tab]')];
 const ribbonGroups=[...editorDialog.querySelectorAll('[data-ribbon]')];
 const styles=editorDialog.querySelector('.ribbon-styles');
 const exportMenu=byId('editor-export');
 const fileMenu=byId('editor-file-menu');
 const editorViewSize=byId('editor-view-size');
 const editorSizeKey='teleprompter-editor-view-size-v1';
 try{
  const saved=localStorage.getItem(editorSizeKey);
  if([...editorViewSize.options].some(option=>option.value===saved))editorViewSize.value=saved;
 }catch{}
 function applyEditorViewSize(){byId('editor').style.setProperty('--editor-view-size',editorViewSize.value+'px');}
 applyEditorViewSize();
 editorViewSize.onchange=()=>{
  applyEditorViewSize();
  editorContext.render();
  try{localStorage.setItem(editorSizeKey,editorViewSize.value)}catch{}
 };
 let wideRibbon=false;
 new ResizeObserver(([entry])=>{
  if(!editorDialog.open)return;
  const wide=entry.contentRect.width>=920;
  if(wide===wideRibbon)return;
  wideRibbon=wide;
  styles.open=wide;
 }).observe(editorDialog);
 function ribbonSelect(tab,focus=false){
  editorContext.close();
  styles.open=wideRibbon;
  for(const candidate of ribbonTabs){
   candidate.setAttribute('aria-selected',String(candidate===tab));
   candidate.tabIndex=candidate===tab?0:-1;
  }
  for(const group of ribbonGroups)group.hidden=!group.dataset.ribbon.split(' ').includes(tab.dataset.ribbonTab);
  byId('editor-ribbon-panel').setAttribute('aria-labelledby',tab.id);
  if(tab.dataset.ribbonTab!=='marks'){
   byId('direction-tools').hidden=true;
   byId('direction-open').setAttribute('aria-pressed','false');
  }
  if(focus)tab.focus();
 }
 for(const [index,tab] of ribbonTabs.entries()){
  tab.onclick=()=>ribbonSelect(tab);
  tab.onkeydown=event=>{
   const positions={ArrowLeft:(index+ribbonTabs.length-1)%ribbonTabs.length,ArrowRight:(index+1)%ribbonTabs.length,Home:0,End:ribbonTabs.length-1};
   if(!Object.hasOwn(positions,event.key))return;
   event.preventDefault();
   ribbonSelect(ribbonTabs[positions[event.key]],true);
  };
 }
 const lineStyles={
  plain:{bold:null,italic:null,color:null},
  host:{bold:true,italic:null,color:'#60a5fa'},
  technical:{bold:null,italic:true,color:null},
 };
 for(const button of editorDialog.querySelectorAll('[data-line-style]')){
  button.addEventListener('mousedown',event=>event.preventDefault());
  button.onclick=()=>{
   styles.open=wideRibbon;
   formatUI.applyLine(lineStyles[button.dataset.lineStyle]);
  };
 }
 editorDialog.addEventListener('close',()=>{
  ribbonSelect(ribbonTabs[0]);
  exportMenu.open=fileMenu.open=false;
 });
 editorDialog.addEventListener('cancel',event=>{
  const details=[exportMenu,fileMenu,...(wideRibbon?[]:[styles])].find(menu=>menu.open);
  if(!details)return;
  event.preventDefault();
  details.open=false;
  details.querySelector('summary').focus();
 });
 editorDialog.addEventListener('pointerdown',event=>{
  for(const menu of [exportMenu,fileMenu,...(wideRibbon?[]:[styles])])if(menu.open&&!menu.contains(event.target))menu.open=false;
 });

 function render(){byId('script-title').value=item().title;byId('editor').value=item().text;renderList();renderSelected();bookmarkUI.render();annotationUI.render();formatUI.render();editorContext.render();updateHistoryButtons()}
 function renderSelected(){byId('selected-name').textContent=item().title||'Без названия';if(editorOnly)return;byId('selected-state').textContent=live&&live.id===item().id?(live.text===item().text&&JSON.stringify(live.annotations||[])===JSON.stringify(item().annotations||[])&&JSON.stringify(live.formats||[])===JSON.stringify(item().formats||[])?'Показан на суфлёре':'Есть изменения, ещё не показаны'): 'Не меняет экран диктора';}
 function showLive(){byId('live-name').textContent=live?live.title:'Текст без названия';renderList();renderSelected()}
 window.addEventListener('prompter-loaded',e=>{live=e.detail;showLive()});
 window.addEventListener('prompter-state',e=>{const s=e.detail;if(s.presentation){if(live){live=null;renderList();renderSelected()}byId('live-name').textContent=s.presentation.title;return}if(live&&(s.epoch!==live.epoch||s.text!==live.text||JSON.stringify(s.annotations||[])!==JSON.stringify(live.annotations||[])||JSON.stringify(s.formats||[])!==JSON.stringify(live.formats||[]))){live=null;showLive()}else if(!live){byId('live-name').textContent='Текущий текст без названия'}});
 // Sidebar panels share the available list area; switching never changes playback.
 const sidebarTabs=[...document.querySelectorAll('[data-sidebar-view]')];
 function setSidebarView(name,focus=false){
  if(!['scripts','bookmarks','archive'].includes(name))return;sidebarView=name;
  closeContext();
  for(const tab of sidebarTabs){const active=tab.dataset.sidebarView===name;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;byId(tab.getAttribute('aria-controls')).hidden=!active;if(active&&focus)tab.focus()}renderList();
 }
 for(const tab of sidebarTabs){
  tab.onclick=()=>setSidebarView(tab.dataset.sidebarView,true);
  tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const i=sidebarTabs.indexOf(tab),next=e.key==='Home'?0:e.key==='End'?sidebarTabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+sidebarTabs.length)%sidebarTabs.length;setSidebarView(sidebarTabs[next].dataset.sidebarView,true)};
 }
 byId('script-search').addEventListener('input',renderList);byId('archive-search').addEventListener('input',renderList);
 byId('script-title').addEventListener('input',e=>{item().title=e.target.value;item().lastActivityAt=Date.now();renderList();renderSelected();bookmarkUI.render();persist({typing:true})});
 byId('editor').addEventListener('input',e=>{formatUI.updateText(e.target.value);annotationUI.updateText(e.target.value);bookmarkUI.updateText(e.target.value);annotationUI.render();formatUI.render();renderList();renderSelected();persist({typing:e.inputType!=='insertReplacementText'})});
 function updateHistoryButtons(){const h=editHistory.get(item().id);byId('editor-undo').disabled=!h||h.index<=0;byId('editor-redo').disabled=!h||h.index>=h.rows.length-1;}
 function restoreEdit(delta){const h=editHistory.get(item().id),next=h?.index+delta;if(!h||next<0||next>=h.rows.length)return;h.index=next;h.typing=false;Object.assign(item(),JSON.parse(JSON.stringify(h.rows[next])));const offset=byId('editor').selectionStart;render();byId('editor').focus();byId('editor').setSelectionRange(offset,offset);persist({skipHistory:true})}
 byId('editor-undo').onclick=()=>restoreEdit(-1);byId('editor-redo').onclick=()=>restoreEdit(1);
 function setupVersions(){
  const dialog=byId('editor-dialog'),trigger=document.createElement('button');trigger.id='versions-open';trigger.type='button';trigger.className='bookmark-icon';trigger.title='История версий сценария';trigger.setAttribute('aria-label',trigger.title);trigger.setAttribute('aria-pressed','false');trigger.setAttribute('aria-controls','versions-panel');
  trigger.innerHTML='<svg class="menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2.6 7M3 4v7h7m2-5v6l4 2"/></svg><span hidden>К редактированию</span>';
  byId('editor-close').before(trigger);
  const panel=document.createElement('section');panel.id='versions-panel';panel.hidden=true;panel.setAttribute('aria-label','История версий');
  panel.innerHTML='<div class="versions-head"><div><h3>История версий</h3><span class="hint" id="versions-count"></span><select id="versions-picker" aria-label="Сохранённая версия"></select></div><div class="versions-save"><input id="versions-name" maxlength="120" placeholder="Название версии (необязательно)" aria-label="Название версии"><button type="button" id="versions-save" class="primary">Сохранить версию</button></div></div><div class="versions-body"><div class="versions-sidebar"><span class="versions-section-label">СОХРАНЁННЫЕ РЕДАКЦИИ</span><div id="versions-list"></div></div><div class="versions-compare"><div class="versions-compare-head"><span id="versions-summary" role="status"></span><div class="versions-nav"><button id="versions-prev" type="button" title="Предыдущее отличие" aria-label="Предыдущее отличие">↑</button><span id="versions-index"></span><button id="versions-next" type="button" title="Следующее отличие" aria-label="Следующее отличие">↓</button></div></div><div class="versions-switch" role="group" aria-label="Показываемая версия"><button type="button" data-version-side="before" aria-pressed="true">Сохранённая</button><button type="button" data-version-side="after" aria-pressed="false">Текущий</button></div><div class="versions-columns" data-side="before"><div class="versions-column"><h4>Сохранённая версия <span class="version-legend removed">− удалено</span></h4><div id="versions-before" class="versions-text" tabindex="0" aria-label="Текст сохранённой версии"></div></div><div class="versions-column"><h4>Текущий сценарий <span class="version-legend added">+ добавлено</span></h4><div id="versions-after" class="versions-text" tabindex="0" aria-label="Текущий текст сценария"></div></div></div><div id="versions-metadata" class="hint"></div></div></div><div class="versions-foot"><span id="versions-message" role="status"></span><button id="versions-delete" type="button">Удалить версию</button><button id="versions-restore" class="primary" type="button">Восстановить версию</button></div>';
  byId('editor-workspace').before(panel);
  let selected=null,changeCount=0,changeIndex=-1,shownId=null,editPosition=null;
  const empty=()=>item().versions||[];
  const message=text=>byId('versions-message').textContent=text;
  const date=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',year:'numeric'});
  const kindName={manual:'Сохранена вручную',auto:'Автосохранение',restore:'Перед восстановлением'};
  function drawNavigation(){byId('versions-prev').disabled=!changeCount||changeIndex<=0;byId('versions-next').disabled=!changeCount||changeIndex>=changeCount-1;byId('versions-index').textContent=changeIndex<0?'—':(changeIndex+1)+' / '+changeCount;}
  function go(index){if(index<0||index>=changeCount)return;changeIndex=index;for(const id of ['versions-before','versions-after']){const box=byId(id),mark=box.querySelector('[data-change="'+index+'"]');if(mark)box.scrollTop+=mark.getBoundingClientRect().top-box.getBoundingClientRect().top-40;}drawNavigation();}
  function compare(){
   const s=item(),v=empty().find(x=>x.id===selected),before=byId('versions-before'),after=byId('versions-after');before.replaceChildren();after.replaceChildren();changeCount=0;changeIndex=-1;
   byId('versions-restore').disabled=!!storageError||!v||V.same(v,s);byId('versions-delete').disabled=!!storageError||!v;
   if(!v){before.textContent='Сохраните первую версию, чтобы сравнить текст.';after.textContent=s.text||'Сценарий пока пуст.';byId('versions-summary').textContent='Изменения будут сохраняться автоматически';byId('versions-metadata').textContent='';drawNavigation();return;}
   const ops=V.diff(v.text,s.text);let group=-1,changed=false,removed=0,added=0;
   for(const op of ops){
    if(op.type==='equal'){before.append(document.createTextNode(op.text));after.append(document.createTextNode(op.text));changed=false;continue;}
    if(!changed){group++;changed=true;}
    const span=document.createElement('mark');span.className=op.type==='delete'?'version-removed':'version-added';span.dataset.change=String(group);span.textContent=op.text;
    if(op.type==='delete'){before.append(span);removed+=op.text.length;}else{after.append(span);added+=op.text.length;}
   }
   changeCount=group+1;const fields=[['Название','title'],['Закладки','bookmarks'],['Роли и пометки','annotations'],['Оформление','formats']].filter(([,key])=>JSON.stringify(v[key]??[])!==JSON.stringify(s[key]??[])).map(([label])=>label);
   byId('versions-summary').textContent=changeCount?`${changeCount} фрагм. · −${removed} +${added} зн.`:fields.length?'Текст совпадает · есть изменения оформления':'Версии совпадают';
   byId('versions-metadata').textContent=fields.length?'Также изменены: '+fields.join(', ')+ (v.title!==s.title?' · «'+v.title+'» → «'+s.title+'»':''):'Название, закладки, роли и оформление совпадают.';
   before.scrollTop=after.scrollTop=0;drawNavigation();if(changeCount)requestAnimationFrame(()=>{if(!panel.hidden&&selected===v.id)go(0)});
  }
  function draw(){const s=item(),rows=empty(),list=byId('versions-list');if(shownId!==s.id){shownId=s.id;selected=null;byId('versions-name').value='';}
   if(!rows.some(v=>v.id===selected))selected=rows[0]?.id??null;
   byId('versions-count').textContent=rows.length+' / '+V.max+' · локально';byId('versions-save').disabled=!!storageError;
   const picker=byId('versions-picker');
   picker.replaceChildren(...rows.map(version=>new Option(version.label||kindName[version.kind],version.id)));
   if(!rows.length)picker.append(new Option('Нет сохранённых версий',''));
   picker.disabled=!rows.length;
   picker.value=selected||'';
   list.replaceChildren();for(const v of rows){const b=document.createElement('button');b.type='button';b.className='versions-card';b.setAttribute('aria-pressed',String(v.id===selected));const label=document.createElement('strong');label.textContent=v.label||kindName[v.kind];const stamp=document.createElement('span');stamp.textContent=date.format(new Date(v.at))+' · '+kindName[v.kind];const count=document.createElement('small');count.textContent=v.text.trim()?v.text.trim().split(/\s+/u).length+' слов':'Пустой текст';b.append(label,stamp,count);b.onclick=()=>{selected=v.id;draw();list.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});};list.append(b);}
   if(!rows.length){const p=document.createElement('p');p.className='hint';p.textContent='Пока нет сохранённых редакций. При редактировании они будут появляться здесь.';list.append(p);}
   compare();
  }
  function toggle(show){
   const editor=byId('editor');
   if(show)editPosition={start:editor.selectionStart,end:editor.selectionEnd,scroll:editor.scrollTop};
   panel.hidden=!show;dialog.toggleAttribute('data-version-history',show);trigger.setAttribute('aria-pressed',String(show));byId('script-title').readOnly=show;
   trigger.querySelector('svg').toggleAttribute('hidden',show);
   trigger.querySelector('span').hidden=!show;
   trigger.setAttribute('aria-label',show?'К редактированию':'История версий сценария');
   trigger.title=trigger.getAttribute('aria-label');
   if(show){
    editorContext.close();draw();message(versionWarnings.get(item().id)||'Сохранение версии не меняет сценарий.');byId('versions-name').focus();
   }else{
    if(dialog.open&&editPosition){
     const length=item().text.length;
     editor.focus({preventScroll:true});
     editor.setSelectionRange(Math.min(editPosition.start,length),Math.min(editPosition.end,length));
     editor.scrollTop=editPosition.scroll;
    }
    editPosition=null;
   }
  }
  trigger.onclick=()=>toggle(panel.hidden);
  byId('ribbon-versions').onclick=()=>toggle(true);
  byId('versions-picker').onchange=event=>{selected=event.target.value;draw();};
  const versionSides=[...panel.querySelectorAll('[data-version-side]')];
  for(const button of versionSides)button.onclick=()=>{
   panel.querySelector('.versions-columns').dataset.side=button.dataset.versionSide;
   for(const option of versionSides)option.setAttribute('aria-pressed',String(option===button));
  };
  byId('versions-prev').onclick=()=>go(changeIndex-1);byId('versions-next').onclick=()=>go(changeIndex+1);
  byId('versions-save').onclick=()=>{try{if(storageError)throw Error('Хранилище недоступно.');selected=versionHistory.checkpoint(item(),byId('versions-name').value).id;byId('versions-name').value='';versionWarnings.delete(item().id);persist({skipHistory:true});draw();message('Версия сохранена.');}catch(e){message(e.message)}};
  byId('versions-name').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();byId('versions-save').click();}});
  byId('versions-restore').onclick=()=>{try{if(storageError)throw Error('Хранилище недоступно.');if(!confirm('Восстановить выбранную версию? Текущий сценарий останется в истории.'))return;if(versionHistory.restore(item(),selected)){render();persist();draw();message('Версия восстановлена. Предыдущая редакция сохранена.');}}catch(e){message(e.message)}};
  byId('versions-delete').onclick=()=>{if(storageError||!selected||!confirm('Удалить только выбранную сохранённую версию?'))return;versionHistory.remove(item(),selected);selected=null;versionWarnings.delete(item().id);persist({skipHistory:true});draw();message('Версия удалена. Текущий сценарий не изменился.');};
  dialog.addEventListener('cancel',e=>{if(!panel.hidden){e.preventDefault();e.stopImmediatePropagation();toggle(false);}},true);
  dialog.addEventListener('close',()=>{toggle(false);versionHistory.sync(item());});
 }
 setupVersions();
 document.addEventListener('keydown',e=>{if(!byId('editor-dialog').open||document.activeElement!==byId('editor')||!(e.metaKey||e.ctrlKey)||e.altKey)return;const undo=e.code==='KeyZ'&&!e.shiftKey,redo=e.code==='KeyZ'&&e.shiftKey||e.code==='KeyY';if(!undo&&!redo)return;e.preventDefault();restoreEdit(undo?-1:1)});
 function addScenario(title,text='',formats=[]){
  if(storageError)throw Error('Хранилище приложения недоступно.');
  if(library.items.length>=10000)throw Error('Слишком много сценариев.');
  const x={id:crypto.randomUUID(),title,text,formats,lastActivityAt:Date.now()};
  library.items.push(x);library.current=x.id;byId('script-search').value='';setSidebarView('scripts');render();persist();
  openEditor({field:'script-title',trigger:byId('script-add')});
 }
 byId('script-add').addEventListener('click',()=>{try{addScenario('Новый сценарий')}catch(error){libraryMessage(error.message)}});
 const importButton=byId('script-import-document');
 if(editorOnly)importButton.setAttribute('aria-label','Открыть файл');
 const actionGroup=importButton.parentElement;
 const documentFile=document.createElement('input');
 documentFile.type='file';documentFile.accept='.json,.docx,.rtf,.pdf,.txt,.md,.markdown';documentFile.hidden=true;
 actionGroup.append(documentFile);
 const cancelImport=document.createElement('button');cancelImport.type='button';cancelImport.id='script-import-cancel';cancelImport.className='sidebar-action';cancelImport.hidden=true;cancelImport.title='Отменить импорт';cancelImport.setAttribute('aria-label',cancelImport.title);cancelImport.innerHTML='<svg class="menu-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';actionGroup.append(cancelImport);
 let importJob=null;
 function importStatus(message){
  if(editorOnly&&editorDialog.open)byId('editor-insert-status').textContent=message;
  else libraryMessage(message);
 }
 cancelImport.onclick=()=>{if(importJob){importJob.abort();cancelImport.disabled=true;importStatus('Останавливаю импорт…');}};
 function startDocumentImport(){if(!importButton.disabled)documentFile.click();}
 importButton.onclick=startDocumentImport;
 documentFile.onchange=async()=>{
  const file=documentFile.files[0];documentFile.value='';
  if(!file||importButton.disabled)return;
  const fromEditor=editorOnly&&editorDialog.open;
  if(/\.json$/iu.test(file.name)){
   importButton.disabled=true;
   try{await openScenarioFile(file)}catch(error){importStatus(error.message||String(error))}
   finally{importButton.disabled=false}
   return;
  }
  const job=new AbortController();importJob=job;cancelImport.hidden=false;cancelImport.disabled=false;importButton.disabled=true;importStatus('Импортирую документ…');
  try{
   const parsed=await PrompterDocumentImport.parse(file,{signal:job.signal,allowOCR:!editorOnly,onProgress:({page,total,ocr})=>{if(!job.signal.aborted)importStatus((ocr?'Распознаю скан':'Читаю PDF')+' · '+page+' / '+total+'…');}});
   if(job.signal.aborted)throw new DOMException('Импорт отменён.','AbortError');
   if([...document.querySelectorAll('dialog[open]')].some(dialog=>!fromEditor||dialog!==editorDialog))throw Error('Закройте открытое окно и повторите импорт.');
   const title=file.name.replace(/\.[^.]+$/u,'').trim().slice(0,250)||'Импортированный сценарий';
   addScenario(title,parsed.text,parsed.formats);
   importStatus('Документ импортирован.'+(parsed.ocrPages?' OCR: '+parsed.ocrPages+' стр. · проверьте распознавание.':'')+(parsed.emptyScans?' Не распознано страниц: '+parsed.emptyScans+'.':'')+(parsed.ocrWarning?' '+parsed.ocrWarning:''));
  }catch(error){importStatus(job.signal.aborted?'Импорт отменён.':error.message||String(error)||'Не удалось импортировать документ.')}
  finally{if(importJob===job)importJob=null;cancelImport.hidden=true;cancelImport.disabled=false;importButton.disabled=false}
 };
 function move(delta){if(item().archivedAt)return;const group=ordered().filter(x=>!x.archivedAt&&!!x.pinned===!!item().pinned),i=group.findIndex(x=>x.id===library.current),target=group[i+delta];if(!target)return;reorder(library.current,target.id);renderList()}
 window.addEventListener('prompter-connection',e=>document.querySelectorAll('.show-script').forEach(button=>button.disabled=!e.detail));
 byId('script-delete').addEventListener('click',()=>{if(!confirm('Удалить сценарий «'+(item().title||'Без названия')+'»?'))return;const i=library.items.findIndex(x=>x.id===library.current);library.items.splice(i,1);if(!library.items.length)library.items=initial().items;library.current=library.items[Math.min(i,library.items.length-1)].id;render();persist()});
 function fileTitle(title){
  const cleaned=(title.trim()||'Сценарий').replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g,'_');
  return Array.from(cleaned).slice(0,48).join('');
 }
 async function downloadFile(blob,filename){
  if(desktop){
   const data=await new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
   });
   const saved=await invoke('save_scenario_export',{filename,data});
   return 'Сохранено в «Загрузки» — '+saved;
  }
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
  return 'Скачивание началось — '+filename;
 }
 function downloadScript(scenario){
  return downloadFile(new Blob([scenario.text],{type:'text/plain;charset=utf-8'}),fileTitle(scenario.title)+'.txt');
 }
 function scenarioContent({title,text,bookmarks=[],annotations=[],formats=[]}){
  return {title,text,bookmarks,annotations,formats};
 }
 async function saveScenarioFile(format='json'){
  const source=item();
  if(!source.text.trim()){byId('editor-insert-status').textContent='Добавьте текст сценария.';return}
  const status=byId('editor-insert-status');
  try{
   if(format==='txt'){
    status.textContent=await downloadScript(source);
   }else{
    let blob,extension;
    if(format==='docx'){
     blob=await PrompterDocumentExport.docx(source.text,source.formats||[]);
     extension='.docx';
    }else{
     // Each exported file is a snapshot, independent of later edits to the working copy.
     const snapshot={id:crypto.randomUUID(),...scenarioContent(source)};
     const data={format:'teleprompter-scenarios',version:1,library:{items:[snapshot],current:snapshot.id}};
     blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
     extension='.prompter.json';
    }
    status.textContent=await downloadFile(blob,fileTitle(source.title)+extension);
   }
  }catch(error){status.textContent='Не удалось сохранить файл. '+(error.message||String(error))}
 }
 async function openScenarioFile(file){
  if(storageError)throw Error('Хранилище приложения недоступно.');
  if(file.size>25_000_000)throw Error('Файл сценария слишком большой.');
  const data=JSON.parse(await file.text());
  const incoming=data?.format==='teleprompter-scenarios'&&data.version===1?data.library:null;
  if(!validLibrary(incoming))throw Error('Файл сценария имеет неверный формат.');
  if(incoming.items.length!==1)throw Error('Этот файл содержит библиотеку. Откройте её через «Настройки → Сценарии».');
  const raw=incoming.items[0];
  const content=scenarioContent({
   ...raw,
   ...PrompterTextFormats.canonicalize(raw.text,raw.formats),
   ...PrompterAnnotations.canonicalize(raw.text,raw.annotations),
   ...PrompterBookmarks.canonicalize(raw.text,raw.bookmarks)
  });
  content.bookmarks=PrompterBookmarks.normalize(content.text,content.bookmarks);
  content.annotations=PrompterAnnotations.normalize(content.text,content.annotations);
  content.formats=PrompterTextFormats.normalize(content.text,content.formats);
  let scenario=library.items.find(row=>row.id===raw.id);
  if(!scenario||scenario.archivedAt||JSON.stringify(scenarioContent(scenario))!==JSON.stringify(content)){
   if(library.items.length>=10_000)throw Error('Слишком много сценариев.');
   scenario={id:scenario?crypto.randomUUID():raw.id,...content,lastActivityAt:Date.now()};
   library.items.push(scenario);
   versionHistory.sync(scenario);
  }
  select(scenario.id);
  openEditor({rowAction:'.script-select'});
 }
 byId('script-save-file').onclick=()=>{
  exportMenu.open=false;
  exportMenu.querySelector('summary').focus();
  saveScenarioFile(byId('script-file-format')?.value);
 };
 document.addEventListener('keydown',e=>{
  if(!byId('editor-dialog').open||e.isComposing||e.code!=='KeyS'||!(e.metaKey||e.ctrlKey)||e.altKey||e.shiftKey)return;
  e.preventDefault();
  if(!e.repeat)saveScenarioFile();
 });
 byId('script-export').addEventListener('click',()=>downloadScript(item()).catch(error=>alert(String(error))));
 byId('library-export').addEventListener('click',()=>{
  const blob=new Blob([JSON.stringify({format:'teleprompter-scenarios',version:1,library},null,2)],{type:'application/json'});
  downloadFile(blob,'телесуфлёр-сценарии.json').catch(error=>alert(String(error)));
 });
 byId('library-import').addEventListener('click',()=>byId('library-import-file').click());
 byId('library-import-file').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(storageError)throw Error('Хранилище приложения недоступно');if(file.size>25000000)throw Error('Файл слишком большой');const data=JSON.parse(await file.text()),incoming=data?.format==='teleprompter-scenarios'&&data.version===1?data.library:null;if(!validLibrary(incoming))throw Error('Файл сценариев имеет неверный формат');const additions=[],markUpdates=new Map(),annotationUpdates=new Map(),formatUpdates=new Map(),versionUpdates=new Map();let mergedMarks=0,mergedAnnotations=0,mergedFormats=0,mergedVersions=0;for(const raw of incoming.items){const x={...raw,...PrompterTextFormats.canonicalize(raw.text,raw.formats),...PrompterAnnotations.canonicalize(raw.text,raw.annotations),...PrompterBookmarks.canonicalize(raw.text,raw.bookmarks)},existing=library.items.find(y=>y.id===x.id),same=existing&&library.items.find(y=>y.title===x.title&&y.text===x.text);if(same){const merged=PrompterBookmarks.merge(same.text,markUpdates.get(same.id)||same.bookmarks||[],x.bookmarks||[]);markUpdates.set(same.id,merged.bookmarks);mergedMarks+=merged.added;const a=PrompterAnnotations.merge(same.text,annotationUpdates.get(same.id)||same.annotations||[],x.annotations||[]);annotationUpdates.set(same.id,a.annotations);mergedAnnotations+=a.added;const f=PrompterTextFormats.merge(same.text,formatUpdates.get(same.id)||same.formats||[],x.formats||[]);formatUpdates.set(same.id,f.formats);mergedFormats+=f.added;const v=V.merge(versionUpdates.get(same.id)||same.versions||[],x.versions||[]);versionUpdates.set(same.id,v.versions);mergedVersions+=v.added;continue}additions.push({id:existing?crypto.randomUUID():x.id,title:x.title,text:x.text,pinned:x.pinned===true,lastActivityAt:Math.min(x.lastActivityAt||Date.now(),Date.now()),...(!x.pinned&&x.archivedAt?{archivedAt:x.archivedAt}:{}),bookmarks:PrompterBookmarks.normalize(x.text,x.bookmarks||[]),annotations:PrompterAnnotations.normalize(x.text,x.annotations||[]),formats:PrompterTextFormats.normalize(x.text,x.formats||[]),versions:x.versions||[]})}if(library.items.length+additions.length>10000)throw Error('Слишком много сценариев');if(V.totalBytes([...library.items.map(s=>({...s,versions:versionUpdates.get(s.id)||s.versions})),...additions])>V.byteLimit)throw Error('История версий превысит доступный размер.');if(additions.length||mergedMarks||mergedAnnotations||mergedFormats||mergedVersions){for(const [id,marks] of markUpdates)library.items.find(x=>x.id===id).bookmarks=marks;for(const [id,marks] of annotationUpdates)library.items.find(x=>x.id===id).annotations=marks;for(const [id,ranges] of formatUpdates)library.items.find(x=>x.id===id).formats=ranges;for(const [id,versions] of versionUpdates)library.items.find(x=>x.id===id).versions=versions;library.items.push(...additions);for(const s of library.items)if(s.id!==item().id&&(markUpdates.has(s.id)||annotationUpdates.has(s.id)||formatUpdates.has(s.id)))versionHistory.observe(s,{reason:'Перед импортом'});for(const s of additions)versionHistory.sync(s);render();persist()}alert(additions.length||mergedMarks||mergedAnnotations||mergedFormats||mergedVersions?'Добавлено сценариев: '+additions.length+'. Добавлено закладок к существующим: '+mergedMarks+'. Добавлено меток и ролей: '+mergedAnnotations+'. Оформлено фрагментов: '+mergedFormats+'. Добавлено версий: '+mergedVersions:'Все сценарии, закладки, метки и версии уже есть в списке.')}catch(err){alert('Не удалось перенести сценарии: '+String(err))}finally{e.target.value=''}});
 byId('edit-open').addEventListener('click',e=>openEditor({trigger:e.currentTarget}));
 byId('editor-close').addEventListener('click',()=>byId('editor-dialog').close());
 byId('editor-done').addEventListener('click',()=>byId('editor-dialog').close());
 byId('editor-dialog').addEventListener('close',e=>{
  if(e.currentTarget.open)return;
  const restore=editorReturn;editorReturn=null;
  if(!restore||document.activeElement!==document.body&&!e.currentTarget.contains(document.activeElement))return;
  const row=[...document.querySelectorAll('.script-row')].find(element=>element.dataset.id===restore.id);
  const button=restore.trigger?.getClientRects().length?restore.trigger:row?.querySelector(restore.rowAction||'.script-select');
  (button?.getClientRects().length?button:byId('script-add')).focus({preventScroll:true});
 });
 let theme='system';try{const t=localStorage.getItem(themeKey);if(['system','light','dark'].includes(t))theme=t}catch{}
 const themeSelect=byId('theme');function applyTheme(t){document.documentElement.dataset.theme=t;themeSelect.value=t;window.syncChoiceButtons?.()}applyTheme(theme);
 themeSelect.addEventListener('change',()=>{applyTheme(themeSelect.value);try{localStorage.setItem(themeKey,themeSelect.value)}catch{}});
 const sectionButtons=[...document.querySelectorAll('[data-settings-section]')],sectionPanels=[...document.querySelectorAll('[data-settings-panel]')];
 function selectSettingsSection(key){
  sectionButtons.forEach(button=>{if(button.dataset.settingsSection===key)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current')});
  sectionPanels.forEach(panel=>{panel.hidden=panel.dataset.settingsPanel!==key;if(!panel.hidden)panel.scrollTop=0});
  byId('menu-dialog').dataset.section=key;
  byId('settings-scope').textContent=key==='screen'?'Экран диктора':'Компьютер оператора · сохраняется сразу';
  byId('settings-scope').dataset.dirty='false';
  window.dispatchEvent(new CustomEvent('prompter-settings-section',{detail:key}));
 }
 sectionButtons.forEach(button=>button.onclick=()=>selectSettingsSection(button.dataset.settingsSection));
 document.querySelectorAll('[data-screen-tab]').forEach(button=>button.onclick=()=>{
  document.querySelectorAll('[data-screen-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  document.querySelectorAll('[data-screen-panel]').forEach(panel=>panel.hidden=panel.dataset.screenPanel!==button.dataset.screenTab);
  document.querySelector('.screen-settings-scroll').scrollTop=0;
  byId('settings-screen').scrollTop=0;
 });
 function openSettings(section){selectSettingsSection(section);byId('menu-dialog').showModal();for(const id of ['menu-open','screen-settings-open'])byId(id).setAttribute('aria-expanded','true');window.dispatchEvent(new Event('prompter-settings-open'))}
 byId('menu-open').onclick=()=>openSettings('general');byId('screen-settings-open').onclick=()=>openSettings('screen');
 byId('menu-close').onclick=()=>byId('menu-dialog').close();
 byId('sidebar-toggle').addEventListener('click',e=>{const hidden=byId('operator-main').classList.toggle('sidebar-hidden');e.currentTarget.setAttribute('aria-expanded',String(!hidden));e.currentTarget.setAttribute('aria-label',hidden?'Показать список сценариев':'Скрыть список сценариев');e.currentTarget.textContent=hidden?'Показать список сценариев':'Скрыть список сценариев'});
 byId('sidebar-show').addEventListener('click',()=>byId('sidebar-toggle').click());
 function toggleArchive(scenario){
  if(storageError)return;closeContext();if(scenarioDrag.active)scenarioDrag.cancel();
  if(scenario.archivedAt){A.restore(scenario,Date.now());library.current=scenario.id;setSidebarView('scripts');libraryMessage('Сценарий возвращён из архива.');}
  else {if(scenario.pinned){libraryMessage('Сначала открепите сценарий.');return}A.archive(scenario,Date.now());if(library.current===scenario.id)library.current=ordered().find(x=>!x.archivedAt)?.id||scenario.id;libraryMessage('Сценарий в архиве. Его можно вернуть во вкладке «Архив».');}
  render();persist({skipHistory:true});
 }
 function syncArchivePolicy(){for(const b of document.querySelectorAll('[data-archive-policy]')){b.setAttribute('aria-pressed',String(b.dataset.archivePolicy===library.archivePolicy));b.disabled=!!storageError}byId('archive-policy-note').textContent=library.archivePolicy==='off'?'Автоматический перенос выключен.':'Перенос после '+({day:'1 дня',week:'7 дней',month:'30 дней'})[library.archivePolicy]+' без выбора, редактирования или показа. Тексты всегда можно вернуть.';}
 function autoArchive(){
  if(storageError||scenarioDrag.active||document.querySelector('dialog[open],.scenario-context,.script-overflow.expanded'))return;
  const shown=(window.prompterDevices?.readingTargets?.()||[]).map(t=>t.snapshot).filter(Boolean),primary=window.prompterReadingState?.();if(primary)shown.push(primary);
  const protectedIds=library.items.filter(x=>shown.some(s=>s.text===x.text&&JSON.stringify(s.annotations||[])===JSON.stringify(x.annotations||[])&&JSON.stringify(s.formats||[])===JSON.stringify(x.formats||[]))).map(x=>x.id);if(live)protectedIds.push(live.id);
  const ids=A.collect(library,Date.now(),protectedIds);if(ids.length){renderList();libraryMessage('Перенесено в архив: '+ids.length+'. Тексты можно вернуть.');persist({skipHistory:true});}
 }
 for(const b of document.querySelectorAll('[data-archive-policy]'))b.onclick=()=>{if(storageError)return;library.archivePolicy=b.dataset.archivePolicy;syncArchivePolicy();persist({skipHistory:true})};
 byId('settings-open-archive').onclick=()=>{byId('menu-dialog').close();setSidebarView('archive',true)};
 byId('menu-dialog').addEventListener('close',()=>{for(const id of ['menu-open','screen-settings-open'])byId(id).setAttribute('aria-expanded','false');autoArchive()});
 setInterval(autoArchive,60000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)autoArchive()});window.addEventListener('focus',autoArchive);
 render();syncArchivePolicy();if(migrated&&!storageError)persist({skipHistory:true});autoArchive();
 if(editorOnly){
  const color=byId('technical-mark-color'),colorKey='teleprompter-technical-color';
  const label=color.closest('label');
  byId('settings-general').append(label);
  try{const saved=localStorage.getItem(colorKey);if(saved==='gray'||saved==='green')color.value=saved}catch{}
  document.body.dataset.technicalColor=color.value;
  color.addEventListener('change',()=>{
   document.body.dataset.technicalColor=color.value;
   try{localStorage.setItem(colorKey,color.value)}catch{}
  });
  const format=document.createElement('select');
  format.id='script-file-format';
  format.setAttribute('aria-label','Формат файла сценария');
  for(const [value,label] of [['json','С разметкой'],['docx','Word (DOCX)'],['txt','Обычный TXT']]){
   format.add(new Option(label,value));
  }
  byId('script-save-file').before(format);
  fileMenu.hidden=false;
  function fileAction(id,action){
   byId(id).onclick=()=>{
    fileMenu.open=false;
    fileMenu.querySelector('summary').focus();
    action();
   };
  }
  fileAction('editor-file-new',()=>{
   try{addScenario('Новый сценарий')}catch(error){importStatus(error.message);}
  });
  fileAction('editor-file-open',startDocumentImport);
  fileAction('editor-file-save',()=>{exportMenu.open=true;format.focus();});
  fileAction('editor-file-library',()=>editorDialog.close());
  byId('editor-done').textContent='К сценариям';
  byId('selected-state').textContent='Файлы и сценарии хранятся на этом устройстве.';
  document.querySelector('#editor-dialog > .hint').textContent='Сохраните файл сценария, чтобы открыть его в суфлёре.';
  openEditor({rowAction:'.script-select'});
 }else if(firstLaunch)window.dispatchEvent(new Event('prompter-first-launch'));
})();
