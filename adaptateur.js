// Relie ia.js au jeu de référence : mêmes noms de champs des deux côtés.
(function (racine) {
  function versReference(type, d) {
    if (!d) return { type };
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

  Object.assign(racine, { versReference, lireAvecModele, lecteurModele });
})(typeof window !== "undefined" ? window : module.exports);
