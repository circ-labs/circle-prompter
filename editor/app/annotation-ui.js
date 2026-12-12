window.PrompterAnnotationUI={create({scenario,save,readonly=()=>false}){
 const $=id=>document.getElementById(id),model=PrompterAnnotations,B=PrompterBookmarks,names={role:'Роль',cue:'Метка',divider:'Разделитель',...PrompterAnnotations.directionLabels},colorNames=['Синий','Зелёный','Жёлтый','Розовый','Фиолетовый','Голубой','Белый'];
 const neutralCue='#ffffff';
 let kind='role',color=model.colors[0],before=null,viewId=null,selected=null;
 const message=value=>$('annotation-message').textContent=value;
 function selectKind(value){kind=value;document.querySelectorAll('[data-annotation-kind]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.annotationKind===kind)));$('annotation-label').placeholder=kind==='role'?'Имя роли, например: Анна':kind==='cue'?'Текст метки, например: Пауза':'Название линии (необязательно)';$('annotation-label').setAttribute('aria-label',kind==='role'?'Имя роли':kind==='cue'?'Текст метки':'Название разделителя');}
 function renderColor(){const group=document.createElement('div');group.className='annotation-colors';group.setAttribute('role','radiogroup');group.setAttribute('aria-label','Цвет');model.colors.forEach((c,i)=>{const b=document.createElement('button');b.type='button';const neutral=(kind==='cue'||kind==='divider')&&c===neutralCue;const name=neutral?'Цвет из настроек':colorNames[i];b.style.setProperty('--swatch',neutral?'var(--technical-border)':c);b.setAttribute('role','radio');b.setAttribute('aria-label',name);b.title=name;b.setAttribute('aria-checked',String(color===c));b.tabIndex=color===c?0:-1;b.disabled=readonly();b.onclick=()=>{color=c;renderColor();$('annotation-color').querySelector('[aria-checked=true]').focus()};b.onkeydown=e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();color=model.colors[(i+(['ArrowLeft','ArrowUp'].includes(e.key)?-1:1)+model.colors.length)%model.colors.length];renderColor();$('annotation-color').querySelector('[aria-checked=true]').focus()}};group.append(b)});$('annotation-color').replaceChildren(group)}
 function selection(id){selected=id;const m=scenario().annotations?.find(x=>x.id===id);$('annotation-remove').hidden=!m;$('annotation-add').lastChild.textContent=m?'Изменить':'Добавить';if(m){kind=m.kind;color=m.color;selectKind(kind);renderColor();$('annotation-label').value=m.label;message('Редактирование метки «'+m.label+'».')}}
 function render(){
  const s=scenario();if(viewId!==s.id){viewId=s.id;before=null;selection(null);message('');$('annotation-label').value=''}
  s.annotations=model.normalize(s.text,s.annotations||[]);window.prompterRichEditor.render(s.text);if(selected&&!s.annotations.some(m=>m.id===selected))selection(null);
  $('annotation-add').disabled=readonly()||!s.text.trim()||(!selected&&s.annotations.length>=model.max);$('annotation-remove').disabled=readonly();
  const orphans=s.annotations.filter(m=>m.orphaned);$('annotation-orphans').hidden=!orphans.length;$('annotation-count').textContent=String(orphans.length);const list=$('annotation-list');list.replaceChildren();
  for(const m of orphans){const row=document.createElement('div');row.className='annotation-row needs-binding';row.style.setProperty('--annotation-color',m.color);const label=document.createElement('span');label.textContent=names[m.kind]+' · '+m.label;const bind=document.createElement('button');bind.type='button';bind.textContent='Привязать к курсору';bind.disabled=readonly();bind.onclick=()=>{try{if(model.bounded(m)&&$('editor').selectionEnd<=$('editor').selectionStart)throw Error('Выделите новый фрагмент для роли.');const n=model.create(s.text,$('editor').selectionStart,m.label,m.id,m.kind,m.color,$('editor').selectionEnd);s.annotations=s.annotations.map(x=>x.id===m.id?n:x);save();render();message('Метка снова привязана.')}catch(e){message(e.message)}};const remove=document.createElement('button');remove.type='button';remove.textContent='Удалить';remove.disabled=readonly();remove.onclick=()=>{s.annotations=s.annotations.filter(x=>x.id!==m.id);save();render()};row.append(label,bind,remove);list.append(row)}
 }
 document.querySelectorAll('[data-annotation-kind]').forEach(b=>b.onclick=()=>selectKind(b.dataset.annotationKind));
 function store(kind,label,color,start,end,old){
  const s=scenario();
  if(readonly())throw Error('Хранилище недоступно.');
  const mark=old?{...old,label:label||names[kind],kind,color}:model.create(s.text,start,label,crypto.randomUUID(),kind,color,end);
  const existing=old||s.annotations.find(m=>!m.orphaned&&m.kind===kind&&m.start===mark.start&&!!m.after===!!mark.after&&m.end===mark.end&&(kind!=='cue'||m.label===mark.label));
  if(existing){
   mark.id=existing.id;
   s.annotations=s.annotations.map(m=>m.id===mark.id?mark:m);
  }else{
   if(s.annotations.length>=model.max)throw Error('Не больше 100 меток и ролей.');
   s.annotations.push(mark);
  }
  save();render();
  return mark;
 }
 function insert(kind,label,start){
  return store(kind,label,neutralCue,start,start);
 }
 $('annotation-add').onclick=()=>{try{
  const editor=$('editor'),old=scenario().annotations.find(m=>m.id===selected);
  const mark=store(kind,$('annotation-label').value.trim(),color,editor.selectionStart,editor.selectionEnd,old);
  selection(mark.id);const el=[...editor.querySelectorAll('[data-annotation-id]')].find(x=>x.dataset.annotationId===mark.id);
  if(el){
   const markRect=el.getBoundingClientRect(),editorRect=editor.getBoundingClientRect();
   const top=editorRect.top+editor.clientTop,bottom=top+editor.clientHeight;
   if(markRect.top<top)editor.scrollTop+=markRect.top-top;
   else if(markRect.bottom>bottom)editor.scrollTop+=markRect.bottom-bottom;
  }
  message('Оформление сохранено.');window.dispatchEvent(new CustomEvent('prompter-annotation-saved',{detail:{id:mark.id}}));
 }catch(e){message(e.message)}};
 $('annotation-remove').onclick=()=>{scenario().annotations=scenario().annotations.filter(m=>m.id!==selected);selection(null);save();render();message('Метка удалена.');window.dispatchEvent(new Event('prompter-annotation-saved'))};
 $('editor').addEventListener('click',e=>{const target=e.target.closest('[data-annotation-id]');if(target)selection(target.dataset.annotationId);else selection(null)});
 $('editor').addEventListener('keyup',e=>{if(/^(Arrow|Home|End|Page)/.test(e.key))selection(null)});
 $('editor').addEventListener('beforeinput',e=>{selection(null);before={text:$('editor').value,start:$('editor').selectionStart,end:$('editor').selectionEnd,inputType:e.inputType,id:scenario().id}});
 selectKind(kind);renderColor();
 return {render,insert,updateText(text){const s=scenario(),range=B.inputRange(s.text,text,before?.id===s.id?before:null);const old=s.annotations||[],positions=window.prompterRichEditor.takePositions();s.annotations=model.rebase(s.text,text,old,range).map(m=>{if(model.bounded(m)&&(m.orphaned||positions?.has(m.id)&&positions.get(m.id)>=m.end))return {...m,orphaned:true};if(!old.find(x=>x.id===m.id)?.orphaned&&positions?.has(m.id)){try{return model.create(text,positions.get(m.id),m.label,m.id,m.kind,m.color,model.bounded(m)?m.end:undefined)}catch{return {...m,orphaned:true}}}return m});before=null},begin(value){selection(null);selectKind(value);color=value==='cue'?neutralCue:model.colors[0];renderColor();$('annotation-label').value='';message('')},clearSelection:()=>selection(null)};
}};
