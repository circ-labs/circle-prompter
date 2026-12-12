/* Annotations share conservative UTF-16 anchors with bookmarks, never embed HTML. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./bookmarks.js'):root.PrompterBookmarks,typeof module==='object'&&module.exports?require('./text-formats.js'):root.PrompterTextFormats);if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterAnnotations=api})(globalThis,(B,F)=>{
 'use strict';
 const colors=['#60a5fa','#4ade80','#fbbf24','#fb7185','#c084fc','#22d3ee','#ffffff'];
 const directionLabels={'pause-short':'Короткая пауза','pause-long':'Длинная пауза',emphasis:'Логический акцент','intonation-up':'Повысить интонацию','intonation-down':'Понизить интонацию'};
 const kinds=['role','cue','divider',...Object.keys(directionLabels)],isDirection=m=>Object.hasOwn(directionLabels,typeof m==='string'?m:m.kind);
 const bounded=m=>['role','emphasis'].includes(m.kind)&&m.end!==undefined;
 const valid=list=>list===undefined||B.valid(list)&&list.every(m=>kinds.includes(m.kind)&&colors.includes(m.color)&&(m.after===undefined||typeof m.after==='boolean')&&(m.kind!=='emphasis'||bounded(m))&&(m.end===undefined&&m.end_quote===undefined||bounded(m)&&!m.after&&Number.isInteger(m.end)&&m.end>m.start&&m.end<=2000000&&typeof m.end_quote==='string'&&m.end_quote.length>0&&m.end_quote.length<=160));
 function normalize(text,list=[]){return B.normalize(text,list).map(m=>({...m,orphaned:m.orphaned||bounded(m)&&(m.end>text.length||!B.boundary(text,m.end)||text.slice(m.end-m.end_quote.length,m.end)!==m.end_quote)}))}
 function canonicalize(text,list){const clean=t=>t.replace(/\r\n?/g,'\n');if(clean(text)===text)return {annotations:list};const c=B.canonicalize(text,list);return {annotations:c.bookmarks?.map((m,i)=>bounded(m)?{...m,end:list[i].end<=text.length?clean(text.slice(0,list[i].end)).length:list[i].end,end_quote:clean(m.end_quote)}:m)}}
 function createRange(text,start,end,label,id,color,kind='role'){
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>text.length||!B.boundary(text,start)||!B.boundary(text,end)||!text.slice(start,end).trim())throw Error('Выделите нужные слова.');
  const m=createPoint(text,start,label,id,kind,color);let first=Math.min(end,start+160),last=Math.max(start,end-160);if(!B.boundary(text,first))first--;if(!B.boundary(text,last))last++;
  if(!text.slice(start,first).trim())throw Error('Начните выделение роли с текста.');
  return {...m,start,quote:text.slice(start,first),after:undefined,end,end_quote:text.slice(last,end)};
 }
 function rebase(oldText,text,list=[],range){
  const normal=B.rebase(oldText,text,list,range);
  return normal.map((m,i)=>{const old=list[i];if(!bounded(old)||old.orphaned)return m;const spans=F.rebase(oldText,text,[{start:old.start,end:old.end,bold:true}],range);if(!spans.length)return {...m,orphaned:true};try{return createRange(text,spans[0].start,spans.at(-1).end,m.label,m.id,m.color,m.kind)}catch{return {...m,orphaned:true}}});
 }
 function create(text,start,label,id,kind,color,selectionEnd){
  if(kind==='emphasis'||kind==='role'&&selectionEnd>start)return createRange(text,start,selectionEnd,label,id,color,kind);
  return createPoint(text,start,label,id,kind,color);
 }
 function createPoint(text,start,label,id,kind,color){
  if(!kinds.includes(kind)||!colors.includes(color))throw Error('Выберите вид и цвет метки.');
  if(!Number.isInteger(start)||start<0||start>text.length||!text.trim())throw Error('Поставьте курсор в нужное место текста.');
  if(!B.boundary(text,start))start--;
  let end=Math.min(text.length,start+160);if(!B.boundary(text,end))end--;
  const newline=text.indexOf('\n',start);if(newline>start)end=Math.min(end,newline);
  let anchor=start,quote=text.slice(start,end),after=false;
  if(!quote.trim()){
   anchor=start;while(anchor>0&&start-anchor<160){anchor--;if(!B.boundary(text,anchor))anchor--;if(!/\s/u.test(text[anchor]))break}
   quote=text.slice(anchor,start);after=true;
  }
  if(!quote.trim())throw Error('Поставьте курсор рядом с текстом.');
  let name=(label||({role:'Диктор',cue:'Пауза',divider:'Разделитель',...directionLabels})[kind]).trim(),cap=Math.min(80,name.length);if(!B.boundary(name,cap))cap--;name=name.slice(0,cap);
  return {id,label:name,start:anchor,quote,orphaned:false,kind,color,...(after?{after:true}:{})};
 }
 function merge(text,existing=[],incoming=[],makeId=()=>crypto.randomUUID()){
  const annotations=normalize(text,existing);let added=0;
  for(const m of normalize(text,incoming)){
   if(annotations.some(x=>['label','start','quote','orphaned','kind','color','after','end','end_quote'].every(k=>x[k]===m[k])))continue;
   if(annotations.length>=B.max)throw Error('В сценарии может быть не больше 100 меток и ролей.');
   annotations.push({...m,id:annotations.some(x=>x.id===m.id)?makeId():m.id});added++;
  }
  return {annotations,added};
 }

 const forwardGlue = /(?<![\p{L}\p{M}\p{N}_./@-])(?:в|во|без|до|для|за|из|из-за|из-под|к|ко|на|над|о|об|обо|от|по|под|при|про|с|со|у|а|и|но|да|не|ни)[ \u00a0\u202f]+(?=[«„“"'([{]*[\p{L}\p{N}])/giu;
 const backwardGlue = /(?<=[\p{L}\p{M}\p{N}»”"')\]])[ \u00a0\u202f]+(?=(?:б|бы|ж|же|ли|ль)(?![\p{L}\p{M}\p{N}_-]))/giu;
 const initialsGlue = /(?<![\p{L}\p{M}\p{N}_./@-])(?:[А-ЯЁA-Z]\.[ \u00a0\u202f]*){1,2}(?=[А-ЯЁA-Z][\p{L}\p{M}])/gu;
 const unitsGlue = /(?<=\p{N})[ \u00a0\u202f]+(?=(?:%|‰|₽|€|\$|°[CСF]?|км\/ч|м\/с|км|см|мм|м[²³]?|га|кг|мг|г|т|мл|л|ч|мин|сек|мс|с|млн|млрд|руб|Гц|кГц|МГц|ГГц|Вт|кВт|МВт|КБ|МБ|ГБ|ТБ|km\/h|m\/s|km|cm|mm|kg|mg|ml|sec|min|ms|Hz|kHz|MHz|GHz|kW|MB|GB|TB)(?![\p{L}\p{M}\p{N}_-]))/gu;
 const joinSpaces = chunk=>chunk.replace(/ /g,'\u00a0');

 // Conservative, locally generated suggestions; never add punctuation to the source.
 function suggestDirection(text){
  const result=[],mask=new Uint8Array(text.length);let closing=null;
  const quotes={'«':'»','“':'”','„':'“','"':'"'};
  for(let i=0;i<text.length;i++){
   if(closing){mask[i]=1;if(text[i]===closing)closing=null;}
   else if(quotes[text[i]]){closing=quotes[text[i]];mask[i]=1;}
  }
  let clause=0,sentence=0;const first=text.search(/\S/u),last=text.trimEnd().length;
  for(const m of text.matchAll(/\n[ \t]*\n+|[,;.!?\n]/gu)){
   const i=m.index,end=i+m[0].length,ch=m[0][0];if(mask[i])continue;
   if((ch===','||ch==='.')&&/\d/u.test(text[i-1]||'')&&/\d/u.test(text[i+1]||''))continue;
   if(ch==='.'&&/(?:^|\s)(?:[А-ЯЁA-Z]|г|ул|др|т|е|д|п|см|рис)\s*$/u.test(text.slice(Math.max(0,i-12),i)))continue;
   const words=(text.slice(clause,i).match(/[\p{L}\p{N}]+/gu)||[]).length;
   if(ch===','&&words>=7&&/\s/u.test(text[end]||''))result.push({kind:'pause-short',start:end});
   if(ch===';'&&words>=3)result.push({kind:'pause-long',start:end});
   if(m[0].length>1&&ch==='\n'&&first>=0&&first<i&&end<last&&!(result.at(-1)?.kind.startsWith('pause')&&result.at(-1)?.start===i))result.push({kind:'pause-long',start:i});
   if(ch==='?'){
    const fragment=text.slice(sentence,i),at=fragment.search(/\S/u),body=fragment.trim();
    if(at>=0&&body.length<=100&&!/^(?:что|где|когда|кто|как|почему|зачем|какой|сколько)(?![\p{L}\p{M}])/iu.test(body)&&!/[;,]/u.test(body)&&!mask[sentence+at])result.push({kind:'intonation-up',start:sentence+at});
   }
   clause=end;if(/[.!?\n]/u.test(ch))sentence=end;
  }
  for(const m of text.matchAll(/(?<![\p{L}\p{N}])(?:главное|важно|ключевой момент)[ \t]*(?:[:—–])[ \t]+([\p{L}\p{M}]+(?:[ \t]+[\p{L}\p{M}]+){0,2})/giu)){
   const start=m.index+m[0].length-m[1].length,end=start+m[1].length;
   if(!mask[m.index]&&!mask[start])result.push({kind:'emphasis',start,end});
  }
  return result.sort((a,b)=>a.start-b.start||a.kind.localeCompare(b.kind));
 }

 function readerText(text, boundaries = []){
  // Only replace spaces one-for-one in the rendered copy. Ranges, roles and
  // speech matching still use offsets from the original UTF-16 scenario.
  return [...boundaries,text.length].map((end,i)=>text.slice(boundaries[i-1]??0,end)
   .replace(forwardGlue,joinSpaces)
   .replace(backwardGlue,joinSpaces)
   .replace(initialsGlue,joinSpaces)
   .replace(unitsGlue,joinSpaces)).join('');
 }

 function render(element,text,list=[],formats=[],options={}){
  element._prompterText=text;
  const active=normalize(text,list).filter(m=>!m.orphaned&&(options.showDirection!==false||!isDirection(m))).sort((a,b)=>a.start-b.start);
  const styles=F.normalize(text,formats);
  const marks=new Map();for(const m of active){const at=m.start+(m.after?m.quote.length:0);if(!marks.has(at))marks.set(at,[]);marks.get(at).push(m)}
  const renderedText=options.readerTypography?readerText(text,[...marks.keys()].sort((a,b)=>a-b)):text;
  if(!active.length&&!styles.length){element.textContent=renderedText;return}
  const points=[...new Set([0,text.length,...marks.keys(),...active.filter(bounded).map(m=>m.end),...styles.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b);
  const fragment=document.createDocumentFragment();let roleColor=null,roleName=null,j=0;
  for(let i=0;i<points.length;i++){
   const position=points[i];
   for(const m of marks.get(position)||[]){
    const decoration=document.createElement('span');decoration.className='script-'+m.kind;decoration.dataset.scriptDecoration=m.kind;decoration.dataset.annotationId=m.id;decoration.setAttribute('contenteditable','false');decoration.style.setProperty('--annotation-color',m.color);decoration.setAttribute('aria-label',m.label);
    if(isDirection(m)){decoration.classList.add('script-direction');decoration.textContent=({'pause-short':'/','pause-long':'//',emphasis:'◆','intonation-up':'↑','intonation-down':'↓'})[m.kind];decoration.title=m.label;}
    else if(m.kind==='divider'){
     decoration.setAttribute('role','separator');
     if(m.color==='#ffffff')decoration.classList.add('script-divider-neutral');
    }
    else{
     if(m.kind==='cue'&&m.color==='#ffffff')decoration.classList.add('script-cue-neutral');
     decoration.textContent=m.label;
    }
    if(m.kind==='role'&&!bounded(m)){roleColor=m.color;roleName=m.label}if(options.roleFocus&&m.kind==='role'&&m.label!==options.roleFocus)decoration.style.opacity='.3';fragment.append(decoration);
   }
   const end=points[i+1];if(end===undefined||end<=position)continue;
   while(j<styles.length&&styles[j].end<=position)j++;
   const role=active.filter(m=>m.kind==='role'&&bounded(m)&&m.start<=position&&position<m.end).sort((a,b)=>list.findIndex(m=>m.id===a.id)-list.findIndex(m=>m.id===b.id)).at(-1);
   const accent=active.find(m=>m.kind==='emphasis'&&m.start<=position&&position<m.end);
   const f=styles[j]?.start<=position?styles[j]:{},span=document.createElement('span');span.className='script-run';span.dataset.scriptStart=String(position);span.textContent=renderedText.slice(position,end);
   span.dataset.readingRole=role?.label||roleName||'';if(options.roleFocus&&span.dataset.readingRole!==options.roleFocus)span.style.opacity='.3';
   if(f.color||role||roleColor){
    span.style.color=f.color||role?.color||roleColor;
    if(element.id==='editor')span.style.setProperty('--editor-script-color',span.style.color);
   }
   if(role){span.dataset.roleRange=role.id;span.style.setProperty('--annotation-color',role.color);span.style.backgroundColor='color-mix(in srgb, '+role.color+' 18%, transparent)'}
   if(f.font)span.style.fontFamily=f.font;if(f.underline)span.style.textDecoration='underline';if(f.bold)span.style.fontWeight='800';if(f.italic)span.style.fontStyle='italic';
   if(f.highlight){span.style.backgroundColor=f.highlight;if(!f.color)span.style.color='#0b1220';span.style.boxDecorationBreak='clone';span.style.webkitBoxDecorationBreak='clone'}
   if(accent){span.classList.add('script-emphasized');span.style.setProperty('--direction-color',accent.color);}
   fragment.append(span);
  }
  element.replaceChildren(fragment);
 }
 function sourceRanges(element,start,end){
  const text=element._prompterText??element.textContent;
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>text.length||!B.boundary(text,start)||!B.boundary(text,end))return [];
  const runs=element.querySelectorAll('.script-run[data-script-start]');
  const ranges=[];
  for(const run of runs.length?runs:[element]){
   const node=run.firstChild,base=run===element?0:Number(run.dataset.scriptStart);
   if(node?.nodeType!==3)continue;
   const from=Math.max(0,start-base),to=Math.min(node.length,end-base);
   if(from>=to)continue;
   const range=element.ownerDocument.createRange();
   range.setStart(node,from);range.setEnd(node,to);ranges.push(range);
  }
  return ranges;
 }
 return {max:B.max,colors,kinds,valid,bounded,createRange,normalize,canonicalize,rebase,create,merge,readerText,render,sourceRanges,isDirection,directionLabels,suggestDirection};
});
