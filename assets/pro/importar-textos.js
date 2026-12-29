/* /membros/admin/ > Textos do Substack: lê o .zip da exportação (Substack: Settings, Export) aqui no navegador e grava no banco.
   Nada passa pelo repositório. Público (audience) diferente de "everyone", ou corpo com marca de paywall, entra como pago. */
(function(){
  "use strict";
  /* ZIP: diretório central + DecompressionStream (sem biblioteca). */
  function abrirZip(buf){
    var v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(), i = buf.byteLength - 22;
    while(i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
    if(i < 0) throw new Error("zip_invalido");
    var n = v.getUint16(i + 10, true), p = v.getUint32(i + 16, true), arqs = {};
    for(var k = 0; k < n; k++){
      if(v.getUint32(p, true) !== 0x02014b50) throw new Error("zip_invalido");
      var nl = v.getUint16(p + 28, true);
      arqs[dec.decode(u.subarray(p + 46, p + 46 + nl))] = {m:v.getUint16(p + 10, true), tam:v.getUint32(p + 20, true), ini:v.getUint32(p + 42, true)};
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return {nomes:Object.keys(arqs), ler:function(nome){
      var a = arqs[nome], d = a.ini + 30 + v.getUint16(a.ini + 26, true) + v.getUint16(a.ini + 28, true), b = u.subarray(d, d + a.tam);
      if(a.m === 0) return Promise.resolve(dec.decode(b));
      if(a.m !== 8) return Promise.reject(new Error("zip_invalido"));
      return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
    }};
  }
  function lerCsv(t){
    var L = [], l = [], c = "", asp = false; t = t.replace(/^\ufeff/, "");
    for(var i = 0; i < t.length; i++){ var x = t[i];
      if(asp){ if(x === '"'){ if(t[i + 1] === '"'){ c += x; i++; } else asp = false; } else c += x; }
      else if(x === '"') asp = true; else if(x === ","){ l.push(c); c = ""; }
      else if(x === "\n"){ l.push(c); L.push(l); l = []; c = ""; } else if(x !== "\r") c += x; }
    if(c || l.length){ l.push(c); L.push(l); }
    var cab = L.shift() || [];
    return L.filter(function(r){ return r.length > 1; }).map(function(r){ var o = {}; cab.forEach(function(h, j){ o[h.trim()] = r[j] || ""; }); return o; });
  }
  function lerExportacao(buf){
    var z = abrirZip(buf), csv = z.nomes.filter(function(n){ return /(^|\/)posts\.csv$/.test(n); })[0];
    if(!csv) return Promise.reject(new Error("sem_posts"));
    var fora = [];
    return z.ler(csv).then(function(t){
      var linhas = lerCsv(t);
      if(linhas.length && (!("audience" in linhas[0]) || !("post_id" in linhas[0]))) throw new Error("sem_posts");
      return Promise.all(linhas.map(function(r){
        if(r.is_published !== "true") return null;                       // rascunho do Substack
        if(r.type && r.type !== "newsletter") { fora.push(r.title || r.post_id); return null; }
        var arq = z.nomes.filter(function(n){ return n.split("/").pop() === r.post_id + ".html"; })[0];
        var slug = r.post_id.replace(/^\d+\./, "");
        if(!arq || !/^[a-z0-9-]+$/.test(slug) || isNaN(Date.parse(r.post_date))){ fora.push(r.title || r.post_id); return null; }
        return z.ler(arq).then(function(h){
          var limpo = window.EBTextos.limpar(h), palavras = (limpo.textContent.match(/\S+/g) || []).length;
          if(!palavras){ fora.push(r.title || slug); return null; }
          return {slug:slug, titulo:(r.title || slug).slice(0, 300), subtitulo:(r.subtitle || "").slice(0, 600), publicado_em:new Date(r.post_date).toISOString(),
            nivel: r.audience === "everyone" && !/paywall-jump/.test(h) ? "aberto" : "pago", palavras:palavras, html:limpo.innerHTML};
        });
      }));
    }).then(function(ts){ return {textos:ts.filter(Boolean), fora:fora}; });
  }
  window.EBImportar = {lerExportacao:lerExportacao};

  window.EBAdminTextos = function(tabela){
    var EB = window.EB, el = EB.el, cx = el("div"), lista = el("div"), msg = el("div"), arq = el("input", {type:"file", accept:".zip", id:"tx-zip"});
    var MSG = {zip_invalido:"Este arquivo não é o .zip da exportação.", sem_posts:"Não achei a lista de textos (posts.csv) neste .zip.", so_admin:"Só o fundador pode importar."};
    function publicar(slugs, v){ return EB.rpc("admin_publicar_textos", {p_slugs:slugs, p_publicar:v}).then(carregar).catch(function(){ EB.aviso(msg, "Não foi possível salvar agora.", "erro"); }); }
    function carregar(){
      return EB.rpc("admin_textos").then(function(ts){
        lista.innerHTML = ""; if(!ts.length) return;
        function conta(f){ return ts.filter(f).length; }
        var rasc = ts.filter(function(t){ return !t.publicado; });
        lista.appendChild(el("p", {text: conta(function(t){ return t.nivel === "aberto"; }) + " gratuitos e " + conta(function(t){ return t.nivel === "pago"; }) + " pagos no banco. " + rasc.length + " ainda não publicados."}));
        if(rasc.length){ var b = el("button", {class:"btn", type:"button", text:"Publicar os " + rasc.length + " no site"});
          b.addEventListener("click", function(){ b.disabled = true; publicar(rasc.map(function(t){ return t.slug; }), true); }); lista.appendChild(el("p", {}, [b])); }
        lista.appendChild(el("details", {}, [el("summary", {text:"Ver um por um"}), tabela(["Data", "Título", "Acesso", ""], ts.map(function(t){
          var b2 = el("button", {class:"btn btn-contorno", type:"button", text:t.publicado ? "Tirar do site" : "Publicar"});
          b2.addEventListener("click", function(){ b2.disabled = true; publicar([t.slug], !t.publicado); });
          return [EB.data(t.publicado_em), t.titulo, t.nivel === "aberto" ? "grátis" : "pago", b2]; }))]));
      }).catch(function(){ EB.aviso(lista, "Não foi possível carregar os textos.", "erro"); });
    }
    arq.addEventListener("change", function(){
      var f = arq.files[0]; if(!f) return; arq.disabled = true; EB.aviso(msg, "Lendo o arquivo…");
      f.arrayBuffer().then(lerExportacao).then(function(r){
        var ts = r.textos, i = 0;
        function lote(){ if(i >= ts.length) return; EB.aviso(msg, "Enviando " + i + " de " + ts.length + "…");
          return EB.rpc("admin_importar_textos", {p_textos:ts.slice(i, i + 10)}).then(function(){ i += 10; return lote(); }); }
        return Promise.resolve(lote()).then(function(){ EB.aviso(msg, ts.length + " textos importados." + (r.fora.length ? " Ficaram de fora: " + r.fora.join("; ") + "." : ""), "ok"); return carregar(); });
      }).catch(function(e){ EB.aviso(msg, MSG[e && (e.codigo || e.message)] || "Não foi possível importar agora. Pode tentar de novo: nada fica duplicado.", "erro"); })
        .then(function(){ arq.disabled = false; arq.value = ""; });
    });
    [el("h2", {class:"disp", text:"Textos do Substack"}),
     el("p", {class:"suave pequeno", text:"No Substack: Settings, Export, gere e baixe o .zip. Escolha o arquivo aqui. Os textos entram como rascunho e só aparecem no site quando você publicar. Pode repetir quando houver texto novo."}),
     el("p", {}, [el("label", {for:"tx-zip", text:"Arquivo .zip do Substack "}), arq]), msg, lista].forEach(function(x){ cx.appendChild(x); });
    carregar(); return cx;
  };
})();
