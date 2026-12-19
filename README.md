# Le pipeline de documents · Hôtel Les Mélèzes

Exercice CREA, module 2, séance 10 : Alexandre Manzanilla, Sylvain Nicolier et Rebecca.

Trie les PDF reçus par l'hôtel (facture, offre, autre), lit leurs informations et calcule un statut « ok » ou « à vérifier ».

## Démarrer

1. Cloner le dépôt : `git clone https://github.com/alexandre-manzanilla/exercice_brevet_trio.git`
2. Ouvrir `index.html` dans le navigateur (connexion internet requise).
3. Choisir les 8 PDF de l'exercice (ils ne sont pas dans le dépôt).
4. Coller sa clé OpenAI, puis « Traiter les documents ». Sans clé, seul le QR est lu.

La clé n'est pas enregistrée. Elle ne va jamais dans le code ni dans le dépôt.

## Qui fait quoi

| Qui | Branche | Fichiers |
|---|---|---|
| Alexandre | `alexandre/structure` | `index.html`, `controle.js`, `README.md`, `CLAUDE.md` |
| Sylvain | `sylvain/qr-tests` | `qr.js`, `tests.js`, `reference.js` |
| Rebecca | `rebecca/tri-extraction` | `ia.js`, `adaptateur.js`, `test-ia.html` |

## Travailler à trois

La première fois :

```
git switch main
git pull
git switch -c prenom/sujet
```

Pour envoyer son travail :

```
git add <fichiers modifiés>
git commit -m "Ce que j'ai fait"
git push -u origin prenom/sujet
```

Puis ouvrir une Pull Request vers `main` sur GitHub, et demander à un autre de la relire.

## Ce que l'application gère

| Situation | Ce qui se passe |
|---|---|
| Pas de clé OpenAI | Seul le QR-facture est lu, sans IA ; chaque document reste « à vérifier ». |
| Le modèle hésite (confiance sous 0,80) | « à trier à la main », avec la proposition du modèle et son pourcentage. |
| PDF scanné, sans texte | « à trier à la main » ; il n'est pas envoyé au modèle. |
| PDF abîmé, vide, protégé par mot de passe, ou image renommée en .pdf | Message clair sur la carte, les autres documents continuent. |
| QR-facture sur une autre page que la dernière | Toutes les pages sont lues, de la dernière à la première. |
| QR sans montant (document 04) ou montant différent du total (document 05) | « à vérifier », avec le motif et l'écart. |
| Clé refusée (401), crédit épuisé (429), réseau coupé | Le traitement s'arrête tout de suite avec un message clair, au lieu de répéter l'erreur pour chaque document. La clé n'est jamais recopiée dans un message. |
| OpenAI saturé ou en panne passagère | Jusqu'à trois nouveaux essais, puis un message clair. Un appel sans réponse est abandonné après 90 secondes. |
| Texte du PDF qui donne des ordres au modèle, ou contient du HTML | Le modèle a pour consigne de l'ignorer ; le statut est calculé par le programme ; tout est affiché avec `textContent`, jamais en HTML. |
| Dates rendues sous une autre forme (31.01.2027) | Ramenées à AAAA-MM-JJ ; une date impossible devient vide et le document passe « à vérifier ». |
| Rechargement de la page | Les cartes, le tableau, les corrections, les validations, les tests et les filtres reviennent. |

## Données gardées dans le navigateur

Les résultats sont gardés dans le `localStorage` du navigateur, les PDF dans sa base `IndexedDB`. Rien ne part sur un serveur, à part les appels à OpenAI. Le bouton « Tout effacer de ce navigateur » vide les deux. La clé n'est gardée que si la case « mémoriser » est cochée (à éviter sur un poste partagé).

## Tests automatiques

Sans navigateur et sans clé (Node.js 18 ou plus récent) :

```
node --test tests-auto/*.test.js
```

Ils vérifient la lecture du QR-facture (IBAN, références RF et QR), le total imprimé, le contrôle des factures et des offres, l'adaptation des dates, la comparaison du jeu de référence, la stabilité, et les appels à OpenAI simulés (seuil de confiance, refus du modèle, erreurs 401 et 429, nouvel essai après une panne, aucune clé dans le code), ainsi que le repérage des doublons (même facture ou même offre reçue deux fois).

Les deux tests de l'énoncé (jeu de référence et stabilité) se lancent dans la page, section « Tests ».

## État

| Partie | Fichier | État |
|---|---|---|
| Tri (API Decisions) | `ia.js` | codé, à tester |
| Extraction (API Responses) | `ia.js`, `adaptateur.js` | codé, à tester |
| Lecture du QR-facture | `qr.js` | codé, à tester |
| Contrôle et statut | `controle.js`, `qr.js` | codé, à tester |
| Tests de référence et de stabilité | `tests.js`, `reference.js` | codé |
| Tests automatiques | `tests-auto/` | 29 tests, tous réussis |

`reference.js` a été saisi avec l'aide de l'IA : **à vérifier à la main** sur les PDF. Il couvre les documents 01, 05 et 06.
