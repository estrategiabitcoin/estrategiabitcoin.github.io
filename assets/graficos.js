/* Gráficos interativos do Estratégia Bitcoin.
   Motor: TradingView Lightweight Charts™ v5 (Apache 2.0, assets/lightweight-charts.standalone.production.js).
   A licença pede crédito à TradingView: o logo fica no canto do gráfico (attributionLogo) e o crédito vai nas fontes.

   EBG.chart(caixa, linhas, opcoes)
     linhas: [{d:"AAAA-MM-DD", chave: valor, ...}] em ordem de data
     opcoes:
       series: [{k, n, c, w, dash, f, velas}]   linhas (ou barras com bars:true); velas:true usa k_o, k_h, k_l e k (fechamento)
       bars: true                         histograma da 1ª série (verde acima de 0, vermelho abaixo)
       log: true                          começa em escala log (o botão Log troca)
       zonas: [...]                       fundo pelas zonas da Escala de Richter (usa r.mvrv)
       fundo: function(r){return "rgba(..)"|null}   fundo por período (qualquer regra)
       faixas: [{de, ate, cor}]           faixas horizontais de valor (ex.: zonas da nota)
       hl: [{v, t, c}]                    linhas horizontais de referência
       extra: [{k, n, c, f}]              só aparecem na caixa de valores
       fy: function(v)                    formato do eixo de valores
       min, max                           trava o eixo de valores
       fmtData, fmtEixo                   troca o rótulo de data (ex.: dias desde o halving)
       grupo: "nome"                      gráficos do mesmo grupo andam juntos (zoom e arraste)
       roda: true                         a roda do mouse dá zoom direto, sem clicar antes (página de gráfico grande)
       dica: function(r)                  HTML extra na caixa de valores
       rotulo: function(r)                título da caixa de valores a partir da linha
       barCor: function(r,v)              cor de cada barra (com bars:true)
       marcas: [{i, k, c, f:"v"|"^", r}]  marcadores na série k, na linha i (v = venda, ^ = recompra, sem f = bolinha)
       zero: true                         linha do zero
   Em cada série também: escala:"left" (2º eixo, para comparar), fy (formato do eixo dessa série),
   area:true (área cheia na cor da série; em pilha, mande a de cima primeiro).
   logEsq: true                         2º eixo em escala log
   Opções do estúdio (página /graficos/, no formato do Glassnode Studio):
     res: "d" | "s" | "m"                 resolução: dia, semana ou mês (último valor do período; barras somam)
     mm: N                                média móvel de N dias em todas as séries (janela por data)
     estilo: "linha" | "area" | "colunas" desenho da 1ª série
     marca: "texto" | false               marca d'água no centro (padrão "Estratégia Bitcoin" em todo gráfico; false tira)
     semBotoes: true                      sem a barra de opções (a página /graficos/ tem a sua, completa)
   Barra de opções reduzida (todo gráfico do site, como nos painéis do Glassnode): resolução, Lin/Log, média móvel,
   período e o menu ⋮ (abrir o gráfico completo, baixar a imagem, ver tudo). Fica logo acima do gráfico.
     per: N                               período inicial em dias (0 = tudo, -1 = no ano)
     link: "url"                          página do gráfico completo (/graficos/?m=...)
     barra: "min"                        só escala, média e o menu (a página já controla resolução e período)
     titulo, fonte                        vão na imagem baixada (sem título, usa o título mais próximo na página)
   Datas "AAAA-MM" (mensais) viram o dia 1 do mês.
*/
(function(){
  "use strict";
  var LW = window.LightweightCharts;
  var ZC = {acumulacao:"rgba(61,116,224,.16)", intermediaria:null, euforia:"rgba(229,83,75,.16)"};
  var MESES = ["jan","fev","mar","abr","mai","jun","jul","ago","set","out","nov","dez"];
  var grupos = {};
  /* Média móvel por data (serve para série diária, semanal ou mensal) e resolução semana/mês */
  function tempo(d){ return Date.parse(dia(d)+"T00:00:00Z"); }
  function mediaMovel(rows, chaves, dias){
    var jan=dias*864e5, ini={}, soma={}, n={};
    chaves.forEach(function(k){ini[k]=0;soma[k]=0;n[k]=0;});
    return rows.map(function(r,i){
      var t=tempo(r.d), out=Object.assign({},r);
      chaves.forEach(function(k){
        var v=r[k]; if(v!=null&&isFinite(v)){soma[k]+=v;n[k]++;}
        while(ini[k]<=i&&tempo(rows[ini[k]].d)<=t-jan){var w=rows[ini[k]][k];if(w!=null&&isFinite(w)){soma[k]-=w;n[k]--;}ini[k]++;}
        out[k]=(v==null||!n[k])?null:soma[k]/n[k];
      });
      return out;
    });
  }
  function semanaDe(d){ var t=new Date(dia(d)+"T00:00:00Z"), w=(t.getUTCDay()+6)%7; t.setUTCDate(t.getUTCDate()-w); return t.toISOString().slice(0,10); }
  function resolucao(rows, res, somar){
    var out=[], chave=null, cur=null;
    rows.forEach(function(r){
      var k=res==="m"?dia(r.d).slice(0,7):semanaDe(r.d);
      if(k!==chave){ if(cur)out.push(cur); chave=k; cur=Object.assign({},r); somar.forEach(function(s){cur[s]=r[s]!=null?r[s]:null;}); return; }
      var anterior=cur; cur=Object.assign({},r);
      somar.forEach(function(s){var a=anterior[s],b=r[s];cur[s]=a==null&&b==null?null:(a||0)+(b||0);});
      Object.keys(anterior).forEach(function(c){if(cur[c]==null&&anterior[c]!=null&&somar.indexOf(c)<0)cur[c]=anterior[c];});
    });
    if(cur)out.push(cur);
    return out;
  }
  function br(n,d){return Number(n).toLocaleString("pt-BR",{minimumFractionDigits:d||0,maximumFractionDigits:d||0});}
  function usd(v){if(v==null)return "sem dado";if(v>=1000)return "US$ "+br(v/1000,1)+" mil";return "US$ "+br(v,v<10?2:0);}
  function dm(iso){var p=String(iso).slice(0,10).split("-");return p[2]+"/"+p[1]+"/"+p[0];}
  function zonaDe(m,zs){for(var i=0;i<zs.length;i++){if(m<zs[i].ate)return zs[i];}return zs[zs.length-1];}
  function hexA(h,a){if(!h||h.charAt(0)!=="#")return h;var n=parseInt(h.slice(1),16);return "rgba("+(n>>16)+","+(n>>8&255)+","+(n&255)+","+a+")";}
  function dia(d){d=String(d);return d.length===7?d+"-01":d.slice(0,10);}
  function iso(t){ if(typeof t==="string") return t; if(typeof t==="number") return new Date(t*1000).toISOString().slice(0,10);
    return t.year+"-"+String(t.month).padStart(2,"0")+"-"+String(t.day).padStart(2,"0"); }

  /* Fundo: faixas verticais por período e faixas horizontais por valor, desenhadas atrás das séries */
  function Fundo(cores, faixas){ this.cores=cores||[]; this.faixas=faixas||[]; this._p=null; var self=this;
    this._v={zOrder:function(){return "bottom";},renderer:function(){return {draw:function(){},drawBackground:function(t){self._desenhar(t);}};}}; }
  Fundo.prototype.attached=function(p){this._p=p;};
  Fundo.prototype.detached=function(){this._p=null;};
  Fundo.prototype.paneViews=function(){return [this._v];};
  Fundo.prototype.updateAllViews=function(){};
  Fundo.prototype._desenhar=function(target){
    var p=this._p;if(!p)return;var ts=p.chart.timeScale(),s=p.series,cores=this.cores,faixas=this.faixas;
    target.useBitmapCoordinateSpace(function(sc){
      var ctx=sc.context,hr=sc.horizontalPixelRatio,vr=sc.verticalPixelRatio,H=sc.bitmapSize.height,W=sc.bitmapSize.width;
      faixas.forEach(function(f){var y1=s.priceToCoordinate(f.ate),y2=s.priceToCoordinate(f.de);if(y1==null||y2==null)return;
        ctx.fillStyle=f.cor;ctx.fillRect(0,Math.min(y1,y2)*vr,W,Math.abs(y2-y1)*vr);});
      /* junta períodos seguidos da mesma cor num retângulo só, com bordas inteiras (sem listras) */
      var xs=cores.map(function(c){return ts.timeToCoordinate(c.t);});
      function borda(i,lado){var x=xs[i];if(x==null)return null;var v=xs[i+lado];return v!=null?(x+v)/2:x+lado*2;}
      for(var i=0;i<cores.length;i++){var c=cores[i];if(!c.cor||xs[i]==null)continue;var j=i;
        while(j+1<cores.length&&cores[j+1].cor===c.cor&&xs[j+1]!=null)j++;
        var a=Math.round(borda(i,-1)*hr),b=Math.round(borda(j,1)*hr);
        ctx.fillStyle=c.cor;ctx.fillRect(a,0,Math.max(1,b-a),H);i=j;}
    });
  };

  function botao(txt,titulo){var b=document.createElement("button");b.type="button";b.textContent=txt;b.title=titulo;b.setAttribute("aria-label",titulo);return b;}

  function chart(box, rows, o){
    o=Object.assign({},o||{});
    if(!box)return null;
    var rows0=rows;
    if(!LW){box.innerHTML="<p class='vazio' style='padding:16px'>Não foi possível carregar o gráfico.</p>";return null;}
    if(box._eb){ try{box._eb.remove();}catch(e){} if(box._ebGrupo){grupos[box._ebGrupo]=(grupos[box._ebGrupo]||[]).filter(function(c){return c!==box._eb;});} }
    box.innerHTML="";
    /* estúdio: média móvel e resolução (não vale com marcas, que apontam para a linha original) */
    if(!(o.marcas&&o.marcas.length)){
      var chaves=o.series.map(function(s){return s.k;});
      if(o.mm>1)rows=mediaMovel(rows.filter(function(r){return r&&r.d;}),chaves,o.mm);
      if(o.res==="s"||o.res==="m")rows=resolucao(rows.filter(function(r){return r&&r.d;}),o.res,o.bars?[chaves[0]]:[]);
    }
    /* datas únicas e em ordem */
    var vist={},R=[],idx=[];rows.forEach(function(r,i){if(!r||!r.d)return;var d=dia(r.d);if(vist[d])return;vist[d]=1;R.push(r);idx.push(i);});
    var porData={};R.forEach(function(r){porData[dia(r.d)]=r;});

    var positivo=!o.bars&&o.min==null&&R.every(function(r){return o.series.every(function(s){if(s.escala==="left")return true;var v=r[s.k];return v==null||v>0;});});
    var fy=o.fy||function(v){return br(v,Math.abs(v)<10?2:0);};
    var c=LW.createChart(box,{
      autoSize:true,
      layout:{background:{type:"solid",color:"transparent"},textColor:"#8a8a8a",fontFamily:"Inter, system-ui, sans-serif",fontSize:11,attributionLogo:true},
      grid:{vertLines:{visible:false},horzLines:{color:"#2b2b2b"}},
      rightPriceScale:{borderVisible:false,mode:(o.log&&positivo)?LW.PriceScaleMode.Logarithmic:LW.PriceScaleMode.Normal,scaleMargins:{top:.08,bottom:.06}},
      timeScale:{borderVisible:false,rightOffset:2,minBarSpacing:0.001,fixLeftEdge:true,fixRightEdge:true,lockVisibleTimeRangeOnResize:true,
        tickMarkFormatter:o.fmtEixo?function(t,tipo){return o.fmtEixo(iso(t),tipo);}:function(t,tipo){var d=iso(t);var a=d.slice(0,4),m=+d.slice(5,7);return tipo===0?a:tipo===1?MESES[m-1]+(m===1?" "+a.slice(2):""):d.slice(8)+"/"+MESES[m-1];}},
      crosshair:{mode:0,vertLine:{color:"#888",labelBackgroundColor:"#2b2b2b"},horzLine:{color:"#555",labelBackgroundColor:"#2b2b2b"}},
      localization:{locale:"pt-BR",priceFormatter:fy,timeFormatter:function(t){var d=iso(t);return o.fmtData?o.fmtData(d):dm(d);}},
      handleScroll:{mouseWheel:!!o.roda,pressedMouseMove:true,horzTouchDrag:true,vertTouchDrag:false},
      handleScale:{mouseWheel:!!o.roda,pinch:true,axisPressedMouseMove:true,axisDoubleClickReset:true}
    });
    box._eb=c;

    var auto=(o.min!=null||o.max!=null)?function(orig){var r=orig();if(!r)return r;return {priceRange:{minValue:o.min!=null?o.min:r.priceRange.minValue,maxValue:o.max!=null?o.max:r.priceRange.maxValue},margins:r.margins};}:undefined;
    var series=[];
    o.series.forEach(function(s,i){
      var dados=[];R.forEach(function(r){var v=r[s.k];var t=dia(r.d);
        if(v==null||!isFinite(v))return;
        if(o.bars)dados.push({time:t,value:v,color:o.barCor?hexA(o.barCor(r,v),.9):(v>=0?"rgba(76,191,122,.85)":"rgba(229,83,75,.85)")});else dados.push({time:t,value:v});});
      var comum={priceLineVisible:false,lastValueVisible:i<3||s.escala==="left",autoscaleInfoProvider:s.escala==="left"?undefined:auto};
      if(s.escala==="left")comum.priceScaleId="left";
      if(s.fy)comum.priceFormat={type:"custom",formatter:s.fy,minMove:1e-9};
      if(s.velas&&LW.CandlestickSeries){var dv=[];R.forEach(function(r){var cl=r[s.k],op=r[s.k+"_o"],hi=r[s.k+"_h"],lo=r[s.k+"_l"];
          if([cl,op,hi,lo].some(function(x){return x==null||!isFinite(x);}))return;dv.push({time:dia(r.d),open:op,high:hi,low:lo,close:cl});});
        var sv=c.addSeries(LW.CandlestickSeries,Object.assign(comum,{upColor:"#16a34a",downColor:"#f87171",borderVisible:false,wickUpColor:"#16a34a",wickDownColor:"#f87171"}));
        sv.setData(dv);series.push(sv);return;}
      var est=i===0&&!o.bars&&!s.area&&s.escala!=="left"?o.estilo:null;
      if(est==="colunas")dados.forEach(function(d){d.color=hexA(s.c,.85);});
      var se=(o.bars&&i===0)||est==="colunas"?c.addSeries(LW.HistogramSeries,Object.assign(comum,{base:0,color:hexA(s.c,.85)}))
        :est==="area"?c.addSeries(LW.AreaSeries,Object.assign(comum,{lineColor:s.c,topColor:hexA(s.c,.32),bottomColor:hexA(s.c,.02),lineWidth:2,crosshairMarkerRadius:3}))
        :s.area?c.addSeries(LW.AreaSeries,Object.assign(comum,{lineColor:s.c,topColor:s.c,bottomColor:s.c,lineWidth:1,lastValueVisible:false,crosshairMarkerVisible:false}))
        :c.addSeries(LW.LineSeries,Object.assign(comum,{color:s.c,lineWidth:Math.max(1,Math.round(s.w||2)),lineStyle:s.dash?2:0,crosshairMarkerRadius:3}));
      se.setData(dados);series.push(se);
    });
    var principal=series[0];
    if(o.series.some(function(x){return x.area;}))c.priceScale("right").applyOptions({scaleMargins:{top:.02,bottom:0}});
    if(o.series.some(function(s){return s.escala==="left";}))c.priceScale("left").applyOptions({visible:true,borderVisible:false,mode:o.logEsq?LW.PriceScaleMode.Logarithmic:LW.PriceScaleMode.Normal,scaleMargins:{top:.08,bottom:.06}});
    if(o.zero&&!o.bars)principal.createPriceLine({price:0,color:"#555",lineWidth:1,lineStyle:0,axisLabelVisible:false,title:""});
    (o.hl||[]).forEach(function(h){principal.createPriceLine({price:h.v,color:h.c,lineWidth:1,lineStyle:2,axisLabelVisible:true,title:h.t||""});});

    var cores=[];
    if(o.zonas||o.fundo){R.forEach(function(r){var cor=null;
      if(o.fundo)cor=o.fundo(r);else if(r.mvrv!=null){var zz=zonaDe(r.mvrv,o.zonas);cor=zz.cor?hexA(zz.cor,.14):(ZC[zz.id]||null);}
      cores.push({t:dia(r.d),cor:cor});});}
    if(cores.length||o.faixas)principal.attachPrimitive(new Fundo(cores,o.faixas));
    if(o.marcas&&o.marcas.length&&LW.createSeriesMarkers){
      var porSerie={};
      o.marcas.forEach(function(m){var r=rows[m.i];if(!r)return;var v=r[m.k];if(v==null)return;
        var si=Math.max(0,o.series.map(function(s){return s.k;}).indexOf(m.k));
        (porSerie[si]=porSerie[si]||[]).push({time:dia(r.d),position:m.f==="v"?"aboveBar":m.f==="^"?"belowBar":"inBar",shape:m.f==="v"?"arrowDown":m.f==="^"?"arrowUp":"circle",color:m.c,size:Math.max(.4,(m.r||4)/5)});});
      Object.keys(porSerie).forEach(function(si){var ms=porSerie[si].sort(function(a,b){return a.time<b.time?-1:a.time>b.time?1:0;});LW.createSeriesMarkers(series[si],ms);});
    }
    /* marca d'água em todo gráfico do site (marca:false tira); o tamanho acompanha a largura do gráfico */
    var marca=o.marca===false?null:(o.marca||"Estratégia Bitcoin");
    if(marca&&LW.createTextWatermark){try{var fs=Math.round(Math.max(20,Math.min(44,(box.clientWidth||600)/16)));
      LW.createTextWatermark(c.panes()[0],{horzAlign:"center",vertAlign:"center",lines:[{text:marca,color:"rgba(255,255,255,.07)",fontSize:fs,fontFamily:"'Inter Tight', Inter, sans-serif",fontStyle:"bold"}]});}catch(e){}}
    c.timeScale().fitContent();
    box._ebRows=R;
    var ultD=R.length?dia(R[R.length-1].d):null, priD=R.length?dia(R[0].d):null;
    function aplicaPer(n){
      if(!ultD)return;
      try{ if(!n){c.timeScale().fitContent();return;}
        var de=n===-1?ultD.slice(0,4)+"-01-01":new Date(Date.parse(ultD+"T00:00:00Z")-n*864e5).toISOString().slice(0,10);
        c.timeScale().setVisibleRange({from:de<priD?priD:de,to:ultD}); }catch(e){c.timeScale().fitContent();}
    }
    if(o._rg){try{c.timeScale().setVisibleRange(o._rg);}catch(e){}}
    else if(o.per)aplicaPer(o.per);

    /* Caixa de valores */
    var tip=document.createElement("div");tip.className="p-tip";box.appendChild(tip);
    c.subscribeCrosshairMove(function(p){
      if(!p||!p.time||!p.point||p.point.x<0){tip.style.display="none";return;}
      var d=iso(p.time),r=porData[d];if(!r){tip.style.display="none";return;}
      var h="<b>"+(o.rotulo?o.rotulo(r):o.fmtData?o.fmtData(d):dm(d))+"</b>";
      o.series.concat(o.extra||[]).forEach(function(s){var v=r[s.k];if(v==null)return;h+="<br><i style='background:"+s.c+"'></i>"+s.n+": "+(s.f?s.f(v):usd(v));});
      if(o.zonas&&r.mvrv!=null)h+="<br>"+(o.zonas[0].cor?"Faixa":"Zona")+": "+zonaDe(r.mvrv,o.zonas).nome;
      if(o.dica)h+=o.dica(r)||"";
      tip.innerHTML=h;tip.style.display="block";
      var W=box.clientWidth,tw=tip.offsetWidth,tx=p.point.x+14;if(tx+tw>W-70)tx=p.point.x-tw-14;
      tip.style.left=Math.max(4,tx)+"px";tip.style.top="36px";
    });

    /* Barra de opções reduzida, acima do gráfico */
    if(box._ebBar){try{box._ebBar.remove();}catch(e){} box._ebBar=null;}
    if(!o.semBotoes&&box.parentNode){
      var bar=barra(box,c,o,{rows0:rows0,R:R,positivo:positivo,aplicaPer:aplicaPer});
      box.parentNode.insertBefore(bar,box); box._ebBar=bar;
    }

    /* A roda do mouse só dá zoom depois de clicar no gráfico, para não prender a rolagem da página */
    box.addEventListener("pointerleave",function(){tip.style.display="none";if(!o.roda)roda(false);});
    if(!o.roda){
      var dica=document.createElement("div");dica.className="g-dica";dica.textContent="Clique no gráfico para usar a roda do mouse. Arraste para mover.";box.appendChild(dica);
      var roda=function(on){c.applyOptions({handleScroll:{mouseWheel:on},handleScale:{mouseWheel:on}});box.classList.toggle("g-ativo",on);};
      box.addEventListener("pointerdown",function(e){if(e.pointerType==="mouse")roda(true);});
      box.addEventListener("wheel",function(){if(!box.classList.contains("g-ativo")){dica.classList.add("on");clearTimeout(dica._t);dica._t=setTimeout(function(){dica.classList.remove("on");},1400);}},{passive:true});
    }

    /* Grupo: zoom e arraste sincronizados */
    if(o.grupo){var g=grupos[o.grupo]=grupos[o.grupo]||[];g.push(c);box._ebGrupo=o.grupo;var trava=false;
      c.timeScale().subscribeVisibleTimeRangeChange(function(rg){if(trava||!rg)return;trava=true;
        (grupos[o.grupo]||[]).forEach(function(x){if(x!==c){try{x.timeScale().setVisibleRange(rg);}catch(e){}}});trava=false;});}
    return c;
  }

  /* Barra de opções reduzida: o que cabe em cada gráfico depende do dado (diário, semanal, mensal) e do desenho */
  function sel(rot,ops,val,fn){
    var s=document.createElement("select");s.className="g-sel";s.setAttribute("aria-label",rot);s.title=rot;
    ops.forEach(function(o){var op=document.createElement("option");op.value=o[0];op.textContent=o[1];s.appendChild(op);});
    s.value=String(val);s.addEventListener("change",function(){fn(s.value);});return s;
  }
  function freq(R){
    if(R.length<3)return 1;var g=[];for(var i=Math.max(1,R.length-60);i<R.length;i++)g.push((tempo(R[i].d)-tempo(R[i-1].d))/864e5);
    g.sort(function(a,b){return a-b;});return g[Math.floor(g.length/2)]||1;
  }
  function tituloDe(box,o){
    if(o.titulo)return o.titulo;
    var n=box;for(var i=0;i<5&&n;i++){n=n.parentElement;if(!n)break;var h=n.querySelector(".pn-t,h2,h3,h1");if(h&&!box.contains(h))return h.textContent.trim();}
    return document.title.split("·")[0].trim();
  }
  function baixar(box,c,o){
    var TC=window.EBTEMA?EBTEMA.cor:function(x){return x;},CL=!!(window.EBTEMA&&EBTEMA.claro());
    var shot=c.takeScreenshot(),r=shot.width/Math.max(1,box.clientWidth),pad=Math.round(18*r),top=Math.round(56*r),pe=Math.round(40*r);
    var cv=document.createElement("canvas");cv.width=shot.width+pad*2;cv.height=shot.height+top+pe;var g=cv.getContext("2d");
    g.fillStyle=CL?"#f5f6f8":"#0d0e10";g.fillRect(0,0,cv.width,cv.height);
    g.fillStyle=TC("#f4f4f5");g.font="800 "+Math.round(19*r)+"px 'Inter Tight', Inter, sans-serif";g.fillText(tituloDe(box,o),pad,Math.round(32*r));
    var rg=c.timeScale().getVisibleRange();
    if(rg){g.fillStyle=TC("#a1a3ab");g.font="500 "+Math.round(12*r)+"px Inter, sans-serif";g.fillText(dm(iso(rg.from))+" a "+dm(iso(rg.to)),pad,Math.round(49*r));}
    g.drawImage(shot,pad,top);
    g.fillStyle="#fddd10";g.fillRect(pad,cv.height-pe+Math.round(11*r),Math.round(5*r),Math.round(16*r));
    g.fillStyle=TC("#f4f4f5");g.font="700 "+Math.round(12*r)+"px Inter, sans-serif";g.fillText("Estratégia Bitcoin · estrategiabitcoin.com.br",pad+Math.round(12*r),cv.height-Math.round(15*r));
    g.fillStyle=TC("#6f7178");g.font="500 "+Math.round(10*r)+"px Inter, sans-serif";g.textAlign="right";
    g.fillText((o.fonte?"Fonte: "+o.fonte+" · ":"")+"Gráfico: TradingView",cv.width-pad,cv.height-Math.round(15*r));
    cv.toBlob(function(b){if(!b)return;var a=document.createElement("a");a.href=URL.createObjectURL(b);
      a.download="estrategia-bitcoin-"+tituloDe(box,o).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50)+".png";
      document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},800);},"image/png");
  }
  function barra(box,c,o,x){
    var bar=document.createElement("div");bar.className="g-barra";
    var esq=document.createElement("div");esq.className="g-esq";var dir=document.createElement("div");dir.className="g-dir";
    bar.appendChild(esq);bar.appendChild(dir);
    function refaz(mud){var rg=null;try{rg=c.timeScale().getVisibleRange();}catch(e){}chart(box,x.rows0,Object.assign({},o,mud,{_rg:rg,per:o.per}));}
    var f=freq(x.rows0.filter(function(r){return r&&r.d;})), simples=!(o.marcas&&o.marcas.length)&&!o.fmtEixo&&!o.series.some(function(s){return s.area;});
    if(simples&&f<=26&&o.barra!=="min"){
      var rs=f<=2?[["d","Dia"],["s","Semana"],["m","Mês"]]:[["s","Semana"],["m","Mês"]];
      esq.appendChild(sel("Resolução",rs,o.res||(f<=2?"d":"s"),function(v){refaz({res:v==="d"?null:(f>2&&v==="s"?null:v)});}));
    }
    if(x.positivo&&!o.bars){
      var bl=document.createElement("button");bl.type="button";bl.className="g-chip";bl.title="Escala linear ou logarítmica";
      var log=c.priceScale("right").options().mode===LW.PriceScaleMode.Logarithmic;bl.textContent=log?"Log":"Lin";
      bl.onclick=function(){log=!log;bl.textContent=log?"Log":"Lin";o.log=log;c.priceScale("right").applyOptions({mode:log?LW.PriceScaleMode.Logarithmic:LW.PriceScaleMode.Normal});};
      esq.appendChild(bl);
    }
    if(simples&&f<=26){
      var ms=[["0","Sem média"],["30","Média 30d"],["90","Média 90d"],["200","Média 200d"],["365","Média 365d"]];if(f<=2)ms.splice(1,0,["7","Média 7d"]);
      esq.appendChild(sel("Média móvel",ms,o.mm||0,function(v){refaz({mm:Number(v)||0});}));
    }
    if(!o.fmtEixo&&o.barra!=="min"){
      var ps=[["30","1m"],["91","3m"],["182","6m"],["365","1a"],["-1","Ano"],["1461","4a"],["0","Tudo"]];
      var per=document.createElement("label");per.className="g-per";
      per.innerHTML='<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
      var sp=sel("Período",ps,o.per!=null?o.per:0,function(v){o.per=Number(v);x.aplicaPer(o.per);});
      per.appendChild(sp);dir.appendChild(per);
    }
    var mb=document.createElement("button");mb.type="button";mb.className="g-chip g-mais";mb.setAttribute("aria-label","Mais opções");mb.title="Mais opções";mb.setAttribute("aria-expanded","false");mb.textContent="⋮";
    var menu=document.createElement("div");menu.className="g-menu";menu.hidden=true;
    function item(txt,fn,href){var a=document.createElement(href?"a":"button");if(href){a.href=href;}else{a.type="button";a.onclick=function(){fecha();fn();};}a.textContent=txt;menu.appendChild(a);}
    if(o.link)item("Abrir o gráfico completo",null,o.link);
    item("Baixar a imagem",function(){baixar(box,c,o);});
    item("Ver todo o período",function(){c.timeScale().fitContent();c.priceScale("right").applyOptions({autoScale:true});if(sp)sp.value="0";o.per=0;});
    function fecha(){menu.hidden=true;mb.setAttribute("aria-expanded","false");}
    mb.onclick=function(e){e.stopPropagation();var on=menu.hidden;menu.hidden=!on;mb.setAttribute("aria-expanded",String(on));};
    document.addEventListener("click",function(e){if(!menu.hidden&&!menu.contains(e.target)&&e.target!==mb)fecha();});
    var caixa=document.createElement("div");caixa.className="g-maisbox";caixa.appendChild(mb);caixa.appendChild(menu);dir.appendChild(caixa);
    return bar;
  }

  /* Estilo dos botões e da dica (uma vez por página) */
  var css=document.createElement("style");
  css.textContent=".g-tools{position:absolute;top:8px;left:8px;z-index:3;display:flex;gap:6px}"+
    ".g-tools button{font:600 .72rem/1 'IBM Plex Mono',monospace;letter-spacing:.04em;min-height:26px;min-width:30px;padding:0 9px;border-radius:6px;border:1px solid #3a3a3a;border:1px solid light-dark(#cdd0d6, #3a3a3a);background:rgba(13,13,13,.85);background:light-dark(rgba(255,255,255,0.85), rgba(13,13,13,.85));color:#a3a3a3;color:light-dark(#565962, #a3a3a3);cursor:pointer}"+
    ".g-tools button:hover{color:#fff;color:light-dark(#131416, #fff);border-color:#666;border-color:light-dark(#9a9da5, #666)}.g-tools button[aria-pressed=true]{color:#171717;background:#fddd10;border-color:#fddd10}"+
    ".g-dica{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;background:rgba(13,13,13,.9);background:light-dark(rgba(255,255,255,0.9), rgba(13,13,13,.9));border:1px solid #3a3a3a;border:1px solid light-dark(#cdd0d6, #3a3a3a);border-radius:8px;padding:8px 12px;font-size:.8rem;color:#ddd;color:light-dark(#1f2125, #ddd);pointer-events:none;opacity:0;transition:opacity .2s}"+
    ".g-dica.on{opacity:1}.g-ativo{outline:1px solid #555;outline:1px solid light-dark(#a9acb3, #555)}"+
    ".g-barra{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:6px;margin:0 0 6px}"+
    ".g-esq,.g-dir{display:flex;flex-wrap:wrap;gap:5px;align-items:center}"+
    ".g-sel,.g-chip{font:600 .72rem/1 'IBM Plex Mono',monospace;color:#d4d4d8;color:light-dark(#26282c, #d4d4d8);background:#1b1c20;background:light-dark(#eef0f3, #1b1c20);border:1px solid #2c2d33;border:1px solid light-dark(#dcdfe4, #2c2d33);border-radius:6px;height:26px;cursor:pointer}"+
    ".g-sel{-webkit-appearance:none;appearance:none;padding:0 20px 0 8px;background-image:linear-gradient(45deg,transparent 50%,#8a8c94 50%),linear-gradient(135deg,#8a8c94 50%,transparent 50%);background-position:calc(100% - 11px) 11px,calc(100% - 7px) 11px;background-size:4px 4px;background-repeat:no-repeat}"+
    ".g-chip{padding:0 9px;min-width:30px}.g-sel:hover,.g-chip:hover{border-color:#4a4b52;border-color:light-dark(#b9bcc3, #4a4b52);color:#fff;color:light-dark(#131416, #fff)}"+
    ".g-per{display:inline-flex;align-items:center;gap:5px;color:#8a8c94;color:light-dark(#646873, #8a8c94)}"+
    ".g-maisbox{position:relative}.g-mais{font-size:1rem;padding:0;width:28px}"+
    ".g-menu{position:absolute;right:0;top:calc(100% + 4px);z-index:30;min-width:200px;display:flex;flex-direction:column;background:#17181b;background:light-dark(#ffffff, #17181b);border:1px solid #2c2d33;border:1px solid light-dark(#dcdfe4, #2c2d33);border-radius:8px;padding:4px;box-shadow:0 10px 28px rgba(0,0,0,.5);box-shadow:0 10px 28px light-dark(rgba(15,23,42,0.175), rgba(0,0,0,.5))}"+
    ".g-menu[hidden]{display:none}"+
    ".g-menu a,.g-menu button{font:500 .84rem/1.2 Inter,system-ui,sans-serif;color:#e4e4e7;color:light-dark(#17191c, #e4e4e7);background:none;border:0;text-align:left;padding:8px 10px;border-radius:6px;text-decoration:none;cursor:pointer}"+
    ".g-menu a:hover,.g-menu button:hover{background:#26272c;background:light-dark(#e3e5e9, #26272c);color:#fff;color:light-dark(#131416, #fff)}";
  document.head.appendChild(css);

  window.EBG={chart:chart,br:br,usd:usd,dm:dm};
})();
