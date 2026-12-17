<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-sombre.svg">
    <img src="docs/logo.svg" alt="PlanWil" height="64">
  </picture>
</h1>

Planning de type Gantt pour plusieurs projets qui partagent un même moyen (machine, salle, équipe…).

PlanWil tient dans un seul fichier, `PlanWil.html`, à ouvrir dans Microsoft Edge ou Google Chrome. Il n'y a ni installation ni serveur, et les données restent dans votre dossier partagé.

![Occupation du moyen par les différents projets](docs/moyen.png)

## Ce que fait PlanWil

- **Planifier** : activités, jalons, liens, macro-activités repliables, avancement, notes, modèles de projet, d'activité et de macro-activité.
- **Partager un moyen** : conflits détectés, créneaux libres, indisponibilités, résolution automatique.
- **Décider** : simulation sans toucher au planning commun, chemin critique, marge de chaque activité, taux d'occupation.
- **Travailler à plusieurs** : plusieurs personnes modifient le même planning en même temps, voient qui l'a ouvert, et retrouvent chaque changement dans le journal ; sauvegardes automatiques.
- **Communiquer** : exports Excel, PowerPoint, PDF, PNG, CSV et agenda (.ics), avec choix de la vue, du détail et de la période, logo, date et nom.

Le mode d'emploi complet est dans le [wiki](https://github.com/abarthau/PlanWil/wiki). Pour apprendre en dix minutes, suivez l'[exemple guidé](https://github.com/abarthau/PlanWil/wiki/Exemple-complet).

## Installation

1. Téléchargez [`PlanWil.html`](https://github.com/abarthau/PlanWil/blob/main/PlanWil.html) (bouton « Download raw file »).
2. Copiez-le dans un dossier du partage Windows où tous les utilisateurs peuvent écrire.
3. Chacun l'ouvre avec Edge ou Chrome, saisit son nom, clique sur **Choisir le dossier partagé** et accepte l'autorisation demandée par le navigateur.

Tous ceux qui choisissent le même dossier travaillent sur le même planning.

Aux ouvertures suivantes, PlanWil propose votre nom et les plannings récents : un clic suffit. Cette liste est propre à chaque navigateur. Le navigateur ne communique que le nom du dossier, pas son chemin complet ; la liste affiche donc aussi le nom du moyen et les projets.

Pour ouvrir un autre planning, cliquez sur **Changer de planning** en bas à gauche, ou sur le logo : vous revenez à l'accueil.

Pour découvrir l'outil sans rien enregistrer, cliquez sur **Essayer avec un exemple**.

### Mettre à jour

Cliquez sur **Réglages** en bas à gauche, puis sur **À propos** et **Rechercher une mise à jour**. Si une version plus récente existe, téléchargez le nouveau `PlanWil.html` et remplacez l'ancien sur le partage ; le planning n'est pas touché. PlanWil ne contacte GitHub que lorsque vous cliquez sur ce bouton, et n'envoie rien de votre planning. C'est le seul accès à Internet de l'outil.

## Les vues

- **Un projet** : ses activités, leurs liens, leurs dates et leur avancement.
- **Plusieurs projets** : cochez-les dans la liste de gauche (la case apparaît au survol), ou faites Ctrl + clic.
- **Tous les projets** : l'ensemble sur une même échelle de temps.
- **Le moyen** : occupation par projet et par macro-activité (un clic montre le détail), taux d'occupation, conflits, ordre de passage et indisponibilités.

![Tous les projets et leurs liens](docs/projets.png)

## Utilisation

| Pour | Faire |
| --- | --- |
| Ajouter une activité | Taper son nom sous la liste, puis Entrée |
| Reprendre une activité enregistrée | Taper quelques lettres de son nom, ↓ puis Entrée, ou cliquer dessus |
| Créer une macro-activité | Survoler une activité et cliquer sur « + » pour lui ajouter une sous-activité, ou sur « ⇥ » (Alt + →) pour la ranger dans celle du dessus |
| Sélectionner plusieurs lignes | Ctrl + clic une par une, Maj + clic pour une plage |
| Changer la hiérarchie de la sélection | Alt + → pour ranger, Alt + ← pour sortir, ou les boutons du panneau de droite |
| Replier, déplier | Cliquer sur la flèche de la macro-activité, ou les boutons **1**, **2** et **Tous** en tête de colonne |
| Réserver le moyen | Activer la colonne « Moyen » de l'activité |
| Déplacer une activité | Glisser la barre, ou touches ← et → |
| Déplacer aussi toute la suite | Maj + glisser |
| Caler une activité sur sa date de fin | Modifier sa date de fin : la durée est conservée, le début se décale |
| Changer la durée | Glisser le bord droit de la barre |
| Créer un lien | Glisser le rond à droite d'une barre vers une autre, même d'un autre projet affiché |
| Noter l'avancement | Glisser le curseur dans le panneau de droite |
| Dupliquer une activité | La sélectionner, puis Ctrl+D |
| Supprimer une activité ou un lien | Le sélectionner, puis Suppr |
| Créer un jalon | Mettre une durée de 0 |
| Mettre une photo | Cliquer sur la vignette à gauche du nom du projet ou du moyen |
| Annuler, rétablir | Ctrl+Z, Ctrl+Y |
| Changer l'échelle | Ctrl + molette |
| Changer la taille des zones | Glisser leur bord ; double-clic pour la taille d'origine |

Les durées sont en jours ouvrés entiers.

Une activité peut dépendre d'une activité d'un autre projet : si la première prend du retard, la seconde recule aussi. Quand l'autre projet n'est pas affiché, un petit carré à sa couleur signale le lien ; cliquez dessus pour voir les deux projets.

### Conflits

Il y a conflit quand deux projets différents occupent le moyen le même jour, ou quand le moyen est indisponible. Dans la vue du moyen, vous pouvez décaler un projet au prochain créneau libre, ou cliquer sur **Résoudre automatiquement** pour traiter tous les conflits, selon l'ordre actuel ou la priorité des projets.

Un planning gère un seul moyen : pour un autre moyen, utilisez un autre dossier.

### Simulation

![Une simulation, avec le planning actuel en pointillés](docs/simulation.png)

**Simuler**, en bas à gauche, ouvre une copie du planning visible de vous seul. **Comparer** montre l'effet sur la fin de chaque projet et sur les conflits. **Appliquer** reporte les changements pour tout le monde, après une copie de sécurité ; **Abandonner** les efface. La résolution automatique s'ouvre toujours dans une simulation.

### Chemin critique, occupation et journal

- **Chemin critique** : menu **Options** d'un projet, ou **Réglages**, **Planning** pour tous les projets. Un trait de couleur marque les activités dont le moindre retard décale la fin du projet.
- **Taux d'occupation** : dernière ligne de la vue du moyen, avec un détail par mois.
- **Journal**, en bas à gauche : qui a changé quoi, et quand.

### Modèles de projet

**+ Nouveau projet** propose un projet vide, trois modèles fournis et les vôtres. Pour créer un modèle : menu **Options** d'un projet, puis **Enregistrer comme modèle**.

### Modèles d'activité et de macro-activité

Cliquez sur une activité ou une macro-activité, puis sur **Enregistrer comme modèle** dans le panneau de droite. Une macro-activité garde ses sous-activités, leurs durées et leurs liens. Pour la réutiliser : bouton **Modèles**, sous les activités d'un projet, ou tapez son nom.

### Macro-activités

Une macro-activité regroupe des sous-activités, sur un seul niveau. Elle va du début de la première à la fin de la dernière ; la déplacer les déplace toutes. Un lien posé sur elle vaut pour toutes ses sous-activités. Repliée, sa barre montre encore quand le moyen est occupé et passe en rouge en cas de conflit. Le pliage est propre à chaque poste : replier chez soi ne change rien pour les collègues.

### Base d'activités

Toutes les activités saisies dans le planning sont mémorisées avec leur durée, l'occupation du moyen et leurs notes, y compris après leur suppression. PlanWil les propose quand on ajoute une activité, dans n'importe quel projet du même planning. Pour consulter la base ou retirer une proposition : menu en bas à gauche, **Activités enregistrées**.

### Réglages

Le bouton **Réglages** est en bas à gauche.

- **Affichage** : six apparences, liens visibles ou non, vue d'ouverture. Ces choix restent sur votre poste.
- **Semaine de travail** : jours travaillés et jours fériés français, communs à tous. Une option, propre à votre poste, n'affiche que les jours travaillés.
- **Planning** : nom du moyen partagé, logo et votre nom. Le logo remplace celui de PlanWil pour tous les utilisateurs du planning, y compris dans les exports PNG et PDF.

- **Exports** : contenu et mise en page. Ces choix restent sur votre poste.
- **Aide** : premiers pas, légende, questions fréquentes et raccourcis, lisibles sans connexion.
- **À propos** : version, mise à jour, licence et liens du projet.

### Exporter

**Exporter** ouvre une fenêtre avec aperçu. Choisissez la vue, le détail (projets, macro-activités ou toutes les activités), l'échelle, la période et le papier. Le logo, la date du jour, le nom de la personne, la légende, un titre et un pied de page peuvent figurer sur l'image, le PDF et la présentation PowerPoint, dont les formes restent modifiables. PlanWil retient vos choix d'un export à l'autre.

Pour réunir les plannings de plusieurs moyens dans un même fichier Excel, PDF, PowerPoint ou CSV : **Exporter plusieurs plannings…**, sur la page d'accueil.

## Données partagées

PlanWil crée un sous-dossier `PlanWil-donnees` dans le dossier choisi :

- `poste-*.json` : un fichier par poste. Chaque poste n'écrit que le sien et PlanWil fusionne l'ensemble. Deux personnes peuvent donc modifier le planning en même temps ; si elles changent la même case, la dernière saisie l'emporte.
- `present-*.json` : qui a le planning ouvert en ce moment. Ces fichiers s'effacent quand on ferme PlanWil.
- `sauvegardes/` : une copie complète par jour d'utilisation, les 30 dernières étant conservées, et une avant chaque simulation appliquée, les 20 dernières étant conservées. Pour en reprendre une : menu en bas à gauche, **Restaurer une sauvegarde**.

Ne modifiez pas et ne supprimez pas les fichiers `poste-*.json` : ensemble, ils contiennent le planning. En cas de coupure réseau, les modifications restent sur le poste et repartent au retour du partage.

## Sécurité

- Les données restent dans votre dossier : ni serveur, ni compte, ni statistiques.
- La page n'exécute que ses propres scripts, vérifiés par leur empreinte, et ne peut contacter que GitHub, sur clic, pour chercher une mise à jour.
- Les fichiers lus sont contrôlés : une donnée abîmée ou falsifiée est écartée.
- Les droits d'accès sont ceux du partage Windows. Les fichiers ne sont pas chiffrés et les noms sont déclaratifs.

Protections, limites et bonnes pratiques : page [Sécurité](https://github.com/abarthau/PlanWil/wiki/Securite) du wiki. Pour signaler une faille : [SECURITY.md](SECURITY.md).

## Limites connues

- Firefox et Safari ne permettent pas d'enregistrer dans un dossier : seul l'exemple y fonctionne.
- Certaines entreprises interdisent au navigateur de modifier des fichiers. PlanWil affiche alors une erreur. Voir [Pour le service informatique](https://github.com/abarthau/PlanWil/wiki/Pour-le-service-informatique).
- Les droits d'accès sont ceux du partage Windows : toute personne qui peut écrire dans le dossier peut modifier le planning.
- La plus petite durée est d'un jour : il n'y a ni demi-journées ni heures.
- L'export agenda (.ics) est une copie à un instant donné : il ne se met pas à jour dans Outlook.

## Développement

Il faut Node.js 20 ou plus récent.

```
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` assemble `src/` dans `PlanWil.html`. Ce fichier est versionné : reconstruisez-le avant chaque commit.

| Fichier | Rôle |
| --- | --- |
| `src/engine.js` | Calendrier, liens, conflits, résolution, chemin critique, modèles |
| `src/store.js` | Fusion des modifications, simulation et dossier partagé |
| `src/pptx.js`, `src/xlsx.js` | Exports PowerPoint et Excel |
| `src/app.js`, `src/style.css` | Interface |
| `src/vendor-htm-preact.js` | Bibliothèques HTM et Preact |

Le fonctionnement interne et le format des fichiers sont décrits dans le wiki : [Pour les développeurs](https://github.com/abarthau/PlanWil/wiki/Pour-les-developpeurs).

Pour publier une version, changez le numéro dans `package.json`, reconstruisez, complétez `CHANGELOG.md`, puis poussez une étiquette `v1.0.1` par exemple. GitHub lance les tests et joint `PlanWil.html` et son empreinte à la version publiée.

## Licences

PlanWil est distribué sous licence MIT : voir [LICENSE](LICENSE).

Il embarque [Preact](https://github.com/preactjs/preact) (MIT) et [HTM](https://github.com/developit/htm) (Apache 2.0), dont les textes sont dans `licences/`.
