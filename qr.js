// Lecture du QR-facture suisse, sans IA : pdf.js rend la page, jsQR lit le code.
// Interface : await lireQR(file) -> { trouve, valide, iban, montant, monnaie, reference, type_reference, creancier, message, erreurs }
(function (racine) {
  // Modulo 97 (ISO 7064), commun à l'IBAN et à la référence RF
  function mod97(valeur) {
    const s = valeur.slice(4) + valeur.slice(0, 4);
    let reste = 0;
    for (const c of s) for (const d of String(parseInt(c, 36))) reste = (reste * 10 + Number(d)) % 97;
    return reste === 1;
  }
  // Modulo 10 récursif, pour la référence QR à 27 chiffres
  function mod10(ref) {
    const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
    let report = 0;
    for (const c of ref.slice(0, -1)) report = table[(report + Number(c)) % 10];
    return (10 - report) % 10 === Number(ref.slice(-1));
  }

  function analyserQR(texte) {
    const l = texte.split(/\r?\n/).map((x) => x.trim());
    if (l[0] !== "SPC" || l.length < 31 || l[30] !== "EPD") return null; // autre QR code
    const iban = l[3].replace(/\s/g, "").toUpperCase();
    const type = l[27];
    const reference = l[28].replace(/\s/g, "").toUpperCase();
    const erreurs = [];
    if (!/^(CH|LI)\d{7}[A-Z0-9]{12}$/.test(iban) || !mod97(iban)) erreurs.push("IBAN invalide");
    if (type === "SCOR" && !(/^RF\d{2}[A-Z0-9]{1,21}$/.test(reference) && mod97(reference))) erreurs.push("référence RF invalide");
    if (type === "QRR" && !(/^\d{27}$/.test(reference) && mod10(reference))) erreurs.push("référence QR invalide");
    if (!["QRR", "SCOR", "NON"].includes(type)) erreurs.push("type de référence inconnu");
    const montant = l[18] === "" ? null : Number(l[18]);
    if (montant !== null && !Number.isFinite(montant)) erreurs.push("montant illisible");
    return {
      trouve: true, valide: erreurs.length === 0, iban,
      montant: Number.isFinite(montant) ? montant : null,
      monnaie: l[19], reference: reference || null, type_reference: type,
      creancier: l[5], message: l[29] || null, erreurs,
    };
  }

  async function lireQR(file, apercu) {
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    try {
      // La section paiement est en général sur la dernière page : on part de la fin
      for (let n = pdf.numPages; n >= 1; n--) {
        const page = await pdf.getPage(n);
        for (const scale of [2, 3, 4]) {
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (apercu && n === 1 && !apercu.firstChild) apercu.appendChild(canvas);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(img.data, img.width, img.height);
          const resultat = code && analyserQR(code.data);
          if (resultat) return resultat;
        }
      }
      return { trouve: false, valide: false, iban: null, montant: null, monnaie: null, reference: null, type_reference: null, creancier: null, message: null, erreurs: [] };
    } finally {
      await pdf.destroy();
    }
  }

  // Total imprimé sur la facture, lu dans le texte du PDF (sans IA). null si introuvable.
  function extraireTotal(texte) {
    const m = texte.normalize("NFC").match(/TOTAL\s+(?:À\s+PAYER|ZU\s+BEZAHLEN)\D*?(\d[\d'’ ]*[.,]\d{2})/i);
    return m ? Number(m[1].replace(/['’ ]/g, "").replace(",", ".")) : null;
  }

  async function lireTotal(file) {
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
    try {
      let texte = "";
      for (let n = 1; n <= pdf.numPages; n++) {
        const { items } = await (await pdf.getPage(n)).getTextContent();
        // On reconstitue les lignes d'après la hauteur de chaque fragment
        const lignes = new Map();
        for (const i of items) {
          const y = Math.round(i.transform[5]);
          if (!lignes.has(y)) lignes.set(y, []);
          lignes.get(y).push(i);
        }
        for (const y of [...lignes.keys()].sort((a, b) => b - a)) {
          texte += lignes.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(" ") + "\n";
        }
      }
      return extraireTotal(texte);
    } finally {
      await pdf.destroy();
    }
  }

  // Compare le montant du QR au total du même document
  function controlerMontants(qr, total) {
    if (!qr.trouve) return { statut: "sans objet", motif: "pas de QR-facture" };
    if (qr.montant === null) return { statut: "à vérifier", motif: "Le code QR ne contient pas de montant : le reporter à la main avant de payer" };
    if (total === null) return { statut: "à vérifier", motif: "Total de la facture introuvable : impossible de le comparer au code QR" };
    const ecart = Math.round((total - qr.montant) * 100) / 100;
    return ecart === 0
      ? { statut: "ok", motif: "montants identiques" }
      : { statut: "à vérifier", motif: `Les montants ne concordent pas : code QR ${qr.montant.toFixed(2)}, facture ${total.toFixed(2)}, écart ${Math.abs(ecart).toFixed(2)}. Ne pas payer avec ce QR sans contrôle` };
  }

  Object.assign(racine, { extraireTotal, lireTotal, controlerMontants });
  racine.lireQR = lireQR;
  racine.analyserQR = analyserQR;
})(typeof window !== "undefined" ? window : module.exports);
