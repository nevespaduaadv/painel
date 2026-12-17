/* Planilha (.xlsx) montada aqui mesmo, sem biblioteca externa — para as exportações que a equipe abre no Excel e soma.
   17/12 (sócia + controladoria): o relatório de horas saía em CSV com a duração em número fracionado (0,17) e sem formatação;
   a planilha agora leva data, hora e duração como valores de verdade do Excel (a duração soma acima de 24 h), cabeçalho fixo,
   filtro e largura de coluna. O gerador de Financeiro › Controle (financeiro-controle.js) é outro e não foi alterado.
   Uso: PP_XLSX.baixar("nome-do-arquivo", [{ aba: "Horas", cols, linhas }, …])  ·  PP_XLSX.montar(abas) devolve o Blob.
   Coluna: { t: "Título", k: "campo", f?: (valor, linha) => valor, tipo?: "texto" | "num" | "moeda" | "data" | "hora" | "dur", larg?: nº de caracteres }
     data → "AAAA-MM-DD" · hora → "HH:MM[:SS]" · dur → segundos (número). Valor vazio ou inválido deixa a célula em branco. */
(() => {
  "use strict";
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function zip(arqs) {
    const enc = new TextEncoder(), partes = [], cd = []; let off = 0;
    for (const [nome, txt] of arqs) {
      const n = enc.encode(nome), d = enc.encode(txt), c = crc32(d);
      const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      partes.push(new Uint8Array(h.buffer), n, d);
      const z = new DataView(new ArrayBuffer(46)); z.setUint32(0, 0x02014b50, true); z.setUint16(4, 20, true); z.setUint16(6, 20, true); z.setUint16(8, 0x0800, true); z.setUint32(16, c, true); z.setUint32(20, d.length, true); z.setUint32(24, d.length, true); z.setUint16(28, n.length, true); z.setUint32(42, off, true);
      cd.push(new Uint8Array(z.buffer), n); off += 30 + n.length + d.length;
    }
    const tam = cd.reduce((s, x) => s + x.length, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, arqs.length, true); f.setUint16(10, arqs.length, true); f.setUint32(12, tam, true); f.setUint32(16, off, true);
    return new Blob([...partes, ...cd, new Uint8Array(f.buffer)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  const xesc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
  const colL = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

  /* estilos: 0 texto · 1 cabeçalho · 2 data · 3 hora · 4 duração · 5 moeda · 6 número */
  const ESTILO = { texto: 0, data: 2, hora: 3, dur: 4, moeda: 5, num: 6 };
  const STYLES = XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
    + '<numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="hh:mm"/><numFmt numFmtId="166" formatCode="[h]:mm:ss"/></numFmts>'
    + '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>'
    + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0C1F38"/><bgColor indexed="64"/></patternFill></fill></fills>'
    + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + '<cellXfs count="7">'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top"/></xf>'
    + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>'
    + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
    + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="left" vertical="top"/></xf>'
    + '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
    + '<xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
    + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>'
    + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

  /* conversões para o número de série do Excel (dias desde 30/12/1899) */
  const serieData = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); if (!m) return null; return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000); };
  const serieHora = (s) => { const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(String(s || "")); if (!m) return null; return (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) / 86400; };
  const serieDur = (seg) => (seg == null || seg === "" || !isFinite(+seg)) ? null : Math.round(+seg) / 86400;

  function celula(v, tipo, ref) {
    if (v == null || v === "") return "";
    if (tipo === "data") { const n = serieData(v); if (n != null) return `<c r="${ref}" s="2"><v>${n}</v></c>`; }
    else if (tipo === "hora") { const n = serieHora(v); if (n != null) return `<c r="${ref}" s="3"><v>${n}</v></c>`; }
    else if (tipo === "dur") { const n = serieDur(v); if (n != null) return `<c r="${ref}" s="4"><v>${n}</v></c>`; }
    else if ((tipo === "moeda" || tipo === "num") && isFinite(+v)) return `<c r="${ref}" s="${ESTILO[tipo]}"><v>${+v}</v></c>`;
    return `<c r="${ref}" s="0" t="inlineStr"><is><t xml:space="preserve">${xesc(v)}</t></is></c>`;
  }
  const LARG = { data: 12, hora: 8, dur: 11, moeda: 13, num: 9 };
  function folha({ cols, linhas }) {
    const ult = colL(cols.length - 1), n = linhas.length + 1;
    const cab = `<row r="1" ht="20" customHeight="1">${cols.map((c, j) => `<c r="${colL(j)}1" s="1" t="inlineStr"><is><t xml:space="preserve">${xesc(c.t)}</t></is></c>`).join("")}</row>`;
    const corpo = linhas.map((l, i) => `<row r="${i + 2}">${cols.map((c, j) => celula(c.f ? c.f(l[c.k], l) : l[c.k], c.tipo || "texto", colL(j) + (i + 2))).join("")}</row>`).join("");
    return XML + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + `<dimension ref="A1:${ult}${n}"/>`
      + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews>'
      + '<sheetFormatPr defaultRowHeight="15"/>'
      + `<cols>${cols.map((c, j) => `<col min="${j + 1}" max="${j + 1}" width="${c.larg || LARG[c.tipo] || 18}" customWidth="1"/>`).join("")}</cols>`
      + `<sheetData>${cab}${corpo}</sheetData>`
      + `<autoFilter ref="A1:${ult}${n}"/>`
      + '</worksheet>';
  }
  /* nome de aba: até 31 caracteres, sem : \ / ? * [ ] */
  const nomeAba = (s, i) => (String(s || "").replace(/[:\\/?*\[\]]/g, " ").trim().slice(0, 31)) || "Planilha" + (i + 1);
  function montar(abas) {
    abas = (Array.isArray(abas) ? abas : [abas]).filter((a) => a && a.cols && a.cols.length);
    if (!abas.length) throw new Error("Planilha sem colunas");
    const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", P = "http://schemas.openxmlformats.org/package/2006/relationships";
    return zip([
      ["[Content_Types].xml", XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
        + abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("") + "</Types>"],
      ["_rels/.rels", XML + `<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ["xl/workbook.xml", XML + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets>${abas.map((a, i) => `<sheet name="${xesc(nomeAba(a.aba, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`],
      ["xl/_rels/workbook.xml.rels", XML + `<Relationships xmlns="${P}">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${abas.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ["xl/styles.xml", STYLES],
      ...abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, folha(a)]),
    ]);
  }
  function baixar(nome, abas) {
    const blob = montar(abas), u = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = u; a.download = String(nome || "planilha").replace(/\.xlsx$/i, "") + ".xlsx";
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 1000);
    return blob;
  }
  const slug = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  window.PP_XLSX = { montar, baixar, slug };
})();
