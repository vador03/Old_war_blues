# Objets de carte • Old War Blues

[Ouvrir le catalogue 3D](OBJETS_CARTE.html) dans un navigateur local. Les 45 modèles sont intégrés au mod. Aucun placement de départ n’est imposé.

## Dans l’éditeur de carte

1. Lance EU5 avec le mod activé et ouvre l’outil des objets de carte (*Map Objects*).
2. Recherche `owb_` ou copie l’identifiant du catalogue, par exemple `owb_hoover_dam`. Si l’outil demande un modèle 3D, utilise `owb_hoover_dam_mesh`. Pour une entité, utilise `owb_hoover_dam_entity`.
3. Place le modèle. Commence à l’échelle 1 et ajuste la hauteur sur le terrain. Pour le pont du Golden Gate et le barrage Hoover, vérifie les deux rives.
4. Enregistre tes placements dans le mod sous `in_game/gfx/map/map_objects/`. Un même modèle peut servir plusieurs fois.

Les bâtiments urbains utilisent `cities_layer`. Les autres objets utilisent `geographicalmonuments_layer`. Si un monument disparaît, vérifie la visibilité de la couche, rapproche la caméra et active au moins le niveau bas de détail des objets.

## Placement par coordonnées, jeu fermé

Dans le [catalogue](OBJETS_CARTE.html), déplie **Préparer une commande de placement hors jeu**. Renseigne X et Z dans le repère du monde EU5. Y règle la hauteur, l’angle est en degrés autour de l’axe vertical et l’échelle est un multiplicateur uniforme. Les coordonnées de l’image de la carte peuvent différer de celles du monde.

Copie la commande puis exécute-la dans PowerShell depuis la racine du mod. Tu peux ajouter `-WhatIf` pour voir la cible sans écrire. Voici un exemple de simulation avec des coordonnées de démonstration.

```powershell
.\tools\placer-objet.ps1 -Id owb_lucky_38 -X 1000 -Z 1500 -Y 0 -Angle 90 -Scale 1.2 -WhatIf
```

Chaque exécution sans `-WhatIf` ajoute une instance dans le fichier `<identifiant>.bin`. Conserve une copie de tes placements avant un travail en série. Pour déplacer ou retirer une instance, utilise l’éditeur. Le catalogue ne modifie aucun fichier à lui seul.

## Repères du catalogue

| Ensemble | Identifiants |
| --- | --- |
| Mojave et Nevada | `owb_lucky_38`, `owb_hoover_dam`, `owb_helios_1`, `owb_novac`, `owb_black_mountain`, `owb_reno` |
| Californie et alentours | `owb_shady`, `owb_junktown`, `owb_the_glow`, `owb_cathedral_crater`, `owb_lost_hills_bunker`, `owb_arroyo_head`, `owb_golden_gate` |
| Abris | `owb_vault_city`, `owb_vault_council`, `owb_vault_generic_1` à `owb_vault_generic_3` |
| Villes | `owb_city_1` à `owb_city_5`, `owb_mexico_house_1` à `owb_mexico_house_3` |
| Autres lieux | `owb_alamo`, `owb_dallas`, `owb_chichen_itza`, `owb_devils_tower`, `owb_rushmore`, `owb_needle`, `owb_wendover` |
| Décors | `owb_brahmin`, `owb_bighorn`, `owb_nuclear_crater`, `owb_circus`, `owb_cross`, `owb_dome`, `owb_dark_pyramid`, `owb_plague_wall`, `owb_halberd` |
| Éléments de cadre | `owb_border_bottom`, `owb_border_top`, `owb_border_logo` |

## Détails de l’import

- Les objets sont statiques, y compris la brahmine. Les deux animations HOI4 ne sont pas chargées. Aucun effet de gameplay ni génération automatique.
- Les maillages sont recentrés en X et Z. Certains sont redimensionnés pour la carte. L’aperçu simplifie les couleurs par triangle. La lumière et les matériaux du jeu peuvent changer leur aspect.
- Les définitions se trouvent dans [owb_map_objects.txt](../in_game/gfx/map/map_objects/owb_map_objects.txt). Les modèles, textures et entités se trouvent dans [owb_map_objects](../in_game/gfx/models/owb_map_objects/).
- Pour refaire l’import depuis les sources, exécute `python tools/build_map_objects.py "chemin/vers/owbentity/map_objects"` avec Python 3.10+ et Pillow. Conserve aussi les deux textures neutres dans le dossier voisin `owbentity/infantry/itza_azt`. Cette opération régénère les modèles importés, les textures, le catalogue et le registre. Elle laisse les fichiers de placement `.bin` intacts. Le mod installé et la consultation du catalogue n’ont besoin ni de Python ni de HOI4.
