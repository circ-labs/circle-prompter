/* Transient editor chrome. Scenario data and persistence stay with existing controllers. */
window.PrompterEditorContext={create({scenario,annotations,addDirection,readonly=()=>false}){
 const $=id=>document.getElementById(id),dialog=$('editor-dialog'),editor=$('editor'),workspace=$('editor-workspace'),toolbar=$('editor-ribbon'),plus=$('editor-line-add'),menu=$('editor-insert-menu'),form=$('editor-insert-form'),fallback=$('editor-insert-fallback'),P=PrompterEditorPlacement;
 const search=$('editor-insert-search'),options=$('editor-insert-options'),status=$('editor-insert-status');
 const shortcuts={Digit1:'pause-short',Digit2:'pause-long',Digit3:'divider',Digit4:'emphasis',Digit5:'stress'};
 const presets=[
  ['БЗ','Читка поверх видео','б/з bz vo'],
  ['СХ','Синхрон','с/х снх синх sx sot'],
  ['ВМЗ','Готовый видеосюжет','сюжет видео'],
  ['ЛАЙФ','Фрагмент с живым звуком','звук'],
  ['ПРЯМО','Прямое включение','корреспондент'],
  ['КАМЕРА','План или камера','кадр'],
  ['ТИТР','Подпись на экране','графика']
 ];
 const presetButtons=document.createDocumentFragment();
 for(const [label,description,aliases] of presets){
  const button=document.createElement('button');
  button.type='button';
  button.setAttribute('role','menuitem');
  button.dataset.cue=label;
  button.dataset.aliases=aliases;
  const title=document.createElement('strong');
  title.textContent=label;
  const detail=document.createElement('span');
  detail.textContent=description;
  button.append(title,detail);
  presetButtons.append(button);
 }
 const plainOptions=[['…','Многоточие'],['«»','Кавычки'],['—','Длинное тире']];
 for(const [text,label] of plainOptions){
  const button=document.createElement('button');
  button.type='button';
  button.setAttribute('role','menuitem');
  button.dataset.plain=text;
  button.textContent=text+' · '+label;
  options.append(button);
 }
 options.prepend(presetButtons);
 const buttons=[...options.querySelectorAll('button')];
 const menuGroups=[
  ['Эфирные метки',button=>button.hasAttribute('data-cue')||button.dataset.editorInsert==='cue'],
  ['Роли и закладки',button=>['role','bookmark'].includes(button.dataset.editorInsert)],
  ['Типографика',button=>button.hasAttribute('data-plain')],
  ['Чтение',()=>true],
 ].map(([label,includes])=>{
  const section=document.createElement('section');
  section.className='editor-command-group';
  section.setAttribute('role','group');
  section.setAttribute('aria-label',label);
  const heading=document.createElement('div');
  heading.className='editor-command-heading';
  heading.setAttribute('aria-hidden','true');
  heading.textContent=label;
  section.append(heading);
  section.append(...buttons.filter(button=>button.parentElement===options&&includes(button)));
  options.append(section);
  return section;
 });
 const ribbonMenus=[fallback,$('ribbon-pauses'),$('ribbon-symbols')];
 let mode=null,invocation=null,scheduled=false,dismissed='',dockKey='',menuFilter='',menuTrigger=null;
 const surface=node=>node instanceof Node&&(toolbar.contains(node)||menu.contains(node)||form.contains(node)||node===plus||fallback.contains(node)||[...workspace.querySelectorAll('.format-palette')].some(el=>el.contains(node)));
 const key=()=>scenario().id+':'+editor.selectionStart+':'+editor.selectionEnd;
 function current(){const s=scenario();return {id:s.id,text:s.text,start:editor.selectionStart,end:editor.selectionEnd}}
 function fresh(){return invocation&&invocation.id===scenario().id&&invocation.text===scenario().text}
 function bounds(){const r=editor.getBoundingClientRect(),d=dialog.getBoundingClientRect();return {left:Math.max(r.left+8,d.left+8,8),right:Math.min(r.right-8,d.right-8,innerWidth-8),top:Math.max(r.top+8,d.top+8,8),bottom:Math.min(r.bottom-8,d.bottom-8,innerHeight-8)}}
 function ownsSelection(){const s=getSelection();return !!s?.rangeCount&&editor.contains(s.anchorNode)&&editor.contains(s.focusNode)}
 function geometry(start,end=start){
  const b=bounds(),r=window.prompterRichEditor.range(start,end);let rects=[...r.getClientRects()].filter(x=>x.height>0&&x.bottom>b.top&&x.top<b.bottom);
  if(!rects.length&&start===end&&start<scenario().text.length){const next=start+(PrompterBookmarks.boundary(scenario().text,start+1)?1:2);rects=[...window.prompterRichEditor.range(start,next).getClientRects()].filter(x=>x.height>0&&x.bottom>b.top&&x.top<b.bottom)}
  if(rects.length)return {left:Math.max(b.left,Math.min(...rects.map(x=>x.left))),right:Math.min(b.right,Math.max(...rects.map(x=>x.right))),top:Math.max(b.top,Math.min(...rects.map(x=>x.top))),bottom:Math.min(b.bottom,Math.max(...rects.map(x=>x.bottom)))};
  // Empty source or an empty trailing line has no native collapsed range box.
  if(start===0||start===scenario().text.length&&scenario().text.endsWith('\n')){
   const e=editor.getBoundingClientRect(),style=getComputedStyle(editor);let top=e.top+parseFloat(style.paddingTop)-editor.scrollTop;
   if(start>0){const prev=window.prompterRichEditor.range(start-1,start).getBoundingClientRect();if(prev.height)top=prev.bottom}
   const height=parseFloat(style.lineHeight)||30;if(top+height<=b.top||top>=b.bottom)return null;const x=e.left+parseFloat(style.paddingLeft);return {left:x,right:x,top:Math.max(top,b.top),bottom:Math.min(top+height,b.bottom)};
  }
  return null;
 }
 function position(el,point){const r=workspace.getBoundingClientRect();el.style.left=point.left-r.left+'px';el.style.top=point.top-r.top+'px';el.style.visibility='';}
 function visibleAnchor(rect,b){
  if(rect.bottom<b.top||rect.top>b.bottom||rect.right<b.left||rect.left>b.right)return null;
  return {left:Math.max(rect.left,b.left),right:Math.min(rect.right,b.right),top:Math.max(rect.top,b.top),bottom:Math.min(rect.bottom,b.bottom)};
 }
 function anchorFor(source){
  if(source.trigger?.getClientRects().length){
   const b=bounds(),x=P.clamp(source.trigger.getBoundingClientRect().left,b.left,b.right);
   return {left:x,right:x,top:b.top,bottom:b.top};
  }
  if(source.mark){
   const mark=editor.querySelector('[data-annotation-id="'+CSS.escape(source.mark)+'"]');
   return mark&&visibleAnchor(mark.getBoundingClientRect(),bounds());
  }
  if(source.point){
   const rect=editor.getBoundingClientRect();
   const x=rect.left+source.point.x-editor.scrollLeft,y=rect.top+source.point.y-editor.scrollTop;
   return visibleAnchor({left:x,right:x,top:y,bottom:y},bounds());
  }
  const anchor=geometry(source.start,source.end);
  if(anchor||!source.keepAccessible)return anchor;
  const b=bounds();
  return {left:b.left,right:b.left,top:b.top,bottom:b.top};
 }
 function palettesClose(){window.dispatchEvent(new Event('prompter-editor-palettes-close'))}
 function hideFormat(){palettesClose()}
 function close(restore=false){const old=invocation;menuTrigger?.setAttribute('aria-expanded','false');menuTrigger=null;mode=null;invocation=null;menu.hidden=form.hidden=true;plus.setAttribute('aria-expanded','false');hideFormat();annotations.clearSelection();if(restore&&old&&old.id===scenario().id&&old.text===scenario().text){editor.focus({preventScroll:true});editor.setSelectionRange(old.start,old.end)}request()}
 function popup(el,anchor,b=bounds()){
  if(!anchor)return false;
  el.hidden=false;
  el.style.maxWidth=Math.max(0,b.right-b.left)+'px';
  el.style.maxHeight=Math.max(0,b.bottom-b.top)+'px';
  const {width,height}=el.getBoundingClientRect();
  const point=P.place(anchor,b,width,height,{prefer:'below',overlap:true});
  if(!point){el.hidden=true;return false}
  position(el,point);
  return true;
 }
 function layout(){
  scheduled=false;const s=scenario();
  for(const button of ribbonMenus)button.disabled=readonly()||!s.text.trim();
  if(!dialog.open){mode=null;invocation=null;menu.hidden=form.hidden=plus.hidden=true;palettesClose();return}
  if(mode){
   if(!fresh()){close();return}
   plus.hidden=true;
   if(!popup(mode==='menu'?menu:form,anchorFor(invocation)))close(true);
   return;
  }
  const focused=document.activeElement,owned=focused===editor&&ownsSelection()||surface(focused);
  if(!owned){plus.hidden=true;palettesClose();return}
  const start=editor.selectionStart,end=editor.selectionEnd,anchor=geometry(start,start)||geometry(start,end);
  plus.hidden=readonly()||!s.text.trim()||!anchor;
  if(!plus.hidden){const e=editor.getBoundingClientRect(),r=workspace.getBoundingClientRect(),b=bounds();plus.style.left=e.left-r.left+8+'px';plus.style.top=P.clamp((anchor.top+anchor.bottom-plus.offsetHeight)/2,b.top,b.bottom-plus.offsetHeight)-r.top+'px'}
  for(const name of ['font','color','highlight']){
   const palette=$('format-'+name+'-palette');
   if(palette.hidden)continue;
   const d=dialog.getBoundingClientRect(),b={left:Math.max(8,d.left+12),right:Math.min(innerWidth-8,d.right-12),top:Math.max(8,d.top+12),bottom:Math.min(innerHeight-8,d.bottom-12)};
   if(!popup(palette,visibleAnchor($('format-'+name+'-open').getBoundingClientRect(),b),b))palettesClose();
  }
 }
 function request(){if(!scheduled){scheduled=true;requestAnimationFrame(layout)}}
 function filterMenu(){
  const query=search.value.trim().toLocaleLowerCase('ru');
  for(const button of buttons){
   const words=button.textContent+' '+(button.dataset.aliases||'');
   const kind=button.dataset.editorInsert;
   const pause=kind==='pause'||kind?.startsWith('pause-');
   const symbol=button.hasAttribute('data-plain')||['divider','emphasis','stress','intonation-up','intonation-down'].includes(kind);
   const matchesMenu=menuFilter==='pauses'?pause:menuFilter==='symbols'?symbol:true;
   button.hidden=!matchesMenu||!words.toLocaleLowerCase('ru').includes(query);
  }
  for(const section of menuGroups)section.hidden=!section.querySelector('button:not([hidden])');
  $('editor-insert-empty').hidden=buttons.some(button=>!button.hidden);
 }
 function openMenu(point,trigger=null,filter=''){
  if(readonly()||!scenario().text.trim())return;
  menuTrigger?.setAttribute('aria-expanded','false');
  menuTrigger=trigger;
  menuFilter=filter;
  invocation={...current(),trigger,keepAccessible:true};
  if(point){
   const rect=editor.getBoundingClientRect(),b=bounds();
   invocation.point={x:P.clamp(point.x,b.left,b.right)-rect.left+editor.scrollLeft,y:P.clamp(point.y,b.top,b.bottom)-rect.top+editor.scrollTop};
  }
  mode='menu';dismissed=key();form.hidden=true;palettesClose();
  search.value='';filterMenu();
  if(!popup(menu,anchorFor(invocation))){close();return}
  (trigger||plus).setAttribute('aria-expanded','true');
  search.focus({preventScroll:true});menu.scrollTop=0;request();
 }
 function quickInsert(kind,source,label){
  status.textContent='';
  try{
   if(readonly())throw Error('Хранилище недоступно.');
   close();
   editor.focus({preventScroll:true});
   editor.setSelectionRange(source.start,source.end);
   if(kind==='plain')window.prompterRichEditor.replace(source.start,source.end,label,'insertText');
   else if(kind==='stress'){
    let from=source.start;
    if(source.start===source.end)from=Math.max(0,from-(source.text[from-1]==='\u0301'?2:1));
    const result=PrompterReadingTools.stressed(source.text,from,source.end);
    if(result.text!==source.text)window.prompterRichEditor.replace(result.at,result.at,'\u0301','insertReplacementText');
   }else if(kind==='divider'||kind==='cue'){
    const at=kind==='divider'?source.text.slice(0,source.start).lastIndexOf('\n')+1:source.start;
    annotations.insert(kind,label,at);
   }else addDirection(kind);
  }catch(error){status.textContent=error.message}
 }
 function openForm(kind,mark=null){
  if(!mark&&!fresh())return;
  if(mark){const at=mark.start+(mark.after?mark.quote.length:0);invocation={...current(),start:at,end:mark.end??at,mark:mark.id}}
  if(!mark&&(kind==='stress'||kind==='divider'||PrompterAnnotations.isDirection(kind))){
   quickInsert(kind,invocation,'');
   return;
  }
  const pause=kind==='pause';if(pause)kind='cue';$('editor-insert-message').textContent='';
  mode='form';menu.hidden=true;palettesClose();
  const bookmark=kind==='bookmark';$('editor-annotation-fields').hidden=bookmark;$('editor-bookmark-fields').hidden=!bookmark;
  $('editor-insert-title').textContent=bookmark?'Закладка дубля':(mark?'Изменить: ':'')+({role:'Роль',cue:'Метка',divider:'Разделитель',...PrompterAnnotations.directionLabels})[kind];
  if(bookmark){$('bookmark-name').value='';$('bookmark-editor-message').textContent=''}else if(!mark){annotations.begin(kind);if(pause){$('annotation-label').value='Пауза 2 с';$('editor-insert-title').textContent='Пауза';$('editor-insert-message').textContent='Пометка для чтеца. Автоматически прокрутку не останавливает.'}}
  editor.setSelectionRange(invocation.start,invocation.end);
  if(!popup(form,anchorFor(invocation))){close(true);return}
  (bookmark?$('bookmark-name'):$('annotation-label')).focus({preventScroll:true});request();
 }
 plus.onclick=()=>mode?close(true):openMenu();
 for(const [index,trigger] of ribbonMenus.entries()){
  trigger.onclick=()=>mode&&menuTrigger===trigger?close(true):openMenu(null,trigger,['','pauses','symbols'][index]);
 }
 $('editor-insert-close').onclick=()=>close(true);
 for(const button of toolbar.querySelectorAll('[data-ribbon-kind], [data-ribbon-cue]')){
  button.addEventListener('mousedown',event=>event.preventDefault());
  button.onclick=()=>quickInsert(button.dataset.ribbonKind||'cue',current(),button.dataset.ribbonCue||'');
 }
 // WebKit may clear the native selection when a mouse-down focuses a button.
 // Preserve the source caret until click; keyboard focus remains available.
 for(const trigger of [plus,...ribbonMenus])trigger.addEventListener('mousedown',e=>e.preventDefault());
 for(const button of buttons){
  button.onclick=()=>{
   if(button.dataset.cue){if(fresh())quickInsert('cue',invocation,button.dataset.cue)}
   else if(button.dataset.plain){if(fresh())quickInsert('plain',invocation,button.dataset.plain)}
   else openForm(button.dataset.editorInsert);
  };
 }
 search.addEventListener('input',()=>{filterMenu();menu.scrollTop=0;request()});
 menu.addEventListener('keydown',e=>{
  if(e.isComposing)return;
  const visible=buttons.filter(button=>!button.hidden);
  if(!visible.length)return;
  const searching=document.activeElement===search;
  if(searching&&e.key==='Enter'){
   e.preventDefault();visible[0].click();return;
  }
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  if(searching&&search.value&&['Home','End'].includes(e.key))return;
  e.preventDefault();
  const index=visible.indexOf(document.activeElement);
  if(e.key==='Home'||e.key==='ArrowDown'&&index<0){visible[0].focus();return}
  if(e.key==='End'||e.key==='ArrowUp'&&index<0){visible.at(-1).focus();return}
  const step=e.key==='ArrowDown'?1:-1;
  visible[(index+step+visible.length)%visible.length].focus();
 });
 // Validate the exact source captured on opening, before existing save handlers run.
 form.addEventListener('click',e=>{if(!e.target.closest('#annotation-add,#annotation-remove,#bookmark-add'))return;if(!fresh()){e.preventDefault();e.stopImmediatePropagation();close();return}editor.setSelectionRange(invocation.start,invocation.end)},true);
 form.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();($( 'editor-bookmark-fields').hidden?$('annotation-add'):$('bookmark-add')).click()}});
 editor.addEventListener('pointerdown',e=>{if(e.button===0&&mode)close()});
 editor.addEventListener('contextmenu',e=>{e.preventDefault();openMenu({x:e.clientX,y:e.clientY})});
 menu.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
 editor.addEventListener('click',e=>{const id=e.target.closest('[data-annotation-id]')?.dataset.annotationId,mark=scenario().annotations?.find(m=>m.id===id);if(mark)openForm(mark.kind,mark);else request()});
 document.addEventListener('pointerdown',e=>{if(!dialog.open)return;if(toolbar.contains(e.target)&&mode&&!menuTrigger?.contains(e.target))close();if(surface(e.target))return;if(mode)close();if(!editor.contains(e.target)){dismissed=key();hideFormat()}});
 document.addEventListener('focusin',request);
 document.addEventListener('selectionchange',request);
 editor.addEventListener('input',()=>{status.textContent='';dismissed='';request()});editor.addEventListener('keyup',request);
 editor.addEventListener('scroll',request,{passive:true});dialog.addEventListener('scroll',request,{passive:true});window.addEventListener('resize',request);
 document.addEventListener('keydown',e=>{
  if(!dialog.open||e.isComposing)return;
  const altOnly=e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey;
  if(altOnly&&document.activeElement===editor&&!mode&&!dialog.hasAttribute('data-version-history')&&Object.hasOwn(shortcuts,e.code)){
   e.preventDefault();
   if(!e.repeat)quickInsert(shortcuts[e.code],current(),'');
   return;
  }
  if(altOnly&&e.key==='Enter'&&(document.activeElement===editor||document.activeElement===plus)){
   e.preventDefault();
   if(!e.repeat)openMenu();
   return;
  }
  if(e.key!=='Escape')return;
  if(['font','color','highlight'].some(k=>!$('format-'+k+'-palette').hidden)){e.preventDefault();palettesClose();request();return}
  if(mode){e.preventDefault();close(true)}
 },true);
 for(const event of ['prompter-annotation-saved','prompter-bookmark-saved'])window.addEventListener(event,()=>close(true));
 window.addEventListener('prompter-editor-palette-changed',request);
 dialog.addEventListener('close',()=>{close();plus.hidden=true;status.textContent=''});
 new MutationObserver(request).observe(dialog,{attributes:true,attributeFilter:['open']});
 new ResizeObserver(request).observe(editor);
 return {render:request,close,openMenu};
}};
