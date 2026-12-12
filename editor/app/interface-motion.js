(() => {
 'use strict';
 const key='teleprompter-interface-motion-v1';
 const toggle=document.getElementById('interface-motion');
 const system=matchMedia('(prefers-reduced-motion: reduce)');
 const note=document.getElementById('interface-motion-system');
 let allowed=true;
 try{allowed=localStorage.getItem(key)!=='off'}catch{}
 const enabled=()=>allowed&&!system.matches;
 let lastEnabled;
 function apply(){
  if(toggle){
   toggle.checked=allowed;
   if(system.matches&&note)toggle.setAttribute('aria-describedby',note.id);
   else toggle.removeAttribute('aria-describedby');
  }
  if(note)note.hidden=!system.matches;
  const current=enabled();
  document.body.dataset.interfaceMotion=current?'on':'off';
  if(current!==lastEnabled){
   lastEnabled=current;
   window.dispatchEvent(new CustomEvent('prompter-interface-motion',{detail:current}));
  }
 }
 if(toggle)toggle.addEventListener('change',()=>{
  allowed=toggle.checked;
  try{localStorage.setItem(key,allowed?'on':'off')}catch{}
  apply();
 });
 system.addEventListener('change',apply);
 window.PrompterInterfaceMotion={enabled};
 apply();

 // A new mouse hover restores pointer feedback after keyboard navigation.
 document.querySelector('.sidebar-tabs')?.addEventListener('pointermove',event=>{
  if(event.pointerType==='mouse'&&document.body.dataset.input!=='pointer')document.body.dataset.input='pointer';
 });
})();
