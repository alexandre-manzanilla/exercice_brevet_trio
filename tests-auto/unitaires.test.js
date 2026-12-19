// Tests automatiques, sans navigateur ni clé OpenAI : node --test tests-auto/
// Ils couvrent le code qui décide (QR, contrôle, adaptateur, comparaison) et les appels à OpenAI simulés.
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const { analyserQR, extraireTotal, controlerMontants } = require("../qr.js");
const { controlerFiche, trouverDoublon } = require("../controle.js");
const { versReference, dateISO } = require("../adaptateur.js");
const { normaliser, comparer, testStabilite } = require("../tests.js");

// Un QR-facture suisse complet (31 lignes, norme SIX 2.0)
function qrFacture({ iban = "CH4100765000441208937", montant = "2932.65", monnaie = "CHF", type = "SCOR", ref = "RF0712071" } = {}) {
  const l = ["SPC", "0200", "1", iban, "K", "Menuiserie Berthoud & Fils SA", "Chemin des Scies 2", "1872 Troistorrents", "", "", "CH",
    "", "", "", "", "", "", "", montant, monnaie, "K", "Hôtel Les Mélèzes SA", "Route de la Fin 12", "1874 Champéry", "", "", "CH",
    type, ref, "Facture MB-1207", "EPD"];
  return l.join("\r\n");
}

test("QR : lit l'IBAN, le montant, la monnaie et la référence", () => {
  const r = analyserQR(qrFacture());
  assert.equal(r.trouve, true);
  assert.equal(r.valide, true);
  assert.equal(r.iban, "CH4100765000441208937");
  assert.equal(r.montant, 2932.65);
  assert.equal(r.monnaie, "CHF");
  assert.equal(r.reference, "RF0712071");
});
test("QR : un montant absent donne null, pas 0", () => {
  assert.equal(analyserQR(qrFacture({ montant: "" })).montant, null);
});
test("QR : un IBAN faux ou une référence RF fausse sont signalés", () => {
  assert.deepEqual(analyserQR(qrFacture({ iban: "CH4100765000441208938" })).erreurs, ["IBAN invalide"]);
  assert.deepEqual(analyserQR(qrFacture({ ref: "RF0812071" })).erreurs, ["référence RF invalide"]);
});
test("QR : une référence QR à 27 chiffres est contrôlée (modulo 10)", () => {
  assert.equal(analyserQR(qrFacture({ iban: "CH4431999123000889012", type: "QRR", ref: "210000000003139471430009017" })).valide, true);
  assert.deepEqual(analyserQR(qrFacture({ iban: "CH4431999123000889012", type: "QRR", ref: "210000000003139471430009018" })).erreurs, ["référence QR invalide"]);
});
test("QR : un autre code QR (un lien, par exemple) est ignoré", () => {
  assert.equal(analyserQR("https://exemple.ch"), null);
  assert.equal(analyserQR("SPC\r\n0200"), null);
});

test("Total imprimé : formats suisses, français et allemands", () => {
  assert.equal(extraireTotal("Total hors TVA 1'451.40\nTOTAL À PAYER 1'568.95"), 1568.95);
  assert.equal(extraireTotal("TOTAL ZU BEZAHLEN 1’469.10"), 1469.10);
  assert.equal(extraireTotal("Total à payer CHF 2 954,35"), 2954.35);
  assert.equal(extraireTotal("Aucun total ici"), null);
});

test("Montants : QR = total, QR sans montant, écart", () => {
  const qr = (montant) => ({ trouve: true, montant });
  assert.equal(controlerMontants(qr(1568.95), 1568.95).statut, "ok");
  assert.equal(controlerMontants(qr(null), 2614.30).statut, "à vérifier");
  const ecart = controlerMontants(qr(2932.65), 2954.35);
  assert.equal(ecart.statut, "à vérifier");
  assert.match(ecart.motif, /écart 21\.70/);
  assert.equal(controlerMontants({ trouve: false }, 10).statut, "sans objet");
});

const qrOk = (montant) => ({ trouve: true, valide: true, montant, monnaie: "CHF", erreurs: [] });
const facture = (modif = {}) => ({ fournisseur: "Laiterie du Val-d'Illiez SA", date: "2026-12-01", numero: "LV-2026-0871", devise: "CHF",
  montant_ht: 1451.40, montant_tva: 117.56, montant_ttc: 1568.95, ...modif });

test("Contrôle : une facture juste est « ok »", () => {
  assert.deepEqual(controlerFiche({ type: "facture", qr: qrOk(1568.95), total_texte: 1568.95, donnees: facture() }, "2026-12-19"), { statut: "ok", motifs: [] });
});
test("Contrôle : la facture 05 (QR différent du total) est « à vérifier »", () => {
  const r = controlerFiche({ type: "facture", qr: qrOk(2932.65), total_texte: 2954.35,
    donnees: facture({ montant_ht: 2733, montant_tva: 221.37, montant_ttc: 2954.35 }) }, "2026-12-19");
  assert.equal(r.statut, "à vérifier");
  assert.match(r.motifs.join(), /ne concordent pas/);
});
test("Contrôle : l'arrondi à 5 centimes est accepté, pas un vrai écart", () => {
  const ok = controlerFiche({ type: "facture", qr: qrOk(2954.35), total_texte: 2954.35, donnees: facture({ montant_ht: 2733, montant_tva: 221.37, montant_ttc: 2954.35 }) }, "2026-12-19");
  assert.equal(ok.statut, "ok");
  const faux = controlerFiche({ type: "facture", qr: qrOk(1600), total_texte: 1600, donnees: facture({ montant_ttc: 1600 }) }, "2026-12-19");
  assert.ok(faux.motifs.includes("HT + TVA différent du TTC"));
});
test("Contrôle : le modèle ne peut pas inventer le total (comparaison au texte du PDF)", () => {
  const r = controlerFiche({ type: "facture", qr: qrOk(1568.95), total_texte: 1568.95, donnees: facture({ montant_ttc: 1500, montant_ht: 1382.44 }) }, "2026-12-19");
  assert.equal(r.statut, "à vérifier");
});
test("Contrôle : champ manquant, pas de QR, document à trier", () => {
  assert.match(controlerFiche({ type: "facture", qr: qrOk(1568.95), total_texte: 1568.95, donnees: facture({ numero: null }) }, "2026-12-19").motifs.join(), /numero/);
  assert.ok(controlerFiche({ type: "facture", qr: { trouve: false }, total_texte: null, donnees: facture() }, "2026-12-19").motifs.includes("pas de QR-facture"));
  assert.equal(controlerFiche({ type: "a_trier", raison: "scan" }, "2026-12-19").statut, "à vérifier");
  assert.equal(controlerFiche({ type: "autre" }, "2026-12-19").statut, "ok");
});
test("Contrôle : offre juste, offre échue, somme des lignes fausse", () => {
  const offre = (modif = {}) => ({ type: "offre", donnees: { fournisseur: "Équipements Pro-Cuisine SA", date: "2026-12-02", validite: "2027-01-31", total_ht: 10430,
    lignes: [{ designation: "Lave-vaisselle", quantite: 1, prix: 8900 }, { designation: "Adoucisseur", quantite: 1, prix: 1250 },
      { designation: "Installation", quantite: 1, prix: 680 }, { designation: "Reprise", quantite: 1, prix: -400 }], ...modif } });
  assert.equal(controlerFiche(offre(), "2026-12-19").statut, "ok");
  assert.ok(controlerFiche(offre({ validite: "2026-12-01" }), "2026-12-19").motifs.includes("offre échue"));
  assert.ok(controlerFiche(offre({ total_ht: 10830 }), "2026-12-19").motifs.includes("la somme des lignes diffère du total HT"));
});

test("Adaptateur : dates du modèle ramenées à AAAA-MM-JJ, dates impossibles refusées", () => {
  assert.equal(dateISO("31.01.2027"), "2027-01-31");
  assert.equal(dateISO("2026-12-07"), "2026-12-07");
  assert.equal(dateISO("2026-02-30"), null);
  assert.equal(dateISO("bientôt"), null);
  const r = versReference("facture", facture({ date: "01.12.2026", devise: "chf" }));
  assert.equal(r.date, "2026-12-01");
  assert.equal(r.devise, "CHF");
});
test("Adaptateur : « valable 30 jours » donne une date limite, et chaque ligne garde désignation, quantité, prix", () => {
  const r = versReference("offre", { date: "2026-12-02", valable_jusquau: null, validite_jours: 30, lignes: [{ designation: "A", quantite: 2, unite: "h", prix_unitaire: 140, prix_total: 280 }] });
  assert.equal(r.validite, "2027-01-01");
  assert.deepEqual(r.lignes, [{ designation: "A", quantite: 2, prix: 140 }]);
});

test("Comparaison : casse, apostrophes et dates suisses ne comptent pas comme des erreurs", () => {
  assert.deepEqual(normaliser("Laiterie du Val-d’Illiez SA"), "laiterie du val-d'illiez sa");
  assert.equal(normaliser("31.01.2027"), "2027-01-31");
  const lignes = comparer({ fournisseur: "Laiterie du Val-d'Illiez SA", montant_ttc: 1568.95 }, { fournisseur: "laiterie du val-d’illiez sa", montant_ttc: 1568.950001 });
  assert.ok(lignes.every((l) => l.juste));
});
test("Stabilité : compte la réponse la plus fréquente, les variantes et les échecs", async () => {
  const reponses = [{ a: 1 }, { a: 1 }, { a: 2 }, null, { a: 1 }];
  let i = 0;
  const lecteur = async () => { const r = reponses[i++ % reponses.length]; if (!r) throw new Error("échec"); return r; };
  assert.deepEqual(await testStabilite("doc", lecteur, 5), { n: 5, identiques: 3, variantes: 2, echecs: 1 });
});

// ia.js est un script de navigateur : on le charge dans un bac à sable avec un faux fetch
function chargerIA(repondre) {
  const appels = [];
  const bac = { console, setTimeout: (f) => setTimeout(f, 0), clearTimeout, AbortController,
    fetch: async (url, options) => { appels.push({ url, corps: JSON.parse(options.body) }); return repondre(url, JSON.parse(options.body)); } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "ia.js"), "utf8") + "\nthis.IA = IA;", bac);
  return { IA: bac.IA, appels };
}
const reponse = (status, corps) => ({ ok: status < 300, status, json: async () => corps });
const doc = { nom: "05-facture-menuiserie.pdf", base64: "", texte: "FACTURE Facture n° MB-1207 Menuiserie Berthoud & Fils SA TOTAL À PAYER 2'954.35" };

test("Tri : au-dessus du seuil, le choix du modèle ; en dessous, « à trier à la main »", async () => {
  const choix = (confidence) => chargerIA(() => reponse(200, { answers: [{ type: "choice", choice: "facture", confidence }] })).IA;
  assert.equal((await choix(0.95).trier(doc, "cle")).type, "facture");
  const doute = await choix(0.6).trier(doc, "cle");
  assert.equal(doute.type, "a_trier");
  assert.match(doute.raison, /hésite/);
});
test("Tri : un scan sans texte n'est pas envoyé au modèle", async () => {
  const { IA, appels } = chargerIA(() => reponse(200, {}));
  assert.equal((await IA.trier({ ...doc, texte: "   " }, "cle")).type, "a_trier");
  assert.equal(appels.length, 0);
});
test("Tri : le modèle utilisé est gpt-6-luna, avec une question de type « choice » sur le texte", async () => {
  const { IA, appels } = chargerIA(() => reponse(200, { answers: [{ type: "choice", choice: "offre", confidence: 0.9 }] }));
  await IA.trier(doc, "cle");
  assert.match(appels[0].url, /\/v1\/decisions$/);
  assert.equal(appels[0].corps.model, "gpt-6-luna");
  assert.equal(appels[0].corps.questions[0].type, "choice");
  assert.equal(appels[0].corps.input, doc.texte);
});
test("Extraction : un refus du modèle est une erreur, pas une fiche vide", async () => {
  const { IA } = chargerIA(() => reponse(200, { status: "completed", output: [{ type: "message", content: [{ type: "refusal", refusal: "non" }] }] }));
  await assert.rejects(IA.extraire(doc, "facture", "cle"), /refusé/);
});
test("Erreurs OpenAI : clé refusée et crédit épuisé arrêtent tout ; la clé n'apparaît jamais dans le message", async () => {
  const cle401 = chargerIA(() => reponse(401, { error: { message: "Incorrect API key provided: sk-proj-abc123***xyz." } })).IA;
  await assert.rejects(cle401.trier(doc, "cle"), (e) => e.bloquante === true && /401/.test(e.message) && !/proj-abc/.test(e.message));
  const quota = chargerIA(() => reponse(429, { error: { message: "You exceeded your current quota, please check your plan and billing details." } })).IA;
  await assert.rejects(quota.trier(doc, "cle"), (e) => e.bloquante === true && /Crédit/.test(e.message));
});
test("Erreurs OpenAI : une panne passagère est réessayée", async () => {
  let n = 0;
  const { IA } = chargerIA(() => (++n < 3 ? reponse(503, {}) : reponse(200, { answers: [{ type: "choice", choice: "facture", confidence: 0.99 }] })));
  assert.equal((await IA.trier(doc, "cle")).type, "facture");
  assert.equal(n, 3);
});
test("Sécurité : aucune clé OpenAI écrite dans le code du dépôt", () => {
  const racine = path.join(__dirname, "..");
  for (const f of fs.readdirSync(racine).filter((f) => /\.(js|html|md)$/.test(f))) {
    assert.doesNotMatch(fs.readFileSync(path.join(racine, f), "utf8"), /sk-(proj-)?[A-Za-z0-9_-]{20,}/, f);
  }
});

test("Doublons : la même facture reçue deux fois est repérée (même fournisseur, même numéro)", () => {
  const a = { type: "facture", donnees: { fournisseur: "Menuiserie Berthoud & Fils SA", numero: "MB-1207", date: "2026-12-07", montant_ttc: 2954.35 } };
  const b = { type: "facture", donnees: { fournisseur: "MENUISERIE BERTHOUD & FILS SA", numero: "mb 1207", date: "2026-12-08", montant_ttc: 2954.35 } };
  assert.match(trouverDoublon(b, [{ nom: "05-facture.pdf", fiche: a }]), /doublon probable de 05-facture\.pdf \(même fournisseur et même numéro\)/);
});

test("Doublons : une facture et une offre du même fournisseur ne sont pas des doublons", () => {
  const f = { type: "facture", donnees: { fournisseur: "Pro-Cuisine SA", numero: "1", date: "2026-12-02", montant_ttc: 100 } };
  const o = { type: "offre", donnees: { fournisseur: "Pro-Cuisine SA", date: "2026-12-02", total_ttc: 100 } };
  assert.equal(trouverDoublon(o, [{ nom: "f.pdf", fiche: f }]), null);
});

test("Doublons : une offre identique (fournisseur, date, total) est repérée", () => {
  const a = { type: "offre", donnees: { fournisseur: "Pro-Cuisine SA", date: "2026-12-02", total_ttc: 11274.85 } };
  const b = { type: "offre", donnees: { fournisseur: "Pro-Cuisine SA", date: "2026-12-02", total_ttc: 11274.85 } };
  assert.match(trouverDoublon(b, [{ nom: "06-offre.pdf", fiche: a }]), /offre\.pdf/);
});

test("Doublons : deux factures du même fournisseur avec des numéros différents restent distinctes", () => {
  const a = { type: "facture", donnees: { fournisseur: "Laiterie SA", numero: "LV-1", montant_ttc: 10, date: "2026-12-01" } };
  const b = { type: "facture", donnees: { fournisseur: "Laiterie SA", numero: "LV-2", montant_ttc: 10, date: "2026-12-01" } };
  assert.equal(trouverDoublon(b, [{ nom: "a.pdf", fiche: a }]), null);
});

test("Doublons : un document ne se compare pas à lui-même, ni sans données", () => {
  const a = { type: "facture", donnees: { fournisseur: "X SA", numero: "1" } };
  assert.equal(trouverDoublon(a, [{ nom: "a.pdf", fiche: a }]), null);
  assert.equal(trouverDoublon({ type: "autre", donnees: null }, [{ nom: "a.pdf", fiche: a }]), null);
});
