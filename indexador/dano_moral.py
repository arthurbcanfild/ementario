"""Valores de dano moral fixados pelo TJSC, lidos das ementas. Gera site/dano-moral-tjsc.json.

Não roda na publicação: rode à mão quando quiser atualizar a página, com as bases já baixadas.
    python3 indexador/dano_moral.py TJSC.sqlite TJSC-novo.sqlite

Só entra a decisão em que a ementa deixa claro o valor que ficou valendo. Na dúvida, a decisão fica de fora.
Depois de mexer nas regras, leia uma amostra: python3 indexador/dano_moral.py --amostra 100 TJSC.sqlite …
"""
import collections, json, random, re, sqlite3, sys, unicodedata

# ---------- o valor
V=r'r\$ ?(\d{1,3}(?:\.\d{3})+(?:,\d{1,3})?|\d+(?:,\d{1,3})?)(?: ?(mil)\b(?! e))?'
def num(m):
    s=m.group(1); s=re.sub(r',\d{3}$','',s) if re.search(r'\.\d{3},\d{3}$',s) else s; v=float(s.replace('.','').replace(',','.')); return v*1000 if m.group(2) and v<1000 else v
NAO=r'(?:dano\w* (?:mora|extrapatrimonia)\w*|abalo (?:moral|animico)|indenizac\w*)[^.;]{0,70}(?:nao (?:configurad|caracterizad|demonstrad|comprovad|evidenciad|verificad|ocorrid)|afastad|inexisten|inocorren|incabive|indevid[oa]s?\b|descabid)|(?:afast|exclu|extirp|inexist)\w* [^.;]{0,60}(?:dano\w* mora|indenizac|abalo (?:moral|anim))|abalo (?:moral|animico) (?:nao|inexist)|minoracao para afastar'
MOR=r'dano\w* (?:de ordem )?(?:mora|extrapatrimonia|animic|imateria)\w*|materia(?:l|is) e mora(?:l|is)|abalo (?:moral|animico)|(?:indenizac|indenizator|reparac|reparator|compensac|compensator)\w*'
QTO=r'quantum|quantia|verba|montante|valor|importe|importancia|indenizac'
FORA=r'emergente|patrimonia(?:l|is)\b(?<!extrapatrimonial)|gastos|avaria|conserto|reparo\b|multa|emprestimo|financiamento|deposito|debitos|frete|vaga de garagem|chamada de capital|negativacao efetiva|astreinte|cominat|honorari|\bteto\b|\bpiso\b|limitad[oa]|limite|da causa|a causa|coletiv|emprestimo de|carta de credito|acordo|\bpix\b|recibo|despesa|lucros|pension|pensao|parcela|mensais|mensalidade|fatura|debito d|divida|desconto|transfer|saldo|prejuizo|restitui|devoluc|ressarc|compra|preco|financiamento de|contrato de r|renda|salario|aluguel|cobranca de|dativ|dias-multa|por dia|diari|seguro|premio|apolice|parametro|precedente|casos? (?:analog|semelhant|similar)|media de|entre r\$|de r\$ [\d.,]+ a$'
PEDE=r'exig|pleit|pretens|requer|\bpede|pedid|postul|buscand|\bbusca\b|objetiv|pugn|almej|visand|sugeri|persegu|insurg|sustent|alega|defend|saber se|definir se|verificar se|subsidiariamente|possibilidade de (?:majora|reduc|minora)|tese (?:de|para)|\bpara (?:majorar|minorar|reduzir|elevar) .{0,60}\?|aferir|consiste em|se (?:o|a) (?:valor|quantum|montante|indenizac\w*)|deve ser (?:majorad|reduzid|minorad)\w*,? ou'
NOVO=r'(?:majora|minora|eleva|reduz|reduc|aument|diminui|diminuic|readequ|exaspera|redimension|adequ|modific|alter)\w*'
PARA=r'(?:\bpara|\bao?s?|\bem)(?: (?:o|a|os|as|total de))?(?: (?:patamar|montante|importe|valor|quantia|quantum|importancia|cifra|soma|total|equivalente|teto))*(?: (?:indenizatori[oa]|razoavel|global|total|unitario|de))*[ ,(\[-]*$'
ORIG=r'na origem|de origem|origem\b|sentenca|primeir[oa] (?:grau|instancia)|\ba quo\b|originari|inicialmente|singular|magistrad|togad|juizo'
MANT=r'mantid|manutenc|manter|mantem|mantenc|preserv|nao comporta|conserv|escorreit|adequad|razoave|proporciona|condizente|consentane|consonancia|suficiente'
RUIM=r'insuficien|infim|irrisori|excessiv|elevad[oa] (?:diante|para|e )|aquem|modest|exorbitan|comporta (?:majorac|minorac|reduc|elevac)|merece (?:majorac|minorac|reduc|ser)|desproporciona|inferior a'
def frase(t,m):
    a=t[:m.start()]; i=max([x.end() for x in re.finditer(r'(?<=[a-z\)\]"%])\. ?(?=[^\d])|;|(?<= )i{1,3}v?[.)] | - ',a)] or [0]); ant=a[max(0,i-170):i]; a=a[i:]
    d=t[m.end():]; j=re.search(r'(?<=[a-z\)\]"%0-9])\. |;| - ',d); d=d[:j.start() if j else 200][:200]; return ant,a,d
A2=r'quantum|verba|indeniz|compens|repara|fix|arbitr|majora|minora|redu[cz]|eleva|aument|mantem|mantid'
def inteira(t,m):
    a=t[:m.start()]; i=max([x.end() for x in re.finditer(r'(?<=[a-z\)\]"%])\. ?(?=[^\d])|(?<= )i{1,3}v?[.)] ',a)] or [0]); return a[i:]
def tipo(t,m):
    ant,a,d=frase(t,m); r=[x.end() for x in re.finditer(V,a)]; seg=a[r[-1]:] if r else a; seg=seg[-170:]
    n=re.search(V,d); pos=d[:n.start()] if n else d; pos=pos[:90]
    pr=re.split(r', |\) | e (?=r\$|a |o |de |ao )',pos)[0]
    if re.search(r'estetic',seg+pos): return ''
    fim=seg[-85:]
    ff=[x.start() for x in re.finditer(FORA,fim)]; mm=[x.start() for x in re.finditer(r'mora(?:l|is)\b|indenizac|indenizator|compensator|reparac|quantum',fim)]
    if ff and (not mm or ff[-1]>mm[-1]): return ''
    if re.search(r'^[ (a-z)]{0,60}(?:a titulo de |por |de )(?:dano\w* materia|multa|honorari|lucro|restitui|ressarc)',pos): return ''
    if re.search(r'^[^,.]{0,40}(?:por dia|mensa|por desconto|por descumprimento|ao mes)',pos): return ''
    forte=re.search(MOR,seg) or re.search(r'^[^.;]{0,55}(?:'+MOR+')',pos) or (re.search(MOR,ant) and re.search(A2,seg+pos[:60]))
    ut=lambda p,x: max([y.start() for y in re.finditer(p,x)] or [-1]); mo=ut(r'mora(?:l|is)\b|extrapatrimon|animic',a)
    if ut(r'estetic',a)>mo or ut(r'honorari|multa|astreinte|dativ',a)>max(mo,ut(r'indeniz|quantum|compens|repara',a)): return ''
    if ut(r'materia(?:l|is)\b',a)>mo and not re.search(r'mora(?:l|is)',pos[:45]): return ''
    if mo<0 and re.search(r'estetic|cicatriz\w* \w+\. $|deformidade',ant[-130:]) and not re.search(r'mora(?:l|is)\b',ant[-130:]+pos[:60]): return ''
    if mo<0 and re.search(r'honorari|equitativ|equidade',ant[-110:]+pos): return ''
    if re.search(r'patron|advogad|procurador|defensor|equitativ|equidade',pos[:50]) or re.search(r'(?:previdenciari\w*|proventos|salario|renda|aposentadoria)[^.;]{0,30}$',seg): return ''
    n0=[x for x in re.finditer(NOVO,a)]
    if n0 and re.search(PARA,a) and len(a)-n0[-1].start()<175 and (re.search(MOR,a) or re.search(MOR,ant)): forte=True
    if not forte: return ''
    if re.search(r'materia(?:l|is)',seg[-70:]) and not re.search(r'mora(?:l|is)',seg[-70:]) and not re.search(r'mora(?:l|is)',pos[:45]): return ''
    n=[x for x in re.finditer(NOVO,a)]
    if n and re.search(PARA,a) and len(a)-n[-1].start()<175 and re.search(r'fixad|arbitrad|estabelecid|atribuid|impost|estipulad',a[n[-1].start():]) and re.search(r'\bem(?: r\$)?[ ,(\[]*(?:(?:o |a )?(?:patamar|montante|importe|valor|quantia) de ?)?$',a): return 'duv'
    if n and re.search(PARA,a) and len(a)-n[-1].start()<175: return 'pede' if re.search(PEDE,inteira(t,m)) or re.search(r'^[^.;]{0,60}[.;] ?(?:pleito (?:afast|rejei|rechac|recus)|inviab|impossib|descab|nao acolh|insubsist|rejei|sem razao|indevid|desacolh|improced|incab|nao provi)',t[m.end():m.end()+110]) or re.search(r'possibilidade|cabimento\?|^\)? ?ou\b',pos[:25]) else 'novo'
    s1=seg[-130:]; p=[x.start() for x in re.finditer(r'pretend|pleit|requer|pedid|postul|pugn|almej|persegu|sugeri|\bcausa\b|exig|reforma da (?:decisao|sentenca) para|busca',s1)]; e=[x.start() for x in re.finditer(r'condenou|condenando|condenad|fixad|fixou|fixand|fixo\b|arbitrad|arbitrou|estabelecid|estipulad|julgou|mantid|mantem|manut',s1)]
    if p and (not e or e[-1]<p[-1]): return 'pede'
    if re.search(r'^[ ,(a-z)]{0,45}(?:pretend|pleitead|requerid|postulad|pugnad|perseguid)',pos): return 'pede'
    return 'orig' if re.search(ORIG+r'|condenou|condenando|julgou|declarou|fixou|arbitrou',seg[-170:]+' '+pos[:60]) else 'cita'
MEXE=r'(?:para|a fim de|de|em) (?:majorar|minorar|reduzir|elevar|aumentar) (?!\w* ?(?:os )?honorari)[^.;]{0,60}(?:mora|indeniz|quantum|compens|repara)|(?:indeniz\w*|quantum\w*|valor|montante|verba)[^.;]{0,60}(?<!nao )comporta (?:majora|minora|redu[cz]|eleva)|(?:majoracao|minoracao|reducao)[^.;]{0,60}[.;] ?(?:(?:em )?parte|parcial|possibilidade|viabilidade|cabimento|acolhimento|subsistencia|necessidade|procedencia)|(?:majoracao|minoracao|reducao) (?:devida|que se impoe|necessaria|cabivel|impositiva)|acolhido o pedido de (?:majora|minora|redu)|(?:majoracao|minoracao|reducao)[^.;]{0,90}(?:necessaria|devida|impositiva)|(?:majoracao|minoracao|reducao) (?:a|pela) metade'
REJ=r'rejeit\w*[^.;]{0,50}dano\w* mora|(?:majoracao|minoracao) (?:devida|que se impoe|necessaria)'
VARIOS=r'^[^.;]{0,90}(?:, | e |sendo |\[|\()r\$ ?[\d.,]+[^.;]{0,45}(?:para|a|ao|aos|de) (?:cada|o\b|a\b|os\b|as\b|genitor|mae|pai|crianca|filh|autor)'
TOTAL=r'(?:importe total|para todos|todos os (?:autores|requerentes|demandantes)|partilhad|dividid|rateio|rateado|ao todo|montante global|valor global|quantia global|valor total|montante total|importe global|pro rata|para toda|para a familia|metade para)'
def valor(r):
    x=valor0(r)
    if not x: return None
    t,m=r[5],x[2]; d=t[m.end():m.end()+170]
    if re.search(VARIOS,d) and not re.search(r'materia|estetic|honorari',d[:120]): return None
    if re.search(TOTAL,t[max(0,m.start()-60):m.end()+110]): return None
    v=x[0]; a=t[max(0,m.start()-190):m.start()]; dd=t[m.end():m.end()+150]
    # valor quebrado só entra quando é a média dos votos
    if v%100 and not re.search(r'media aritmetica|media dos votos|voto medio|termo medio|medi[ao] aritmetic|divergencia (?:de valores )?entre os (?:membros|votantes)|debate entre os (?:membros|votantes)',t) : return None
    if re.search(r'(?:totalizando|somando|perfazendo)[^.;]{0,25}$',a[-40:]): return None
    if re.search(r'^[^.;]{0,45}limitad[ao]',dd): return None
    if x[1] not in('aumentou','reduziu') and re.search(r'(?:majora|minora|redu|eleva)\w*[^.;]{0,150}$',a) and re.search(r'^[^.;]{0,70}[\]\)]?[.;]? ?(?:subsistencia|acolhimento|possibilidade|viabilidade|cabimento|necessidade|necessaria|procedencia|parcial acolhimento|acolhimento parcial)',dd): return None
    if re.search(r'(?<!nao )comporta (?:incremento|majora|minora|redu|eleva)|que nao expressa',t[m.end():m.end()+330]) and x[1]!='aumentou' and x[1]!='reduziu': return None
    if r[4]=='aceitou' and re.search(r'conden(?:acao|ando|ou)',a) and re.search(r'^[^.;]{0,40}[.;] ?(?:apelo|recurso|insurgencia|inconformismo|irresignacao|reclamo) d[oa] (?:parte )?(?:re|reu|banco|requerid|demandad|instituicao)\b',dd): return None
    if re.search(r'mantid[ao] a (?:indenizacao|verba|condenacao) de r\$',dd): return None
    if re.search(r'^[ ,(a-z)]{0,60}\bpara r\$|^[^;]{0,110}(?:reduzid|dividid|limitad)\w*[^.;]{0,20} (?:a|pela|em) metade',dd): return None
    if re.search(r'restabelec|restaura',dd+a[-60:]): return None
    if re.search(r'insubsistente a condenacao|materia(?:l|is) e (?:de )?r\$ ?[\d.,]+ $',a): return None
    if re.search(r'^[^.;]{0,30}(?:a titulo de )?danos emergentes',dd) or re.search(r'relativa a diferenca',dd): return None
    return x
def valor0(r):
    t=r[5]
    if re.search(NAO,t) or re.search(r'dano\w* mora\w* coletiv|dano social',t): return None
    c=[(tipo(t,m),num(m),m) for m in re.finditer(V,t)]; c=[x for x in c if x[0] and 300<=x[1]<=1e6]
    g=lambda k:{x[1] for x in c if x[0]==k}; onde=lambda k,v:[x for x in c if x[0]==k and x[1]==v][-1][2]
    novo,cita,orig=g('novo'),g('cita'),g('orig'); velhos=(cita|orig)-novo; res=r[4]
    if g('duv'): return None
    if novo:
        if len(novo)>1: return None
        v=next(iter(novo)); m=onde('novo',v); f=frase(t,m)[1]
        if res=='negou' and velhos and not re.search(r'majorad|reduzid|minorad|elevad|monocratic|reduziu|majorou|minorou|elevou',f): return None
        if res in('nao_conheceu',): return None
        q='manteve' if res=='negou' else 'mudou'
        if q=='mudou' and velhos: q='aumentou' if v>max(velhos) else 'reduziu' if v<min(velhos) else 'mudou'
        if q=='mudou': q='aumentou' if re.search(r'majora|eleva|aument|exaspera',f) and not re.search(r'reduc|reduz|minora|diminu',f) else 'reduziu' if re.search(r'reduc|reduz|minora|diminu',f) and not re.search(r'majora|eleva|aument',f) else 'mudou'
        return v,q,m
    tod=cita|orig
    if res!='negou' and re.search(MEXE,t): return None
    if len(tod)!=1: return None
    if re.search(r'rejeit\w*[^.;]{0,50}dano\w* mora',t) or res=='negou' and re.search(REJ,t): return None
    if res=='negou' and re.search(r'sentenca de improcedencia|improcedencia (?:na origem|dos? pedidos?|mantida)|improcedencia\.',t[:900]): return None
    v=next(iter(tod)); k='cita' if cita else 'orig'; m=onde(k,v); ant,a,d=frase(t,m); perto=a[-170:]+t[m.end():m.end()+230]
    if g('pede') and v in g('pede'): return None
    if res=='negou': return v,'manteve',m
    if res=='nao_conheceu': return None
    ruim=re.search(RUIM,perto) and not re.search(r'nao (?:se )?(?:mostra|revela|comporta|merece|e|ser?|ha|sendo)[^.;]{0,40}(?:'+RUIM+')',perto)
    if ruim: return None
    if k=='orig': return (v,'manteve',m) if re.search(r'mantid|manutenc|mantem|manter|preserv|nao comporta|inviab|impossib|rejei|nao acolh|desacolh|descab|insubsist',perto) else None
    if re.search(r'mantid|manutenc|mantem|manter|preserv|nao comporta',perto): return v,'manteve',m
    if re.search(r'(?:fixa|fixo|arbitr|estabelec|estipul)\w*',a[-120:]) or re.search(r'(?:condenar|condenando|condenacao)',a[-170:]) : return v,('fixou' if not re.search(r'sentenca|juizo|julgou|na origem',a) and not re.search(r'(?:majorac|minorac|reduc)\w*[^.;]{0,120}(?:[.;] ?)?(?:rejei|inviab|impossib|descab|nao acolh|insubsist|desacolh|nao cabe|nao deve)|nao (?:deve|cabe|merece|comporta)[^.;]{0,30}(?:majora|minora|redu)',a[-170:]+' '+perto) else 'manteve'),m
    return None


# ---------- o assunto
def assunto(x):
    """x = uid, processo, orgao, julgado, resultado, ementa. Devolve o assunto ou '' (fora da página)."""
    t=x[5]; h=t[:900]; q=lambda p,y=None: re.search(p,h if y is None else y)
    crime='riminal' in x[1] or 'riminal' in x[2]
    if crime:
        if q(r'violencia domestica|maria da penha|11\.340|ex-?companheir|ex-?espos|129, ?§ ?(?:9|13)|razoes da condicao do sexo feminino',t) and not q(r'homicidio|estupro|217-a|218-|feminicidio'): return 'violencia-domestica'
        return ''
    if q(r'condominio|seguradora denunciada$'): cond=True
    if q(r'transporte aereo|\bvoos?\b|companhia aerea|bagagem|overbooking|impedimento de embarque',t[:600]) and not q(r'maritim|casamento'): return 'voo'
    if q(r'plano (?:privado |coletivo )?(?:de |de assistencia a )(?:assistencia a )?saude|operadora d[eo] (?:plano|saude)',t[:500]) and q(r'negativa|recusa|cobertura|home care') and not q(r'erro medico|acidente de transito'): return 'plano-de-saude'
    morte=q(r'vitima fatal|(?:morte|obito|falecimento)[^.;]{0,50}(?:vitima|genitor|\bpai\b|\bmae\b|filh|marido|companheir|espos|familiar|paciente|irma|passageir|motociclista|pedestre|condutor|ciclista)|(?:transito|colisao|atropelamento|acidente)[^.;]{0,50}(?:morte|obito|fatal)|obito (?:fetal|neonatal)|natimorto')
    if morte: return '' if q(r'desconto|certidao de obito|registro de obito|assento de obito|inventario|perda gestacional|seguro de vida|negativac|inscricao indevida|de cujus contra') else 'morte'
    if q(r'plano (?:privado |coletivo )?(?:de |de assistencia a )(?:assistencia a )?saude|operadora d[eo] (?:plano|saude)') and q(r'negativa|recusa|cobertura|custei|autoriza|cancelament|rescisao|fornecimento|reajuste'): return 'plano-de-saude'
    if q(r'erro medico|erro de diagnostico|(?:falha|negligencia|impericia|erro)[^.;]{0,60}(?:medic|hospital|odontolog|cirurg|dentista|parto)|(?:procedimento|tratamento|atendimento|servicos?) (?:cirurgico|medico|hospitalar|odontologico)|responsabilidade civil (?:medica|hospitalar)|cirurgia (?:estetica|plastica)') and q(r'medic|hospital|odontolog|cirurg|dentista|parto|paciente',t[:420]) and not q(r'acidente de transito|plano de saude|calunia|difama|vizinh|clausula penal|veterinari|calcada|andaime|cadastro|credito'): return 'erro-medico'
    if q(r'acidente de (?:transito|trafego|veiculos?)|atropelamento|abalroamento|acidente automobilistico'): return 'acidente'
    if q(r'\(scr|\bscr\b|sisbacen|sistema de informac(?:oes|ao)[^.;]{0,12} cr?edito|registrato'): return 'scr'
    neg=q(r'inscric(?:ao|oes)[^.;]{0,40}(?:indevid|cadastro|orgao|\brol\b|inadimplent|ilegit|irregular|restritiv)|negativac|cadastros? (?:de (?:inadimplent|protecao|restricao|maus)|restritiv)|orgaos? (?:de|restritiv)\w* (?:protecao|restricao|ao credito|de credito)|\bserasa\b|protesto (?:indevid|de titulo|de duplicata)|manutencao indevida')
    golpe=q(r'golpe d[aoe]s? (?:falsa?|central|pix|boleto|whats|motoboy|troca|intermedi)|falsa central|engenharia social|falso (?:funcionario|boleto|atendente)|fraude bancaria|transac(?:oes|ao) (?:via pix|fraudulent|nao reconhecid|nao autorizad|atipic)|operac(?:oes|ao) (?:nao reconhecid|fraudulent|atipic)')
    desc=q(r'descontos?[^.;]{0,70}(?:benefici|aposentadoria|proventos|previdenciari|folha|verba alimentar|pensao)|(?:emprestimo|consignad|cartao)[^.;]{0,60}nao (?:contratad|reconhecid|comprovad)|lastro contratual|reserva de margem|\brmc\b|\brcc\b|contratacao (?:fraudulenta|nao (?:comprovada|reconhecida))|consignad')
    if golpe: return ''
    if desc and not neg: return 'desconto'
    if q(r'(?:interrupc|suspens|corte|falta|ausencia|oscilac|demora|religac|falha)[^.;]{0,60}(?:energia|\bagua\b|fornecimento)|(?:energia eletrica|abastecimento de agua)[^.;]{0,60}(?:interrupc|suspens|corte|falta|oscilac)') and q(r'energia|\bagua\b|celesc|casan') and not q(r'compra e venda|propriedade do imovel|usucapi|anulatoria|vicios? construtiv'): return 'luz-agua'
    if neg: return 'nome-negativado'
    if q(r'ofensas? (?:verba|proferid|em |a honra|publicad|dirigid)|(?:publicac|postage|comentario|mensage|video)\w*[^.;]{0,50}(?:ofensiv|rede|facebook|instagram|whatsapp|honra|difama)|difamac|difamat|calunia|injuria (?:racial|e|,)|agress(?:ao|oes) verba|xingament|liberdade de (?:expressao|imprensa)|materia jornalistica|ofensa a honra|ofensas') and not q(r'policia|agressao fisica|agressoes fisicas|lesoes corporais|erro judiciario|prisao|posto de (?:gasolina|combust)|vias de fato|agredid[ao] (?:pel|fisic)|animal|\bcaes\b'): return 'ofensa'
    if q(r'vicios? (?:construtiv|de construcao)|atraso na (?:entrega|obra|conclusao)[^.;]{0,40}|promessa de compra e venda|(?:construtora|incorporadora)') and q(r'imovel|unidade|empreendimento|\bobra|apartamento|loteamento|residencia'): return 'imovel' if not q(r'pedestre|\bgas\b|condominiais') else ''
    if q(r'veiculo|automovel|motocicleta') and q(r'vicios? (?:ocult|redibitor|do produto|de qualidade)|defeito|compra e venda de (?:veiculo|automovel|motocicleta)') and not q(r'onibus|transporte rodoviario|passageir'): return 'veiculo'
    return ''


# ---------- montagem
ORDINAIS = dict(zip("Primeira Segunda Terceira Quarta Quinta Sexta Sétima Oitava Nona Décima".split(), range(1, 11)))
def orgao(o):
    o = re.sub(r"^(\w+) (?=Câmara)", lambda m: f"{ORDINAIS[m[1]]}ª " if m[1] in ORDINAIS else m[0], o)
    return re.sub(r"^0(?=\d)", "", o)
def simples(s): return "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()
CADA = r"(?:para|a|por|em favor de) (?:cada|autor\b|passageir)|cada (?:um|autor|demandante|parte|genitor|requerente|passageir)|individua(?:l|is)"
def ler(bases):
    casos = {}
    for b in bases:
        con = sqlite3.connect(f"file:{b}?mode=ro", uri=True)
        for uid, processo, org, julgado, res, ementa in con.execute("select uid, processo, orgao, julgado, resultado, ementa from acordaos where julgado >= '2024-01-01' and ementa like '%R$%' and tribunal = 'TJSC'"):
            if not uid.replace("TJSC-", "").isdigit(): continue  # veio do informativo em PDF: não tem página própria no tribunal
            r = [uid, processo, org or "", julgado, res, simples(ementa)]
            if not re.search(r"dano\w* mora|abalo (?:moral|animico)|extrapatrimonia", r[5]): continue
            a = assunto(r); x = a and valor(r); n = processo.split()[-1]
            if not x or (n in casos and casos[n][3] >= julgado): continue  # uma por processo, a mais nova
            m = x[2]; casos[n] = [uid.replace("TJSC-", ""), n, orgao(r[2]), julgado, a, x[0], x[1], bool(re.search(CADA, r[5][m.end():m.end() + 70])), r[5][max(0, m.start() - 130):m.end() + 90]]
    return sorted(casos.values(), key=lambda c: (c[3], c[1]), reverse=True)
if __name__ == "__main__":
    args = sys.argv[1:]; n = 0
    if args[:1] == ["--amostra"]: n = int(args[1]); args = args[2:]
    casos = ler(args)
    if n:
        for c in random.sample(casos, min(n, len(casos))): print(f"[{c[1]}] {c[4]} {c[6]} {c[5]:.2f}{' por pessoa' if c[7] else ''} >> {c[8]}")
        sys.exit()
    orgaos = sorted({c[2] for c in casos}); assuntos = [a for a, _ in collections.Counter(c[4] for c in casos).most_common()]
    linha = lambda c: json.dumps([c[0], c[1], orgaos.index(c[2]), c[3], assuntos.index(c[4]), round(c[5], 2) if c[5] % 1 else int(c[5]), {"manteve": 0, "aumentou": 1, "reduziu": 2}.get(c[6], 3), int(c[7])], separators=(",", ":"))
    cab = {"de": min(c[3] for c in casos), "ate": max(c[3] for c in casos), "orgaos": orgaos, "assuntos": assuntos}
    open("site/dano-moral-tjsc.json", "w", encoding="utf8").write(json.dumps(cab, ensure_ascii=False, separators=(",", ":"))[:-1] + ',"casos":[\n' + ",\n".join(map(linha, casos)) + "\n]}\n")
    print(len(casos), "decisões,", len(assuntos), "assuntos")
