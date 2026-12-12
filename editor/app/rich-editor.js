/* Keep a plain source/UTF-16 selection contract for existing bookmarks and storage. */
window.PrompterRichEditor={create(element,{annotations,formats=()=>[],removed=()=>{}}){
 let composing=false,cached={start:0,end:0},renderedIds=new Set(),positions=null;
 const decoration=n=>n.nodeType===1&&n.hasAttribute('data-script-decoration');
 const block=n=>n.nodeType===1&&['DIV','P','LI'].includes(n.tagName);
 function plain(node){
  if(node.nodeType===3)return node.data;
  if(decoration(node))return '';
  if(node.nodeType===1&&node.tagName==='BR')return '\n';
  if(block(node)&&node.childNodes.length===1&&node.firstChild.nodeName==='BR')return '';
  let result='',previousBlock=false,hasChild=false;
  for(const child of node.childNodes){if(decoration(child))continue;const value=plain(child),isBlock=block(child);if(hasChild&&(isBlock||previousBlock)&&!(result.endsWith('\n')&&!previousBlock))result+='\n';result+=value;previousBlock=isBlock;hasChild=true}
  return result;
 }
 function offsets(){
  const selection=getSelection();if(!selection?.rangeCount||!element.contains(selection.anchorNode)||!element.contains(selection.focusNode))return cached;
  const r=selection.getRangeAt(0),prefix=document.createRange();prefix.selectNodeContents(element);prefix.setEnd(r.startContainer,r.startOffset);const start=plain(prefix.cloneContents()).length;prefix.setEnd(r.endContainer,r.endOffset);const end=plain(prefix.cloneContents()).length;cached={start,end};return cached;
 }
 function point(offset){
  const walker=document.createTreeWalker(element,NodeFilter.SHOW_TEXT,{acceptNode:n=>n.parentElement.closest('[data-script-decoration]')?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  let node,last=null,total=0;while(node=walker.nextNode()){last=node;if(offset<=total+node.length)return {node,offset:Math.max(0,offset-total)};total+=node.length}return last?{node:last,offset:last.length}:{node:element,offset:0};
 }
 function select(start,end=start){const length=plain(element).length;cached={start:Math.max(0,Math.min(length,start)),end:Math.max(0,Math.min(length,end))};const a=point(cached.start),b=point(cached.end),range=document.createRange();range.setStart(a.node,a.offset);range.setEnd(b.node,b.offset);const s=getSelection();s.removeAllRanges();s.addRange(range)}
 function render(text){if(composing)return;const active=element===document.activeElement,pos=offsets(),scroll=element.scrollTop;PrompterAnnotations.render(element,text,annotations(),formats());renderedIds=new Set([...element.querySelectorAll('[data-annotation-id]')].map(n=>n.dataset.annotationId));if(active)select(pos.start,pos.end);element.scrollTop=scroll}
 Object.defineProperties(element,{value:{get:()=>plain(element),set:text=>{cached={start:0,end:0};PrompterAnnotations.render(element,text,annotations(),formats());renderedIds=new Set([...element.querySelectorAll('[data-annotation-id]')].map(n=>n.dataset.annotationId))}},selectionStart:{get:()=>offsets().start},selectionEnd:{get:()=>offsets().end}});element.setSelectionRange=select;
 document.addEventListener('selectionchange',offsets);
 element.addEventListener('input',()=>{cached=offsets();positions=new Map([...element.querySelectorAll('[data-annotation-id]')].map(n=>{const range=document.createRange();range.selectNodeContents(element);range.setEndBefore(n);return [n.dataset.annotationId,plain(range.cloneContents()).length]}));const present=new Set([...element.querySelectorAll('[data-annotation-id]')].map(n=>n.dataset.annotationId));removed([...renderedIds].filter(id=>!present.has(id)));});
 element.addEventListener('compositionstart',()=>composing=true);element.addEventListener('compositionend',()=>{composing=false;requestAnimationFrame(()=>render(plain(element)))});
 element.addEventListener('paste',e=>{e.preventDefault();const value=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');element.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,inputType:'insertFromPaste',data:value}));const selection=getSelection();if(!selection?.rangeCount)return;const r=selection.getRangeAt(0);r.deleteContents();const node=document.createTextNode(value);r.insertNode(node);r.setStartAfter(node);r.collapse(true);selection.removeAllRanges();selection.addRange(r);element.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertFromPaste',data:value}));});
 element.addEventListener('copy',e=>{const selection=getSelection();if(selection?.rangeCount&&element.contains(selection.anchorNode)&&element.contains(selection.focusNode)){e.clipboardData.setData('text/plain',plain(selection.getRangeAt(0).cloneContents()));e.preventDefault()}});
 function range(start,end=start){const a=point(start),b=point(end),r=document.createRange();r.setStart(a.node,a.offset);r.setEnd(b.node,b.offset);return r}
 function replace(start,end,value,inputType='insertText'){element.focus();select(start,end);element.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,inputType,data:value}));const r=range(start,end);r.deleteContents();const node=document.createTextNode(value);r.insertNode(node);r.setStartAfter(node);r.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(r);element.dispatchEvent(new InputEvent('input',{bubbles:true,inputType,data:value}));}
 return {replace,render,select,range,plain:()=>plain(element),takePositions(){const p=positions;positions=null;return p}};
}};
