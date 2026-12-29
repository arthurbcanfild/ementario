// Relatório local: a mesma lista de blocos serve à prévia, impressão e ao DOCX editável.
import { formatarLegislacao } from "./nucleo/legislacao.js";
import { CONFIG, RESULTADOS } from "./config.js";
import { esc, dataBr, soEmenta, siglaBr } from "./formatar.js"; import { referenciaAbnt } from "./nucleo/citar.js";
import { pesquisasDe } from "./colecoes.js";
import { trechosDe } from "./guardados.js";
const dataLocal = d => new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(d);
const texto = v => String(v ?? "");
const filtroNome = {legModo:"Combinação",legislacao:"Legislação",tribunal:"Tribunal",materia:"Matéria",resultado:"Resultado",orgao:"Órgão julgador",relator:"Relator",classe:"Classe",de:"De",ate:"Até"};
export function filtrosRelatorio(f) {
  return Object.entries(f ?? {}).filter(([k])=>Object.hasOwn(filtroNome,k)).map(([k,v])=>`${filtroNome[k]}: ${[v].flat().map(x=>k==="legModo"?"Qualquer artigo":k==="legislacao"?formatarLegislacao(x, { curto: true }):k==="resultado"?(RESULTADOS[x]?.nome??x):["de","ate"].includes(k)?dataBr(x):x).join(", ")}`).join(" · ");
}
const seguro = u => {try{const x=new URL(u);return ["https:","http:"].includes(x.protocol)?x.href:"";}catch{return "";}};
export function blocosRelatorio({nome="Todas as decisões",caderno=null,docs=[],ementas=false,agora=new Date()}={}) {
  const B=[], add=(tipo,texto,url)=>B.push({tipo,texto:String(texto ?? ""),...(url?{url}: {})});
  add("h1","Relatório de jurisprudência"); add("p",nome); add("p",`Gerado em ${dataLocal(agora)} · ${docs.length} ${docs.length===1?"decisão selecionada":"decisões selecionadas"}`);
  if(typeof caderno?.objetivo === "string" && caderno.objetivo.trim()) {add("h2","Objetivo da pesquisa");add("p",caderno.objetivo);}
  const pesquisas=pesquisasDe(caderno);
  if(pesquisas.length){
    add("h2","Consultas registradas");
    for(const p of pesquisas){
      add("h3",p.q || p.filtros.legislacao.map(id => formatarLegislacao(id, { curto: true })).join(" + ")); const dia=new Date(p.quando);
      add("p",`${Number.isNaN(+dia)?"Data não informada":dataLocal(dia)} · ${p.total==null?"Quantidade não registrada":p.total.toLocaleString("pt-BR")+(p.total===1?" acórdão encontrado":" acórdãos encontrados")+" naquele momento"}`);
      add("p","Tribunais: "+(p.escopo?.join(", ") || p.t?.join(", ") || "seleção padrão"));
      add("p","Filtros: "+(filtrosRelatorio(p.filtros)||"sem filtros específicos"));
      add("p","Ordenação: "+(p.ordem==="recentes"?"mais recentes":"relevância"));
    }
    add("p","As quantidades registram a consulta na data acima. A base pode mudar.");
  }
  if(docs.length){
    add("h2","Decisões selecionadas");
    docs.forEach((d,i)=>{
      add("h3",`${i+1}. ${d.tribunal==="TRSC"?"TJSC":siglaBr(d.tribunal)} · ${d.processo}`);
      const dados=[!d.julgado?"Data não informada":d.soPublicacao?"Publicado em "+dataBr(d.julgado):"Julgado em "+dataBr(d.julgado),d.orgao,d.relator?"Rel. "+d.relator:null,RESULTADOS[d.resultado]?.nome].filter(Boolean).join(" · ");
      add("p",dados);
      const url=seguro(d.link); if(url)add("link",(soEmenta(d)?"Pesquisar no tribunal: ":"Fonte oficial: ")+url,url);
      if(soEmenta(d))add("p","A base disponibiliza somente a ementa desta decisão.");
      if(typeof d.nota === "string" && d.nota.trim()) {add("h4","Anotação");add("p",d.nota);}
      for(const t of trechosDe(d)){add("h4","Trecho destacado");add("quote",t.texto);if(t.nota)add("p","Observação: "+t.nota);}
      if(ementas){add("h4","Ementa integral");add("p",d.ementa);}
    });
    add("h2","Referências em ABNT");
    const refs=docs.map(d=>{
      if(seguro(d.link) && typeof d.julgado==="string" && d.julgado && d.relator) return referenciaAbnt(d,agora);
      return [d.tribunal,d.processo,d.orgao,d.relator,dataBr(d.julgado),seguro(d.link)].filter(Boolean).join(". ");
    }).sort((a,b)=>a.localeCompare(b,"pt-BR"));
    for(const r of refs)add("p",r);
  }
  add("h2","Limites");add("p","Este relatório reúne decisões escolhidas pelo usuário no Ementário. Não constitui parecer jurídico, não certifica a íntegra de decisões e não representa toda a jurisprudência. O resultado do recurso não indica, sozinho, quem ganhou a causa. Confira a fonte oficial antes de citar.");
  add("link",CONFIG.nome+" — "+CONFIG.endereco,CONFIG.endereco);
  return B;
}
export const htmlBlocos = blocos => blocos.map(b=>{
  const t=esc(b.texto);
  if(b.tipo==="link"){const u=seguro(b.url);return u?`<p><a href="${esc(u)}" target="_blank" rel="noopener">${t}</a></p>`:`<p>${t}</p>`;}
  const tag=/^h[1-4]$/.test(b.tipo)?b.tipo:b.tipo==="quote"?"blockquote":"p";return `<${tag}>${t}</${tag}>`;
}).join("\n");
export const htmlRelatorio = b => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Relatório de jurisprudência</title><style>
@page{size:A4;margin:22mm}*{box-sizing:border-box}body{margin:0 auto;padding:24px;max-width:780px;font:16px/1.65 Georgia,serif;color:#19251f;background:#fff}h1{font-size:30px;line-height:1.2;margin:0 0 12px}h2{font-size:21px;border-top:1px solid #b8c7bd;padding-top:12px;margin-top:28px}h3{font-size:18px}h4{font-size:15px;margin-bottom:3px}h1,h2,h3,h4{break-after:avoid}p,blockquote{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#155743}blockquote{margin-left:0;padding-left:14px;border-left:3px solid #879d8d}button{font:16px system-ui;padding:10px 15px;margin-bottom:20px;cursor:pointer}@media print{body{padding:0;max-width:none;font-size:11pt}button{display:none}a{color:inherit}}
</style></head><body><button type="button" onclick="window.print()">Imprimir / Salvar PDF</button>${htmlBlocos(b)}</body></html>`;

// ZIP sem compressão: OOXML é um conjunto de arquivos XML. Nenhuma dependência, upload ou serviço externo.
const encoder=new TextEncoder();
const xml=s=>texto(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"})[c]);
const CRC=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const crc32=b=>{let c=0xffffffff;for(const x of b)c=CRC[(c^x)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
function blocoZip(tam, gravar){const b=new Uint8Array(tam),v=new DataView(b.buffer);gravar((i,x)=>v.setUint16(i,x,true),(i,x)=>v.setUint32(i,x,true));return b;}
export function zipArquivos(arquivos){
  const partes=[],centrais=[];let offset=0,tamanhoCentral=0;
  for(const [nome,conteudo] of Object.entries(arquivos)){
    const n=encoder.encode(nome),d=encoder.encode(conteudo),crc=crc32(d);
    const local=blocoZip(30,(w,l)=>{l(0,0x04034b50);w(4,20);w(6,0x800);w(12,0x21);l(14,crc);l(18,d.length);l(22,d.length);w(26,n.length);});
    const central=blocoZip(46,(w,l)=>{l(0,0x02014b50);w(4,20);w(6,20);w(8,0x800);w(14,0x21);l(16,crc);l(20,d.length);l(24,d.length);w(28,n.length);l(42,offset);});
    partes.push(local,n,d);centrais.push(central,n);offset+=local.length+n.length+d.length;tamanhoCentral+=central.length+n.length;
  }
  const fim=blocoZip(22,(w,l)=>{l(0,0x06054b50);w(8,Object.keys(arquivos).length);w(10,Object.keys(arquivos).length);l(12,tamanhoCentral);l(16,offset);});
  const tudo=new Uint8Array(offset+tamanhoCentral+fim.length);let i=0;for(const p of [...partes,...centrais,fim]){tudo.set(p,i);i+=p.length;}return tudo;
}
const NS="http://schemas.openxmlformats.org";
const REL=NS+"/package/2006/relationships", DOCREL=NS+"/officeDocument/2006/relationships";
const cab='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const run=(t,format="")=>`<w:r>${format?`<w:rPr>${format}</w:rPr>`:""}${xml(t).split(/\r?\n/).map((v,i)=>`${i?"<w:br/>":""}<w:t xml:space="preserve">${v}</w:t>`).join("")}</w:r>`;
export function docxRelatorio(blocos){
  const rels=[]; const corpo=blocos.map(b=>{
    let r, style="";
    if(b.tipo==="link" && seguro(b.url)){const id="rId"+(rels.length+2);rels.push(`<Relationship Id="${id}" Type="${DOCREL}/hyperlink" Target="${xml(seguro(b.url))}" TargetMode="External"/>`);r=`<w:hyperlink r:id="${id}">${run(b.texto,'<w:color w:val="155743"/><w:u w:val="single"/>')}</w:hyperlink>`;}
    else r=run(b.texto,b.tipo==="quote"?"<w:i/>":"");
    if(/^h[1-4]$/.test(b.tipo))style=`<w:pPr><w:pStyle w:val="Heading${b.tipo[1]}"/></w:pPr>`;
    if(b.tipo==="quote")style='<w:pPr><w:ind w:left="360"/></w:pPr>';
    return `<w:p>${style}${r}</w:p>`;
  }).join("");
  return pacoteDocx(corpo,rels);
}
function pacoteDocx(corpo,rels=[],tamanhos=[36,28,24,22]){
  const estilos=tamanhos.map((s,i)=>`<w:style w:type="paragraph" w:styleId="Heading${i+1}"><w:name w:val="heading ${i+1}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/></w:pPr><w:rPr><w:b/><w:sz w:val="${s}"/></w:rPr></w:style>`).join("");
  return zipArquivos({
    "[Content_Types].xml":`${cab}<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`,
    "_rels/.rels":`${cab}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${DOCREL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/document.xml":`${cab}<w:document xmlns:w="${NS}/wordprocessingml/2006/main" xmlns:r="${DOCREL}"><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1247" w:right="1247" w:bottom="1247" w:left="1247" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/styles.xml":`${cab}<w:styles xmlns:w="${NS}/wordprocessingml/2006/main"><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:pPr><w:spacing w:after="120" w:line="320" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman"/><w:sz w:val="24"/></w:rPr></w:style>${estilos}</w:styles>`,
    "word/_rels/document.xml.rels":`${cab}<Relationships xmlns="${REL}"><Relationship Id="rId1" Type="${DOCREL}/styles" Target="styles.xml"/>${rels.join("")}</Relationships>`
  });
}
// Peça processual: texto justificado com recuo, citações em corpo menor e recuadas 4 cm, e em amarelo o que falta preencher.
const PECA={
  enderecamento:['<w:spacing w:after="600"/>',"<w:b/><w:caps/>"], acao:['<w:spacing w:before="240" w:after="240"/><w:jc w:val="center"/>',"<w:b/>"], centro:['<w:spacing w:before="360" w:after="120"/><w:jc w:val="center"/>',""],
  p:['<w:spacing w:after="160" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="851"/><w:jc w:val="both"/>',""], item:['<w:spacing w:after="100" w:line="360" w:lineRule="auto"/><w:ind w:left="567"/><w:jc w:val="both"/>',""],
  cita:['<w:spacing w:after="240" w:line="240" w:lineRule="auto"/><w:ind w:left="2268"/><w:jc w:val="both"/>','<w:sz w:val="22"/>'],
};
export function docxPeca(blocos){
  const corpo=blocos.map((b,i)=>{
    const [par0,letra]=PECA[b.tipo==="julgado"?"cita":b.tipo]??["",""], par=b.tipo==="julgado"?par0.replace(/<w:(?:jc|ind) [^>]*>/g,""):par0, solto=b.solto?par.replace(/<w:ind [^>]*>/,""):par, forte=b.forte?"<w:b/>":"";
    const pPr=/^h[23]$/.test(b.tipo)?`<w:pStyle w:val="Heading${b.tipo[1]}"/>${b.quebra?"<w:pageBreakBefore/>":""}<w:jc w:val="both"/>`:(b.tipo==="p"&&["cita","item"].includes(blocos[i+1]?.tipo)||blocos[i+1]?.tipo==="centro"?"<w:keepNext/>":"")+solto; // a frase que apresenta a citação não fica sozinha no pé da página, nem a assinatura na última
    return `<w:p><w:pPr>${pPr}</w:pPr>${b.pedacos.map(x=>run(x.t,`${x.italico?"<w:i/>":""}${letra||forte}${x.vazio?'<w:highlight w:val="yellow"/>':""}`)).join("")}</w:p>`;
  }).join("");
  return pacoteDocx(corpo,[],[28,26,24,24]);
}
