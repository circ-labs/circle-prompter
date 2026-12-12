window.PrompterBookmarkUI={create({scenario,save,readonly=()=>false}){
 const $=id=>document.getElementById(id),model=window.PrompterBookmarks;
 let before=null,busy=false,online=false,viewId=null;
 const icon=path=>{const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.classList.add('menu-icon');svg.setAttribute('aria-hidden','true');const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);return svg};
 function message(text){$('bookmark-message').textContent=$('bookmark-editor-message').textContent=text}
 function marks(){const s=scenario();return s.bookmarks=model.normalize(s.text,s.bookmarks||[])}
 function button(label,path,handler){const b=document.createElement('button');b.type='button';b.className='bookmark-icon';b.title=label;b.setAttribute('aria-label',label);b.append(icon(path));b.onclick=handler;return b}
 function locate(m){
  $('editor-dialog').showModal();const editor=$('editor');editor.focus();
  if(m.orphaned){message('Фрагмент изменился. Выделите новое место и нажмите «Привязать выделение».');return}
  editor.setSelectionRange(m.start,m.start+m.quote.length);
  const style=getComputedStyle(editor),mirror=document.createElement('div');
  for(const name of ['fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','padding','boxSizing','wordBreak'])mirror.style[name]=style[name];
  Object.assign(mirror.style,{position:'fixed',visibility:'hidden',pointerEvents:'none',whiteSpace:'pre-wrap',overflowWrap:'break-word',width:editor.clientWidth+'px'});mirror.textContent=editor.value;document.body.append(mirror);
  try{const y=model.measure(mirror,m.start);editor.scrollTop=Math.max(0,y-editor.clientHeight/3)}finally{mirror.remove()}
 }
 function render(){
  if(viewId!==scenario().id){viewId=scenario().id;before=null;message('');$('bookmark-name').value=''}
  const list=marks(),side=$('bookmark-list'),edit=$('bookmark-editor-list');side.replaceChildren();edit.replaceChildren();$('bookmark-count').textContent=String(list.length);$('bookmark-title').textContent=scenario().title||'Без названия';
  $('bookmark-add').disabled=readonly()||list.length>=model.max||!scenario().text.trim();
  if(!list.length){const empty=document.createElement('p');empty.className='hint';empty.textContent='Выделите фрагмент в редакторе и добавьте закладку.';side.append(empty)}
  for(const m of list.slice().sort((a,b)=>Number(a.orphaned)-Number(b.orphaned)||a.start-b.start)){
   const row=document.createElement('div');row.className='bookmark-row'+(m.orphaned?' needs-binding':'');row.dataset.bookmarkId=m.id;
   const go=document.createElement('button');go.type='button';go.className='bookmark-jump';go.disabled=m.orphaned||busy||!online;go.setAttribute('aria-label','Перейти к закладке: '+m.label);go.title=m.orphaned?'Фрагмент изменился — перепривяжите закладку':m.quote;
   const name=document.createElement('strong'),quote=document.createElement('small');name.textContent=m.label;quote.textContent=m.orphaned?'Нужна повторная привязка':m.quote;go.append(name,quote);go.onclick=()=>jump(m);row.append(go,button('Найти в редакторе: '+m.label,'M4 4h13v16l-6-4-7 4z',()=>locate(m)));side.append(row);
   const erow=document.createElement('div');erow.className='bookmark-editor-row'+(m.orphaned?' needs-binding':'');erow.dataset.bookmarkId=m.id;
   const label=document.createElement('input');label.type='text';label.className='bookmark-name-edit';label.maxLength=80;label.value=m.label;label.disabled=readonly();label.setAttribute('aria-label','Название закладки: '+m.label);
   label.onchange=()=>{const value=label.value.trim();if(value){scenario().bookmarks.find(x=>x.id===m.id).label=value;save();render()}else label.value=m.label};
   const actions=document.createElement('div');actions.className='bookmark-editor-actions';
   const bind=button('Привязать выделение: '+m.label,'M9 7H6a5 5 0 0 0 0 10h3m6-10h3a5 5 0 0 1 0 10h-3M8 12h8',()=>{try{const replacement=model.create(scenario().text,$('editor').selectionStart,$('editor').selectionEnd,m.label,m.id);scenario().bookmarks=scenario().bookmarks.map(x=>x.id===m.id?replacement:x);save();render();message('Закладка привязана к выбранному фрагменту.')}catch(e){message(e.message)}});bind.disabled=readonly();
   const remove=button('Удалить закладку: '+m.label,'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',()=>{if(!confirm('Удалить закладку «'+m.label+'»?'))return;scenario().bookmarks=scenario().bookmarks.filter(x=>x.id!==m.id);save();render();message('Закладка удалена.')});remove.disabled=readonly();
   actions.append(button('Найти фрагмент: '+m.label,'M10 3H3v7m11-7h7v7M3 14v7h7m4 0h7v-7M8 12h8m-4-4v8',()=>locate(m)),bind,remove);
   const excerpt=document.createElement('small');excerpt.textContent=m.orphaned?'Фрагмент изменён — нужна привязка':m.quote;erow.append(label,actions,excerpt);edit.append(erow);
  }
 }
 async function jump(m){
  if(busy||m.orphaned)return;const s={id:scenario().id,title:scenario().title,text:scenario().text,annotations:scenario().annotations||[],formats:scenario().formats||[]};busy=true;render();message('Переходим к «'+m.label+'»…');
  try{const result=await window.prompterJumpBookmark({offset:m.start,text:s.text,scenarioId:s.id,title:s.title,annotations:s.annotations,formats:s.formats});if(scenario().id===s.id)message(result?'Перешли к «'+m.label+'». Суфлёр на паузе.':'Переход отменён.')}
  catch(e){if(scenario().id===s.id)message(e.message||String(e))}finally{busy=false;render()}
 }
 $('bookmark-open-editor').onclick=()=>{$('editor-dialog').showModal();$('editor').focus();message('Выделите фрагмент или поставьте курсор перед ним.')};
 $('bookmark-add').onclick=()=>{try{const s=scenario();if(marks().length>=model.max)throw Error('Не больше 100 закладок в сценарии.');const m=model.create(s.text,$('editor').selectionStart,$('editor').selectionEnd,$('bookmark-name').value,crypto.randomUUID());s.bookmarks.push(m);$('bookmark-name').value='';save();render();message('Добавлена закладка «'+m.label+'».');window.dispatchEvent(new Event('prompter-bookmark-saved'))}catch(e){message(e.message)}};
 $('editor').addEventListener('beforeinput',e=>{before={text:$('editor').value,start:$('editor').selectionStart,end:$('editor').selectionEnd,inputType:e.inputType,id:scenario().id}});
 window.addEventListener('prompter-snapshot',()=>{if(!online){online=true;render()}});
 window.addEventListener('prompter-connection',e=>{if(online!==e.detail){online=e.detail;render()}});
 window.addEventListener('prompter-primary-changed',()=>{online=false;render()});
 return {render,updateText(text){const s=scenario(),range=model.inputRange(s.text,text,before?.id===s.id?before:null);s.bookmarks=model.rebase(s.text,text,s.bookmarks||[],range);s.text=text;before=null;render()}};
}};
