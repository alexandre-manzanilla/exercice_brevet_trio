# exercice_brevet_trio


Exercice CREA, module 2, séance 10 : Sylvain Nicolier, Alexandre Manzanilla et leur coéquipier.

Ouvrir `index.html` dans le navigateur (connexion requise pour pdf.js et jsQR), puis choisir les 8 PDF.

| Partie | Fichier | État |
|---|---|---|
| Lecture du QR-facture | `qr.js` | fait |
| Module de test (référence et stabilité) | `tests.js`, `reference.js` | fait |
| Contrôle montant du QR et total de la facture | `qr.js` (`controlerMontants`) | fait |
| Tri (API Decisions) | `ia.js`, `adaptateur.js` | branché |
| Extraction (API Responses) | `ia.js`, `adaptateur.js` | branché |
| Tableau final, une fiche par document, statut calculé | `controle.js`, `index.html` | fait |

## Brancher un module

Chaque module est un fichier `.js` ajouté par une balise `<script>` dans `index.html`.

```js
LECTEURS.modele = async (file) => ({
  fournisseur, date /* AAAA-MM-JJ */, numero, montant_ht, montant_tva, montant_ttc,
  // pour une offre : validite, lignes: [{ designation, quantite, prix }]
});
```

`await lireQR(file)` renvoie `{ trouve, valide, iban, montant, monnaie, reference, type_reference, creancier, message, erreurs }`.
`montant` vaut `null` quand le QR n'en contient pas (document 04).

La clé API se colle dans l'application. Elle ne va jamais dans le code ni dans le dépôt.

`reference.js` a été saisi avec l'aide de l'IA (Claude) : à relire à la main.
