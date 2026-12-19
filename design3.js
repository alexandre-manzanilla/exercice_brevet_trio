// Design 3 : trois graphiques tracés à partir du tableau final, sans librairie et sans IA.
// Ils se redessinent dès que le tableau change (traitement, correction, validation).
(function () {
  const tableau = document.getElementById("final");
  const STATUTS = [["à vérifier", "À vérifier", ["#f062a8", "#a552c4"]], ["ok", "OK", ["#9a9cf5", "#5484d8"]], ["validé", "Validé", ["#4fd0cf", "#3f8fd0"]]];
  const css = ([a, b]) => `linear-gradient(90deg, ${a}, ${b})`;
  const argent = (n) => "CHF " + montantSuisse(n);
  const svg = (balise, attributs = {}, texte) => {
    const e = document.createElementNS("http://www.w3.org/2000/svg", balise);
    for (const [k, v] of Object.entries(attributs)) e.setAttribute(k, v);
    if (texte !== undefined) e.textContent = texte; // jamais de HTML venu des PDF
    return e;
  };

  // Un dégradé SVG par statut  ; « fondu » : il s'efface vers le bas, dans la page
  function degrade(s, id, [a, b], vertical, fondu) {
    const d = svg("linearGradient", { id, x1: 0, y1: 0, x2: vertical ? 0 : 1, y2: 1 }), defs = svg("defs");
    d.append(svg("stop", { offset: 0, "stop-color": a, "stop-opacity": fondu ? .9 : 1 }), svg("stop", { offset: fondu ? .5 : 1, "stop-color": b, "stop-opacity": fondu ? .5 : 1 }));
    if (fondu) d.append(svg("stop", { offset: 1, "stop-color": b, "stop-opacity": 0 }));
    defs.append(d);
    s.append(defs);
    return `url(#${id})`;
  }

  const zone = element("div");
  zone.id = "graphiques";
  const ecran = (titre, classe) => {
    const bloc = element("figure", undefined, "ecran " + classe), legende = element("ul", undefined, "legende");
    const sous = element("p", "", "sous"), corps = element("div");
    bloc.append(element("h3", titre), sous, legende, corps);
    zone.append(bloc);
    return { bloc, legende, sous, corps };
  };
  const vague = element("figure"), aire = { bloc: vague, legende: element("ul", undefined, "legende"), sous: element("p", "", "sous"), corps: element("div") };
  vague.id = "vague";
  vague.append(element("h3", "Factures cumulées"), aire.sous, aire.legende, aire.corps);
  document.querySelector("main").before(vague);
  const anneau = ecran("Documents reçus", ""), barres = ecran("Par fournisseur", "");
  document.querySelector("main > section").prepend(zone);

  const nombre = (t) => { const n = Number(t.replace(/'/g, "")); return Number.isFinite(n) ? n : null; };
  const lire = () => [...tableau.rows].map((tr) => {
    const c = [...tr.cells].map((td) => td.textContent), d = c[3].match(/^(\d\d)\.(\d\d)\.(\d{4})$/);
    return { nom: tr.dataset.nom, type: tr.dataset.type, statut: tr.dataset.statut, fournisseur: c[2] === "—" ? tr.dataset.nom : c[2],
      jour: d ? Date.UTC(d[3], d[2] - 1, d[1]) : null, date: c[3], ttc: nombre(c[7]) };
  });
  const legender = (e, statuts) => e.legende.replaceChildren(...statuts.map(([, libelle, couleur]) => {
    const li = element("li", libelle); li.style.setProperty("--c", css(couleur)); return li;
  }));
  const attendre = (e, texte) => { e.legende.replaceChildren(); e.sous.textContent = ""; e.corps.replaceChildren(element("p", texte, "attente")); };

  // Bulle au survol, au toucher ou au clavier
  function bulle(e, cible, texte) {
    const montrer = () => {
      cacher();
      const b = element("div", texte, "bulle"), r = cible.getBoundingClientRect(), p = e.bloc.getBoundingClientRect();
      e.bloc.append(b);
      b.style.left = Math.max(6, Math.min(p.width - b.offsetWidth - 6, r.left - p.left + r.width / 2 - b.offsetWidth / 2)) + "px";
      b.style.top = Math.max(6, r.top - p.top - b.offsetHeight - 8) + "px";
    };
    const cacher = () => e.bloc.querySelector(".bulle")?.remove();
    cible.setAttribute("tabindex", "0"); cible.setAttribute("role", "img"); cible.setAttribute("aria-label", texte);
    cible.addEventListener("pointerenter", montrer); cible.addEventListener("focus", montrer);
    cible.addEventListener("pointerleave", cacher); cible.addEventListener("blur", cacher);
  }

  // Courbe lissée qui ne dépasse jamais les valeurs réelles (interpolation monotone)
  function courbe(p) {
    if (p.length < 2) return "";
    const pente = p.slice(1).map((b, i) => (b[1] - p[i][1]) / (b[0] - p[i][0]));
    const t = p.map((_, i) => i === 0 || i === p.length - 1 || pente[i - 1] * pente[i] <= 0 ? 0 : 2 * pente[i - 1] * pente[i] / (pente[i - 1] + pente[i]));
    return p.slice(1).map((b, i) => { const a = p[i], h = (b[0] - a[0]) / 3; return `C${a[0] + h},${a[1] + t[i] * h} ${b[0] - h},${b[1] - t[i + 1] * h} ${b[0]},${b[1]}`; }).join("");
  }

  function tracerAire(factures) {
    const datees = factures.filter((f) => f.jour !== null), jours = [...new Set(datees.map((f) => f.jour))].sort((a, b) => a - b);
    const L = aire.corps.clientWidth || 1200, vide = !jours.length, H = vide ? 190 : 340, bas = H - 46, marge = Math.max(0, (L - 1200) / 2);
    const s = svg("svg", { viewBox: `0 0 ${L} ${H}`, height: H });
    const groupes = [["Réglé", STATUTS[1][2], (f) => f.statut !== "à vérifier"], ["À vérifier", STATUTS[0][2], (f) => f.statut === "à vérifier"]]
      .map(([nom, couleur, garde]) => ({ nom, couleur, garde }));
    const nappe = (g, pts) => {
      const trace = `M${pts[0]}` + courbe(pts), id = "nappe-" + groupes.indexOf(g);
      s.append(svg("path", { d: `${trace}L${pts.at(-1)[0]},${H}L${pts[0][0]},${H}Z`, fill: degrade(s, id, g.couleur, true, true) }), svg("path", { d: trace, fill: "none", stroke: g.couleur[0], "stroke-width": 2.5 }));
    };
    if (vide) { // décor sans axe ni chiffre tant qu'il n'y a pas de facture
      aire.legende.replaceChildren();
      aire.sous.textContent = "Les montants s’afficheront ici après un traitement avec une clé OpenAI.";
      nappe(groupes[0], [[0, 40], [.3, 70], [.62, 105], [1, 80]].map(([x, y]) => [x * L, y]));
      nappe(groupes[1], [[0, 120], [.3, 100], [.62, 55], [1, 22]].map(([x, y]) => [x * L, y]));
      s.setAttribute("aria-hidden", "true");
      return aire.corps.replaceChildren(s);
    }
    const total = factures.reduce((t, f) => t + f.ttc, 0), sansDate = factures.length - datees.length;
    aire.sous.textContent = `${argent(total)} TTC au total${sansDate ? `, ${sansDate} facture(s) sans date non tracée(s)` : ""}`;
    legender(aire, [...groupes].reverse().map((g) => [null, g.nom, g.couleur]));
    const debut = jours[0] - 864e5, dates = [debut, ...jours];
    for (const g of groupes) g.v = dates.map((j) => datees.filter((f) => g.garde(f) && f.jour <= j).reduce((t, f) => t + f.ttc, 0));
    const haut = Math.max(...groupes.flatMap((g) => g.v)), brut = haut / 4, p10 = 10 ** Math.floor(Math.log10(brut || 1));
    const pas = [1, 2, 2.5, 5, 10].map((k) => k * p10).find((k) => k >= brut) || 1, sommet = pas * Math.ceil(haut / pas || 1);
    const x0 = marge + 72, x1 = L - marge - (L < 700 ? 34 : 70);
    const x = (j) => x0 + (j - debut) / (jours.at(-1) - debut) * (x1 - x0), y = (v) => bas - v / sommet * (bas - 24);
    let dernier = -99;
    const etiquettes = [];
    jours.forEach((j) => { // une ligne verticale par date, une étiquette s'il y a la place
      s.append(svg("line", { x1: x(j), x2: x(j), y1: 14, y2: bas, stroke: "#ffffff38" }));
      if (x(j) - dernier < 46) return;
      dernier = x(j);
      etiquettes.push(svg("text", { x: x(j), y: bas + 24, "text-anchor": "middle", "font-weight": 700 }, new Date(j).toISOString().slice(5, 10).split("-").reverse().join(".")));
    });
    // Les nappes vont d'un bord à l'autre de l'écran : zéro avant la première facture, dernier cumul ensuite
    for (const g of groupes) nappe(g, [[0, bas], ...dates.map((j, i) => [x(j), y(g.v[i])]), [L, y(g.v.at(-1))]]);
    for (const g of groupes) jours.forEach((j, i) => s.append(svg("circle", { cx: x(j), cy: y(g.v[i + 1]), r: 4.5, fill: "#fff", stroke: g.couleur[0], "stroke-width": 2.5 })));
    s.append(...etiquettes);
    for (let v = 0; v <= sommet + 1e-6; v += pas) s.append(svg("text", { x: marge + 16, y: y(v) + (v ? 4 : -6) }, v.toLocaleString("fr-CH", { maximumFractionDigits: 2 }).replace(/[’\u202f\u00a0]/g, "'")));
    const milieu = (i) => (i < 0 ? x0 : i >= jours.length - 1 ? L : (x(jours[i]) + x(jours[i + 1])) / 2);
    jours.forEach((j, i) => {
      const r = svg("rect", { x: milieu(i - 1), y: 24, width: milieu(i) - milieu(i - 1), height: bas - 24, fill: "transparent" });
      bulle(aire, r, [`Au ${datees.find((f) => f.jour === j).date}`, ...groupes.map((g) => `${g.nom} : ${argent(g.v[i + 1])}`)].join("\n"));
      s.append(r);
    });
    aire.corps.replaceChildren(s);
  }

  function tracerAnneau(docs) {
    if (!docs.length) return attendre(anneau, "Choisissez les PDF, puis lancez le traitement.");
    const parts = STATUTS.map((s) => [...s, docs.filter((d) => d.statut === s[0])]).filter((p) => p[3].length);
    legender(anneau, parts);
    anneau.sous.textContent = "selon leur statut";
    const L = anneau.corps.clientWidth || 280, H = 200, cx = L / 2, cy = H / 2, R = 96, r = 62, s = svg("svg", { viewBox: `0 0 ${L} ${H}`, height: H });
    let a = -Math.PI / 2;
    const vide = parts.length > 1 ? .025 : 0; // petit espace entre les parts
    for (const [, libelle, couleur, liste] of parts) {
      const angle = liste.length / docs.length * 2 * Math.PI, b = a + Math.min(angle - vide, 2 * Math.PI - 1e-4), grand = angle > Math.PI ? 1 : 0;
      const pt = (rayon, t) => `${cx + rayon * Math.cos(t)},${cy + rayon * Math.sin(t)}`, m = a + angle / 2;
      const part = svg("path", { d: `M${pt(R, a)}A${R},${R} 0 ${grand} 1 ${pt(R, b)}L${pt(r, b)}A${r},${r} 0 ${grand} 0 ${pt(r, a)}Z`, fill: degrade(s, "anneau-" + STATUTS.findIndex((x) => x[1] === libelle), couleur) });
      bulle(anneau, part, `${libelle} : ${liste.length}\n${liste.map((d) => d.nom).join("\n")}`);
      s.append(part, svg("text", { x: cx + 79 * Math.cos(m), y: cy + 79 * Math.sin(m) + 5, "text-anchor": "middle", "font-weight": 700, "pointer-events": "none", style: "font-size:16px;fill:#1a1440" }, liste.length));
      a += angle;
    }
    s.append(svg("text", { x: cx, y: cy + 15, "text-anchor": "middle", style: "font-size:44px;font-weight:300" }, docs.length));
    anneau.corps.replaceChildren(s);
  }

  function tracerBarres(factures) {
    if (!factures.length) return attendre(barres, "Le total TTC de chaque fournisseur s’affichera ici.");
    const par = new Map();
    for (const f of factures) par.set(f.fournisseur, [...(par.get(f.fournisseur) || []), f]);
    const total = (l) => l.reduce((s, f) => s + f.ttc, 0), lignes = [...par].sort((a, b) => total(b[1]) - total(a[1]));
    const presents = STATUTS.filter(([st]) => factures.some((f) => f.statut === st));
    legender(barres, presents);
    barres.sous.textContent = "total TTC en CHF";
    const L = barres.corps.clientWidth || 280, pas = 50, H = lignes.length * pas + 6, s = svg("svg", { viewBox: `0 0 ${L} ${H}`, height: H });
    const max = Math.max(...lignes.map(([, l]) => total(l))) || 1, x0 = 2, large = L - 4;
    lignes.forEach(([nom, liste], i) => {
      const y = i * pas + 4, places = Math.floor((large - 82) / 6.6);
      s.append(svg("text", { x: x0, y: y + 12 }, nom.length > places ? nom.slice(0, places - 1) + "…" : nom),
        svg("text", { x: L - 2, y: y + 12, "text-anchor": "end", "font-weight": 700 }, montantSuisse(total(liste))));
      let x = x0;
      for (const [st, libelle, couleur] of presents) {
        const l = liste.filter((f) => f.statut === st);
        if (!l.length) continue;
        const w = Math.max(14, total(l) / max * large), b = svg("rect", { x, y: y + 20, width: Math.max(1, w - 2), height: 12, rx: 6, fill: degrade(s, `barre-${i}-${libelle.length}`, couleur) });
        bulle(barres, b, `${nom}\n${libelle} : ${argent(total(l))}`);
        s.append(b);
        x += w;
      }
    });
    barres.corps.replaceChildren(s);
  }

  let prevu = 0;
  function dessiner() {
    if (!document.body.classList.contains("design3")) return;
    const docs = lire(), factures = docs.filter((d) => d.type === "facture" && d.ttc !== null);
    tracerAire(factures); tracerAnneau(docs); tracerBarres(factures);
  }
  const planifier = () => { cancelAnimationFrame(prevu); prevu = requestAnimationFrame(dessiner); };
  new MutationObserver(planifier).observe(tableau, { childList: true });
  new MutationObserver(planifier).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  addEventListener("resize", planifier);
  planifier();
})();
