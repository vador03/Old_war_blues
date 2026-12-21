# Musiques et capsules OWB

Les 232 fichiers OGG fournis dans le dossier utilisateur sont intégrés aux banques Wwise du mod. Les noms affichés viennent des noms de fichiers, avec les espaces rétablis et les préfixes numériques retirés. Les variantes et les morceaux du sous-dossier « 2.0 Stuff » sont inclus.

Le lecteur propose les morceaux OWB. La lecture automatique dès le lancement utilise la même sélection, avec un tirage aléatoire et un historique évitant les répétitions immédiates. Les boutons de pause et de reprise ciblent le bus musical. La fin d’un morceau déclenche le suivant. Les anciens événements musicaux sont neutralisés, y compris les sélections culturelles et les morceaux des DLC installés. Les banques des bruitages, de l’interface et des ambiances sont préservées.

La sélection manuelle appelle `MusicPlayer_TrackPicker_global` puis le segment du titre choisi. Le générateur inscrit un identifiant distinct par titre dans le bloc `hash` du WEM, les deux champs `cacheID` de la piste et les chemins `CachePath` des banques. Le contrôle vérifie cette correspondance pour les 232 titres.

Les fichiers fournis contiennent trois paires identiques. Les six noms restent disponibles dans le lecteur.

| Titre | Même enregistrement |
|---|---|
| Nevada is home | The country we left behind us |
| The enclave forever | Dixieland |
| Maintheme | Maintitle |

Le DDS fourni remplace les cinq icônes de monnaie utilisées pour les ressources, textes, tris, affichages plats et traités. Les valeurs financières et le nom de la ressource ne changent pas.

## Fichiers

- `loading_screen/sound/banks/windows/sb_logic.bnk` synchronise les quatre événements musicaux communs aux deux banques. Les autres objets de démarrage d’EU5 sont conservés.

- `loading_screen/sound/banks/windows/sb_music_logic.bnk` contient les événements, les morceaux et la sélection automatique. Les objets sont adaptés à la version Wwise 172 du jeu installé.
- `loading_screen/sound/banks/windows/owb_music_media.bnk` précharge le début des morceaux.
- `loading_screen/sound/banks/windows/Media/*.wem` contient les 232 fichiers audio convertis.
- `loading_screen/sound/banks/windows/SoundbanksInfo.json` conserve l’index du jeu et référence les ajouts.
- `in_game/common/music_player_tracks/owb_music.txt` inscrit chaque morceau dans le lecteur. Les trois listes originales sont masquées.
- Les localisations françaises et anglaises donnent les titres.
- `main_menu/gfx/interface/icons/*/gold.dds` contient les cinq copies exactes de la capsule.
- `tools/music-manifest.json` associe chaque fichier fourni à son titre, sa durée, son événement et son média.

## Reconstruction et contrôle

Le rapport du 21 décembre 2026 à 10 h 36 indique un plantage pendant la préparation de « Battle Cry of Freedom Folk ». Les données de la piste présentes en mémoire correspondent au média `2308554663.wem`. Le convertisseur initial réservait 16 Kio au décodage 64 bits. Le générateur réserve désormais 32 Kio et attribue à chaque piste un identifiant distinct. Ces champs se trouvent dans l’[en-tête Vorbis de Wwise](https://github.com/hpxro7/wwvorbis-go/blob/master/wwise.c).

La taille de préchargement est calculée par piste. Elle inclut la table de recherche, les paramètres du décodeur et au moins quatre paquets audio entiers. Pour le média `2308554663.wem`, la première tranche passe de 8 192 à 8 330 octets. Le test vérifie les limites des paquets et compare les tailles du manifeste, des deux banques et de l’index.

Exécuter `python tools/music-assets.py` depuis la racine du mod avec Python 3. Les chemins source et jeu sont définis en tête du script. Le script réutilise les médias déjà convertis. Supprimer uniquement le média concerné dans le mod avant de reconvertir un morceau dont le contenu a changé.

Les outils locaux sont issus de [EU5 Music Player Generator](https://github.com/NikolayCoco/eu5_music_player_generator), [wwiser](https://github.com/bnnm/wwiser), [FFmpeg via imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) et [vgmstream](https://github.com/vgmstream/vgmstream). Ils sont placés dans `tools/vendor`. Le générateur public fournit le convertisseur OGG vers WEM. La hiérarchie audio est reconstruite par le script OWB à partir de la banque de la version installée, afin d’inclure la lecture automatique. Les OGG incompatibles avec les tables de conversion sont réencodés en Vorbis stéréo à 44,1 kHz.

`python tools/test-music.py` vérifie les références des banques, la sélection automatique, les titres et les icônes. Il décode aussi intégralement les 232 morceaux vers une sortie nulle. Aucune lecture audio ni modification du volume système n’est effectuée.

La lecture effective par EU5 et le comportement de son interface restent à vérifier dans le moteur. Ces contrôles hors jeu ne remplacent pas cette vérification.
