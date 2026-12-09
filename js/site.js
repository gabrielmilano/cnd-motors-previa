/* CND Motors — prévia "Estúdio". O conteúdo (estoque, ficha, perguntas, dados estruturados) já vem
   no HTML, gerado por gerar-site.py: o Google e as IAs leem sem rodar JavaScript.
   Este arquivo só acrescenta comportamento: giro do carro, filtros, detalhes e galeria. */
(() => {
  const reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const raiz = document.body.dataset.raiz || "";

  /* Menu do celular */
  const topo = document.querySelector(".topo"), mb = document.querySelector(".menu-bt");
  if (mb) {
    const fecha = () => { topo.classList.remove("aberto"); mb.setAttribute("aria-expanded", false); mb.setAttribute("aria-label", "Abrir menu"); };
    mb.addEventListener("click", () => {
      const a = topo.classList.toggle("aberto");
      mb.setAttribute("aria-expanded", a); mb.setAttribute("aria-label", a ? "Fechar menu" : "Abrir menu");
    });
    topo.addEventListener("click", (e) => { if (e.target.closest("ul a")) fecha(); }); // link da mesma página: fecha e rola
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecha(); });
  }

  /* ---------- Giro ----------
     A configuração de cada carro vem no HTML (data-giro, gerado a partir de midia.json): pasta, quadros e cor.
     Pilha de fotos; a posição p (0..n) vem do arraste. Entre dois ângulos a foto seguinte entra por
     transparência, então o arraste é contínuo com 6 fotos e fica liso com 36 ou 72 (vídeo da plataforma).
     Zoom: duplo clique/toque ou a lupa; com zoom, arrastar passeia pela foto em vez de girar. */
  function montarGiro(el, giro) {
    const n = giro.quadros.length, pasta = giro.pasta;
    const q = el.querySelector(".quadros");
    const alt = q.querySelector("img")?.alt || "";
    q.innerHTML = giro.quadros.map((f, i) =>
      `<img src="${pasta + f}.webp" srcset="${pasta + f}-p.webp 800w, ${pasta + f}.webp 1600w" sizes="100vw" alt="${i ? "" : alt}" draggable="false"${i ? ' loading="lazy"' : ' fetchpriority="high" style="view-transition-name:carro"'}>`).join("");
    const imgs = [...q.querySelectorAll("img")];
    const ponteiro = el.querySelector(".ponteiro"), rot = el.querySelector(".dial .rotulo");
    el.style.setProperty("--pintura", giro.pintura);
    document.documentElement.style.setProperty("--pintura", giro.pintura);
    q.tabIndex = 0; q.setAttribute("role", "slider"); q.setAttribute("aria-label", "Girar o carro (setas esquerda e direita)");
    q.setAttribute("aria-valuemin", 0); q.setAttribute("aria-valuemax", 360);
    let p = 0, vel = 0, raf = 0, x0 = null, y0 = 0, ult = 0, tUlt = 0, moveu = false;
    let zoom = 1, tx = 0, ty = 0, tx0 = 0, ty0 = 0;
    const mod = (x) => ((x % n) + n) % n;
    function pinta() {
      const a = mod(p), i = Math.floor(a), f = a - i, j = (i + 1) % n;
      imgs.forEach((im, k) => { im.style.opacity = k === i ? 1 : k === j ? f : 0; });
      const graus = Math.round(a / n * 360) % 360;
      ponteiro.setAttribute("transform", `rotate(${graus} 26 26)`);
      q.setAttribute("aria-valuenow", graus);
      q.setAttribute("aria-valuetext", `${graus} graus`);
    }
    function aplicaZoom() {
      // limita o passeio para a foto nunca sair do palco
      const lx = (q.clientWidth * (zoom - 1)) / 2, ly = (q.clientHeight * (zoom - 1)) / 2;
      tx = Math.max(-lx, Math.min(lx, tx)); ty = Math.max(-ly, Math.min(ly, ty));
      q.style.transform = zoom > 1 ? `translate(${tx}px, ${ty}px) scale(${zoom})` : "";
      el.classList.toggle("com-zoom", zoom > 1);
      btZoom?.setAttribute("aria-pressed", zoom > 1);
      btZoom?.setAttribute("aria-label", zoom > 1 ? "Afastar" : "Aproximar");
      if (zoom > 1) imgs.forEach((im) => (im.sizes = "200vw")); // pede a foto de 1600 px
      rot.textContent = zoom > 1 ? "Arraste para ver de perto" : "Arraste para girar";
    }
    const btZoom = el.querySelector(".bt-zoom"), btTela = el.querySelector(".bt-tela");
    function alternaZoom(cx, cy) {
      cancelAnimationFrame(raf);
      if (zoom > 1) { zoom = 1; tx = ty = 0; }
      else {
        zoom = 2.4;
        const r = q.getBoundingClientRect(); // aproxima no ponto clicado
        tx = cx == null ? 0 : (r.width / 2 - (cx - r.left)) * (zoom - 1);
        ty = cy == null ? 0 : (r.height / 2 - (cy - r.top)) * (zoom - 1);
      }
      aplicaZoom();
    }
    btZoom?.addEventListener("click", () => alternaZoom());
    q.addEventListener("dblclick", (e) => alternaZoom(e.clientX, e.clientY));
    btTela?.addEventListener("click", () => {
      if (document.fullscreenElement) document.exitFullscreen();
      else (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el);
    });
    if (!(document.fullscreenEnabled || document.webkitFullscreenEnabled)) btTela?.remove();
    document.addEventListener("fullscreenchange", () => { zoom = 1; tx = ty = 0; aplicaZoom(); });
    pinta();
    const porPx = () => n / Math.max(q.clientWidth * 0.9, 320); // uma volta ≈ largura do palco
    let toque = 0;
    q.addEventListener("pointerdown", (e) => {
      if (e.button) return;
      // duplo toque no celular (o dblclick não dispara em toque)
      if (e.pointerType === "touch") { const t = performance.now(); if (t - toque < 300) { alternaZoom(e.clientX, e.clientY); toque = 0; return; } toque = t; }
      cancelAnimationFrame(raf); x0 = ult = e.clientX; y0 = e.clientY; tx0 = tx; ty0 = ty; tUlt = performance.now(); vel = 0; moveu = false;
      q.setPointerCapture(e.pointerId); el.classList.add("arrastando");
      if (zoom === 1) rot.textContent = "Girando";
    });
    q.addEventListener("pointermove", (e) => {
      if (x0 === null) return;
      moveu = true;
      if (zoom > 1) { tx = tx0 + (e.clientX - x0); ty = ty0 + (e.clientY - y0); aplicaZoom(); return; }
      const agora = performance.now(), dx = e.clientX - ult;
      p -= dx * porPx(); vel = (-dx * porPx() / Math.max(agora - tUlt, 1)) * 16;
      ult = e.clientX; tUlt = agora; pinta();
    });
    const solta = () => {
      if (x0 === null) return; x0 = null; el.classList.remove("arrastando");
      if (zoom > 1) return;
      rot.textContent = "Arraste para girar";
      if (reduz || !moveu) return;
      const inercia = () => { vel *= 0.92; p += vel; pinta(); if (Math.abs(vel) > 0.002) raf = requestAnimationFrame(inercia); };
      raf = requestAnimationFrame(inercia);
    };
    q.addEventListener("pointerup", solta); q.addEventListener("pointercancel", solta);
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault(); cancelAnimationFrame(raf); p = Math.round(p) + (e.key === "ArrowRight" ? 1 : -1); pinta();
      } else if (e.key === "+" || e.key === "-" || e.key === "Escape") {
        if ((e.key === "+") !== (zoom > 1) || (e.key === "Escape" && zoom > 1)) alternaZoom();
      }
    });
    // A única animação automática do site: uma volta inteira ao abrir, para mostrar que dá para girar.
    if (!reduz) {
      const comeca = () => {
        const ini = performance.now(), dur = 2600;
        const volta = (t) => {
          if (x0 !== null || zoom > 1) return;
          const k = Math.min((t - ini) / dur, 1), ease = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          p = ease * n; pinta(); if (k < 1) raf = requestAnimationFrame(volta);
        };
        raf = requestAnimationFrame(volta);
      };
      Promise.all(imgs.map((im) => (im.loading = "eager", im.decode().catch(() => {})))).then(() => setTimeout(comeca, 300));
    }
  }
  document.querySelectorAll(".estudio[data-giro]").forEach((el) => {
    try { montarGiro(el, JSON.parse(el.dataset.giro)); } catch (err) { el.querySelector(".dial")?.remove(); }
  });

  /* ---------- 3D (Gaussian Splatting) ----------
     Só quando o carro tem um arquivo .spz/.ply em midia.json. three.js e Spark (World Labs, MIT) são baixados
     no primeiro clique no botão "3D", nunca antes: a página continua leve para quem só quer ver as fotos.
     abrir3d(palco, url, ativo) monta o visualizador dentro de "palco"; ativo() diz se deve desenhar. */
  async function abrir3d(palco3d, url, ativo = () => true, oq = "o carro") {
    palco3d.innerHTML = `<p class="carregando">Carregando ${oq} em 3D…</p>`;
    try {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
      const { SparkRenderer, SplatMesh } = await import("@sparkjsdev/spark");
      const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      const scene = new THREE.Scene();
      scene.add(new SparkRenderer({ renderer }));
      const camera = new THREE.PerspectiveCamera(45, 1, 0.01, 1000);
      camera.position.set(0, 0.5, 2.6);
      const splat = new SplatMesh({ url });
      splat.quaternion.set(1, 0, 0, 0); // splats de celular costumam vir de cabeça para baixo
      scene.add(splat);
      const ctl = new OrbitControls(camera, renderer.domElement);
      Object.assign(ctl, { enableDamping: true, autoRotate: !reduz, autoRotateSpeed: 0.8, minDistance: 0.8, maxDistance: 8, enablePan: false });
      ctl.addEventListener("start", () => (ctl.autoRotate = false));
      const ajusta = () => { const w = palco3d.clientWidth, h = palco3d.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
      new ResizeObserver(ajusta).observe(palco3d);
      palco3d.replaceChildren(renderer.domElement);
      renderer.domElement.setAttribute("aria-label", `${oq[0].toUpperCase() + oq.slice(1)} em 3D: arraste para girar, role ou pince para aproximar`);
      renderer.domElement.setAttribute("role", "img");
      ajusta();
      renderer.setAnimationLoop(() => { if (ativo()) { ctl.update(); renderer.render(scene, camera); } });
      palco3d._r3d = renderer; // usado só nos testes automáticos (para fotografar a tela)
    } catch (err) {
      palco3d.innerHTML = '<p class="carregando">Não deu para abrir o 3D neste aparelho.</p>';
      console.warn(err);
    }
  }
  document.querySelectorAll(".estudio[data-splat] .bt-3d").forEach((bt) => {
    const el = bt.closest(".estudio");
    let palco3d = null;
    bt.addEventListener("click", () => {
      const liga = bt.getAttribute("aria-pressed") !== "true";
      bt.setAttribute("aria-pressed", liga);
      el.classList.toggle("modo-3d", liga);
      if (!liga || palco3d) return;
      palco3d = document.createElement("div");
      palco3d.className = "palco-3d";
      el.appendChild(palco3d);
      abrir3d(palco3d, el.dataset.splat, () => el.classList.contains("modo-3d"));
    });
  });
  /* Modelo 3D em malha (GLB): <model-viewer> do Google (Apache 2.0), baixado só no clique.
     Gira com o dedo, aproxima e, no celular, mostra o carro em tamanho real pela câmera (realidade aumentada). */
  document.querySelectorAll(".estudio[data-glb] .bt-3d").forEach((bt) => {
    const el = bt.closest(".estudio");
    let palco3d = null;
    bt.addEventListener("click", () => {
      const liga = bt.getAttribute("aria-pressed") !== "true";
      bt.setAttribute("aria-pressed", liga);
      el.classList.toggle("modo-3d", liga);
      if (!liga || palco3d) return;
      palco3d = document.createElement("div");
      palco3d.className = "palco-3d";
      palco3d.innerHTML = '<p class="carregando">Carregando o carro em 3D…</p>';
      el.appendChild(palco3d);
      if (!customElements.get("model-viewer")) {
        const s = document.createElement("script");
        s.type = "module"; s.src = "https://cdn.jsdelivr.net/npm/@google/model-viewer@4.4.0/dist/model-viewer.min.js";
        document.head.appendChild(s);
      }
      const mv = document.createElement("model-viewer");
      Object.entries({
        src: el.dataset.glb, alt: `${el.dataset.nome || "Carro"} em 3D`, "camera-controls": "", "touch-action": "pan-y",
        "shadow-intensity": "1", exposure: "1", "tone-mapping": "neutral", "environment-image": "neutral",
        "camera-orbit": "35deg 75deg 105%", "interaction-prompt": "none", ar: "", "ar-modes": "webxr scene-viewer quick-look", "ar-scale": "auto",
      }).forEach(([k, v]) => mv.setAttribute(k, v));
      if (!reduz) mv.setAttribute("auto-rotate", "");
      mv.innerHTML = '<button slot="ar-button" class="bt luz bt-ar" type="button">Ver na sua garagem</button>';
      mv.addEventListener("load", () => palco3d.querySelector(".carregando")?.remove());
      mv.addEventListener("error", () => { palco3d.querySelector(".carregando").textContent = "Não deu para abrir o 3D neste aparelho."; });
      palco3d.appendChild(mv);
      const aviso = document.createElement("p");
      aviso.className = "aviso-3d";
      aviso.textContent = "Modelo 3D aproximado, gerado a partir das fotos do estúdio. Os detalhes reais estão nas fotos.";
      palco3d.appendChild(aviso);
    });
  });

  // Página de demonstração: o visualizador abre direto
  document.querySelectorAll(".demo-3d[data-splat]").forEach((el) => abrir3d(el, el.dataset.splat, () => true, el.dataset.oque || "o objeto"));

  /* ---------- Vídeos do YouTube: só a capa até o clique; aí entra o player (sem cookies) já tocando, com som ---------- */
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button.yt[data-yt]"); if (!b) return;
    const f = document.createElement("iframe");
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(b.dataset.yt)}?autoplay=1&rel=0&playsinline=1`;
    f.title = b.getAttribute("aria-label").replace(/^Assistir: /, "");
    f.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    f.allowFullscreen = true;
    f.className = "yt-player";
    b.replaceWith(f);
  });

  /* ---------- Posts do Instagram: o script oficial de incorporação só carrega quando a seção aparece ---------- */
  const ig = document.querySelector(".instagram-media");
  if (ig) {
    const carrega = () => { const s = document.createElement("script"); s.src = "https://www.instagram.com/embed.js"; s.async = true; document.body.appendChild(s); };
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); carrega(); } }, { rootMargin: "400px" });
      io.observe(ig);
    } else carrega();
  }

  /* ---------- Estoque: filtro por marca e preço, ordenação e "mostrar mais" sobre a lista que já está no HTML.
     Os links do menu (?marca=Ferrari, ?faixa=acima-1mi) chegam aqui pela URL. ---------- */
  const lista = document.getElementById("lista");
  if (lista) {
    const itens = [...lista.children], fil = document.getElementById("filtro-marcas"), mais = document.getElementById("mais");
    const selFaixa = document.getElementById("faixa"), selOrdem = document.getElementById("ordem"), vazio = document.getElementById("vazio");
    const palavra = lista.dataset.palavra || "carros";
    const q = new URLSearchParams(location.search);
    let marca = q.get("marca") || "", faixa = q.get("faixa") || "", ordem = "preco-desc", mostrar = 12;
    const v = (li, k) => +li.dataset[k];
    const ord = { "preco-desc": (a, b) => v(b, "preco") - v(a, "preco"), "preco-asc": (a, b) => v(a, "preco") - v(b, "preco"),
      novo: (a, b) => v(b, "ano") - v(a, "ano") || v(b, "preco") - v(a, "preco"), km: (a, b) => v(a, "km") - v(b, "km") };
    const naFaixa = (li) => {
      if (!faixa) return true;
      if (faixa === "zero") return v(li, "km") === 0;
      const f = (window.FAIXAS || {})[faixa]; return !f || (v(li, "preco") >= f[0] && v(li, "preco") < f[1]);
    };
    function desenha() {
      const xs = itens.filter((li) => (!marca || li.dataset.marca === marca) && naFaixa(li)).sort(ord[ordem]);
      itens.forEach((li) => (li.hidden = true));
      // ritmo da vitrine: dois lado a lado, e a cada cinco um ocupa a largura toda
      xs.forEach((li, i) => { lista.appendChild(li); li.hidden = i >= mostrar; li.classList.toggle("largo", (i + 1) % 5 === 0); });
      mais.hidden = xs.length <= mostrar;
      mais.textContent = `Mostrar mais ${Math.min(12, xs.length - mostrar)} ${palavra}`;
      if (vazio) vazio.hidden = xs.length > 0;
    }
    if (fil) {
      fil.hidden = false; document.getElementById("ordem-rot").hidden = false; document.getElementById("faixa-rot").hidden = false;
      const marcaBt = () => fil.querySelectorAll("button[data-m]").forEach((x) => x.setAttribute("aria-pressed", x.dataset.m === marca));
      if (![...fil.querySelectorAll("button[data-m]")].some((x) => x.dataset.m === marca)) marca = "";
      marcaBt(); selFaixa.value = faixa;
      // marca vinda do menu: rola só a fileira de marcas (na horizontal) até o botão escolhido
      const escolhido = marca && fil.querySelector(`button[aria-pressed="true"]`);
      if (escolhido) fil.scrollLeft = escolhido.offsetLeft - fil.clientWidth / 2 + escolhido.offsetWidth / 2;
      fil.addEventListener("click", (e) => {
        const b = e.target.closest("button[data-m]"); if (!b) return;
        marca = b.dataset.m; mostrar = 12; marcaBt(); desenha();
      });
      selFaixa.addEventListener("change", (e) => { faixa = e.target.value; mostrar = 12; desenha(); });
      selOrdem.addEventListener("change", (e) => { ordem = e.target.value; mostrar = 12; desenha(); });
    }
    mais.addEventListener("click", () => { mostrar += 12; desenha(); });
    desenha();
  }

  /* ---------- Desfile (topo da página inicial) ----------
     Os carros passam sozinhos, um a cada 5 s, mesmo com a página esquecida aberta. Para quando a pessoa passa o
     mouse, usa o teclado, arrasta ou aperta pausa; volta sozinho depois. Com "reduzir movimento" ligado, troca
     por transparência em vez de deslizar. */
  const pista = document.getElementById("pista");
  if (pista) {
    const vagas = [...pista.querySelectorAll(".vaga")], legs = [...document.querySelectorAll(".leg-desfile")];
    const n = vagas.length, cont = document.getElementById("desfile-n"), ver = document.getElementById("desfile-ver");
    const btPausa = document.getElementById("desfile-pausa"), sec = pista.closest(".desfile"), barra = sec.querySelector(".tempo span");
    const DUR = 5000;
    let atual = 0, pausado = false, segurando = false, timer = 0, ini = 0, restante = DUR, x0 = null, dx = 0;
    if (reduz) sec.classList.add("suave");
    // o feixe de luz usa o próprio recorte do carro como máscara; só baixa quando o carro entra
    function mascara(v) {
      const b = v.querySelector(".brilho");
      if (b && !b.style.maskImage) { const u = `url("${b.dataset.m}")`; b.style.webkitMaskImage = u; b.style.maskImage = u; }
    }
    mascara(vagas[0]);
    function vai(i, dir = 1) {
      i = (i + n) % n; if (i === atual) return;
      const de = vagas[atual], para = vagas[i];
      vagas.forEach((v) => v.classList.remove("sai-esq", "sai-dir", "entra-esq", "entra-dir"));
      de.classList.remove("on"); de.classList.add(dir > 0 ? "sai-esq" : "sai-dir"); de.tabIndex = -1;
      para.classList.add(dir > 0 ? "entra-dir" : "entra-esq");
      void para.offsetWidth; // aplica a posição de entrada antes de animar
      para.classList.add("on"); para.classList.remove("entra-dir", "entra-esq"); para.tabIndex = 0;
      para.querySelectorAll("img").forEach((im) => (im.loading = "eager"));
      legs[atual].hidden = true; legs[i].hidden = false; legs[i].classList.remove("on"); void legs[i].offsetWidth; legs[i].classList.add("on");
      atual = i; cont.textContent = i + 1; ver.href = para.href;
      mascara(para);
      vagas[(i + 1) % n].querySelector("img").loading = "eager"; // já baixa o próximo
      reinicia();
    }
    function reinicia() { restante = DUR; agenda(); }
    function agenda() {
      clearTimeout(timer); barra.style.transition = "none"; barra.style.transform = `scaleX(${1 - restante / DUR})`;
      if (pausado || segurando || document.hidden) return;
      void barra.offsetWidth; barra.style.transition = `transform ${restante}ms linear`; barra.style.transform = "scaleX(1)";
      ini = performance.now(); timer = setTimeout(() => vai(atual + 1), restante);
    }
    function segura(s) {
      if (s === segurando) return;
      if (s && !pausado) restante = Math.max(0, restante - (performance.now() - ini));
      segurando = s; agenda();
    }
    document.getElementById("desfile-prox").addEventListener("click", () => vai(atual + 1, 1));
    document.getElementById("desfile-ant").addEventListener("click", () => vai(atual - 1, -1));
    btPausa.addEventListener("click", () => {
      pausado = !pausado; btPausa.setAttribute("aria-pressed", pausado);
      btPausa.setAttribute("aria-label", pausado ? "Continuar o desfile" : "Pausar o desfile");
      if (pausado) restante = Math.max(0, restante - (performance.now() - ini));
      agenda();
    });
    sec.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") segura(true); });
    sec.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") segura(false); });
    sec.addEventListener("focusin", () => segura(true));
    sec.addEventListener("focusout", (e) => { if (!sec.contains(e.relatedTarget)) segura(false); });
    sec.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") { e.preventDefault(); vai(atual + 1, 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); vai(atual - 1, -1); }
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) segura(true); else { segurando = false; agenda(); } });
    // arrastar (mouse ou dedo): o carro acompanha; soltou com mais de 60 px, troca
    pista.addEventListener("pointerdown", (e) => { if (e.button) return; x0 = e.clientX; dx = 0; segura(true); });
    pista.addEventListener("pointermove", (e) => {
      if (x0 === null) return; dx = e.clientX - x0;
      if (Math.abs(dx) > 6) { pista.setPointerCapture(e.pointerId); pista.classList.add("arrastando"); vagas[atual].style.translate = `${dx}px 0`; }
    });
    const solta = () => {
      if (x0 === null) return; x0 = null; pista.classList.remove("arrastando"); vagas[atual].style.translate = "";
      if (Math.abs(dx) > 60) vai(atual + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      segura(false);
    };
    pista.addEventListener("pointerup", solta); pista.addEventListener("pointercancel", solta);
    pista.addEventListener("click", (e) => { if (Math.abs(dx) > 6) { e.preventDefault(); dx = 0; } }, true); // arrastar não abre o carro
    agenda();
  }

  /* ---------- Submenus do topo (Estoque e Serviços): clique/toque abre; Esc ou clique fora fecha ---------- */
  document.querySelectorAll(".topo .submenu > button").forEach((bt) => {
    bt.addEventListener("click", () => {
      const abre = bt.getAttribute("aria-expanded") !== "true";
      document.querySelectorAll(".topo .submenu > button").forEach((x) => x.setAttribute("aria-expanded", false));
      bt.setAttribute("aria-expanded", abre);
    });
  });
  document.addEventListener("click", (e) => { if (!e.target.closest(".topo .submenu")) document.querySelectorAll(".topo .submenu > button").forEach((x) => x.setAttribute("aria-expanded", false)); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") document.querySelectorAll(".topo .submenu > button").forEach((x) => x.setAttribute("aria-expanded", false)); });

  /* ---------- Formulários: viram uma mensagem no WhatsApp da CND ---------- */
  document.querySelectorAll("form.form-zap").forEach((f) => {
    const q = new URLSearchParams(location.search), veic = q.get("veiculo");
    if (veic && f.veiculo) { const op = [...f.veiculo.options].find((o) => o.value.startsWith(veic)); if (op) f.veiculo.value = op.value; }
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const linhas = [`*${f.dataset.assunto}* (pelo site)`];
      f.querySelectorAll("input, select, textarea").forEach((c) => {
        if (!c.name || (c.type === "radio" && !c.checked) || !c.value.trim()) return;
        const rot = c.type === "radio" ? c.closest("fieldset").querySelector("legend").textContent : c.closest("label").querySelector(".rot").textContent;
        linhas.push(`${rot}: ${c.value.trim()}`);
      });
      window.open(`https://wa.me/${f.dataset.zap}?text=${encodeURIComponent(linhas.join("\n"))}`, "_blank", "noopener");
    });
  });

  // transição de elemento compartilhado: a foto clicada vira o palco da página do carro
  // (o nome tem que ser único na página: tira da foto do palco antes de dar à miniatura clicada)
  document.addEventListener("click", (e) => {
    const a = e.target.closest(".vitrine a"); if (!a) return;
    document.querySelectorAll("img").forEach((im) => { if (im.style.viewTransitionName) im.style.viewTransitionName = "none"; });
    a.querySelector("img").style.viewTransitionName = "carro";
  });

  /* ---------- Detalhes: cada item do anúncio mostra a foto daquilo ---------- */
  const detLista = document.getElementById("det-lista");
  if (detLista) {
    const fig = document.getElementById("det-foto"), cap = document.getElementById("det-legenda");
    const troca = (e) => {
      const b = e.target.closest("button[data-foto]"); if (!b) return;
      detLista.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
      cap.textContent = b.textContent;
      const src = raiz + b.dataset.foto;
      if (!fig.src.endsWith(b.dataset.foto)) { fig.style.opacity = 0; setTimeout(() => { fig.src = src; fig.alt = b.textContent; fig.style.opacity = 1; }, 160); }
    };
    detLista.addEventListener("click", troca);
    if (matchMedia("(hover: hover)").matches) detLista.addEventListener("pointerover", troca);
  }

  /* ---------- Galeria em tela cheia (setas do teclado e botões) ---------- */
  const gal = document.getElementById("galeria"), dlg = document.getElementById("luzbox");
  if (gal && dlg) {
    const fotos = [...gal.querySelectorAll("a")].map((a) => a.href), dImg = dlg.querySelector("img");
    let atual = 0;
    const abre = (i) => { atual = (i + fotos.length) % fotos.length; dImg.src = fotos[atual]; dImg.alt = `Foto ${atual + 1} de ${fotos.length}`; };
    gal.addEventListener("click", (e) => { const a = e.target.closest("a"); if (!a) return; e.preventDefault(); abre(+a.dataset.i); dlg.showModal(); });
    dlg.querySelector(".fechar").onclick = () => dlg.close();
    dlg.querySelector(".ant").onclick = () => abre(atual - 1);
    dlg.querySelector(".prox").onclick = () => abre(atual + 1);
    dlg.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") abre(atual - 1); if (e.key === "ArrowRight") abre(atual + 1); });
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target === dImg) dlg.close(); });
  }
})();
