/*
  Movimento comum das cenas (skill video-falado; o index.html carrega este arquivo antes de montar as cenas).
  Cada cena usa: const M = window.MOV;
  Tudo é função do tempo da timeline: sem relógio, sem medida de layout, sem aleatório.

  Gramática (references/movimento.md da skill):
  - câmera: empurrão lento e contínuo 1,00 -> 1,05-1,12 em cada plano, linear, sem volta;
    um corte dentro da cena zera a câmera (M.zera) no mesmo quadro em que o conteúdo troca;
  - soco: a câmera vai até a linha marcada (até ~1,22, 0,6 s in-out) e volta;
  - entradas: mola (back.out) em cartões, chips e ícones; power3.out de baixo em janelas grandes;
  - marca-texto: wipe da esquerda para a direita em 0,35 s; números contam até o valor final;
  - transições entre cenas (no máximo 3 ou 4 no vídeo): push (sobe), whip (de lado, com desfoque horizontal), iris
    (círculo que abre num ponto) e fenda (faixa que abre do meio). A cena que sai e a que entra fazem o mesmo
    movimento, na mesma curva: M.sai_cena e M.entra_cena.
*/
(function () {
  const FPS = 30;
  const M = {};

  // câmera: empurrão lento, linear, sem volta (t0 -> t1).
  // Zona segura: o que está entre y 100 e 50 px acima da borda de baixo do palco (y 1130 no split, 1870 no full)
  // continua dentro do palco até o fim do empurrão. Para isso a origem desce o quanto precisar e, se nem assim
  // couber, a escala diminui (no split, o máximo fica perto de 1,14). Abaixo da zona segura, o empurrão corta.
  M.SEGURA = { topo: 100, base: 50 };
  M.camera = function (tl, sel, t0, t1, s, origem) {
    const ajuste = M.origemSegura(sel, s || 1.12, origem || "50% 45%");
    tl.fromTo(
      sel,
      { scale: 1, transformOrigin: ajuste.origem },
      { scale: ajuste.s, duration: Math.max(0.05, t1 - t0), ease: "none" },
      t0,
    );
  };

  // altura do palco da camada sel (.stage; .stage.full = tela toda); sem palco, 1180. Lê a classe, não o layout.
  M.alturaPalco = function (sel) {
    const el = typeof sel === "string" ? document.querySelector(sel) : sel;
    const st = el && el.closest ? el.closest(".stage") : null;
    return st && st.classList.contains("full") ? 1920 : 1180;
  };

  // origem e escala do empurrão que mantêm a zona segura dentro do palco (conta pura). sel pode ser a altura do palco.
  // Um ponto p vai para y + (p - y) * s: a base da zona fica no palco com y >= (s * base - H) / (s - 1) e o topo com
  // y <= s * topo / (s - 1); se as duas não cabem juntas, s cai para H / (base - topo).
  M.origemSegura = function (sel, s, origem) {
    const H = typeof sel === "number" ? sel : M.alturaPalco(sel);
    const partes = String(origem).trim().split(/\s+/);
    const ox = partes[0] || "50%";
    const oy = partes[1] || "50%";
    let y = /%$/.test(oy) ? (parseFloat(oy) * H) / 100 : parseFloat(oy);
    if (!isFinite(y)) y = H / 2;
    if (!(s > 1)) return { origem: ox + " " + oy, s: s, y: y };
    const cima = M.SEGURA.topo;
    const baixo = H - M.SEGURA.base;
    const sOk = Math.min(s, H / (baixo - cima));
    const yOk = Math.min(Math.max(y, (sOk * baixo - H) / (sOk - 1)), (sOk * cima) / (sOk - 1));
    if (sOk === s && yOk === y) return { origem: ox + " " + oy, s: s, y: y };
    return { origem: ox + " " + Math.round(yOk * 10) / 10 + "px", s: Math.floor(sOk * 1000) / 1000, y: yOk };
  };

  // corte: devolve a camada ao enquadramento neutro num quadro só
  M.zera = function (tl, sel, t) {
    tl.set(sel, { scale: 1, x: 0, y: 0 }, t);
  };

  // soco de câmera: o ponto p (coordenadas da cena) vai para c com escala s; volta em tOut (null = fica)
  M.soco = function (tl, sel, p, s, tIn, tOut, c) {
    c = c || p;
    tl.fromTo(
      sel,
      { scale: 1, x: 0, y: 0, transformOrigin: "0px 0px" },
      { scale: s, x: c.x - p.x * s, y: c.y - p.y * s, duration: 0.6, ease: "power2.inOut" },
      tIn,
    );
    if (tOut != null) tl.to(sel, { scale: 1, x: 0, y: 0, duration: 0.6, ease: "power2.inOut" }, tOut);
  };

  // entradas (mola, janela, linhas): o.ir === false = reentrada de algo que já apareceu antes
  // na cena (o estado inicial só vale a partir de t; antes disso o elemento fica como estava)

  // entrada com mola: cartões, chips, ícones, palavras grandes
  M.mola = function (tl, sel, t, o) {
    o = o || {};
    const st = o.st == null ? 0.12 : o.st;
    tl.fromTo(
      sel,
      { scale: o.de == null ? 0.8 : o.de, x: o.x || 0, y: o.y || 0, transformOrigin: o.origem || "50% 50%" },
      { scale: 1, x: 0, y: 0, duration: o.dur || 0.55, ease: o.ease || "back.out(1.6)", stagger: st, immediateRender: o.ir !== false },
      t,
    );
    tl.fromTo(sel, { opacity: 0 }, { opacity: 1, duration: 0.16, ease: "power1.out", stagger: st, immediateRender: o.ir !== false }, t);
  };

  // entrada de janela grande: sobe de y +80 com power3.out
  M.janela = function (tl, sel, t, o) {
    o = o || {};
    tl.fromTo(
      sel,
      { opacity: 0, y: o.y == null ? 80 : o.y },
      { opacity: 1, y: 0, duration: o.dur || 0.55, ease: "power3.out", stagger: o.st == null ? 0.12 : o.st, immediateRender: o.ir !== false },
      t,
    );
  };

  // linhas de código/texto entrando em cascata (sobreposição: a próxima começa antes da anterior pousar)
  M.linhas = function (tl, sel, t, o) {
    o = o || {};
    tl.fromTo(
      sel,
      { opacity: 0, x: o.x == null ? -18 : o.x },
      { opacity: 1, x: 0, duration: 0.45, ease: "power3.out", stagger: o.st == null ? 0.06 : o.st, immediateRender: o.ir !== false },
      t,
    );
  };

  // saída curta: encolhe e sai na direção do movimento
  M.sai = function (tl, sel, t, o) {
    o = o || {};
    tl.to(
      sel,
      { opacity: 0, scale: o.s == null ? 0.9 : o.s, x: o.x || 0, y: o.y || 0, duration: o.dur || 0.25, ease: "power3.in", stagger: o.st || 0 },
      t,
    );
  };

  // corte seco: some / aparece num quadro
  M.some = function (tl, sel, t) {
    tl.set(sel, { opacity: 0 }, t);
  };
  M.mostra = function (tl, sel, t) {
    tl.set(sel, { opacity: 1 }, t);
  };

  // marca-texto dourado: wipe da esquerda para a direita
  M.marca = function (tl, sel, t, dur) {
    tl.fromTo(
      sel,
      { clipPath: "inset(0% 100% 0% 0%)" },
      { clipPath: "inset(0% 0% 0% 0%)", duration: dur || 0.35, ease: "power2.inOut" },
      t,
    );
  };

  // sublinhado que corre (classe .ul dourada ou .bad vermelha); esp = espessura em px
  M.sublinha = function (tl, sel, t, esp, dur) {
    tl.fromTo(
      sel,
      { backgroundSize: "0% " + esp + "px" },
      { backgroundSize: "100% " + esp + "px", duration: dur || 0.35, ease: "power2.inOut" },
      t,
    );
  };

  // número que conta até o valor escrito no HTML (formato brasileiro: 1.121 / 0,60).
  // O texto final é exatamente o do HTML; antes de t o elemento mostra zero.
  M.conta = function (tl, sel, t, dur) {
    const el = document.querySelector(sel);
    if (!el) return;
    const final = el.textContent.trim();
    const dec = final.indexOf(",") >= 0 ? final.split(",")[1].length : 0;
    const alvo = parseFloat(final.replace(/\./g, "").replace(",", "."));
    const fmt = function (v) {
      const s = v.toFixed(dec).split(".");
      const i = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return s.length > 1 ? i + "," + s[1] : i;
    };
    const ease = gsap.parseEase("power2.out");
    const n = Math.max(1, Math.round((dur || 0.8) * FPS));
    tl.set(sel, { textContent: fmt(0) }, 0);
    for (let k = 1; k <= n; k++) {
      tl.set(sel, { textContent: k === n ? final : fmt(alvo * ease(k / n)) }, t + ((dur || 0.8) * k) / n);
    }
  };

  // digitação: a camada sel (com --p de 0 a 1) revela n caracteres em degraus; o cursor pisca e some
  M.digita = function (tl, sel, cursor, t, dur, n) {
    tl.fromTo(sel, { "--p": 0 }, { "--p": 1, duration: dur, ease: "steps(" + n + ")" }, t);
    tl.set(cursor, { opacity: 1 }, t);
    tl.to(cursor, { opacity: 0.15, duration: 0.18, ease: "none", repeat: 3, yoyo: true }, t + dur);
    tl.set(cursor, { opacity: 0 }, t + dur + 0.72);
  };

  // contorno que se desenha em volta de uma área (foco num print): a caixa cresce do centro e acende
  M.foco = function (tl, sel, t, dur) {
    tl.fromTo(
      sel,
      { opacity: 0, scale: 1.08, transformOrigin: "50% 50%" },
      { opacity: 1, scale: 1, duration: dur || 0.4, ease: "back.out(1.7)" },
      t,
    );
  };

  // realce de sintaxe das janelas de código: colore o texto das linhas (.ln .tx) dentro de sel pela linguagem, que
  // vem de data-lang na janela (.cw) ou da extensão do arquivo na barra (.cw-file): py, js/mjs/ts/jsx/tsx, json,
  // sh/bash, yaml/yml. O que já tem cor à mão (.kw, .st, .cm, .sx-*) e a cópia do marca-texto (.hl-top) ficam como
  // estão. Chame uma vez, antes de montar a timeline: só troca texto por <span class="sx-...">, sem medir nada.
  M.LINGUAS = {
    py: "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield self",
    js: "as async await break case catch class const continue default delete do else enum export extends false finally for from function if implements import in instanceof interface let new null of return static super switch this throw true try type typeof undefined var void while yield",
    json: "true false null",
    sh: "case do done elif else esac export fi for function if in local return then until while",
    yaml: "true false null yes no on off",
  };
  const EXT = { py: "py", js: "js", mjs: "js", cjs: "js", ts: "js", jsx: "js", tsx: "js", json: "json", sh: "sh", bash: "sh", yaml: "yaml", yml: "yaml" };
  M.lingua = function (cw) {
    const dl = cw && cw.getAttribute ? cw.getAttribute("data-lang") : null;
    if (dl) return EXT[dl] || dl;
    const arq = cw && cw.querySelector ? cw.querySelector(".cw-file") : null;
    const m = arq ? arq.textContent.trim().match(/\.([a-z0-9]+)$/i) : null;
    return m ? EXT[m[1].toLowerCase()] || null : null;
  };
  // texto de uma linha -> [[classe ou null, trecho]]; puro, para dar para testar fora do navegador
  M.tokens = function (txt, lingua) {
    const kw = new Set((M.LINGUAS[lingua] || "").split(" "));
    const coment = lingua === "js" ? "//" : lingua === "json" ? null : "#";
    const out = [];
    const poe = function (c, s) {
      if (!s) return;
      const u = out[out.length - 1];
      if (u && u[0] === c) u[1] += s;
      else out.push([c, s]);
    };
    let i = 0;
    while (i < txt.length) {
      const c = txt[i];
      const antes = txt.slice(0, i).replace(/\s+$/, "");
      if (coment && txt.startsWith(coment, i) && (coment !== "#" || lingua !== "sh" || i === 0 || /\s/.test(txt[i - 1]))) {
        poe("sx-cm", txt.slice(i));
        break;
      }
      if (c === '"' || c === "'" || (c === "`" && lingua === "js")) {
        let j = i + 1;
        while (j < txt.length && txt[j] !== c) j += txt[j] === "\\" ? 2 : 1;
        const s = txt.slice(i, j + 1);
        const chave = (lingua === "json" || lingua === "yaml") && /^\s*:/.test(txt.slice(j + 1));
        poe(chave ? "sx-kwarg" : "sx-st", s);
        i = j + 1;
        continue;
      }
      if (/[A-Za-z_$]/.test(c) || (lingua === "sh" && c === "-" && /^--?[A-Za-z]/.test(txt.slice(i)) && /(^|\s)$/.test(txt.slice(0, i)))) {
        let j = i + 1;
        while (j < txt.length && /[\w$-]/.test(txt[j]) && (txt[j] !== "-" || lingua === "sh" || lingua === "yaml")) j++;
        const w = txt.slice(i, j);
        const resto = txt.slice(j);
        let cls = null;
        if (w[0] === "-") cls = "sx-kwarg";
        else if (kw.has(w)) cls = "sx-kw";
        else if (lingua === "yaml" && /^\s*:/.test(resto) && /^\s*$/.test(txt.slice(0, i).replace(/^\s*-\s/, ""))) cls = "sx-kwarg";
        // kwarg: depois de ( ou , ou no começo da linha (chamada quebrada em várias linhas); "x = 1" com espaço segue variável
        else if (lingua === "py" && /^=(?!=)/.test(resto) && (/[(,]$/.test(antes) || antes === "")) cls = "sx-kwarg";
        else if (lingua === "js" && /^\s*:/.test(resto) && /[{,]$/.test(antes)) cls = "sx-kwarg";
        else if (/^[A-Z][A-Z0-9_]+$/.test(w)) cls = "sx-const";
        else if (/^[A-Z]/.test(w)) cls = "sx-cls";
        else if (/^\s*\(/.test(resto)) cls = "sx-fn";
        poe(cls, w);
        i = j;
        continue;
      }
      if (/[0-9]/.test(c)) {
        let j = i + 1;
        while (j < txt.length && /[0-9._xa-fA-F]/.test(txt[j])) j++;
        poe("sx-num", txt.slice(i, j));
        i = j;
        continue;
      }
      if ("()[]{},.:;=<>+-*/%!&|?".indexOf(c) >= 0) {
        poe("sx-pu", c);
        i++;
        continue;
      }
      poe(null, c);
      i++;
    }
    return out;
  };
  M.realce = function (sel) {
    const raiz = typeof sel === "string" ? document.querySelector(sel) : sel;
    if (!raiz) return;
    const janelas = raiz.classList && raiz.classList.contains("cw") ? [raiz] : Array.from(raiz.querySelectorAll(".cw"));
    if (!janelas.length && raiz.closest) janelas.push(raiz.closest(".cw"));
    janelas.forEach(function (cw) {
      if (!cw) return;
      const lingua = M.lingua(cw);
      if (!lingua || !M.LINGUAS[lingua]) return;
      const fora = /(^|\s)(hl-top|kw|st|cm|no|tw-caret|sx-[a-z]+)(\s|$)/;
      cw.querySelectorAll(".ln .tx").forEach(function (tx) {
        const textos = [];
        const anda = document.createTreeWalker(tx, NodeFilter.SHOW_TEXT);
        for (let n = anda.nextNode(); n; n = anda.nextNode()) {
          let p = n.parentNode;
          let pula = false;
          while (p && p !== tx) {
            if (fora.test(p.getAttribute("class") || "")) pula = true;
            p = p.parentNode;
          }
          if (!pula && n.nodeValue.trim()) textos.push(n);
        }
        textos.forEach(function (n) {
          const frag = document.createDocumentFragment();
          M.tokens(n.nodeValue, lingua).forEach(function (t) {
            if (!t[0]) return frag.appendChild(document.createTextNode(t[1]));
            const s = document.createElement("span");
            s.className = t[0];
            s.textContent = t[1];
            frag.appendChild(s);
          });
          n.parentNode.replaceChild(frag, n);
        });
      });
    });
  };

  // cor do tema (variável de assets/theme.css), para animar cor com a paleta do projeto
  M.cor = function (nome, reserva) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
    return v || reserva;
  };

  // ---- transições entre cenas. id = prefixo da cena (o mesmo do data-composition-id).
  // A cena precisa ter #<id>-tr (camada de transição) e, para o whip, o filtro SVG #<id>-hb com #<id>-hbg.
  // Os tempos vêm do retime (ENTRA, SAI, D, TAIL no bloco de tempos): a saída começa em D e dura TAIL.
  M.PUSH = 0.45;
  M.WHIP = 0.4;

  M.IRIS = 0.5;
  M.FENDA = 0.4;
  // íris e fenda: a cena que entra abre por um recorte (clip-path) e a que sai ganha um buraco do mesmo tamanho
  // (mask-image), os dois pela mesma variável e na mesma curva. Assim a passagem fica igual qualquer que seja a cena
  // desenhada por cima. A íris abre no ponto que vem no tipo ("iris 30% 60%"): o último lugar que o olho viu.
  function raioIris(tr, ponto) {
    const el = document.querySelector(tr);
    const w = (el && el.offsetWidth) || 1080;
    const h = (el && el.offsetHeight) || 1180;
    const p = String(ponto).split(" ").map(parseFloat);
    const x = (p[0] / 100) * w;
    const y = (p[1] / 100) * h;
    return Math.ceil(Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y))) + 2;
  }
  const pontoDe = (tipo) => String(tipo).split(" ").slice(1).join(" ") || "50% 45%";
  const FENDA_MASCARA = "linear-gradient(180deg, #000 calc(50% - var(--fenda)), transparent calc(50% - var(--fenda)), transparent calc(50% + var(--fenda)), #000 calc(50% + var(--fenda)))";

  M.entra_cena = function (tl, id, tipo) {
    const tr = "#" + id + "-tr";
    const base = String(tipo).split(" ")[0];
    if (base === "iris") {
      const ponto = pontoDe(tipo);
      tl.set(tr, { clipPath: "circle(var(--iris) at " + ponto + ")" }, 0);
      tl.fromTo(tr, { "--iris": "0px" }, { "--iris": raioIris(tr, ponto) + "px", duration: M.IRIS, ease: "power2.inOut" }, 0);
      tl.set(tr, { clipPath: "none" }, M.IRIS);
    } else if (base === "fenda") {
      tl.set(tr, { clipPath: "inset(calc(50% - var(--fenda)) 0px calc(50% - var(--fenda)) 0px)" }, 0);
      tl.fromTo(tr, { "--fenda": "0%" }, { "--fenda": "50%", duration: M.FENDA, ease: "power3.inOut" }, 0);
      tl.set(tr, { clipPath: "none" }, M.FENDA);
    } else if (tipo === "push") {
      tl.fromTo(tr, { yPercent: 100 }, { yPercent: 0, duration: M.PUSH, ease: "expo.inOut" }, 0);
    } else if (tipo === "whip") {
      tl.set(tr, { filter: "url(#" + id + "-hb)" }, 0);
      tl.fromTo(tr, { xPercent: 100 }, { xPercent: 0, duration: M.WHIP, ease: "expo.inOut" }, 0);
      // desfoque máximo até o meio do movimento (onde a velocidade é maior), depois some
      tl.set("#" + id + "-hbg", { attr: { stdDeviation: "40 0" } }, 0);
      tl.to("#" + id + "-hbg", { attr: { stdDeviation: "0 0" }, duration: M.WHIP / 2, ease: "power2.out" }, M.WHIP / 2);
      tl.set(tr, { filter: "none" }, M.WHIP);
    }
  };

  M.sai_cena = function (tl, id, tipo, t) {
    const tr = "#" + id + "-tr";
    const base = String(tipo).split(" ")[0];
    if (base === "iris") {
      const ponto = pontoDe(tipo);
      const m = "radial-gradient(circle at " + ponto + ", transparent var(--iris), #000 calc(var(--iris) + 1px))";
      tl.set(tr, { "--iris": "0px", maskImage: m, webkitMaskImage: m }, t);
      tl.to(tr, { "--iris": raioIris(tr, ponto) + "px", duration: M.IRIS, ease: "power2.inOut" }, t);
    } else if (base === "fenda") {
      tl.set(tr, { "--fenda": "0%", maskImage: FENDA_MASCARA, webkitMaskImage: FENDA_MASCARA }, t);
      tl.to(tr, { "--fenda": "50%", duration: M.FENDA, ease: "power3.inOut" }, t);
    } else if (tipo === "push") {
      tl.to(tr, { yPercent: -100, duration: M.PUSH, ease: "expo.inOut" }, t);
    } else if (tipo === "whip") {
      tl.set(tr, { filter: "url(#" + id + "-hb)" }, t);
      tl.to(tr, { xPercent: -100, duration: M.WHIP, ease: "expo.inOut" }, t);
      tl.fromTo("#" + id + "-hbg", { attr: { stdDeviation: "0 0" } }, { attr: { stdDeviation: "40 0" }, duration: M.WHIP / 2, ease: "power2.in", immediateRender: false }, t);
    }
  };

  window.MOV = M;
})();
