// Étape 4 : le statut « ok » ou « à vérifier » est calculé par le programme, jamais par le modèle.
(function (racine) {
  const TOLERANCE = 0.05; // arrondi suisse à 5 centimes
  const proche = (a, b) => Math.abs(a - b) <= TOLERANCE + 1e-9;
  // Dans le navigateur, qr.js l'a déjà mis sur window ; dans Node (tests automatiques), on le charge
  const controlerMontants = (...args) => (racine.controlerMontants || require("./qr.js").controlerMontants)(...args);
  const manquants = (d, champs) => champs.filter((c) => d[c] === null || d[c] === undefined || d[c] === "");

  // fiche : { type, raison, qr, total_texte, donnees } ; aujourdhui : "AAAA-MM-JJ"
  function controlerFiche({ type, raison, qr, total_texte, donnees: d }, aujourdhui) {
    const motifs = [];
    if (type === "a_trier") motifs.push("à trier à la main" + (raison ? " : " + raison : ""));
    else if (type === "facture") {
      if (!d) motifs.push("facture non extraite");
      else {
        const vides = manquants(d, ["fournisseur", "date", "numero", "montant_ht", "montant_tva", "montant_ttc"]);
        if (vides.length) motifs.push("champs manquants : " + vides.join(", "));
        if (![d.montant_ht, d.montant_tva, d.montant_ttc].includes(null) && !vides.length && !proche(d.montant_ht + d.montant_tva, d.montant_ttc))
          motifs.push("HT + TVA différent du TTC");
        // Le modèle est contrôlé par le texte du PDF, lu sans IA
        if (total_texte !== null && d.montant_ttc !== null && !proche(total_texte, d.montant_ttc))
          motifs.push(`montant TTC retenu ${d.montant_ttc}, le PDF imprime ${total_texte}`);
      }
      if (!qr?.trouve) motifs.push("pas de QR-facture");
      else {
        if (!qr.valide) motifs.push(...qr.erreurs);
        if (d?.devise && qr.monnaie !== d.devise) motifs.push("monnaie du QR différente de la facture");
        const c = controlerMontants(qr, total_texte ?? d?.montant_ttc ?? null);
        if (c.statut === "à vérifier") motifs.push(c.motif);
      }
    } else if (type === "offre") {
      if (!d) motifs.push("offre non extraite");
      else {
        const vides = manquants(d, ["fournisseur", "date", "validite"]);
        if (vides.length) motifs.push("champs manquants : " + vides.join(", "));
        if (d.validite && d.validite < aujourdhui) motifs.push("offre échue");
        if (!d.lignes?.length) motifs.push("aucune ligne");
        else if (d.lignes.some((l) => !l.designation || l.quantite === null || l.prix === null)) motifs.push("ligne incomplète");
        else if (d.total_ht !== null && d.total_ht !== undefined && !proche(d.lignes.reduce((s, l) => s + l.quantite * l.prix, 0), d.total_ht))
          motifs.push("la somme des lignes diffère du total HT");
      }
    }
    return { statut: motifs.length ? "à vérifier" : "ok", motifs };
  }
  // Doublons : le même document reçu deux fois (autre nom de fichier, même contenu métier).
  // Facture : fournisseur + numéro, sinon fournisseur + date + TTC. Offre : fournisseur + date + total.
  const norm = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  function cleDoublon({ type, donnees: d }) {
    if (!d || !d.fournisseur || (type !== "facture" && type !== "offre")) return null;
    const four = norm(d.fournisseur);
    if (type === "facture") {
      if (d.numero) return { cle: `facture|${four}|${norm(d.numero)}`, raison: "même fournisseur et même numéro" };
      if (d.date && d.montant_ttc != null) return { cle: `facture|${four}|${d.date}|${d.montant_ttc}`, raison: "même fournisseur, même date et même montant" };
      return null;
    }
    const total = d.total_ttc ?? d.total_ht;
    if (d.date && total != null) return { cle: `offre|${four}|${d.date}|${total}`, raison: "même fournisseur, même date et même total" };
    return null;
  }
  // autres : [{ nom, fiche }] les documents déjà traités. Renvoie un motif, ou null.
  function trouverDoublon(fiche, autres) {
    const k = cleDoublon(fiche);
    if (!k) return null;
    const trouve = autres.find((a) => a.fiche !== fiche && cleDoublon(a.fiche)?.cle === k.cle);
    return trouve ? `doublon probable de ${trouve.nom} (${k.raison})` : null;
  }
  racine.controlerFiche = controlerFiche;
  racine.cleDoublon = cleDoublon;
  racine.trouverDoublon = trouverDoublon;
})(typeof window !== "undefined" ? window : module.exports);
