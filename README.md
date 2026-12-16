# Analyse de partie d'échecs

Page web qui analyse une partie d'échecs à partir de son PGN, entièrement dans le navigateur :
pas de serveur, pas de compte, pas de base de données.

- Collez un PGN : Stockfish 19 (WebAssembly, dans un Web Worker) évalue chaque position à profondeur 14.
- Barre d'évaluation, flèche du meilleur coup, historique avec classification des coups
  (Brillant, Bon, Imprécision, Erreur, Gaffe) et comparaison « coup joué / meilleur coup possible ».
- Jouez un autre coup pour explorer une variante : elle est analysée et classée comme la partie.
- Résumé par joueur : précision (formule lichess) et nombre de coups par catégorie.

## Utilisation

| Action | Souris ou doigt | Clavier |
|---|---|---|
| Parcourir la partie | boutons, clic dans l'historique | ← → Début Fin |
| Jouer un coup | glisser la pièce, ou la toucher puis toucher la case d'arrivée | Tab jusqu'à l'échiquier, flèches pour changer de case, Entrée pour prendre puis poser |
| Annuler la sélection | toucher la pièce à nouveau | Échap |

Les cases possibles s'affichent dès qu'une pièce est choisie. Quand un pion arrive au bout,
quatre pièces sont proposées : dame, cavalier, tour ou fou (Échap ou un clic à côté pour renoncer).

## Technique

HTML, CSS et JavaScript, sans framework ni compilation : les fichiers du dossier sont ceux du site.

| Fichier | Rôle |
|---|---|
| `index.html` | Les quatre écrans : accueil, chargement, panne, analyse |
| `style.css` | Palette, polices et mise en page |
| `js/analysis.js` | Logique pure : PGN, scores UCI, classification, précision, sacrifices, coups possibles |
| `js/engine.js` | Pont vers le worker Stockfish (UCI, délais d'attente, une recherche à la fois) |
| `js/queue.js` | File d'analyse : position affichée d'abord, résultats gardés en mémoire par position |
| `js/board.js` | Échiquier : souris, doigt, clavier, coups possibles, flèche en SVG |
| `js/app.js` | Écrans, navigation, historique, résumé |
| `lib/`, `pieces/`, `stockfish/`, `fonts/` | Éléments tiers, voir les licences |

Le contenu du PGN est toujours écrit avec `textContent`, jamais comme du HTML.

## Commandes

```bash
python -m http.server 8000      # ouvrir http://localhost:8000 (les modules ne marchent pas en file://)
node tests/analysis.test.js     # vérification de la logique pure
```

## Déploiement

Envoyer tout le dossier sauf `README.md`, `tests/`, `.gitignore` et `.git/`. Il fonctionne dans n'importe quel sous-dossier.
En ligne dans `/echecs/` (copie de déploiement : `E:\02_Dev\1#Serveur\echecs`).
`.htaccess` déclare le type `application/wasm` et la politique de sécurité (CSP).
Après une modification du CSS ou du JavaScript, changer partout le numéro `?v=` (`index.html` et les `import` de `js/`).

## Licences

| Élément | Version | Licence |
|---|---|---|
| [Stockfish.js](https://github.com/nmrugg/stockfish.js) (lite, un seul fil) | 19.0.0 | GPL v3, `stockfish/COPYING.txt` |
| [chess.js](https://github.com/jhlywa/chess.js) | 1.4.0 | BSD 2 clauses, `lib/chess.js-LICENCE.txt` |
| [Pièces de Cburnett](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces) | | BSD 3 clauses, `pieces/LICENCE.txt` |
| Schibsted Grotesk, Nanum Pen Script, JetBrains Mono | | SIL OFL, textes dans `fonts/` |
