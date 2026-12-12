(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./bookmarks.js'):root.PrompterBookmarks);if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterTextFormats=api})(globalThis,B=>{
 'use strict';
 const max=2000,colors=['#60a5fa','#4ade80','#fbbf24','#fb7185','#c084fc','#22d3ee','#ffffff'],fonts=['Arial','Georgia','Verdana'],keys=['bold','italic','underline','font','color','highlight'];
 const props=r=>Object.fromEntries(keys.filter(k=>r[k]!==undefined&&r[k]!==false&&r[k]!==null).map(k=>[k,r[k]]));
 const same=(a,b)=>keys.every(k=>a[k]===b[k]);
 function valid(list){if(list===undefined)return true;if(!Array.isArray(list)||list.length>max)return false;let end=0;for(const r of list){if(!r||typeof r!=='object'||!Number.isInteger(r.start)||!Number.isInteger(r.end)||r.start<end||r.start<0||r.end<=r.start||r.end>2000000||Object.keys(r).some(k=>!['start','end',...keys].includes(k))||['bold','italic','underline'].some(k=>r[k]!==undefined&&typeof r[k]!=='boolean')||['color','highlight'].some(k=>r[k]!==undefined&&!colors.includes(r[k]))||r.font!==undefined&&!fonts.includes(r.font)||!Object.keys(props(r)).length)return false;end=r.end}return true}
 function coalesce(list){const out=[];for(const r of list){if(r.end<=r.start||r.font!==undefined&&!fonts.includes(r.font)||!Object.keys(props(r)).length)continue;const last=out.at(-1);if(last&&last.end===r.start&&same(last,r))last.end=r.end;else out.push({start:r.start,end:r.end,...props(r)})}if(out.length>max)throw Error('Слишком много отдельных выделений — объедините или очистите часть оформления.');return out}
 function normalize(text,list=[]){return coalesce(list.map(r=>{let start=Math.min(text.length,r.start),end=Math.min(text.length,r.end);if(!B.boundary(text,start))start++;if(!B.boundary(text,end))end--;return {start,end,...props(r)}}))}
 function canonicalize(text,list){if(list===undefined)return {formats:undefined};const clean=t=>t.replace(/\r\n?/g,'\n');return {formats:normalize(clean(text),normalize(text,list).map(r=>({...r,start:clean(text.slice(0,r.start)).length,end:clean(text.slice(0,r.end)).length})))}}
 function apply(text,list,start,end,patch){
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>text.length||end<=start||!B.boundary(text,start)||!B.boundary(text,end))throw Error('Выделите слова в тексте.');
  if(Object.entries(patch).some(([k,v])=>!keys.includes(k)||(v!==null&&(['bold','italic','underline'].includes(k)?typeof v!=='boolean':k==='font'?!fonts.includes(v):!colors.includes(v)))))throw Error('Некорректное оформление.');
  const base=normalize(text,list),points=[...new Set([start,end,...base.flatMap(r=>[r.start,r.end])])].sort((a,b)=>a-b),out=[];let j=0;
  for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1];while(j<base.length&&base[j].end<=a)j++;const p=base[j]?.start<=a?props(base[j]):{};if(a>=start&&b<=end)for(const [k,v] of Object.entries(patch)){if(v===null||v===false)delete p[k];else p[k]=v}out.push({start:a,end:b,...p})}return coalesce(out);
 }
 function covered(list,start,end,key){if(end<=start)return false;let at=start;for(const r of list){if(r.end<=at)continue;if(r.start>at||!r[key])return false;at=Math.min(end,r.end);if(at===end)return true}return false}
 function rebase(oldText,text,list=[],range){
  if(oldText===text)return normalize(text,list);
  let a=range?.start,b=range?.end,c=text.length-(oldText.length-b);
  if(!(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>=a&&b<=oldText.length&&c>=a&&B.boundary(oldText,a)&&B.boundary(oldText,b)&&B.boundary(text,a)&&B.boundary(text,c)&&text.slice(0,a)===oldText.slice(0,a)&&text.slice(c)===oldText.slice(b))){
   a=0;while(a<Math.min(text.length,oldText.length)&&text[a]===oldText[a])a++;while(a>0&&(!B.boundary(text,a)||!B.boundary(oldText,a)))a--;
   b=oldText.length;c=text.length;while(b>a&&c>a&&oldText[b-1]===text[c-1]){b--;c--}while(!B.boundary(oldText,b)||!B.boundary(text,c)){b++;c++}
  }
  const base=normalize(oldText,list),delta=c-b,inherited=base.find(r=>r.start<=a&&a<r.end)||base.find(r=>r.start<a&&r.end===a),out=[];
  for(const r of base){if(r.start<a)out.push({...r,end:Math.min(a,r.end)});if(r.end>b)out.push({...r,start:Math.max(b,r.start)+delta,end:r.end+delta})}
  if(c>a&&inherited)out.push({start:a,end:c,...props(inherited)});out.sort((a,b)=>a.start-b.start);return normalize(text,out);
 }
 function merge(text,existing=[],incoming=[]){let formats=normalize(text,existing);for(const r of normalize(text,incoming))formats=apply(text,formats,r.start,r.end,props(r));return {formats,added:JSON.stringify(formats)===JSON.stringify(normalize(text,existing))?0:incoming.length}}
 return {max,colors,fonts,keys,props,valid,normalize,canonicalize,apply,covered,rebase,merge};
});
