'use strict';

window.PrompterDocumentExport = {
 async docx(text, formats) {
  const escape = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const xmlChars = /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
  const ranges = PrompterTextFormats.normalize(text, formats);
  const paragraphs = [];
  let offset = 0, index = 0;

  function run(value, style) {
   const props = [
    style?.font ? '<w:rFonts w:ascii="'+style.font+'" w:hAnsi="'+style.font+'"/>' : '',
    style?.bold ? '<w:b/>' : '',
    style?.italic ? '<w:i/>' : '',
    style?.color && style.color !== '#ffffff' ? '<w:color w:val="'+style.color.slice(1)+'"/>' : '',
    style?.underline ? '<w:u w:val="single"/>' : '',
    style?.highlight ? '<w:shd w:val="clear" w:fill="'+style.highlight.slice(1)+'"/>' : ''
   ].join('');
   const content = escape(value.replace(xmlChars,'\ufffd')).split('\t')
    .map(part => '<w:t xml:space="preserve">'+part+'</w:t>').join('<w:tab/>');
   return '<w:r>'+(props?'<w:rPr>'+props+'</w:rPr>':'')+content+'</w:r>';
  }

  for (const line of text.split('\n')) {
   const end = offset + line.length;
   const runs = [];
   while (offset < end) {
    while (ranges[index]?.end <= offset) index++;
    const range = ranges[index];
    const style = range?.start <= offset ? range : null;
    const stop = Math.min(end, style ? style.end : range?.start ?? end);
    runs.push(run(text.slice(offset,stop),style));
    offset = stop;
   }
   paragraphs.push('<w:p>'+runs.join('')+'</w:p>');
   offset = end + 1;
  }

  const zip = new JSZip();
  const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const packageTypes = 'http://schemas.openxmlformats.org/package/2006/content-types';
  const packageRelationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
  const officeRelationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  zip.file('[Content_Types].xml',header+'<Types xmlns="'+packageTypes+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels',header+'<Relationships xmlns="'+packageRelationships+'"><Relationship Id="rId1" Type="'+officeRelationships+'/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels',header+'<Relationships xmlns="'+packageRelationships+'"><Relationship Id="rId1" Type="'+officeRelationships+'/styles" Target="styles.xml"/></Relationships>');
  zip.file('word/styles.xml',header+'<w:styles xmlns:w="'+word+'"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults></w:styles>');
  zip.file('word/document.xml',header+'<w:document xmlns:w="'+word+'"><w:body>'+paragraphs.join('')+'<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>');
  return zip.generateAsync({
   type:'blob',compression:'DEFLATE',
   mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
 }
};
