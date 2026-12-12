/* Persistent checkpoints are distinct from the immediate undo/redo stack. */
(function(root,factory){const api=factory(typeof module==='object'&&module.exports?require('./bookmarks.js'):root.PrompterBookmarks,typeof module==='object'&&module.exports?require('./annotations.js'):root.PrompterAnnotations,typeof module==='object'&&module.exports?require('./text-formats.js'):root.PrompterTextFormats);if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterVersions=api})(globalThis,(B,A,F)=>{
 'use strict';
 const max=20,byteLimit=8_000_000,bytes=x=>new TextEncoder().encode(JSON.stringify(x)).length,clone=x=>JSON.parse(JSON.stringify(x));
 const capture=s=>({title:s.title,text:s.text,bookmarks:clone(s.bookmarks||[]),annotations:clone(s.annotations||[]),formats:clone(s.formats||[])});
 const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
 const same=(a,b)=>a.title===b.title&&a.text===b.text&&['bookmarks','annotations','formats'].every(k=>JSON.stringify(stable(a[k]||[]))===JSON.stringify(stable(b[k]||[])));
 function valid(list){return list===undefined||Array.isArray(list)&&list.length<=max&&new Set(list.map(v=>v?.id)).size===list.length&&list.every(v=>v&&Object.keys(v).every(k=>['id','at','kind','label','title','text','bookmarks','annotations','formats'].includes(k))&&typeof v.id==='string'&&v.id.length>0&&new TextEncoder().encode(v.id).length<=128&&Number.isSafeInteger(v.at)&&v.at>0&&v.at<=8_640_000_000_000_000&&['auto','manual','restore'].includes(v.kind)&&typeof v.label==='string'&&v.label.length<=120&&typeof v.title==='string'&&v.title.length<=250&&typeof v.text==='string'&&new TextEncoder().encode(v.text).length<=2_000_000&&B.valid(v.bookmarks)&&A.valid(v.annotations)&&F.valid(v.formats));}
 function totalBytes(items){return items.reduce((n,s)=>n+bytes(s.versions||[]),0)}
 function create(items,{budget=byteLimit,clock=Date.now,makeId=()=>crypto.randomUUID()}={}){
  const tracked=new WeakMap();
  function sync(s){tracked.set(s,{last:capture(s),typing:false,at:0,checkpointAt:0});}
  function add(s,snapshot,kind,label='',protect=null){
   const old=s.versions||[];
   const existing=old.find(v=>same(v,snapshot));
   // An explicit name is useful even when the content is already saved.
   if(existing&&kind==='auto')return existing;
   if(existing&&kind==='restore'&&existing.kind!=='auto')return existing;
   let name=String(label).trim();const cap=Math.min(120,name.length);name=name.slice(0,B.boundary(name,cap)?cap:cap-1);
   const version={...capture(snapshot),id:makeId(),at:clock(),kind,label:name};
   const rows=old.filter(v=>!(kind==='restore'&&v===existing&&v.id!==protect));rows.unshift(version);
   let used=totalBytes(items())-bytes(old)+bytes(rows);
   while(rows.length>max||used>budget){
    const i=rows.findLastIndex(v=>v.id!==version.id&&v.id!==protect&&v.kind==='auto');
    if(i<0)throw Error('История заполнена. Удалите ненужную версию или скачайте резервную копию.');
    rows.splice(i,1);used=totalBytes(items())-bytes(old)+bytes(rows);
   }
   s.versions=rows;return version;
  }
  function observe(s,{typing=false,reason='Перед изменением'}={}){
   const row=tracked.get(s),now=clock();if(!row){sync(s);return null;}
   if(same(row.last,s))return null;
   let error=null;
   if(!typing||!row.typing||now-row.at>=45_000||now-row.checkpointAt>=300_000){
    try{add(s,row.last,'auto',reason);row.checkpointAt=now;}catch(e){error=e.message;}
   }
   row.last=capture(s);row.typing=typing;row.at=now;return error;
  }
  function checkpoint(s,label){const v=add(s,s,'manual',label||'Сохранённая версия');sync(s);return v;}
  function restore(s,id){
   const v=(s.versions||[]).find(x=>x.id===id);if(!v)throw Error('Версия не найдена.');
   if(same(s,v))return false;
   add(s,s,'restore','Перед восстановлением',id);
   Object.assign(s,capture(v));sync(s);return true;
  }
  function remove(s,id){s.versions=(s.versions||[]).filter(v=>v.id!==id);}
  return {sync,observe,checkpoint,restore,remove};
 }
 function merge(existing=[],incoming=[],makeId=()=>crypto.randomUUID()){
  const rows=clone(existing);let added=0;
  for(const v of incoming){const current=rows.find(x=>x.id===v.id);if(current&&current.at===v.at&&current.kind===v.kind&&current.label===v.label&&same(current,v))continue;
   if(rows.length>=max)throw Error('Объединение превысит лимит истории сценария (20).');
   rows.push({...clone(v),id:current?makeId():v.id});added++;
  }
  rows.sort((a,b)=>b.at-a.at);return {versions:rows,added};
 }

 // Lossless token comparison. First anchor on unchanged lines, then compare
 // the words in each changed block. A shared DP budget bounds huge documents.
 const words=t=>t.match(/\s+|[\p{L}\p{N}\p{M}_]+|[^\s\p{L}\p{N}\p{M}_]/gu)||[];
 const lines=t=>t.match(/[^\n]*\n|[^\n]+$/gu)||[];
 function diff(before,after,maxCells=1_000_000){
  const result=[];let budget=maxCells;
  function emit(type,text){if(!text)return;const last=result.at(-1);if(last?.type===type)last.text+=text;else result.push({type,text});}
  function compare(a,b,write){
   let p=0,s=0;while(p<a.length&&p<b.length&&a[p]===b[p])p++;
   while(s<a.length-p&&s<b.length-p&&a[a.length-1-s]===b[b.length-1-s])s++;
   write('equal',a.slice(0,p).join(''));
   const left=a.slice(p,a.length-s),right=b.slice(p,b.length-s),n=left.length,m=right.length,cells=(n+1)*(m+1);
   if(!n||!m||cells>budget){write('delete',left.join(''));write('insert',right.join(''));}
   else{
    budget-=cells;const w=m+1,dp=new Uint32Array(cells);
    for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)dp[i*w+j]=left[i]===right[j]?1+dp[(i+1)*w+j+1]:Math.max(dp[(i+1)*w+j],dp[i*w+j+1]);
    let i=0,j=0;while(i<n||j<m){if(i<n&&j<m&&left[i]===right[j]){write('equal',left[i++]);j++;}else if(i<n&&(j===m||dp[(i+1)*w+j]>=dp[i*w+j+1]))write('delete',left[i++]);else write('insert',right[j++]);}
   }
   write('equal',s?a.slice(a.length-s).join(''):'');
  }
  let removed='',added='';
  function flush(){if(removed||added){compare(words(removed),words(added),emit);removed=added='';}}
  compare(lines(before),lines(after),(type,text)=>{if(type==='equal'){flush();emit(type,text);}else if(type==='delete')removed+=text;else added+=text;});flush();
  return result;
 }
 return {max,byteLimit,bytes,valid,totalBytes,capture,same,create,diff,merge};
});
