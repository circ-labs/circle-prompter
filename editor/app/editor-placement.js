/* Viewport coordinates in; viewport coordinates out. No DOM or app state. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.PrompterEditorPlacement=api})(globalThis,()=>{
 const finite=box=>box&&['left','right','top','bottom'].every(k=>Number.isFinite(box[k]))&&box.right>=box.left&&box.bottom>=box.top;
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 function place(anchor,bounds,width,height,{prefer='above',overlap=false}={}){
  if(!finite(anchor)||!finite(bounds)||!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return null;
  const availableWidth=bounds.right-bounds.left,availableHeight=bounds.bottom-bounds.top;
  // CSS can round a fitted box up to the next layout subpixel.
  const layoutUnit=1/64;
  if(availableWidth<=0||availableHeight<=0||width-availableWidth>layoutUnit||height-availableHeight>layoutUnit)return null;
  width=Math.min(width,availableWidth);height=Math.min(height,availableHeight);
  const above=anchor.top-height-8,below=anchor.bottom+8;let top;
  if(prefer==='below'&&below+height<=bounds.bottom)top=below;
  else if(above>=bounds.top)top=above;
  else if(below+height<=bounds.bottom)top=below;
  else if(overlap)top=clamp(below,bounds.top,bounds.bottom-height);else return null;
  return {left:clamp((anchor.left+anchor.right-width)/2,bounds.left,bounds.right-width),top};
 }
 return {place,clamp};
});
