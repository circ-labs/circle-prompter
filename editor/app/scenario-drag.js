/* Keep pointer capture on the stable list, never on a row that gets moved. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.ScenarioDrag=api})(globalThis,()=>{
 function create({list,order,restore,compatible,reorder,persist,render,document:doc=globalThis.document,window:win=globalThis.window}){
  let active=null,settling=null;
  const reduced=()=>!(win.PrompterInterfaceMotion?.enabled()??!win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  win.addEventListener('prompter-interface-motion',event=>{if(event.detail===false)clearSettling()});
  function clearSettling(){if(!settling)return;const previous=settling;settling=null;previous.animation?.cancel();previous.node.remove()}
  function begin(e,row,id){
   if(e.button!==0||active)return;e.preventDefault();clearSettling();
   doc.querySelectorAll('.drag-ghost').forEach(el=>el.remove());
   const original=order(),start=row.getBoundingClientRect(),pointer=e.pointerId;
   const motion=win.getComputedStyle?.(list);
   const easing=motion?.getPropertyValue('--ease-out').trim()||'cubic-bezier(.23,1,.32,1)';
   const fast=parseFloat(motion?.getPropertyValue('--dur-fast'))||160;
   const press=parseFloat(motion?.getPropertyValue('--dur-press'))||120;
   let ghost=null,started=false,done=false,raf=0,last=e;
   function moveFrame(){raf=0;if(done)return;const ev=last;
    if(!started&&Math.hypot(ev.clientY-e.clientY,ev.clientX-e.clientX)<5)return;
    if(!started){started=true;ghost=row.cloneNode(true);ghost.className='script-row drag-ghost';ghost.setAttribute('aria-hidden','true');ghost.inert=true;Object.assign(ghost.style,{left:start.left+'px',top:start.top+'px',width:start.width+'px',height:start.height+'px'});doc.body.append(ghost);row.classList.add('drag-placeholder')}
    ghost.style.transform=`translate3d(${ev.clientX-e.clientX}px,${ev.clientY-e.clientY}px,0)`+(reduced()?'':' rotate(-1deg)');
    const over=doc.elementFromPoint(ev.clientX,ev.clientY)?.closest('.script-row');
    if(!over||over===row||!compatible(id,over.dataset.id))return;
    const rows=[...list.querySelectorAll('.script-row')],before=new Map(rows.map(el=>[el,el.getBoundingClientRect().top]));
    const down=rows.indexOf(over)>rows.indexOf(row);
    // Crossing the target's centre avoids toggling at the animated edge.
    const r=over.getBoundingClientRect();if(down?ev.clientY<r.top+r.height/2:ev.clientY>r.top+r.height/2)return;
    rows.forEach(el=>el.getAnimations().forEach(a=>a.cancel()));
    reorder(id,over.dataset.id);if(down)over.after(row);else over.before(row);
    if(!reduced())for(const el of rows){const dy=before.get(el)-el.getBoundingClientRect().top;if(dy&&el!==row)el.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],{duration:fast,easing})}
   }
   function move(ev){if(ev.pointerId!==pointer)return;last=ev;if(!raf)raf=win.requestAnimationFrame(moveFrame)}
   function finish(cancel){
    if(done)return;done=true;if(raf)win.cancelAnimationFrame(raf);
    list.removeEventListener('pointermove',move);list.removeEventListener('pointerup',up);list.removeEventListener('pointercancel',cancelEvent);list.removeEventListener('lostpointercapture',cancelEvent);
    win.removeEventListener('blur',cancelEvent);win.removeEventListener('keydown',key,true);
    if(list.hasPointerCapture(pointer))list.releasePointerCapture(pointer);
    active=null;if(cancel)restore(original);else if(started)persist();
    if(ghost){const node=ghost;
     if(!cancel&&!reduced()){
      const from=node.getBoundingClientRect(),end=row.getBoundingClientRect();Object.assign(node.style,{left:from.left+'px',top:from.top+'px',transform:'none'});
      const animation=node.animate([{transform:'translate3d(0,0,0)',opacity:.95},{transform:`translate3d(${end.left-from.left}px,${end.top-from.top}px,0)`,opacity:0}],{duration:press,easing});
      settling={node,animation};animation.finished.catch(()=>{}).then(()=>{node.remove();if(settling?.node===node)settling=null});
     }else node.remove();
    }
    render();
   }
   function up(ev){if(ev.pointerId!==pointer)return;if(raf){win.cancelAnimationFrame(raf);moveFrame()}finish(false)}
   function cancelEvent(ev){if(ev.type==='blur'||ev.pointerId===pointer)finish(true)}
   function key(ev){if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();finish(true)}}
   active={cancel:()=>finish(true)};
   list.addEventListener('pointermove',move);list.addEventListener('pointerup',up);list.addEventListener('pointercancel',cancelEvent);list.addEventListener('lostpointercapture',cancelEvent);
   win.addEventListener('blur',cancelEvent);win.addEventListener('keydown',key,true);
   try{list.setPointerCapture(pointer)}catch{finish(true)}
  }
  return {begin,cancel(){active?.cancel();clearSettling()},get active(){return !!active}};
 }
 return {create};
});
