# Réserves militaires OWB

Prototype pour EU5 1.4.10. La campagne principale commence le 1er janvier 2265, sans faction jouable. Le pays QAW existe uniquement dans le profil que construit l’outil d’essai.

## Utilisation

Dans la vue militaire, ouvrir le recrutement des unités régulières. Le panneau ajoute trois onglets à côté de **Standard**.

- **Terre** et **Marine** affichent le disponible, le plafond restant, le gain mensuel attendu à situation constante et les effectifs nominaux engagés. Le bouton indique les effectifs demandés et le prix en or. Son infobulle précise les conditions et le stock. Choisir la ligne du groupe voulu, puis confirmer ou annuler.
- **Groupes** indique les droits et la population nationale. Choisir un groupe pour détailler les métiers et les deux réserves. **Tous** rétablit la vue d’ensemble. Ce filtre n’est pas une carte par province. Le total humain inclut aussi les élites et les populations tribales.
- **Standard** conserve les unités ordinaires du jeu. Les réserves OWB apparaissent au premier passage mensuel de chaque pays possédant une capitale.

| Formation | Groupes possibles | Effectif | Or | Conditions supplémentaires |
|---|---|---:|---:|---|
| Patrouille terrestre | Humains ou goules | 100 | 10 | Capitale contrôlée, hors siège |
| Section robotique | Robots | 50 | 20 | Même condition, métallurgie et usine |
| Section lourde | Super-mutants | 50 | 15 | Même condition, travail du fer et arsenal ou mieux |
| Patrouilleur | Un des quatre groupes | 30 marins | 25 | Construction navale et port contrôlé hors siège avec quai ou mieux. Les robots et super-mutants gardent leurs conditions industrielles respectives |

Chaque option utilise son propre modèle d’unité. L’interface vérifie les conditions au clic, puis la confirmation et l’effet les vérifient à nouveau. L’effet mémorise le stock utilisable et le nombre d’unités du modèle concerné. Il demande la création dans la capitale ou dans un port admissible choisi au hasard. Il ne prélève l’or et la réserve sélectionnée que si le compteur augmente immédiatement. Une création différée pourrait produire une unité gratuite. L’événement d’avertissement demande alors de vérifier les unités avant de recommencer.

## Populations et moteur

Le jeu installé présente les types dans `game/in_game/common/pop_types/00_default.txt` et les populations dans `game/main_menu/setup/1337/06_pops.txt`. Je n’ai trouvé aucun champ arbitraire de race persistant et lisible dans les scripts fournis. Le prototype encode donc le couple groupe et métier dans le type de population. La culture et la religion restent indépendantes. La race ne constitue pas un cinquième champ natif. Un futur changement de métier doit conserver le préfixe du groupe.

| Groupe | Travail | Armée | Marine | Esclaves |
|---|---|---|---|---|
| Humains | `laborers` et `peasants` | `soldiers` | `laborers` des ports | `slaves` |
| Goules | `owb_ghoul_workers` | `owb_ghoul_soldiers` | `owb_ghoul_sailors` | `owb_ghoul_slaves` |
| Robots | `owb_robot_workers` | `owb_robot_soldiers` | `owb_robot_sailors` | `owb_robot_slaves` |
| Super-mutants | `owb_mutant_workers` | `owb_mutant_soldiers` | `owb_mutant_sailors` | `owb_mutant_slaves` |

Exemple de deux populations dans une même localité du scénario de test. La taille est exprimée en milliers.

```text
london = {
    define_pop = { type = soldiers size = 2 culture = english religion = catholic }
    define_pop = { type = owb_ghoul_soldiers size = 2 culture = english religion = catholic }
}
```

Les 12 types ajoutés n’ont pas de promotion automatique définie. Ils ont chacun une couleur, une entrée dans les besoins en marchandises et 20 définitions de modificateurs. Le générateur utilise les modèles de `game/main_menu/common/modifier_type_definitions/00_modifier_types.txt` et les références d’icônes du jeu. Les robots ont une croissance naturelle désactivée, une consommation alimentaire fixée à zéro et seulement des outils dans leurs besoins. Les unités robotiques fixent aussi leur consommation par point d’effectif à zéro. L’entretien et la logistique partagés du moteur restent à mesurer.

### Calcul des réserves

Le jeu expose notamment `num_pop_type_in_country` dans `common/cabinet_actions/settle_tribesmen.txt`, `num_pop_type` dans les institutions, `total_sub_unit_type_count` dans `common/government_reforms/country_specific.txt` et `create_sub_unit` dans `events/debug/qa_debug.txt` sous `game/in_game`. Les compteurs de réserve sont huit variables de pays. Leur séparation dans les scripts ne prouve pas l’indépendance des ressources internes du moteur.

- Pour 1 000 soldats, compter 500 places terrestres. Pour 1 000 travailleurs, en ajouter 40.
- Les huit types d’EU5 sont humains. Les travailleurs humains dans les ports apportent 81 places navales supplémentaires pour 1 000 habitants de ce métier. Ce taux conserve approximativement la capacité maritime globale après le regroupement des 361 328 marins humains avec les travailleurs. Pour les trois autres groupes, 1 000 marins apportent 600 places. Chaque groupe reçoit aussi 10 places pour 1 000 travailleurs. Sans port, le plafond naval vaut zéro.
- Multiplier par le taux légal de service, déduire les effectifs nominaux déjà engagés puis arrondir à l’entier inférieur, avec un minimum de zéro.
- Le premier mois ouvre la moitié du plafond. Les mois suivants récupèrent 2 % du plafond arrondis vers le haut, sans le dépasser. Une interdiction rend le stock indisponible immédiatement et le ramène à zéro au prochain passage mensuel.
- Les effectifs engagés comptent les formations au complet, même après des pertes. Une dissolution libère de la capacité sans créditer automatiquement le stock.

La création est immédiate. La file d’attente standard, les levées, l’IA, les renforts, les pertes et les marins natifs restent gérés par EU5. Le prototype ne les remplace pas et ne garantit pas que le moteur ne débitera jamais ses propres réserves. Les mêmes travailleurs peuvent contribuer aux plafonds des deux armes. Les effectifs prélevés ne sont pas supprimés de la population civile.

### Droits et industrie

Chaque groupe a une loi militaire distincte. Sans politique explicite, le calcul applique les taux de citoyenneté. Les variations de stabilité et de satisfaction interviennent à l’adoption si le groupe est présent. La satisfaction sert à représenter les tensions.

| Politique | Service | Travail OWB | Stabilité | Satisfaction |
|---|---:|---:|---:|---:|
| Citoyenneté | 100 % | 100 % | 0 | 0 |
| Non-citoyenneté | 50 % | 80 % | −1 | −1 % |
| Esclavage | 0 % | 60 % | −3 | −5 % |
| Ségrégation | 25 % | 40 % | −2 | −3 % |
| Extermination | 0 % | 0 % | −10 | −15 % |

L’extermination retire aussi 1 % de chaque population concernée par mois, sous réserve de la précision du moteur. L’esclavage inclut les populations déjà esclaves dans les contrats. Il ne convertit pas automatiquement les autres types.

Les contrats OWB rapportent jusqu’à 0,1 or par groupe et par mois dans une localité contrôlée hors siège disposant d’une guilde d’outilleurs, d’un atelier d’outillage ou d’une usine de robots. Le plafond correspond à 1 000 travailleurs effectifs après application des droits. Cela simule un accès à des emplois propres au mod. Les postes des bâtiments ordinaires conservent leurs règles EU5.

L’usine se débloque avec la métallurgie dans une localité urbaine. Le moteur gère ses besoins de 0,5 fer et 0,25 outils. Il faut une efficacité positive, des droits autorisant le travail, le contrôle du lieu, aucun siège et 3 or. L’usine crée jusqu’à 30 travailleurs robots par mois selon le taux de travail. Elle reprend la culture et la religion du pays. L’or est déduit si leur nombre augmente. Le script ne réalise pas un deuxième prélèvement manuel de marchandises. Les coefficients, coûts, technologies et modèles d’unités sont des choix provisoires de prototype.

## Vérification et maintenance

Depuis la racine du mod, avec Node.js 16.13 ou supérieur et le jeu installé sur D, les commandes suivantes vérifient les fichiers sans modifier le profil de jeu.

```powershell
node tools/base.mjs
node tools/reserves.mjs
node tools/test-reserves.mjs
```

Le dernier outil interprète le sous-ensemble des scripts produit pour le prototype et simule les primitives du moteur. Il isole les 16 couples groupe et métier, puis teste les 20 politiques avec et sans population concernée. Il contrôle chaque débit, les sept soldes non concernés, l’or, une seconde tentative sans stock, les blocages, l’échec de création, le gain mensuel et 25 combinaisons de production. Il ne dessine pas l’interface et ne charge pas de sauvegarde.

Pour changer les paramètres, modifier `tools/reserves.mjs`, puis exécuter `node tools/reserves.mjs --write`. Cette commande régénère les fichiers OWB, dont une adaptation du panneau de recrutement de la version installée. Les modifications manuelles des fichiers générés peuvent être écrasées. Un autre mod remplaçant `army_builder.gui` demandera une fusion. Les deux générateurs acceptent le chemin du répertoire `game` comme argument supplémentaire.

### Essai isolé dans EU5

Depuis la racine du mod, le lanceur ci-dessous crée une copie temporaire sur E. Il utilise un profil distinct, fixe le volume principal et tous ses canaux à zéro, puis lance EU5 en arrière-plan avec le rendu désactivé. Il refuse de démarrer si EU5 est déjà ouvert. Il ne modifie ni les réglages audio de Windows ni les sélections de mods et sauvegardes habituelles.

```powershell
.\tools\essai-silencieux.ps1
```

Le lanceur s’arrête après les huit résultats ou au bout de 12 minutes par défaut. Il ferme uniquement le processus qu’il a lancé et garde le journal dans le dossier indiqué au démarrage. Il est possible de le relire avec `node tools/essai-reserves.mjs --check "chemin du profil"`. Les messages sont volontairement écrits dans le journal des erreurs. Il faut huit résultats PASS distincts. FAIL signifie que le compteur, l’or, les réserves OWB ou les réserves natives divergent. BLOCKED signale un prérequis manquant. L’absence de résultat ne prouve rien.

Le lanceur utilise `--startup` pour appeler directement le calcul mensuel une fois dans un événement du pays QAW. La copie de test et la campagne utilisent la clé technique `bookmark_1337` demandée par EU5. Elle pointe sur le 1er janvier 2265 et le répertoire `setup/2265`. Ce test ne valide ni le déclenchement mensuel normal, ni les boutons. Les marqueurs `OWB_QA START` et `OWB_QA COUNTRY` indiquent respectivement le démarrage du test et son entrée dans le pays. Ils ne remplacent pas les huit résultats.

Le lecteur de résultats inclut les journaux numérotés d’un même lancement. Il signale les erreurs relatives aux fichiers OWB, aux données du scénario et aux lignes ajoutées au panneau de recrutement. Il ne contrôle pas les autres erreurs de la base EU5. Utiliser une copie neuve par essai pour ne pas confondre deux journaux.

Pour préparer séparément un scénario mensuel sans démarrer le jeu, exécuter `node tools/essai-reserves.mjs 'E:\'`. Dans ce scénario, le premier passage mensuel prépare les technologies et le second tente les huit recrutements. Les vérifications visuelles portent sur la confirmation, l’annulation, les soldes, le filtre et le changement de loi. La persistance des unités doit être contrôlée après sauvegarde et rechargement, puis les renforts natifs après une perte.

Le scénario d’essai n’est jamais inclus dans la campagne normale. Les fichiers d’une copie déjà créée ne sont pas mis à jour automatiquement. Les fichiers du dossier de scénario `main_menu/setup/2265` doivent être enregistrés en UTF-8 sans BOM. EU5 interprète le BOM comme une partie de la première clé dans ce dossier. Les traductions, elles, conservent leur BOM.
