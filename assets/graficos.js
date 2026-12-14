/* Gráficos interativos do Estratégia Bitcoin.
   Motor: TradingView Lightweight Charts™ v5 (Apache 2.0, assets/lightweight-charts.standalone.production.js).
   A licença pede crédito à TradingView: o logo fica no canto do gráfico (attributionLogo) e o crédito vai nas fontes.

   EBG.chart(caixa, linhas, opcoes)
     linhas: [{d:"AAAA-MM-DD", chave: valor, ...}] em ordem de data
     opcoes:
       series: [{k, n, c, w, dash, f}]   linhas (ou barras com bars:true)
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
     marca: "texto"                       marca d'água no centro do gráfico
     semBotoes: true                      sem os botões Log e ⟲ dentro do gráfico (a página tem os seus)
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
    o=o||{};
    if(!box)return null;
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
    if(o.marca&&LW.createTextWatermark){try{LW.createTextWatermark(c.panes()[0],{horzAlign:"center",vertAlign:"center",lines:[{text:o.marca,color:"rgba(255,255,255,.07)",fontSize:44,fontFamily:"'Inter Tight', Inter, sans-serif",fontStyle:"bold"}]});}catch(e){}}
    c.timeScale().fitContent();
    box._ebRows=R;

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

    /* Botões: escala log e voltar ao início */
    var bar=document.createElement("div");bar.className="g-tools";
    if(positivo){var bl=botao("Log","Escala logarítmica");bl.setAttribute("aria-pressed",(o.log?"true":"false"));
      bl.onclick=function(){var on=bl.getAttribute("aria-pressed")!=="true";bl.setAttribute("aria-pressed",on?"true":"false");
        c.priceScale("right").applyOptions({mode:on?LW.PriceScaleMode.Logarithmic:LW.PriceScaleMode.Normal});};bar.appendChild(bl);}
    var br0=botao("⟲","Mostrar todo o período");br0.onclick=function(){c.timeScale().fitContent();c.priceScale("right").applyOptions({autoScale:true});};bar.appendChild(br0);
    if(!o.semBotoes)box.appendChild(bar);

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

  /* Estilo dos botões e da dica (uma vez por página) */
  var css=document.createElement("style");
  css.textContent=".g-tools{position:absolute;top:8px;left:8px;z-index:3;display:flex;gap:6px}"+
    ".g-tools button{font:600 .72rem/1 'IBM Plex Mono',monospace;letter-spacing:.04em;min-height:26px;min-width:30px;padding:0 9px;border-radius:6px;border:1px solid #3a3a3a;background:rgba(13,13,13,.85);color:#a3a3a3;cursor:pointer}"+
    ".g-tools button:hover{color:#fff;border-color:#666}.g-tools button[aria-pressed=true]{color:#171717;background:#fddd10;border-color:#fddd10}"+
    ".g-dica{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;background:rgba(13,13,13,.9);border:1px solid #3a3a3a;border-radius:8px;padding:8px 12px;font-size:.8rem;color:#ddd;pointer-events:none;opacity:0;transition:opacity .2s}"+
    ".g-dica.on{opacity:1}.g-ativo{outline:1px solid #555}";
  document.head.appendChild(css);

  window.EBG={chart:chart,br:br,usd:usd,dm:dm};
})();
