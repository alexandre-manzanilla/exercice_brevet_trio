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

## État

| Partie | Fichier | État |
|---|---|---|
| Tri (API Decisions) | `ia.js` | codé, à tester |
| Extraction (API Responses) | `ia.js`, `adaptateur.js` | codé, à tester |
| Lecture du QR-facture | `qr.js` | codé, à tester |
| Contrôle et statut | `controle.js`, `qr.js` | codé, à tester |
| Tests de référence et de stabilité | `tests.js`, `reference.js` | codé |

`reference.js` a été saisi avec l'aide de l'IA : **à vérifier à la main** sur les PDF. Il couvre les documents 01, 05 et 06.
