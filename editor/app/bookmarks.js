(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterBookmarks=api})(globalThis,()=>{
 'use strict';
 const max=100,clamp=(n,length)=>Math.max(0,Math.min(length,n));
 const boundary=(text,n)=>n===0||n===text.length||!(text.charCodeAt(n)>=0xdc00&&text.charCodeAt(n)<=0xdfff&&text.charCodeAt(n-1)>=0xd800&&text.charCodeAt(n-1)<=0xdbff);
 function valid(list){return list===undefined||Array.isArray(list)&&list.length<=max&&new Set(list.map(m=>m?.id)).size===list.length&&list.every(m=>m&&typeof m.id==='string'&&m.id.length>0&&m.id.length<=128&&new TextEncoder().encode(m.id).length<=128&&typeof m.label==='string'&&m.label.trim().length>0&&m.label.length<=80&&Number.isInteger(m.start)&&m.start>=0&&m.start<=2000000&&typeof m.quote==='string'&&m.quote.trim().length>0&&m.quote.length<=160&&typeof m.orphaned==='boolean')}
 function normalize(text,list=[]){return list.map(m=>({...m,start:clamp(m.start,text.length),orphaned:m.orphaned||!boundary(text,m.start)||text.slice(m.start,m.start+m.quote.length)!==m.quote}))}
 function canonicalize(text,list){
  const clean=text.replace(/\r\n?/g,'\n');if(clean===text)return {text,bookmarks:list};
  const mapped=list===undefined?undefined:normalize(text,list).map(m=>({...m,start:text.slice(0,m.start).replace(/\r\n?/g,'\n').length,quote:m.quote.replace(/\r\n?/g,'\n')}));
  return {text:clean,bookmarks:mapped===undefined?undefined:normalize(clean,mapped)};
 }
 function create(text,start,end,label,id){
  if(!Number.isInteger(start)||start<0||start>=text.length)throw Error('Выделите фрагмент или поставьте курсор перед ним.');
  if(!boundary(text,start))start--;
  let limit=Math.min(text.length,Math.max(start+1,end>start?end:text.indexOf('\n',start)<0?text.length:text.indexOf('\n',start)));
  if(!boundary(text,limit))limit++;
  while(start<limit&&/\s/u.test(text[start]))start++;
  if(start>=limit)throw Error('Выделите фрагмент с текстом.');
  let stop=Math.min(limit,start+160);if(!boundary(text,stop))stop--;
  const quote=text.slice(start,stop);let name=(label||'').trim()||quote.replace(/\s+/g,' ').trim();
  let cap=Math.min(name.length,80);if(!boundary(name,cap))cap--;name=name.slice(0,cap);
  return {id,label:name,start,quote,orphaned:false};
 }
 function inputRange(oldText,newText,event){
  if(!event||event.text!==oldText)return null;
  let {start,end,inputType}=event;const deleted=oldText.length-newText.length;
  if(start===end&&deleted>0){if(inputType?.endsWith('Backward'))start-=deleted;else if(inputType?.endsWith('Forward'))end+=deleted;else return null}
  return {start,end};
 }
 function rebase(oldText,newText,list,range=null){
  if(oldText===newText)return normalize(newText,list);
  let a=range?.start,b=range?.end,c;
  const exact=Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=a&&b<=oldText.length&&boundary(oldText,a)&&boundary(oldText,b)&&(c=newText.length-(oldText.length-b))>=a&&boundary(newText,a)&&boundary(newText,c)&&newText.slice(0,a)===oldText.slice(0,a)&&newText.slice(c)===oldText.slice(b);
  if(!exact){
   a=0;while(a<Math.min(oldText.length,newText.length)&&oldText[a]===newText[a])a++;
   while(a>0&&(!boundary(oldText,a)||!boundary(newText,a)))a--;
   b=oldText.length;c=newText.length;while(b>a&&c>a&&oldText[b-1]===newText[c-1]){b--;c--}
   while(!boundary(oldText,b)||!boundary(newText,c)){b++;c++}
  }
  return normalize(oldText,list).map(m=>{
   const ambiguous=!exact&&oldText.indexOf(m.quote)!==oldText.lastIndexOf(m.quote);
   let start=m.start,orphaned=m.orphaned||ambiguous;
   if(!orphaned){if(m.start>=b)start+=c-b;else if(m.start+m.quote.length>a)orphaned=true}
   start=clamp(start,newText.length);
   return {...m,start,orphaned:orphaned||!boundary(newText,start)||newText.slice(start,start+m.quote.length)!==m.quote};
  });
 }
 function merge(text,existing=[],incoming=[],makeId=()=>crypto.randomUUID()){
  const result=normalize(text,existing);let added=0;
  for(const m of normalize(text,incoming)){
   if(result.some(x=>x.label===m.label&&x.start===m.start&&x.quote===m.quote&&x.orphaned===m.orphaned))continue;
   if(result.length>=max)throw Error('В сценарии может быть не больше 100 закладок.');
   result.push({...m,id:result.some(x=>x.id===m.id)?makeId():m.id});added++;
  }
  return {bookmarks:result,added};
 }
 function measure(element,offset,scale=1){
  const text=element._prompterText??element.textContent;
  if(!Number.isInteger(offset)||offset<0||offset>=text.length||!boundary(text,offset)||!Number.isFinite(scale)||scale<=0)throw Error('Фрагмент недоступен для перехода.');
  let start=offset;while(start<text.length&&/\s/u.test(text[start]))start++;
  if(start===text.length)start=offset;
  let end=start+1;if(!boundary(text,end))end++;
  const runs=[...element.querySelectorAll('.script-run[data-script-start]')];
  const run=runs.find(r=>start>=Number(r.dataset.scriptStart)&&start<Number(r.dataset.scriptStart)+r.textContent.length);
  const node=run?run.firstChild:element.firstChild,base=run?Number(run.dataset.scriptStart):0;
  if(!node||node.nodeType!==3)throw Error('Фрагмент недоступен для перехода.');
  const range=document.createRange();range.setStart(node,start-base);range.setEnd(node,Math.min(text.length,end)-base);
  const rect=range.getBoundingClientRect(),box=element.getBoundingClientRect(),line=parseFloat(getComputedStyle(element).lineHeight);
  if(!run){const y=(rect.top-box.top)/scale;return Math.max(0,Number.isFinite(line)&&line>0?Math.round(y/line)*line:y)}
  // Inline badges and separators change line origins; measure glyph leading once
  // with an untransformed font probe instead of quantizing against the whole page.
  const style=getComputedStyle(run||element),probe=document.createElement('div');
  Object.assign(probe.style,{position:'absolute',visibility:'hidden',pointerEvents:'none',left:'-10000px',top:'0',margin:'0',padding:'0',border:'0',fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,fontStyle:style.fontStyle,lineHeight:style.lineHeight});probe.textContent='M';document.body.append(probe);
  try{const pr=document.createRange();pr.selectNodeContents(probe);const leading=pr.getBoundingClientRect().top-probe.getBoundingClientRect().top;return Math.max(0,(rect.top-box.top)/scale-leading)}finally{probe.remove()}
 }
 return {max,valid,boundary,normalize,canonicalize,create,inputRange,rebase,merge,measure};
});
