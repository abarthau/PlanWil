<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-sombre.svg">
    <img src="docs/logo.svg" alt="PlanWil" height="64">
  </picture>
</h1>

Planning de type Gantt pour plusieurs projets qui partagent un même moyen (machine, salle, équipe…).

PlanWil tient dans un seul fichier, `PlanWil.html`, à ouvrir dans Microsoft Edge ou Google Chrome. Il n'y a ni installation ni serveur. **Vos données restent dans votre dossier : rien n'est envoyé sur Internet.** Voir [Où sont vos données](#où-sont-vos-données).

*English: see the [summary in English](#in-english) below.*

![Créer des activités, les lier et réserver la machine](docs/planifier.gif)

![Occupation du moyen par les différents projets](docs/moyen.png)

## Ce que fait PlanWil

- **Planifier** : projets et sous-projets, activités sur cinq niveaux au plus, jalons, liens, avancement, responsable, notes, modèles de projet, d'activité et de macro-activité.
- **Partager un moyen** : conflits détectés, recherche de créneaux libres, réservations à confirmer, indisponibilités, résolution automatique, configurations du moyen (salle en réunion ou en formation…) et temps pour passer de l'une à l'autre.
- **Suivre** : page **À faire** avec les retards et les deux prochaines semaines, filtrable par responsable, recherche dans tous les projets.
- **Rendre compte** : passer en revue les jalons et les activités de premier niveau, les commenter avec un texte mis en forme et un correcteur orthographique local, puis sortir un reporting en PDF, Excel, PowerPoint ou à coller dans un message.
- **Décider** : simulation sans toucher au planning commun, chemin critique, marge de chaque activité, taux d'occupation.
- **Voir tous les moyens** : l'occupation de chaque machine sur un seul écran.
- **Mettre en commun entre moyens** : périodes d'arrêt, logo, semaine de travail, modèles et activités enregistrées, copiés d'un planning à l'autre.
- **Travailler à plusieurs** : plusieurs personnes modifient le même planning en même temps, voient qui l'a ouvert, et retrouvent chaque changement dans le journal ; sauvegardes automatiques.
- **Communiquer** : exports Excel, PowerPoint, PDF, PNG, CSV et agenda (.ics), avec choix de la vue, du détail et de la période, logo, date et nom.

Le mode d'emploi complet est dans le [wiki](https://github.com/abarthau/PlanWil/wiki). Pour apprendre en dix minutes, suivez l'[exemple guidé](https://github.com/abarthau/PlanWil/wiki/Exemple-complet).

### En images

**Les conflits**, résolus dans une simulation avant d'être appliqués :

![Résoudre les conflits dans une simulation](docs/conflits.gif)

**Les configurations du moyen** (outillages, aménagements d'une salle) : une bande de couleur, des tâches de changement, et le regroupement qui limite les changements :

![Configurations du moyen et regroupement](docs/configurations.gif)

**À plusieurs** sur le même planning, en même temps :

![Deux personnes modifient le même planning](docs/a-plusieurs.gif)

**À faire** : les retards, cette semaine et la suivante :

![La page À faire](docs/a-faire.gif)

**Revue** : dates et commentaires, puis le reporting :

![Passer en revue, puis sortir le reporting](docs/revue.gif)

**Exporter** vers PowerPoint, une diapositive par projet :

![Exporter vers PowerPoint](docs/export-powerpoint.gif)

## Installation

1. Téléchargez [`PlanWil.html`](https://github.com/abarthau/PlanWil/releases/latest/download/PlanWil.html), la dernière version publiée.
2. Copiez-le dans un dossier du partage Windows où tous les utilisateurs peuvent écrire.
3. Chacun l'ouvre avec Edge ou Chrome, saisit son nom, clique sur **Choisir le dossier partagé** et accepte l'autorisation demandée par le navigateur.

Tous ceux qui choisissent le même dossier travaillent sur le même planning.

Pour que vos collègues n'aient pas à le chercher : **Menu**, **Partager ce dossier…**. Il apparaît sur la page d'accueil de ceux qui ouvrent le même `PlanWil.html`. Voir [Dossiers partagés](https://github.com/abarthau/PlanWil/wiki/Dossiers-partages).

Aux ouvertures suivantes, PlanWil propose votre nom et les plannings récents : un clic suffit. Cette liste est propre à chaque navigateur. Le navigateur ne communique que le nom du dossier, pas son chemin complet ; la liste affiche donc aussi le nom du moyen et les projets.

Pour ouvrir un autre planning, cliquez sur **Menu** à gauche, puis **Changer de planning**, ou sur le logo : vous revenez à l'accueil.

Pour découvrir l'outil sans rien enregistrer, cliquez sur **Essayer avec un exemple**.

### Mettre à jour

Cliquez sur **Menu** à gauche, puis sur **Réglages**, **À propos** et **Rechercher une mise à jour**. Si une version plus récente existe, cliquez sur **Mettre à jour…** : PlanWil sauvegarde le planning ouvert et l'ancien fichier, puis installe la nouvelle version. Vous pouvez aussi télécharger `PlanWil.html` et remplacer l'ancien à la main. PlanWil cherche aussi une nouvelle version à l'ouverture, une fois par jour au plus, et l'annonce en haut de l'écran ; cela se désactive au même endroit. Il ne contacte GitHub que pour cela, et n'envoie rien de votre planning. C'est le seul accès à Internet de l'outil.

## Les vues

La liste de gauche donne les vues et les projets. Le reste est rangé dans le **Menu**, dessous : simulation, tous les moyens, journal, sauvegardes, réglages, changement de planning.

- **Un projet** : ses activités, leurs liens, leurs dates et leur avancement.
- **Plusieurs projets** : cochez-les dans la liste de gauche (la case apparaît au survol), ou faites Ctrl + clic.
- **Tous les projets** : l'ensemble sur une même échelle de temps.
- **Jalons**, bouton en haut puis **Gérer les jalons…** : tableau des jalons d'entrée (livraisons de matériel…) et de sortie (expéditions, revues…), où l'on ajoute, modifie et supprime, avec probabilité, note, symbole, état et export Excel.
- **À faire** : ce qui est en retard, commence, se termine ou se poursuit, semaine par semaine.
- **Revue** : les jalons puis les activités de premier niveau, un par un, pour mettre à jour dates et commentaires et sortir un reporting.
- **Calendrier** : toute l'année sur une feuille, comme un calendrier de bureau cartonné. Un mois par colonne, un jour par ligne : activités de premier niveau des projets choisis, configurations du moyen, jours fériés, ponts, arrêts et conflits. Export PDF A2, A3 ou A4, image PNG ou PowerPoint.
- **Le moyen** : occupation par projet et par macro-activité (un clic montre le détail), taux d'occupation, conflits, ordre de passage, indisponibilités et configurations.

![Tous les projets et leurs liens](docs/projets.png)

![Le calendrier de l'année, un mois par colonne](docs/calendrier.png)

## Utilisation

| Pour | Faire |
| --- | --- |
| Ajouter une activité | Taper son nom sous la liste, puis Entrée |
| Coller une liste depuis Excel | Copier les cellules, puis Ctrl+V dans la case d'ajout |
| Rechercher | Ctrl+F, ou la loupe à côté de **Projets** |
| Reprendre une activité enregistrée | Taper quelques lettres de son nom, ↓ puis Entrée, ou cliquer dessus |
| Créer une macro-activité | Survoler une activité et cliquer sur « + » pour lui ajouter une sous-activité, ou sur « ⇥ » (Alt + →) pour la ranger dans celle du dessus |
| Sélectionner plusieurs lignes | Ctrl + clic une par une, Maj + clic pour une plage |
| Changer la hiérarchie de la sélection | Alt + → pour ranger, Alt + ← pour remonter d'un niveau, ou les boutons du panneau de droite |
| Replier, déplier | Cliquer sur la flèche de la macro-activité, ou les boutons **1**, **2**… et **Tous** en tête de colonne |
| Réserver le moyen | Activer la colonne « Moyen » de l'activité |
| Réserver sans être sûr | Cocher **Réservation à confirmer** dans le panneau de droite |
| Insérer une activité entre deux autres | Survoler l'activité du dessus et cliquer sur **↧** |
| Remplacer une activité par un modèle | **Remplacer par un modèle…** dans le panneau de droite |
| Donner un responsable | Saisir son nom dans le panneau de droite ; PlanWil propose les noms déjà utilisés |
| Demander une configuration du moyen | Choisir la **Configuration** dans le panneau de droite, ou pour tout un projet : menu **Options** du projet |
| Trouver une période libre | **Trouver un créneau…**, dans la vue du moyen |
| Déplacer une activité | Glisser la barre, ou touches ← et → |
| Déplacer aussi toute la suite | Maj + glisser |
| Caler une activité sur sa date de fin | Modifier sa date de fin : la durée est conservée, le début se décale |
| Saisir le début et la fin | Modifier le début, puis la fin : la durée se calcule |
| Lier à l'activité du dessus | Cocher **liée à la précédente**, avant ou après la saisie |
| Changer de projet | Sélectionner une ou plusieurs activités, puis **Changer de projet** dans le panneau de droite |
| Changer la durée | Glisser le bord droit de la barre |
| Créer un lien | Glisser le rond à droite d'une barre vers une autre, même d'un autre projet affiché |
| Noter l'avancement | Glisser le curseur dans le panneau de droite |
| Dupliquer une activité | La sélectionner, puis Ctrl+D |
| Supprimer une activité ou un lien | Le sélectionner, puis Suppr |
| Créer un jalon | Mettre une durée de 0, ou l'ajouter dans **Jalons**, **Gérer les jalons…** |
| Masquer les jalons | Bouton **Jalons** (losange) en haut, par type |
| Mettre une photo | Cliquer sur la vignette à gauche du nom du projet ou du moyen |
| Annuler, rétablir | Ctrl+Z, Ctrl+Y |
| Changer l'échelle | Ctrl + molette |
| Changer la taille des zones | Glisser leur bord ; double-clic pour la taille d'origine |

Les durées sont en jours ouvrés entiers.

Une activité peut dépendre d'une activité d'un autre projet : si la première prend du retard, la seconde recule aussi. Quand l'autre projet n'est pas affiché, un petit carré à sa couleur signale le lien ; cliquez dessus pour voir les deux projets.

### Conflits

Il y a conflit quand deux projets différents occupent le moyen le même jour, ou quand le moyen est indisponible. Dans la vue du moyen, vous pouvez décaler un projet au prochain créneau libre, ou cliquer sur **Résoudre automatiquement** pour traiter tous les conflits, selon l'ordre actuel ou la priorité des projets. Dans la vue d'un projet, les lignes en conflit ressortent en rouge, avec une pastille **!**.

Si le moyen change de configuration (salle en réunion, formation…), listez ses configurations et le temps pour passer de l'une à l'autre, sous les indisponibilités de la vue du moyen. Chaque changement est une tâche, proposée en modèle ; sans elle, PlanWil signale un conflit. Une configuration se demande activité par activité, ou pour tout un projet. Une bande de couleur, sous la frise du moyen, montre dans quelle configuration il se trouve. L'aide à la planification peut regrouper les activités d'une même configuration. Voir [Configurations](https://github.com/abarthau/PlanWil/wiki/Le-moyen-et-les-conflits#configurations).

Un planning gère un seul moyen : pour un autre moyen, utilisez un autre dossier. **Tous les moyens**, dans le **Menu**, les montre ensemble.

### Mettre en commun entre plusieurs moyens

Pour noter une fermeture sur tous les moyens, saisissez-la une fois, puis cliquez sur **Appliquer à d'autres moyens…** sous les indisponibilités. **Reprendre d'un autre moyen…** fait l'inverse. Le logo, la semaine de travail, les modèles et les activités enregistrées se copient de la même façon.

La copie n'est pas permanente : après un changement, appliquez-le de nouveau. Les arrêts déjà transmis sont mis à jour, sans doublon. Voir le [wiki](https://github.com/abarthau/PlanWil/wiki/Plusieurs-moyens).

### Simulation

![Une simulation, avec le planning actuel en pointillés](docs/simulation.png)

**Simuler**, dans le **Menu** à gauche, ouvre une copie du planning visible de vous seul. **Comparer** montre l'effet sur la fin de chaque projet et sur les conflits. **Appliquer** reporte les changements pour tout le monde, après une copie de sécurité ; **Abandonner** les efface. La résolution automatique s'ouvre toujours dans une simulation.

### Chemin critique, occupation et journal

- **Chemin critique** : menu **Options** d'un projet, ou **Réglages**, **Planning** pour tous les projets. Un trait de couleur marque les activités dont le moindre retard décale la fin du projet.
- **Taux d'occupation** : dernière ligne de la vue du moyen, avec un détail par mois.
- **Journal**, dans le **Menu** : qui a changé quoi, et quand. **Supprimer…**, au bout d'une ligne, retire l'action et ses conséquences dans le planning.

### Modèles de projet

**+ Nouveau projet** propose un projet vide, trois modèles fournis et les vôtres. Pour créer un modèle : menu **Options** d'un projet, puis **Enregistrer comme modèle**.

### Modèles d'activité et de macro-activité

Cliquez sur une activité ou une macro-activité, puis sur **Enregistrer comme modèle** dans le panneau de droite. Une macro-activité garde ses sous-activités, leurs durées et leurs liens. Pour la réutiliser : bouton **Modèles**, sous les activités d'un projet, ou tapez son nom.

### Macro-activités

Une macro-activité regroupe des sous-activités, qui peuvent en contenir d'autres : cinq niveaux au plus, chacun avec sa teinte. Elle va du début de la première à la fin de la dernière ; la déplacer les déplace toutes. Un lien posé sur elle vaut pour toutes ses sous-activités. Repliée, sa barre montre encore quand le moyen est occupé et passe en rouge en cas de conflit. Le pliage est propre à chaque poste : replier chez soi ne change rien pour les collègues.

### Sous-projets

Menu **Options** d'un projet, puis **Ajouter un sous-projet…**. Un sous-projet a ses activités, sa couleur et sa photo ; il s'affiche sous son projet, dont la barre couvre l'ensemble. Il n'y a qu'un niveau de sous-projets.

### Base d'activités

Toutes les activités saisies dans le planning sont mémorisées avec leur durée, l'occupation du moyen et leurs notes, y compris après leur suppression. PlanWil les propose quand on ajoute une activité, dans n'importe quel projet du même planning. Pour consulter la base ou retirer une proposition : cliquez sur l'état du planning, tout en bas à gauche, puis **Activités enregistrées**.

### Réglages

Les **Réglages** sont dans le **Menu**, à gauche.

- **Affichage** : six apparences, liens visibles ou non, vue d'ouverture. Ces choix restent sur votre poste.
- **Semaine de travail** : jours travaillés, calendrier des jours fériés (France, Alsace-Moselle, Belgique, Luxembourg, Genève), ponts automatiques et jours de fermeture, communs à tous. Une option, propre à votre poste, n'affiche que les jours travaillés.
- **Planning** : nom du moyen partagé, logo et votre nom. Le logo remplace celui de PlanWil pour tous les utilisateurs du planning, y compris dans les exports PNG et PDF.

- **Autres moyens** : copier les arrêts, le logo ou la semaine de travail d'un planning à l'autre.
- **Exports** : emplacement des fichiers (dossier de travail par défaut, ou téléchargements), contenu et mise en page. Ces choix restent sur votre poste.
- **Sauvegardes** : intervalle et nombre des copies automatiques, communs à tous.
- **Aide** : premiers pas, légende, questions fréquentes et raccourcis, lisibles sans connexion.
- **À propos** : version, mise à jour, vos données, sécurité et tests, licence et liens du projet.

### Exporter

**Exporter** ouvre une fenêtre avec aperçu. Choisissez la vue (ou les projets au choix), le détail (projets, macro-activités ou toutes les activités), l'échelle, la période et le papier. Le logo, la date du jour, le nom de la personne, la légende, un titre et un pied de page peuvent figurer sur l'image, le PDF et la présentation PowerPoint, dont les formes restent modifiables. PlanWil retient vos choix d'un export à l'autre. Les fichiers vont dans le dossier de travail, et **Ouvrir après l'export** les ouvre aussitôt.

**Commencer à aujourd'hui** place la date du jour au bord gauche du planning et retire les activités terminées.

**Une page par projet** place chaque projet sur sa propre diapositive, page PDF ou feuille Excel. Pour PowerPoint, **Modèle (PPT)** applique le modèle de votre entreprise (`.potx` ou `.pptx`).

**Enregistrer comme favori…** garde un réglage et son format, pour le relancer d'un clic avec la flèche à côté d'**Exporter**.

Pour réunir les plannings de plusieurs moyens dans un même fichier Excel, PDF, PowerPoint ou CSV : **Exporter plusieurs plannings…**, sur la page d'accueil.

## Où sont vos données

**Tout est local.** PlanWil n'a ni serveur, ni compte, ni cookie, ni statistiques. Il n'envoie sur Internet aucun nom, aucun projet, aucune image.

| Donnée | Où elle est enregistrée |
| --- | --- |
| Projets, activités, dates, liens, notes | Fichiers texte (JSON) dans votre dossier partagé |
| Photos et logo | Dans ces mêmes fichiers, réduits, sans le lieu de prise de vue |
| Noms des utilisateurs et journal des modifications, avec les valeurs d'avant et d'après | Dans ces mêmes fichiers |
| Liste des dossiers de travail partagés : nom, emplacement, qui l'a partagé | À côté de `PlanWil.html` |
| Sauvegardes et modèles PowerPoint | Dans ce même dossier |
| Votre nom, vos préférences, vos plannings récents, une copie de vos propres modifications | Dans votre navigateur, sur votre PC |

**Le seul accès à Internet** est la lecture du numéro de la dernière version sur GitHub. Il n'envoie rien du planning et se désactive dans **Réglages**, **À propos**. Le navigateur bloque toute autre adresse, grâce à une politique de sécurité inscrite dans la page.

**Les limites** : les fichiers ne sont pas chiffrés, et leur protection est celle de votre dossier. Si ce dossier est synchronisé avec un service en ligne (OneDrive, SharePoint…), c'est ce service qui en reçoit une copie.

Le détail, l'effacement des données et les données personnelles : page [Où sont vos données](https://github.com/abarthau/PlanWil/wiki/Protection-des-donnees) du wiki.

### Les fichiers du dossier partagé

PlanWil crée un sous-dossier `PlanWil-donnees` dans le dossier choisi :

- `poste-*.json` : un fichier par poste. Chaque poste n'écrit que le sien et PlanWil fusionne l'ensemble. Deux personnes peuvent donc modifier le planning en même temps ; si elles changent la même case, la dernière saisie l'emporte.
- `modeles` : les modèles PowerPoint ajoutés depuis la fenêtre d'export.
- `present-*.json` : qui a le planning ouvert en ce moment. Ces fichiers s'effacent quand on ferme PlanWil.
- `sauvegardes/` : une copie complète par jour d'utilisation, les 30 dernières étant conservées, et une avant chaque simulation appliquée ou chaque copie depuis un autre planning, les 20 dernières de chaque sorte étant conservées. S'y ajoute une copie automatique (`auto-…`) toutes les 10 minutes si le planning a changé, 20 étant gardées ; ces deux valeurs se changent dans les **Réglages**. Pour en recharger une : **Menu**, **Sauvegardes**.

Ne modifiez pas et ne supprimez pas les fichiers `poste-*.json` : ensemble, ils contiennent le planning. En cas de coupure réseau, les modifications restent sur le poste et repartent au retour du partage.

## Sécurité

- Les données restent dans votre dossier : voir [ci-dessus](#où-sont-vos-données).
- La page n'exécute que ses propres scripts, vérifiés par leur empreinte, et ne peut contacter que GitHub, pour chercher une mise à jour.
- Les fichiers lus sont contrôlés : une donnée abîmée ou falsifiée est écartée.
- Le navigateur refuse de transformer un texte en HTML ou en code (Trusted Types) : un nom, une note ou un fichier piégé ne peut rien exécuter.
- Les droits d'accès sont ceux du partage Windows. Les fichiers ne sont pas chiffrés et les noms sont déclaratifs.

**Recommandations de l'ANSSI.** Le guide de l'ANSSI sur la sécurité côté navigateur (*Recommandations pour la mise en œuvre d'un site web : maîtriser les standards de sécurité côté navigateur*, 63 recommandations) a été repris une à une. Celles qui s'appliquent à PlanWil sont respectées, et chacune est vérifiée par un test automatique (`test/anssi.test.js`) ; les autres, sur le serveur ou les cookies, sont sans objet. Le détail, recommandation par recommandation : [Grille ANSSI](https://github.com/abarthau/PlanWil/wiki/Grille-ANSSI). C'est un travail du projet, pas une certification par l'ANSSI.

**Tests avant chaque version.** GitHub reconstruit `PlanWil.html` à partir du code et lance plus d'un millier de vérifications, dont des plannings piégés, des tentatives d'injection, plus d'un millier de données tirées au hasard (*fuzzing*) et la grille ANSSI ; une seule erreur, et rien n'est publié. Il vérifie aussi que Preact et HTM sont identiques à leur version officielle, analyse le code avec CodeQL et publie une note OpenSSF Scorecard. Chaque version publiée est signée : une attestation de provenance (Sigstore) prouve qu'elle a été construite par ce dépôt. Voir [Tests avant publication](https://github.com/abarthau/PlanWil/wiki/Tests-avant-publication).

Protections, limites et bonnes pratiques : page [Sécurité](https://github.com/abarthau/PlanWil/wiki/Securite) du wiki. Pour signaler une faille : [SECURITY.md](SECURITY.md).

## Limites connues

- Firefox et Safari ne permettent pas d'enregistrer dans un dossier : seul l'exemple y fonctionne.
- Certaines entreprises interdisent au navigateur de modifier des fichiers. PlanWil affiche alors une erreur. Voir [Pour le service informatique](https://github.com/abarthau/PlanWil/wiki/Pour-le-service-informatique).
- Les droits d'accès sont ceux du partage Windows : toute personne qui peut écrire dans le dossier peut modifier le planning.
- La plus petite durée est d'un jour : il n'y a ni demi-journées ni heures.
- L'export agenda (.ics) est une copie à un instant donné : il ne se met pas à jour dans Outlook.
- Ouvert directement depuis un lecteur réseau, Edge peut ne jamais afficher sa demande d'accès au dossier : PlanWil le signale. Copiez alors `PlanWil.html` sur le poste (le bureau, par exemple) et ouvrez-le de là.

## Développement

Il faut Node.js 20 ou plus récent.

```
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` assemble `src/` dans `PlanWil.html`. Ce fichier est versionné : reconstruisez-le avant chaque commit. `npm test` comprend les tests de la grille ANSSI ; pendant `npm run test:e2e`, le moindre refus de la politique de sécurité fait échouer le test.

| Fichier | Rôle |
| --- | --- |
| `src/engine.js` | Calendrier, liens, conflits, résolution, chemin critique, modèles |
| `src/store.js` | Fusion des modifications, simulation et dossier partagé |
| `src/pptx.js`, `src/xlsx.js` | Exports PowerPoint et Excel |
| `src/texte.js`, `src/ortho.js`, `src/dico-fr.js` | Texte mis en forme, correcteur et dictionnaire français |
| `src/app.js`, `src/style.css` | Interface |
| `src/vendor-htm-preact.js` | Bibliothèques HTM et Preact, copie exacte de `htm@3.1.1` |
| `test/` | Tests unitaires (`*.test.js`) et tests dans le navigateur |

Chaque fichier commence par son rôle et son plan, et chaque fonction est précédée d'une ligne qui dit à quoi elle sert. Lisez d'abord les principes en tête de `src/app.js`.

Le fonctionnement interne et le format des fichiers sont décrits dans le wiki : [Pour les développeurs](https://github.com/abarthau/PlanWil/wiki/Pour-les-developpeurs).

Pour publier une version, changez le numéro dans `package.json`, reconstruisez, complétez `CHANGELOG.md`, puis poussez une étiquette `v1.4.0` par exemple. GitHub lance les tests et joint `PlanWil.html` et son empreinte à la version publiée.

## In English

PlanWil is a Gantt planning tool for several projects that share one resource: a machine, a test bench, a room or a team. It shows who uses the shared resource and when, flags booking conflicts, and helps move activities to the next free slot.

- **One file, no server.** PlanWil is a single file, `PlanWil.html`, opened in Microsoft Edge or Google Chrome. Download it from the [latest release](https://github.com/abarthau/PlanWil/releases/latest).
- **Shared through a folder.** Colleagues who open the same network folder work on the same plan; changes are merged automatically.
- **Your data stays in your folder.** Nothing is sent over the Internet. The only network call is the optional update check, to GitHub.
- **Security.** Strict Content Security Policy and Trusted Types, the French ANSSI browser-security guidelines checked by automated tests, CodeQL, OpenSSF Scorecard and property-based fuzzing. Each release ships with its SHA-256 and a signed build-provenance attestation: `gh attestation verify PlanWil.html -R abarthau/PlanWil`.
- **Documentation.** The interface and the [wiki](https://github.com/abarthau/PlanWil/wiki) are in French.
- **Feedback.** Bug reports, questions and suggestions are welcome in English or French in the [issues](https://github.com/abarthau/PlanWil/issues/new/choose), with a form for each kind of request (bug, feature, accessibility, documentation); questions go to [Discussions](https://github.com/abarthau/PlanWil/discussions). Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
- **License.** GNU GPL version 3 or later (GPL-3.0-or-later).

## Licences

PlanWil est un logiciel libre distribué sous licence GNU GPL version 3 ou ultérieure (GPL-3.0-or-later), © 2026 abarthau : voir [LICENSE](LICENSE). Vous pouvez l'utiliser, y compris en entreprise, le copier, le modifier et le redistribuer ; toute version redistribuée, modifiée ou non, doit rester sous cette licence et être accompagnée de son code source.

Les versions jusqu'à la 1.4.0 comprise ont été publiées sous licence MIT et le restent. À partir de la 1.5.0, PlanWil est sous GPL v3.

Il embarque [Preact](https://github.com/preactjs/preact) (MIT) et [HTM](https://github.com/developit/htm) (Apache 2.0), ainsi que le dictionnaire orthographique français « Classique » d'Olivier R. et de ses contributeurs ([grammalecte.net](https://grammalecte.net/), MPL 2.0). Les textes des licences sont dans `licences/`.
