# Interface d’Old War Blues

[Décor du menu](owb-relay.png) · [États des boutons](owb-buttons.png) · [Trois images du chargement](owb-chargement.png)

Ces aperçus montrent les ressources graphiques. Le jeu ajoute les textes et les commandes à l’écran.

## Cartes de population

![Humains, goules, super-mutants, robots](owb-census.png)

Les quatre modes se trouvent dans **Population**. Une teinte claire indique une proportion élevée du groupe sélectionné. Le gris indique son absence dans un lieu habité. Les seuils de la légende varient d’un groupe à l’autre pour rendre les minorités visibles. L’infobulle affiche l’effectif et le pourcentage des quatre groupes dans la localité. Les huit types de population de base sont humains. Les trois autres groupes comprennent chacun les travailleurs, soldats, marins et esclaves.

Les commandes `node tools/population-map.cjs` et `node tools/census-icons.cjs` reconstruisent les cartes puis les icônes. La seconde utilise `@napi-rs/canvas`. La vérification hors jeu se fait avec `node tools/test-census.cjs`.

L’[icône de goule](owb-ghoul.png) a été adaptée à partir du fichier fourni avec l’outil intégré imagegen. La consigne utilisée était « Détoure uniquement la tête de goule fournie. Supprime tout le fond blanc et gris, conserve la silhouette, le contour noir, les couleurs, le regard et le style du dessin. Icône carrée centrée sur fond transparent, sans ajout ni ombre extérieure. »

## Publier une actualité dans The Radiant Times

Ajouter cette ligne dans le bloc de l’événement, au même niveau que `type`, avant les options.

```pdx
event_window_type = owb_news_window
```

Conserver le titre, la description, l’illustration habituelle (`image` ou `illustration_tags`) et les blocs `option`. Le journal utilise les commandes d’EU5 pour afficher l’illustration et les choix. La description et les choix défilent séparément. Le paramètre `major = yes` concerne la diffusion de l’événement. Il est facultatif pour utiliser cette fenêtre.

Les quatre exemples intégrés sont `pirate_events.7`, `societal_values.2304`, `colonial_federation_events.1000` et `succession_crisis.7`. Le générateur de la base attribue le journal aux événements majeurs conservés qui n’ont pas déjà de fenêtre spéciale. La fenêtre est définie dans [eventwindow.gui](../in_game/gui/eventwindow.gui).

## Chargement

La vidéo fournie est convertie en 448 images de 896 × 504, regroupées dans une texture DDS. EU5 parcourt cette grille en boucle en 30,06 secondes, soit environ 15 images par seconde. Les astuces, l’état du chargement, la progression et l’annulation en multijoueur utilisent les données du jeu.

La copie de la banque audio du mod neutralise les 15 événements sonores des illustrations de chargement. La musique reste indépendante. Après une mise à jour d’EU5, vérifier la compatibilité des fichiers GUI et régénérer la banque depuis la version installée.

## Régénérer les ressources

Depuis la racine du mod, les commandes suivantes réécrivent respectivement les textures dessinées, la boucle, puis les fichiers GUI et la banque audio du mod. Les lancer uniquement pour reconstruire les ressources correspondantes. Elles utilisent les chemins locaux indiqués dans les scripts.

```powershell
node tools/interface-art.cjs
node tools/loading-atlas.mjs
node tools/interface.mjs
```

Le dessin nécessite `@napi-rs/canvas` (chemin configurable avec `CANVAS_PACKAGE`). Le convertisseur utilise FFmpeg dans `tools/vendor` ou l’exécutable indiqué par `FFMPEG`. Le générateur d’interface accepte le dossier `game` d’EU5 puis le dossier source `1Content/gfx/interface` en arguments.

Pour contrôler les fichiers sans lancer le jeu ni jouer de son, exécuter `node tools/test-interface.mjs`. Un essai en jeu reste nécessaire pour confirmer le cadrage, le défilement et la fluidité de la boucle.
