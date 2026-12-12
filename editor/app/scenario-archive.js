/* DeepSeek draft reviewed: current is an ID, validation is boolean, protected IDs use a Set. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterArchive=api})(globalThis,()=>{
 'use strict';
 const periods={off:0,day:86400000,week:7*86400000,month:30*86400000},time=v=>Number.isSafeInteger(v)&&v>0;
 function validMetadata(library){return !!library&&Array.isArray(library.items)&&(library.archivePolicy===undefined||Object.hasOwn(periods,library.archivePolicy))&&library.items.every(s=>s&&typeof s==='object'&&!Array.isArray(s)&&!(s.pinned&&s.archivedAt!==undefined)&&['archivedAt','lastActivityAt'].every(k=>s[k]===undefined||time(s[k])))}
 function migrate(library,now){let changed=false;if(library.archivePolicy===undefined){library.archivePolicy='off';changed=true}for(const s of library.items)if(s.lastActivityAt===undefined){s.lastActivityAt=now;changed=true}return changed}
 function archive(item,now){if(item.pinned)throw Error('Сначала открепите сценарий');if(!time(now))throw Error('Некорректное время архивации');item.archivedAt=now;return item}
 function restore(item,now){if(!time(now))throw Error('Некорректное время восстановления');delete item.archivedAt;item.lastActivityAt=now;return item}
 function collect(library,now,protectedIds=[]){
  const age=periods[library.archivePolicy];if(!age||!time(now))return [];
  const protectedSet=new Set([library.current,...protectedIds]),moved=[];
  for(const s of library.items)if(!s.archivedAt&&!s.pinned&&!protectedSet.has(s.id)&&time(s.lastActivityAt)&&now-s.lastActivityAt>=age){archive(s,now);moved.push(s.id)}
  return moved;
 }
 return {validMetadata,migrate,archive,restore,collect};
});
