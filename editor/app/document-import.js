(() => {
 'use strict';
 const WORD='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
 const MAX_TEXT=2_000_000, MAX_XML=12_000_000, MAX_FILE=25_000_000;
 const encoder=new TextEncoder();
 const children=(element,name)=>[...element.children].filter(child=>child.namespaceURI===WORD&&child.localName===name);
 const child=(element,name)=>element&&children(element,name)[0];
 const val=(element,name='val')=>element?.getAttributeNS(WORD,name);
 function checkText(text){
  if(!text.trim())throw Error('В документе нет извлекаемого текста. Для сканов PDF понадобится OCR.');
  if(encoder.encode(text).length>MAX_TEXT)throw Error('Текст документа слишком большой.');
 }
 function readEntry(entry,optional=false){
  if(!entry){if(optional)return Promise.resolve(null);throw Error('В файле нет документа Word.')}
  return new Promise((resolve,reject)=>{
   const stream=entry.internalStream('uint8array'), chunks=[];
   let bytes=0;
   stream.on('data',chunk=>{
    bytes+=chunk.length;
    if(bytes>MAX_XML){stream.pause();reject(Error('Документ Word слишком большой.'));return}
    chunks.push(chunk);
   }).on('error',reject).on('end',()=>{
    const decoder=new TextDecoder('utf-8',{fatal:true});
    try{resolve(chunks.map(chunk=>decoder.decode(chunk,{stream:true})).join('')+decoder.decode())}
    catch(error){reject(error)}
   }).resume();
  });
 }
 function xml(source){
  if(/<!DOCTYPE|<!ENTITY/i.test(source))throw Error('Документ Word содержит неподдерживаемые объявления XML.');
  const document=new DOMParser().parseFromString(source,'application/xml');
  if(document.querySelector('parsererror'))throw Error('Не удалось прочитать документ Word.');
  return document;
 }
 function styleProps(properties){
  const result={};
  for(const [tag,key] of [['b','bold'],['i','italic'],['u','underline']]){
   const node=child(properties,tag);
   if(node)result[key]=!['0','false','off','none'].includes(val(node));
  }
  const font=val(child(properties,'rFonts'),'ascii');
  if(PrompterTextFormats.fonts.includes(font))result.font=font;
  const color=val(child(properties,'color'));
  if(color&&PrompterTextFormats.colors.includes('#'+color.toLowerCase()))result.color='#'+color.toLowerCase();
  const fill=val(child(properties,'shd'),'fill');
  if(fill&&PrompterTextFormats.colors.includes('#'+fill.toLowerCase()))result.highlight='#'+fill.toLowerCase();
  return result;
 }
 function styleResolver(source){
  const styles=new Map();
  if(source){
   const document=xml(source);
   for(const element of document.getElementsByTagNameNS(WORD,'style')){
    const id=val(element,'styleId');
    if(id)styles.set(id,{parent:val(child(element,'basedOn')),props:styleProps(child(element,'rPr'))});
   }
  }
  return id=>{
   const chain=[],seen=new Set();
   while(id&&styles.has(id)&&!seen.has(id)){
    seen.add(id);const style=styles.get(id);chain.unshift(style.props);id=style.parent;
   }
   return Object.assign({},...chain);
  };
 }
 async function docx(data){
  const zip=await JSZip.loadAsync(data);
  const source=xml(await readEntry(zip.file('word/document.xml')));
  const resolve=styleResolver(await readEntry(zip.file('word/styles.xml'),true));
  const body=source.getElementsByTagNameNS(WORD,'body')[0];
  if(!body)throw Error('В файле нет основного текста Word.');
  let text='',formats=[];
  const paragraphs=[...body.getElementsByTagNameNS(WORD,'p')];
  for(const [index,paragraph] of paragraphs.entries()){
   if(index)text+='\n';
   const paragraphStyle=resolve(val(child(child(paragraph,'pPr'),'pStyle')));
   for(const run of paragraph.getElementsByTagNameNS(WORD,'r')){
    // Hyperlinks and inline wrappers are allowed. Nested text boxes have
    // their own paragraph and are processed separately.
    let parent=run.parentElement;
    while(parent&&parent!==paragraph&&parent.localName!=='p')parent=parent.parentElement;
    if(parent!==paragraph)continue;
    let deleted=false;
    for(let parent=run.parentElement;parent&&parent!==paragraph;parent=parent.parentElement){
     if(parent.localName==='del'||parent.localName==='moveFrom'){deleted=true;break}
    }
    if(deleted)continue;
    const start=text.length,properties=child(run,'rPr');
    for(const node of run.children){
     if(node.namespaceURI!==WORD)continue;
     if(node.localName==='t')text+=node.textContent;
     else if(node.localName==='tab')text+='\t';
     else if(node.localName==='br'||node.localName==='cr')text+='\n';
    }
    if(text.length>MAX_TEXT)throw Error('Текст документа слишком большой.');
    if(start===text.length)continue;
    const style={...paragraphStyle,...resolve(val(child(properties,'rStyle'))),...styleProps(properties)};
    for(const key of ['bold','italic','underline'])if(style[key]===false)delete style[key];
    if(Object.keys(style).length)formats.push({start,end:text.length,...style});
   }
  }
  checkText(text);
  formats=PrompterTextFormats.normalize(text,formats);
  if(formats.length>PrompterTextFormats.max)throw Error('Слишком много участков форматирования. Упростите оформление в Word.');
  return {text,formats};
 }
 function pageText(items){
  const lines=[];
  let line='',lastY=null,height=0,previousEnd=null;
  function finish(){
   if(line.trim())lines.push({text:line.trim(),y:lastY,height});
   line='';lastY=null;height=0;previousEnd=null;
  }
  for(const item of items){
   if(typeof item.str!=='string')continue;
   const [, , , , x,y]=item.transform;
   const currentHeight=Math.abs(item.height)||Math.abs(item.transform[3])||10;
   if(lastY!==null&&Math.abs(y-lastY)>Math.max(2,height*.5))finish();
   if(line&&previousEnd!==null&&x-previousEnd>Math.max(1,currentHeight*.13)&&!/\s$/u.test(line)&&!/^\s/u.test(item.str))line+=' ';
   line+=item.str;lastY=y;height=Math.max(height,currentHeight);previousEnd=x+item.width;
   if(item.hasEOL)finish();
  }
  finish();
  let text='';
  for(const [index,current] of lines.entries()){
   const previous=lines[index-1];
   const paragraph=previous&&(Math.abs(previous.y-current.y)>Math.max(previous.height,current.height)*1.7||
    /^[•●▪–—]\s|^\d+[.)]\s/u.test(current.text));
   text+=(index?(paragraph?'\n\n':' '):'')+current.text;
  }
  return text;
 }
 function cancelled(signal){if(signal?.aborted)throw new DOMException('Импорт отменён.','AbortError');}
 function scannedPage(content,operators,OPS){
  if(content.trim().length>=40)return false;
  const images=[OPS.paintImageXObject,OPS.paintInlineImageXObject,OPS.paintImageMaskXObject,OPS.paintImageXObjectRepeat,OPS.paintInlineImageXObjectGroup].filter(Number.isInteger);
  if(operators.fnArray.some(op=>images.includes(op)))return true;
  // Outlined/vector text can also have no text layer. Ignore empty page operators.
  return !content.trim()&&operators.fnArray.length>8;
 }
 async function recognizePage(page,invoke,signal,maxDimension=4000){
  cancelled(signal);const original=page.getViewport({scale:1});
  const limit=Math.max(800,Math.min(4000,Number(maxDimension)||4000));
  const scale=Math.min(3,limit/original.width,limit/original.height,Math.sqrt(7_500_000/(original.width*original.height)));
  if(!Number.isFinite(scale)||scale<=0)throw Error('Некорректный размер страницы.');
  const viewport=page.getViewport({scale}),canvas=window.document.createElement('canvas');
  canvas.width=Math.max(1,Math.ceil(viewport.width));canvas.height=Math.max(1,Math.ceil(viewport.height));
  try{
   const canvasContext=canvas.getContext('2d',{alpha:false});if(!canvasContext)throw Error('Не удалось подготовить страницу для OCR.');
   const rendering=page.render({canvas,canvasContext,viewport,background:'rgb(255,255,255)'});
   const abort=()=>rendering.cancel();signal?.addEventListener('abort',abort,{once:true});
   try{await rendering.promise;}finally{signal?.removeEventListener('abort',abort);}
   cancelled(signal);
   const encoded=canvas.toDataURL('image/png').split(',')[1];if(!encoded||encoded.length>16_000_000)throw Error('Изображение страницы слишком большое для OCR.');
   const result=await invoke('ocr_page',{imagePng:encoded});cancelled(signal);
   if(typeof result?.text!=='string')throw Error('Не удалось прочитать результат OCR.');return result;
  }finally{canvas.width=canvas.height=1;}
 }
 async function pdf(data,{signal,onProgress=()=>{},allowOCR=true}={}){
  const library=await import('./vendor/pdfjs/pdf.min.mjs');
  const assets=new URL('./vendor/pdfjs/',document.baseURI);
  library.GlobalWorkerOptions.workerSrc=new URL('pdf.worker.min.mjs',assets).href;
  // WebKit's desktop asset scheme cannot start a regular web worker.
  // PDF.js supports the same parser on its local fallback port.
  if(location.protocol==='tauri:'||location.protocol==='file:')await import('./vendor/pdfjs/pdf.worker.min.mjs');
  const task=library.getDocument({data:new Uint8Array(data),isEvalSupported:false,useWasm:false,
   cMapUrl:new URL('cmaps/',assets).href,cMapPacked:true,
   standardFontDataUrl:new URL('standard_fonts/',assets).href});
  try{
   const document=await task.promise;
   if(document.numPages>500)throw Error('В PDF больше 500 страниц. Разделите его на части.');
   let text='',ocrPages=0,emptyScans=0,ocrEngine='',capabilities=null;
   const invoke=window.__TAURI__?.core?.invoke;
   for(let index=1;index<=document.numPages;index++){
    cancelled(signal);onProgress({page:index,total:document.numPages,ocr:false});
    const page=await document.getPage(index);
    let content='';
    try{
     content=pageText((await page.getTextContent()).items);
     if(content.trim().length<40&&scannedPage(content,await page.getOperatorList(),library.OPS)){
      if(++ocrPages>80)throw Error('В PDF больше 80 сканированных страниц. Разделите документ на части.');
      if(!allowOCR)throw Error('В PDF есть скан. Для импорта нужен PDF с текстовым слоем.');
      if(!capabilities){capabilities=invoke?await invoke('ocr_capabilities'):{available:false};}
      if(!capabilities?.available)throw Error('Страница '+index+' содержит скан. '+(capabilities?.warning||'Для распознавания нужен локальный OCR с русским и английским языками.'));
      onProgress({page:index,total:document.numPages,ocr:true});
      const result=await recognizePage(page,invoke,signal,capabilities.max_dimension);ocrEngine=result.engine||capabilities.engine||'';
      if(result.text.trim())content=result.text.trim();else emptyScans++;
     }
    }finally{page.cleanup();}
    cancelled(signal);
    if(content)text+=(text?'\n\n':'')+content;
    if(text.length>MAX_TEXT)throw Error('Текст документа слишком большой.');
   }
   checkText(text);
   return {text,formats:[],ocrPages,emptyScans,ocrEngine,ocrWarning:capabilities?.warning||''};
  }finally{await task.destroy()}
 }
 function rtf(buffer){
  // Read byte-for-byte before applying the document's declared ANSI code page.
  const bytes=new Uint8Array(buffer);
  let source='';
  for(let offset=0;offset<bytes.length;offset+=8192){
   source+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  }
  if(!/^\s*\{\\rtf\d/u.test(source))throw Error('Файл не является документом RTF.');

  const ignored=new Set('colortbl stylesheet info pict object objdata header headerl headerr headerf footer footerl footerr footerf footnote annotation listtable listoverridetable fldinst generator datafield themedata datastore colorschememapping'.split(' '));
  const symbols={par:'\n',line:'\n',tab:'\t',emdash:'—',endash:'–',bullet:'•',lquote:'‘',rquote:'’',ldblquote:'“',rdblquote:'”'};
  const charsets={128:932,129:949,134:936,136:950,161:1253,162:1254,163:1258,177:1255,178:1256,186:1257,204:1251,222:874,238:1250};
  const encodings={932:'shift_jis',936:'gbk',949:'euc-kr',950:'big5',874:'windows-874',10000:'macintosh',65001:'utf-8'};
  const styles={b:'bold',i:'italic',ul:'underline'};
  const fonts=new Map(),decoders=new Map(),stack=[];
  let state={codePage:1252,font:0,uc:1,skip:false,fontTable:false,style:{}};
  let text='',formats=[],pending=[],fallback=0,defaultFont=0;

  function emit(value){
   if(state.skip||!value)return;
   const start=text.length;
   text+=value;
   if(text.length>MAX_TEXT)throw Error('Текст документа слишком большой.');
   if(!Object.keys(state.style).length)return;
   const previous=formats.at(-1);
   if(previous?.end===start&&Object.values(styles).every(key=>previous[key]===state.style[key]))previous.end=text.length;
   else formats.push({start,end:text.length,...state.style});
   if(formats.length>PrompterTextFormats.max)throw Error('Слишком много участков форматирования RTF.');
  }
  function flush(){
   if(!pending.length)return;
   const codePage=fonts.get(state.font)||state.codePage;
   if(!decoders.has(codePage)){
    try{decoders.set(codePage,new TextDecoder(encodings[codePage]||'windows-'+codePage))}
    catch{decoders.set(codePage,new TextDecoder('windows-1252'))}
   }
   emit(decoders.get(codePage).decode(Uint8Array.from(pending)));
   pending=[];
  }
  function ordinary(value,byte=false){
   if(fallback){const skip=Math.min(fallback,value.length);fallback-=skip;value=value.slice(skip)}
   if(state.skip||!value)return;
   if(byte){pending.push(value.charCodeAt(0));return}
   flush();emit(value);
  }

  const token=/\{|\}|\\(?:([a-z]+)(-?\d+)? ?|'([\da-f]{2})|([^\r\n]))|[^{}\\\r\n]+|[\r\n]/giy;
  let match;
  while((match=token.exec(source))){
   const [raw,word,number,hex,symbol]=match;
   if(raw==='{'||raw==='}'){
    flush();fallback=0;
    if(raw==='{'){
     if(stack.length>=256)throw Error('Слишком глубокая вложенность в RTF.');
     stack.push(state);state={...state,style:{...state.style}};
    }else{
     state=stack.pop();
     if(!state)throw Error('Повреждённая структура RTF.');
    }
    continue;
   }
   if(hex){ordinary(String.fromCharCode(parseInt(hex,16)),true);continue}
   if(symbol){
    if(symbol==='*'){flush();state.skip=true}
    else if(Object.hasOwn({'{':1,'}':1,'\\':1},symbol))ordinary(symbol);
    else if(symbol==='~')ordinary('\u00a0');
    else if(symbol==='-')ordinary('\u00ad');
    else if(symbol==='_')ordinary('\u2011');
    continue;
   }
   if(!word){
    if(!/^\s*$/u.test(raw)&&stack.length===0)throw Error('Повреждённая структура RTF.');
    if(raw!=='\n'&&raw!=='\r'&&stack.length){
     // ANSI bytes may appear directly as well as in hex escapes.
     const skip=Math.min(fallback,raw.length);fallback-=skip;
     if(!state.skip){
      const value=raw.slice(skip);
      if(/[\x80-\xff]/u.test(value)){
       for(let i=0;i<value.length;i++)pending.push(value.charCodeAt(i));
       flush();
      }else if(value){
       flush();emit(value);
      }
     }
    }
    continue;
   }
   if(fallback){fallback--;continue}
   flush();
   const n=number===undefined?null:Number(number);
   if(word==='bin'&&n!==null){
    if(n<0||token.lastIndex+n>source.length)throw Error('Повреждённый бинарный блок RTF.');
    token.lastIndex+=n;continue;
   }
   if(word==='fonttbl'){state.fontTable=true;state.skip=true;continue}
   if(ignored.has(word)){state.skip=true;continue}
   if(word==='f'&&n!==null){state.font=n;continue}
   if(state.fontTable){
    if(word==='fcharset'&&charsets[n])fonts.set(state.font,charsets[n]);
    if(word==='cpg'&&n>0)fonts.set(state.font,n);
   }
   if(state.skip)continue;
   if(word==='ansicpg'&&n>0)state.codePage=n;
   else if(word==='mac')state.codePage=10000;
   else if(word==='deff'&&n!==null)defaultFont=state.font=n;
   else if(word==='uc'&&n!==null)state.uc=Math.max(0,Math.min(32,n));
   else if(word==='u'&&n!==null){emit(String.fromCharCode(n&65535));fallback=state.uc}
   else if(Object.hasOwn(symbols,word))emit(symbols[word]);
   else if(Object.hasOwn(styles,word)){if(n===0)delete state.style[styles[word]];else state.style[styles[word]]=true}
   else if(word==='ulnone')delete state.style.underline;
   else if(word==='plain'){state.style={};state.font=defaultFont}
  }
  if(stack.length)throw Error('Повреждённая структура RTF.');
  flush();
  checkText(text);
  return {text,formats:PrompterTextFormats.normalize(text,formats)};
 }
 async function parse(file,options={}){
  cancelled(options.signal);
  if(!file||file.size>MAX_FILE)throw Error('Размер документа должен быть не более 25 МБ.');
  const extension=file.name.split('.').at(-1).toLowerCase();
  if(extension==='txt'||extension==='md'||extension==='markdown'){
   const bytes=new Uint8Array(await file.arrayBuffer());
   let decoded;
   if(bytes[0]===255&&bytes[1]===254)decoded=new TextDecoder('utf-16le').decode(bytes);
   else if(bytes[0]===254&&bytes[1]===255)decoded=new TextDecoder('utf-16be').decode(bytes);
   else{
    try{decoded=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{decoded=new TextDecoder('windows-1251').decode(bytes)}
   }
   const text=decoded.replace(/\r\n?/g,'\n');checkText(text);return {text,formats:[]};
  }
  if(extension==='rtf')return rtf(await file.arrayBuffer());
  if(extension==='docx')return docx(await file.arrayBuffer());
  if(extension==='pdf')return pdf(await file.arrayBuffer(),options);
  throw Error('Выберите документ DOCX, RTF, PDF, TXT или Markdown.');
 }
 window.PrompterDocumentImport={parse,pageText,scannedPage};
})();
