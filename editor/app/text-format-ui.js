window.PrompterTextFormatUI={create({scenario,save,paint,readonly=()=>false}){
 const $=id=>document.getElementById(id),F=PrompterTextFormats,B=PrompterBookmarks,editor=$('editor'),names=['Синий','Зелёный','Жёлтый','Розовый','Фиолетовый','Голубой','Белый'];let before=null;
 const selection=()=>({start:editor.selectionStart,end:editor.selectionEnd});
 function close(){const restore=$('format-font-palette').contains(document.activeElement),range=restore?selection():null;for(const key of ['font','color','highlight']){$('format-'+key+'-palette').hidden=true;$('format-'+key+'-open').setAttribute('aria-expanded','false')}if(restore){editor.focus();editor.setSelectionRange(range.start,range.end)}}
 function render(){const s=scenario(),{start,end}=selection(),enabled=!readonly()&&end>start&&end<=s.text.length,list=s.formats||[];
  for(const key of ['bold','italic','underline']){const b=$('format-'+key);b.disabled=!enabled;b.setAttribute('aria-pressed',String(enabled&&F.covered(list,start,end,key)))}
  for(const key of ['color','highlight']){$('format-'+key+'-open').disabled=!enabled;for(const b of $('format-'+key+'-palette').querySelectorAll('button')){b.disabled=!enabled;const color=b.dataset.color;b.setAttribute('aria-pressed',String(!!color&&F.covered(list,start,end,key)&&list.filter(r=>r.end>start&&r.start<end).every(r=>r[key]===color)))}}
  const fonts=list.filter(r=>r.end>start&&r.start<end);$('format-font').disabled=!enabled;$('format-font').value=enabled&&F.covered(list,start,end,'font')&&fonts.every(r=>r.font===fonts[0]?.font)?fonts[0].font:'';
  $('format-font-open').disabled=!enabled;$('format-font-label').textContent=$('format-font').value||'Основной шрифт';$('format-font-palette').querySelectorAll('[role=menuitemradio]').forEach(b=>{b.disabled=!enabled;b.setAttribute('aria-checked',String(b.dataset.font===$('format-font').value))});
  $('format-clear').disabled=!enabled;$('format-message').textContent=enabled?'Оформление выбранного текста':'Выделите слова для оформления.';
 }
 $('format-font').onchange=()=>apply({font:$('format-font').value||null});
 const fontMenu=$('format-font-palette');
 for(const value of ['',...F.fonts]){const b=document.createElement('button');b.type='button';b.className='format-font-option';b.dataset.font=value;b.setAttribute('role','menuitemradio');b.setAttribute('aria-checked','false');const label=document.createElement('span');label.textContent=value||'Основной шрифт';if(value)label.style.fontFamily=value;b.append(label);const check=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(check.namespaceURI,'path');check.setAttribute('viewBox','0 0 24 24');check.setAttribute('aria-hidden','true');check.classList.add('menu-icon');path.setAttribute('d','m5 12 4 4L19 6');check.append(path);b.append(check);b.onclick=()=>apply({font:value||null});fontMenu.append(b)}
 $('editor-workspace').append(fontMenu);
 function openFonts(focus=false){const opening=fontMenu.hidden;close();fontMenu.hidden=!opening;if(opening){fontMenu.style.visibility='hidden';$('format-font-open').setAttribute('aria-expanded','true');window.dispatchEvent(new Event('prompter-editor-palette-changed'));if(focus)requestAnimationFrame(()=>fontMenu.querySelector('[aria-checked=true]')?.focus())}}
 $('format-font-open').onclick=()=>openFonts();
 $('format-font-open').onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(fontMenu.hidden)openFonts(true);else fontMenu.querySelector('[aria-checked=true]')?.focus()}};
 fontMenu.onkeydown=e=>{if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;e.preventDefault();const rows=[...fontMenu.querySelectorAll('button')],i=rows.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?rows.length-1:(i+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;rows[next].focus()};

 function apply(patch,{start,end}=selection()){const s=scenario(),original=selection();try{if(readonly())throw Error('Хранилище недоступно.');s.formats=F.apply(s.text,s.formats||[],start,end,patch);save();paint();editor.focus();editor.setSelectionRange(original.start,original.end);render();close()}catch(e){$('format-message').textContent=e.message}}
 function toggle(key){const {start,end}=selection();if(end<=start){render();return}apply({[key]:F.covered(scenario().formats||[],start,end,key)?null:true})}
 for(const key of ['bold','italic','underline'])$('format-'+key).onclick=()=>toggle(key);
 for(const key of ['color','highlight']){
  const box=$('format-'+key+'-palette');F.colors.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='format-swatch';b.style.setProperty('--swatch',c);b.dataset.color=c;b.title=names[i];b.setAttribute('aria-label',names[i]);b.setAttribute('aria-pressed','false');b.onclick=()=>apply({[key]:c});box.append(b)});
  const clear=document.createElement('button');clear.type='button';clear.className='format-color-clear';clear.textContent=key==='color'?'Цвет роли / основной':'Без маркера';clear.onclick=()=>apply({[key]:null});box.append(clear);$('editor-workspace').append(box);
  $('format-'+key+'-open').onclick=()=>{const opening=box.hidden;close();box.hidden=!opening;if(opening)box.style.visibility='hidden';$('format-'+key+'-open').setAttribute('aria-expanded',String(opening));window.dispatchEvent(new Event('prompter-editor-palette-changed'))};
 }
 $('format-clear').onclick=()=>apply({bold:null,italic:null,underline:null,font:null,color:null,highlight:null});
 // Keep the source selection while clicking the toolbar, like a word processor.
 document.querySelector('.text-format-toolbar').addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.format-palette-wrap,.format-palette'))close()});
 document.querySelectorAll('.format-palette').forEach(el=>el.addEventListener('mousedown',e=>e.preventDefault()));
 window.addEventListener('prompter-editor-palettes-close',close);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();return}if(document.activeElement===editor&&(e.metaKey||e.ctrlKey)&&!e.altKey&&!e.shiftKey&&['KeyB','KeyI','KeyU'].includes(e.code)){e.preventDefault();toggle(({KeyB:'bold',KeyI:'italic',KeyU:'underline'})[e.code])}});
 editor.addEventListener('beforeinput',e=>{before={text:editor.value,start:editor.selectionStart,end:editor.selectionEnd,inputType:e.inputType,id:scenario().id}});
 document.addEventListener('selectionchange',()=>{if($('editor-dialog').open)render()});
 function applyLine(patch){
  const {start}=selection(),text=scenario().text;
  const from=start===0?0:text.lastIndexOf('\n',start-1)+1;
  const next=text.indexOf('\n',start);
  apply(patch,{start:from,end:next<0?text.length:next});
 }
 return {render,applyLine,updateText(text){const s=scenario();s.formats=F.rebase(s.text,text,s.formats||[],B.inputRange(s.text,text,before?.id===s.id?before:null));before=null}};
}};
