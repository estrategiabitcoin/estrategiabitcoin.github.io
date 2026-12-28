// Regera a lista METRICAS de assets/plataforma.js (a busca da plataforma) a partir do catálogo assets/pro/catalogo.js.
// Cada item: [id, nome, "Seção · Pasta", nível] com nível 0 = grátis, 2 = EB Essencial, 3 = EB Pro.
// Uso, na raiz do repositório: node scripts/metricas_busca.js   (depois rode scripts/versao.py)
const fs = require("fs");
global.window = {EB: {raiz: "../", configurado: () => false, el: () => {}}, EBG: {}};
global.document = {};
new Function("window", "document", fs.readFileSync("assets/pro/catalogo.js", "utf8"))(global.window, global.document);
const cat = window.EBCAT, secoes = cat.SECOES.map(s => s.nome), ordem = [];
cat.TODAS.forEach(m => { const k = m.secao + " · " + m.pasta; if (!ordem.includes(k)) ordem.push(k); });
ordem.sort((a, b) => secoes.indexOf(a.split(" · ")[0]) - secoes.indexOf(b.split(" · ")[0]));
const L = [];
ordem.forEach(k => cat.TODAS.filter(m => m.secao + " · " + m.pasta === k).forEach(m => L.push([m.id, m.nome, k, m.pro ? 3 : m.essencial ? 2 : 0])));
const p = "assets/plataforma.js";
let s = fs.readFileSync(p, "utf8");
const ini = s.indexOf("  var METRICAS = ["), fim = s.indexOf("]];", ini) + 3;
if (ini < 0 || fim < 3) throw new Error("METRICAS não achada em " + p);
s = s.slice(0, ini) + "  var METRICAS = [" + L.map(x => JSON.stringify(x)).join(", ") + "];" + s.slice(fim);
fs.writeFileSync(p, s);
const n = {gratis: L.filter(x => x[3] === 0).length, essencial: L.filter(x => x[3] === 2).length, pro: L.filter(x => x[3] === 3).length};
console.log(L.length + " métricas em " + ordem.length + " pastas: " + n.gratis + " grátis, " + n.essencial + " do Essencial, " + n.pro + " Pro");
