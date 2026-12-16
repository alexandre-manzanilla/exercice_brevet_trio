// Les deux tests à relancer à chaque changement de modèle : jeu de référence et stabilité.
// Brancher un lecteur : LECTEURS.modele = async (file) => ({ fournisseur, date, ... });
(function (racine) {
  const LECTEURS = {};

  // Forme comparable : dates en AAAA-MM-JJ, nombres au centime, casse et apostrophes ignorées
  function normaliser(v) {
    if (v === undefined || v === null || v === "") return null;
    if (typeof v === "number") return Math.round(v * 100) / 100;
    if (Array.isArray(v)) return v.map(normaliser);
    if (typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, normaliser(v[k])]));
    if (typeof v === "string") {
      const s = v.trim().replace(/[’‘]/g, "'").replace(/\s+/g, " ").toLowerCase();
      const d = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
      return d ? `${d[3]}-${d[2]}-${d[1]}` : s;
    }
    return v;
  }
  const identique = (a, b) => JSON.stringify(normaliser(a)) === JSON.stringify(normaliser(b));

  function comparer(attendu, obtenu) {
    return Object.keys(attendu).map((champ) => ({
      champ, attendu: attendu[champ], obtenu: obtenu?.[champ], juste: identique(attendu[champ], obtenu?.[champ]),
    }));
  }

  // files : Map nom -> File. Un échec de lecture compte comme champs faux, il n'arrête pas le test.
  async function testReference(files, reference) {
    const lignes = [];
    for (const [nom, groupes] of Object.entries(reference)) {
      for (const [groupe, attendu] of Object.entries(groupes)) {
        if (!LECTEURS[groupe]) continue;
        let obtenu = null, erreur = null;
        if (!files.has(nom)) erreur = "document non chargé";
        else try { obtenu = await LECTEURS[groupe](files.get(nom)); } catch (e) { erreur = e.message; }
        for (const c of comparer(attendu, obtenu)) lignes.push({ nom, groupe, erreur, ...c });
      }
    }
    return { lignes, justes: lignes.filter((l) => l.juste).length, total: lignes.length };
  }

  // Relit n fois le même document et compte les réponses identiques (la plus fréquente)
  async function testStabilite(file, lecteur, n = 10) {
    const compte = new Map();
    let echecs = 0;
    for (let i = 0; i < n; i++) {
      try {
        const cle = JSON.stringify(normaliser(await lecteur(file)));
        compte.set(cle, (compte.get(cle) || 0) + 1);
      } catch { echecs++; }
    }
    return { n, identiques: Math.max(0, ...compte.values()), variantes: compte.size, echecs };
  }

  Object.assign(racine, { LECTEURS, normaliser, comparer, testReference, testStabilite });
})(typeof window !== "undefined" ? window : module.exports);
