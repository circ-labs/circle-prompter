/* Pure reading calculations; DeepSeek draft reviewed and the ramp integral corrected. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterReadingTools=api})(globalThis,()=>{
 'use strict';
 const numeric=(v,min=0)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min)throw Error('Некорректное число');return v};
 const area=(t,r)=>r?Math.min(t,r)**2/(2*r)+Math.max(0,t-r):t;
 function distance(speed,seconds,age=0,ramp=0){[speed,seconds,age,ramp].forEach(v=>numeric(v));return speed*(area(age+seconds,ramp)-area(age,ramp))}
 function durationForDistance(length,speed,ramp=0,age=0){numeric(length);numeric(speed,Number.MIN_VALUE);numeric(ramp);numeric(age);const a=area(age,ramp)+length/speed;return (ramp&&a<ramp/2?Math.sqrt(2*ramp*a):a+ramp/2)-age}
 function tempo(text,seconds){numeric(seconds,Number.MIN_VALUE);const words=(text.match(/[\p{L}\p{N}\p{M}]+(?:[-’'][\p{L}\p{N}\p{M}]+)*/gu)||[]).length;return {words,wpm:words*60/seconds}}
 function stressed(text,start,end){
  if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>text.length)throw Error('Выделите гласную, на которую падает ударение.');
  const vowels=[...text.slice(start,end).matchAll(/[аеёиоуыэюяaeiouy]/giu)];
  if(vowels.length!==1)throw Error('Выделите одну гласную, на которую падает ударение.');
  const at=start+vowels[0].index+1;
  return {text:text[at]==='\u0301'?text:text.slice(0,at)+'\u0301'+text.slice(at),at};
 }
 return {distance,durationForDistance,tempo,stressed};
});
