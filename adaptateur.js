// Relie ia.js au jeu de référence : mêmes noms de champs des deux côtés.
(function (racine) {
  // Une date sûre au format AAAA-MM-JJ, quelle que soit la forme rendue par le modèle ; null si elle n'existe pas
  function dateISO(v) {
    if (typeof v !== "string") return null;
    const t = v.trim();
    let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/), a, mo, j;
    if (m) [a, mo, j] = [m[1], m[2], m[3]];
    else if ((m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/))) [a, mo, j] = [m[3], m[2], m[1]];
    else return null;
    const iso = `${a}-${mo.padStart(2, "0")}-${j.padStart(2, "0")}`;
    const d = new Date(iso + "T00:00:00Z");
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
  }
  // Mêmes formes partout : dates AAAA-MM-JJ, devise en majuscules
  function nettoyer(d) {
    const propre = { ...d };
    for (const champ of ["date", "valable_jusquau"]) if (champ in propre) propre[champ] = dateISO(propre[champ]);
    if (typeof propre.devise === "string") propre.devise = propre.devise.trim().toUpperCase() || null;
    return propre;
  }

  function versReference(type, brut) {
    if (!brut) return { type };
    const d = nettoyer(brut);
    if (type !== "offre") return { type, ...d };
    let validite = d.valable_jusquau;
    // Offre « valable 30 jours » : la date limite se calcule, sans demander au modèle de le faire
    if (!validite && d.date && Number.isInteger(d.validite_jours)) {
      const fin = new Date(d.date + "T00:00:00Z");
      if (!Number.isNaN(fin.getTime())) {
        fin.setUTCDate(fin.getUTCDate() + d.validite_jours);
        validite = fin.toISOString().slice(0, 10);
      }
    }
    return {
      type, ...d, validite,
      lignes: (d.lignes || []).map((l) => ({ designation: l.designation, quantite: l.quantite, prix: l.prix_unitaire })),
    };
  }

  // Une lecture complète : tri puis extraction, deux appels à OpenAI. Rien n'est gardé en mémoire,
  // pour que le test de stabilité mesure de vraies relectures.
  async function lireAvecModele(file, cle) {
    const doc = await IA.preparer(file);
    const tri = await IA.trier(doc, cle);
    return { ...versReference(tri.type, await IA.extraire(doc, tri.type, cle)), confiance_tri: tri.confiance, raison_tri: tri.raison };
  }

  // La confiance varie d'un appel à l'autre : hors du test, sinon la stabilité serait faussée
  const lecteurModele = (cle) => async (file) => {
    const { confiance_tri, raison_tri, ...champs } = await lireAvecModele(file, cle);
    return champs;
  };

  Object.assign(racine, { versReference, dateISO, lireAvecModele, lecteurModele });
})(typeof window !== "undefined" ? window : module.exports);
