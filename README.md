# Bot-tle Royale

Duel de robots de combat en 3D, dans une cage en intérieur. Un contre un, contre l'ordinateur, à deux sur le même clavier ou en ligne, avec un robot monté pièce par pièce. Un combat dure deux minutes au plus : K.-O., ou décision des juges au robot le moins abîmé.

## Jouer

Ouvrir `index.html` dans un navigateur. Rien à installer ni à compiler, sauf pour le jeu en ligne (voir plus bas).

| Action | Seul | À deux, rouge | À deux, bleu | Téléphone |
| --- | --- | --- | --- | --- |
| Rouler | ZQSD (WASD) ou flèches | ZQSD | Flèches | Pouce gauche |
| Arme | Espace ou clic | Espace | Entrée | Bouton « Arme » |
| Outil | Maj ou E | Maj gauche ou E | Maj droite | Bouton de l'outil |
| Pause | P ou Échap | P ou Échap | P ou Échap | Bouton |

- Les armes qui tournent (scie, barre, tambour) se lancent en maintenant la touche. Les autres frappent, puis se rechargent.
- Le blindage est épais devant et fin derrière. Face à l'adversaire, le robot recule en marche arrière pour garder son arme pointée.
- Pièges : scies qui sortent du sol (les fentes clignotent avant), pilons dans les coins, vis sans fin sur deux côtés.

## Duel en ligne

Mode « En ligne » : l'un crée un duel et donne le code à 4 lettres, l'autre le saisit. Le combat part quand les deux sont prêts.

- **Depuis la page Claude** : rien à héberger. Les deux joueurs doivent être connectés à Claude et avoir accès à la page.
- **Avec le serveur du dépôt** : aucun compte nécessaire. Il sert le jeu et relaie les messages sur le port `PORT` (3000 par défaut). Node 22 ou plus.

```bash
npm install
```

```bash
npm start
```

Le navigateur du créateur calcule le combat. L'invité joue une copie locale recalée 20 fois par seconde. Conséquence : un créateur malhonnête pourrait tricher, ce mode est fait pour jouer entre amis.

## L'atelier

Chaque robot se compose de cinq pièces, sans contrainte de combinaison.

- **Arme** : barre rotative, scie, tambour, marteau, vérin, pince, lance-flammes, foreuse, coque tournante.
- **Mobilité** : roues, chenilles, pattes d'araignée (marchent de côté, toujours face à l'adversaire).
- **Avant** : rien, pelle, fourches, pointes. La pelle soulève en fonçant et retourne si l'élan est suffisant ; deux pelles face à face se bloquent.
- **Protection** : aucune, plaques d'acier, jupe blindée, arceau, briques réactives.
- **Outil** : turbo, grappin, saut, bouclier, réparation, mines.

## Le code

- `js/sim.js` : règles, physique, pièges, pilote automatique. Sans dépendance au navigateur. Les réglages d'équilibrage (`ROBOTS`, `WEAPONS`, `MOVES`, `FRONTS`, `GUARDS`, `TOOLS`, `LEVELS`, `SAWS`, `HAMMERS`) sont en tête de fichier.
- `js/models.js` : les robots et leurs pièces en 3D.
- `js/render.js` : cage, effets et caméra. Les deux cadrages sont `DUEL` et `FACE`.
- `js/net.js` : duel en ligne (protocole, copie locale de l'invité, liaisons).
- `server.js` : serveur optionnel, simple relais.
- `js/audio.js` : bruitages synthétisés.
- `js/main.js` : boucle de jeu, commandes, interface.
- `vendor/three.min.js` : three.js 0.160.1 (licence MIT), copié ici pour jouer hors ligne.

## Tests

Après `npm install` :

```bash
node --test
```
