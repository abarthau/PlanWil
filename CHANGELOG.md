# Versions

## Prochaine version

- **Catégories de demandes** sur GitHub : un formulaire pour signaler un problème, proposer une amélioration, signaler un obstacle d'accessibilité ou corriger la documentation, chacun avec son étiquette. Les questions vont dans les discussions et les failles dans le signalement privé. Chaque formulaire rappelle de ne joindre aucune donnée confidentielle.
- Résumé en anglais dans le README, et délai de première réponse (14 jours) aux signalements de faille dans SECURITY.md.
- Tests : cinq alertes CodeQL corrigées (contrôle d'adresse, filtrage des balises et des commentaires, remplacement inutile).
- Langages du dépôt déclarés pour GitHub : `PlanWil.html` construit, dictionnaire généré, Preact et HTM copiés. Le JavaScript est ainsi reconnu, ce qui permet à OpenSSF Scorecard de voir les tests à données aléatoires.

## 1.5.0

- **Versions signées** : chaque publication joint une attestation de provenance signée (Sigstore, `PlanWil.html.sigstore.json`), vérifiable avec `gh attestation verify PlanWil.html -R abarthau/PlanWil`.
- **Tests à données aléatoires** (*fuzzing*, avec fast-check) : fichiers quelconques, plannings abîmés, commentaires mis en forme et modifications simultanées.
- Automatisations GitHub mises à jour (checkout 7.0.1, setup-node 7.2.0, upload-artifact 7.0.2) et Playwright 1.66.1.
- **Changement de licence** : PlanWil passe de la licence MIT à la **GNU GPL version 3 ou ultérieure** (GPL-3.0-or-later). L'usage reste libre, en entreprise comme ailleurs ; une version redistribuée, modifiée ou non, doit rester sous GPL et être accompagnée de son code source. Les versions jusqu'à la 1.4.0 restent sous MIT.
- **Insérer une activité entre deux autres** : bouton **↧** au survol d'une activité, ou **Insérer une activité en dessous** dans son panneau. Elle se place juste sous l'activité choisie, au même niveau, et prend place dans l'enchaînement des liens. Depuis la page Conflits, l'activité était ajoutée à la fin du projet : corrigé.
- **Remplacer une activité par un modèle** : dans son panneau. Elle garde sa place, sa date de début, ses liens, son responsable ; le reste vient du modèle.
- Tâche de changement de configuration : le passage se modifie dans son panneau (de, vers, inverser), et le nom et la durée suivent le tableau des temps de changement.
- Conflits de configuration plus lisibles : l'activité d'avant puis celle d'après, chacune avec sa configuration ; dans le panneau, le passage est dit « avant » ou « après » l'activité. Bouton **Partir de…** pour une tâche de changement qui part de la mauvaise configuration. Plus de « Décaler » ni de « Placer au prochain créneau libre » quand seul un changement de configuration est en cause.
- **Lignes en conflit repérables d'un coup d'œil** dans la vue d'un projet : fond rouge pâle, trait rouge à gauche et pastille **!** à la place de la poignée. Une macro-activité dont une sous-activité est en conflit porte une pastille plus discrète.
- **Calendrier des jours fériés** (Réglages, Semaine de travail) : France, France Alsace-Moselle, Belgique, Luxembourg, Suisse canton de Genève, ou aucun. La liste des jours fériés de l'année et de la suivante est consultable.
- **Ponts automatiques** (option) : un jour travaillé seul entre un jour férié et un jour non travaillé n'est plus travaillé, par exemple le vendredi après l'Ascension.
- **Autres jours non travaillés** : fermeture de l'entreprise, jour de remplacement d'un férié… Ils comptent comme des jours fériés.
- Numéro de version affiché en discret sous le logo PlanWil, aligné sur sa droite.
- **Logo aux couleurs bleu, blanc, rouge**, dans l'application, l'icône de l'onglet, les exports et la documentation.
- **Info-bulle des jours non travaillés** : au survol du fond du planning, un jour férié, un pont, un jour ajouté dans les réglages ou un jour non travaillé de la semaine dit pourquoi, ainsi qu'un arrêt du moyen.
- **Calendrier de l'année** (liste de gauche) : toute l'année sur une feuille, comme un calendrier de bureau cartonné. Un mois par colonne, un jour par ligne, une colonne fine par projet avec ses activités de premier niveau, la configuration du moyen jour par jour, les fériés, ponts, arrêts, conflits et numéros de semaine. Choix des projets (tous par défaut), changement d'année, taille à l'écran ; un clic ouvre l'activité. Export PDF A2, A3 ou A4 paysage, image PNG, PowerPoint.
- Captures et animations de la documentation refaites, et nouvelles images pour les fonctions de la 1.5.0.
- **Aide au survol** des boutons, menus et champs qui n'en avaient pas, et des en-têtes de colonnes du planning.
- Corrigé : le format de papier choisi pour un PDF (A4, A3, portrait ou paysage) n'était pas appliqué, car la politique de sécurité de la page bloquait la feuille de style d'impression. Il passe maintenant par une feuille de style construite, que la politique autorise.

## 1.4.0

- Maintenance : le code est commenté (rôle et plan de chaque fichier, une ligne par fonction et composant). Aucune ligne de code n'a changé. README et wiki relus pour la version 1.4.0 : configurations, responsable, grille ANSSI.
- Sécurité : grille des recommandations de l'ANSSI pour la sécurité côté navigateur, chacune vérifiée par un test (wiki : Grille ANSSI). Trusted Types, styles autorisés par leur empreinte, mode strict partout. Copie de Preact et HTM comparée à la version officielle. Analyse CodeQL et note OpenSSF Scorecard sur GitHub. Dans Réglages, À propos, **Vos données** résume la sécurité et les tests, avec un lien vers la grille.
- **Responsable** d'une activité, dans son panneau, avec les noms déjà utilisés en suggestion. Repris dans l'infobulle, la page À faire (filtre par responsable), les exports Excel et CSV, le reporting (colonne facultative) et la liste collée depuis Excel.
- Configurations du moyen (salle en réunion, formation, réception…) : liste des configurations et durée des changements de l'une à l'autre, dans la vue du moyen.
- Chaque activité qui occupe le moyen peut demander une configuration. Une bande colorée, sous la frise du moyen (vue du moyen, d'un projet, des conflits), montre sa configuration jour après jour.
- Configuration donnée à **tout un projet** (et à ses sous-projets), dans ses options : ses activités sur le moyen la prennent, les nouvelles aussi.
- Changement de configuration : une tâche en soi, proposée dans les modèles avec la durée du tableau. Sans elle, un conflit est signalé, avec un bouton pour l'ajouter.
- Aide à la planification : **Regrouper les configurations** enchaîne les activités d'une même configuration et place les tâches de changement. La simulation compare le nombre de changements avant et après.

## 1.3.0

- Exporter : **Projets au choix**, pour cocher les projets à exporter.
- Reporting : les options de l'export pour le planning joint (période, début aujourd'hui, légende, liens, jalons, chemin critique, colonne des noms) et le logo dans PowerPoint.
- PlanWil ouvert depuis un lecteur réseau : un message le signale. Edge n'y affiche pas toujours sa demande d'accès au dossier, et le planning restait bloqué sans explication.
- Reporting : **favoris** pour retrouver d'un clic une configuration (lignes, colonnes, présentation, planning joint, projets choisis, modèle PowerPoint).
- Reporting : bouton **Aperçu** pour voir le PDF ou le PowerPoint avant de les créer.
- Reporting : le modèle PowerPoint choisi est retenu. Le bouton **PowerPoint** dit pourquoi il est grisé.
- Correction : avec un modèle PowerPoint du dossier partagé, le bouton **PowerPoint** du reporting pouvait rester grisé après un changement d'onglet.
- Exports : réglage **Ouvrir après l'export**, pour Excel, PowerPoint et l'agenda enregistrés dans le dossier de travail. Une copie va aussi dans vos téléchargements, que le navigateur propose d'ouvrir.

## 1.2.0

- Reporting : la colonne **Commentaire** prend toute la place disponible, les autres se calent sur leur contenu. Le nom et les dates restent sur une seule ligne.
- Reporting : bouton **Personnaliser** pour choisir les lignes, les colonnes, l'ordre, le titre, la taille du texte et le papier.
- Les exports Excel, PowerPoint, agenda, image et CSV vont par défaut dans le dossier de travail. Un fichier du même nom n'est jamais remplacé. Pour revenir aux téléchargements : **Réglages**, **Exports**.
- Revue : choisissez plusieurs projets, pour la revue comme pour le reporting.
- Reporting de plusieurs projets : la synthèse de chaque projet (jalons, activités, commentaires) suit son planning, à l'écran, à l'impression et dans PowerPoint. Le planning et la synthèse d'un seul projet se copient à part.
- Conflit entre une activité et une période d'indisponibilité : vous pouvez l'ignorer. Il est de nouveau signalé si la période change.
- Nouvelle vue **Conflits** : seulement les activités en conflit, leurs macro-activités et les activités liées.
- Tableau des jalons : repliez les jalons d'un projet, ou de tous, pour alléger la lecture. Le prochain jalon et les retards restent visibles.
- Corrigé : à plusieurs sur le même planning, le message « An operation that depends on state cached in an interface object… » pouvait s'afficher. Il apparaissait quand un fichier changeait pendant sa lecture. PlanWil relit maintenant le fichier sans rien interrompre.

## 1.1.0

- Dossiers de travail partagés : proposez un planning à vos collègues, ils le trouvent sur la page d'accueil et l'ouvrent d'un clic après la première fois.
- Jusqu'à cinq niveaux d'activités : une macro-activité peut en contenir d'autres.
- Sous-projets : un projet peut en regrouper d'autres, avec leurs propres activités et leur couleur.
- Une teinte par niveau, dans toutes les apparences et dans les exports.
- Les jalons ont leur couleur et un losange devant leur nom.
- Jalons d'entrée et de sortie : nouveau tableau **Jalons** qui les réunit par projet, ouvert par le bouton **Jalons** en haut de l'écran, avec filtres, état, frise facultative et export Excel.
- Jalons à ajouter, modifier et supprimer dans leur tableau, avec une probabilité de tenir la date et une note.
- Symbole de chaque jalon au choix : vingt formes, des emojis, ou le vôtre.
- Quand un jalon lié à d'autres activités bouge, PlanWil demande s'il faut les décaler.
- Jalons affichés ou masqués dans les vues et dans les exports, par type.
- Boutons de niveau adaptés à la profondeur du planning, et exports limités au niveau voulu.
- Périodes d'arrêt communes à plusieurs moyens : les reprendre d'un autre planning, ou les appliquer à plusieurs plannings à la fois. Un arrêt déjà transmis est mis à jour, sans doublon.
- Même principe pour le logo, la semaine de travail, les modèles et les activités enregistrées.
- Avant de valider, PlanWil indique ce qui change dans chaque planning et les conflits que cela crée.
- Nouvel onglet « Autres moyens » dans les réglages.
- Nouvelle version annoncée à l'ouverture, une fois par jour au plus, avec ses nouveautés. Se désactive dans les réglages, page À propos.
- Mise à jour directe : PlanWil télécharge la nouvelle version, la vérifie, sauvegarde le planning ouvert et l'ancien fichier, puis le remplace.
- Périodes d'indisponibilité rayées en gris derrière les activités, dans toutes les vues et les exports.
- Une nouvelle activité prend le niveau de la ligne du dessus.
- « Liée à la précédente » : décochée par défaut au premier niveau ; cochée après coup, elle lie l'activité à celle du dessus, sans changer des dates choisies.
- Saisir le début puis la fin d'une activité calcule sa durée.
- Une ou plusieurs activités peuvent changer de projet.
- Sauvegarde automatique du planning toutes les 10 minutes, 20 copies gardées ; les deux valeurs se règlent.
- Nouveau menu **Sauvegardes** : choisir une copie, voir ce qu'elle changerait, la recharger.
- Exports : case **Commencer à aujourd'hui**, qui place la date du jour au bord gauche du planning et retire ce qui est terminé.
- Export PowerPoint revu : le nom des activités n'est plus écrit deux fois, le planning occupe toute la largeur et les textes sont plus grands. La case **Colonne des noms** remet la colonne de gauche.
- Case **Une page par projet** : une diapositive, une page PDF ou une feuille Excel pour chaque projet.
- Modèles PowerPoint : ajoutez le modèle de votre entreprise (`.potx` ou `.pptx`), il est proposé à tous les utilisateurs du planning.
- Aperçu de l'export en diapositives.
- Exports favoris : un réglage et son format, relancés d'un clic. La fenêtre d'export est allégée.
- Nouvelle page **À faire** : retards, cette semaine et les suivantes, tous projets confondus, à imprimer ou à exporter.
- Nouvelle page **Revue** : passer sur les jalons, puis les activités de premier niveau, pour mettre à jour les dates et un commentaire d'avancement.
- Commentaires mis en forme : gras, italique, souligné, rouge, puces, numérotation et retraits, repris dans tous les formats du reporting.
- Correcteur orthographique français intégré : il fonctionne sans connexion et n'envoie aucun texte.
- Planning joint au reporting, au niveau de détail choisi.
- **Reporting** tiré de cette revue : à copier dans un message, en PDF, en Excel ou en tableau PowerPoint modifiable.
- Recherche dans tous les projets et dans les notes : Ctrl + F.
- Coller une liste d'activités copiée dans Excel, avec ses durées, ses dates et ses niveaux.
- **Trouver un créneau…** : les premières périodes où le moyen est libre assez longtemps.
- Réservation à confirmer : en pointillés, sans créer de conflit.
- **Tous les moyens** : l'occupation de chaque planning sur un seul écran, avec le premier créneau libre.
- Liste de gauche allégée : simulation, tous les moyens, journal, sauvegardes, réglages et changement de planning sont réunis dans un **Menu** repliable. **Masquer les colonnes** est maintenant en haut du tableau.
- Journal : supprimer une action et ses conséquences dans le planning, après en avoir vu la liste. Ce qui a été modifié depuis est gardé, et l'action peut être rétablie.
- Au survol d'une barre : avancement, liens, conflits et notes.
- Protection des données : bouton pour effacer ce que garde le navigateur, correcteur du navigateur désactivé, et une page du wiki qui détaille ce qui est enregistré et où.
- Corrigé : l'export des jalons portait le nom de l'utilisateur même quand cette option était décochée.

## 1.0.0

Première version publiée.

- Trois vues : un ou plusieurs projets au choix, tous les projets, le moyen partagé.
- Activités, jalons et liens, y compris entre projets, avec décalage automatique des activités suivantes.
- Date de fin modifiable : la durée en jours ouvrés est conservée et le début se décale.
- Macro-activités repliables, et sélection de plusieurs lignes pour changer leur hiérarchie.
- Vue du moyen par macro-activité, avec le détail au clic.
- Conflits et créneaux libres du moyen, indisponibilités, ordre de passage.
- Travail à plusieurs sur un dossier Windows partagé, avec sauvegarde quotidienne et affichage des personnes qui ont le planning ouvert.
- Base d'activités proposée à la saisie.
- Photos du moyen et des projets.
- Plannings récents et nom de l'utilisateur mémorisés, retour à l'accueil pour changer de planning.
- Simulation : essayer des changements sans toucher au planning partagé, comparer, puis appliquer ou abandonner.
- Résolution automatique des conflits, selon l'ordre actuel ou la priorité des projets.
- Chemin critique, par projet ou pour tous, et marge de chaque activité.
- Taux d'occupation du moyen, par semaine et par mois.
- Modèles de projet, fournis ou créés à partir de vos projets.
- Modèles d'activité et de macro-activité, communs à tous les utilisateurs du planning.
- Journal des modifications.
- Affichage par niveau : projets, activités et macro-activités, ou tout.
- Export de plusieurs moyens dans un même fichier, depuis la page d'accueil.
- Aide intégrée et page À propos, dans les réglages.
- Exports Excel, PowerPoint, PDF, PNG, CSV et agenda (.ics), avec aperçu, choix de la vue, du détail, de la période et du papier, logo, date et nom.
- Protections : politique de sécurité de la page, contrôle des fichiers lus, empreinte des versions publiées.
- Réglages accessibles en un clic : six apparences, jours travaillés, semaines affichées en jours travaillés, vue d'ouverture.
- Taille des zones réglable à la souris.
- Logo personnalisé, repris dans les exports PNG et PDF.
- Recherche de mise à jour dans les réglages.
