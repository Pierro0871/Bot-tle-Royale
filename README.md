# Bot-tle Royale

Duel de robots de combat en 3D, dans une cage en intérieur. Un contre un, contre l'ordinateur ou à deux sur le même clavier. Un combat dure deux minutes au plus : K.-O., ou décision des juges au robot le moins abîmé.

## Jouer

Ouvrir `index.html` dans un navigateur. Rien à installer ni à compiler.

| Action | Seul | À deux, rouge | À deux, bleu | Téléphone |
| --- | --- | --- | --- | --- |
| Rouler | ZQSD (WASD) ou flèches | ZQSD | Flèches | Pouce gauche |
| Arme | Espace ou clic | Espace | Entrée | Bouton « Arme » |
| Turbo | Maj ou E | Maj gauche ou E | Maj droite | Bouton « Turbo » |
| Pause | P ou Échap | P ou Échap | P ou Échap | Bouton |

- Les armes qui tournent (scie, barre, tambour) se lancent en maintenant la touche. Les autres frappent, puis se rechargent.
- Le blindage est épais devant et fin derrière. Face à l'adversaire, le robot recule en marche arrière pour garder son arme pointée.
- Pièges : scies qui sortent du sol (les fentes clignotent avant), pilons dans les coins, vis sans fin sur deux côtés.

## Le code

- `js/sim.js` : règles, physique, pièges, pilote automatique. Sans dépendance au navigateur. Les réglages d'équilibrage (`ROBOTS`, `WEAPONS`, `LEVELS`, `SAWS`, `HAMMERS`) sont en tête de fichier.
- `js/models.js` : les six robots en 3D.
- `js/render.js` : cage, effets et caméra. Les deux cadrages sont `DUEL` et `FACE`.
- `js/audio.js` : bruitages synthétisés.
- `js/main.js` : boucle de jeu, commandes, interface.
- `vendor/three.min.js` : three.js 0.160.1 (licence MIT), copié ici pour jouer hors ligne.

## Tests

```bash
node --test
```
