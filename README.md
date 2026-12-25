# Bot-tle Royale

Jeu de combat de robots vu de dessus : douze robots, une arène qui rétrécit, le dernier debout gagne. Solo contre des bots.

## Jouer

Ouvrir `index.html` dans un navigateur. Rien à installer ni à compiler.

| Action | Ordinateur | Téléphone |
| --- | --- | --- |
| Bouger | ZQSD (WASD) ou flèches | Pouce gauche |
| Viser et tirer | Souris, clic gauche | Pouce droit |
| Charger | Espace ou clic droit | Bouton « Charge » |
| Pause | P ou Échap | Bouton |

La charge sert à esquiver, et blesse les robots percutés. Les caisses jaunes donnent une arme aux munitions limitées ; les autres réparent la coque ou ajoutent un bouclier.

## Le code

- `js/sim.js` : règles, bots, zone. Sans dépendance au navigateur. Les réglages d'équilibrage (`CHASSIS`, `WEAPONS`, `LEVELS`, `PHASES`) sont en tête de fichier.
- `js/render.js` : dessin sur canvas.
- `js/audio.js` : bruitages synthétisés.
- `js/main.js` : boucle de jeu, commandes, interface.

## Tests

```bash
node --test
```
