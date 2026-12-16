// Jeu de référence : bonnes réponses de trois documents, dont le 05.
// Saisi depuis le texte des PDF : à relire à la main avant de s'y fier (l'énoncé demande une saisie manuelle).
// "qr" est comparé au lecteur QR, "modele" à l'extraction par le modèle.
window.REFERENCE = {
  "01-facture-laiterie.pdf": {
    qr: { trouve: true, iban: "CH1900765000112233445", montant: 1568.95, monnaie: "CHF", reference: "RF89202612010871" },
    modele: { type: "facture", fournisseur: "Laiterie du Val-d'Illiez SA", date: "2026-12-01", numero: "LV-2026-0871", montant_ht: 1451.40, montant_tva: 117.56, montant_ttc: 1568.95 },
    controle: { statut: "ok" },
  },
  "05-facture-menuiserie.pdf": {
    // Piège voulu : le QR (2932.65) ne correspond pas au total de la facture (2954.35)
    qr: { trouve: true, iban: "CH4100765000441208937", montant: 2932.65, monnaie: "CHF", reference: "RF0712071" },
    modele: { type: "facture", fournisseur: "Menuiserie Berthoud & Fils SA", date: "2026-12-07", numero: "MB-1207", montant_ht: 2733.00, montant_tva: 221.37, montant_ttc: 2954.35 },
    controle: { statut: "à vérifier" },
  },
  "06-offre-cuisine.pdf": {
    qr: { trouve: false },
    controle: { statut: "sans objet" },
    modele: {
      type: "offre", fournisseur: "Équipements Pro-Cuisine SA", date: "2026-12-02", validite: "2027-01-31",
      lignes: [
        { designation: "Lave-vaisselle à capot Hobart AMX", quantite: 1, prix: 8900 },
        { designation: "Adoucisseur d'eau intégré", quantite: 1, prix: 1250 },
        { designation: "Installation et mise en service", quantite: 1, prix: 680 },
        { designation: "Reprise de l'ancienne machine", quantite: 1, prix: -400 },
      ],
    },
  },
};
