# Planwil

Planning de type Gantt pour plusieurs projets qui partagent un même moyen (banc d'essai, machine, salle, équipe…).

Planwil tient dans un seul fichier, `Planwil.html`, à ouvrir dans Microsoft Edge ou Google Chrome. Il n'y a ni installation ni serveur, et les données restent dans votre dossier partagé.

![Occupation du moyen par les différents projets](docs/moyen.png)

## Installation

1. Téléchargez `Planwil.html` (sur GitHub, ouvrez le fichier puis cliquez sur « Download raw file »).
2. Copiez-le dans un dossier du partage Windows où tous les utilisateurs peuvent écrire.
3. Chacun l'ouvre avec Edge ou Chrome, saisit son nom, clique sur **Choisir le dossier partagé** et accepte l'autorisation demandée par le navigateur.

Tous ceux qui choisissent le même dossier travaillent sur le même planning.

Aux ouvertures suivantes, Planwil propose votre nom et les plannings récents : un clic suffit. Cette liste est propre à chaque navigateur. Le navigateur ne communique que le nom du dossier, pas son chemin complet ; la liste affiche donc aussi le nom du moyen et les projets.

Pour découvrir l'outil sans rien enregistrer, cliquez sur **Essayer avec un exemple**.

## Les trois vues

- **Un projet** : activités, liens, jalons, avancement et notes.
- **Tous les projets** : l'ensemble sur une même échelle de temps.
- **Le moyen** : occupation par projet, ordre de passage, créneaux libres, indisponibilités et conflits.

![Tous les projets et leurs liens](docs/projets.png)

## Utilisation

| Pour | Faire |
| --- | --- |
| Ajouter une activité | Taper son nom sous la liste, puis Entrée |
| Reprendre une activité enregistrée | Taper quelques lettres de son nom, ↓ puis Entrée, ou cliquer dessus |
| Créer une macro-activité | Survoler une activité et cliquer sur « + » pour lui ajouter une sous-activité, ou sur « ⇥ » (Alt + →) pour la ranger dans celle du dessus |
| Sélectionner plusieurs lignes | Ctrl + clic une par une, Maj + clic pour une plage |
| Changer la hiérarchie de la sélection | Alt + → pour ranger, Alt + ← pour sortir, ou les boutons du panneau de droite |
| Replier, déplier | Cliquer sur la flèche de la macro-activité, ou **Tout replier** en tête de colonne |
| Réserver le moyen | Activer la colonne « Moyen » de l'activité |
| Déplacer une activité | Glisser la barre, ou touches ← et → |
| Déplacer aussi toute la suite | Maj + glisser |
| Caler une activité sur sa date de fin | Modifier sa date de fin : la durée est conservée, le début se décale |
| Changer la durée | Glisser le bord droit de la barre |
| Créer un lien | Glisser le rond à droite d'une barre vers une autre |
| Supprimer une activité ou un lien | Le sélectionner, puis Suppr |
| Créer un jalon | Mettre une durée de 0 |
| Mettre une photo | Cliquer sur la vignette à gauche du nom du projet ou du moyen |
| Annuler, rétablir | Ctrl+Z, Ctrl+Y |
| Changer l'échelle | Ctrl + molette |

Les durées sont en jours ouvrés entiers. Les jours travaillés et les jours fériés français se règlent en cliquant sur l'état d'enregistrement, en bas à gauche, puis **Réglages**.

Il y a conflit quand deux projets différents occupent le moyen le même jour, ou quand le moyen est indisponible. Un planning gère un seul moyen : pour un autre moyen, utilisez un autre dossier.

### Macro-activités

Une macro-activité regroupe des sous-activités, sur un seul niveau. Elle va du début de la première à la fin de la dernière ; la déplacer les déplace toutes. Un lien posé sur elle vaut pour toutes ses sous-activités. Repliée, sa barre montre encore quand le moyen est occupé et passe en rouge en cas de conflit. Le pliage est propre à chaque poste : replier chez soi ne change rien pour les collègues.

### Base d'activités

Toutes les activités saisies dans le planning sont mémorisées avec leur durée, l'occupation du moyen et leurs notes, y compris après leur suppression. Planwil les propose quand on ajoute une activité, dans n'importe quel projet du même planning. Pour consulter la base ou retirer une proposition : menu en bas à gauche, **Activités enregistrées**.

## Données partagées

Planwil crée un sous-dossier `Planwil-donnees` dans le dossier choisi :

- `poste-*.json` : un fichier par poste. Chaque poste n'écrit que le sien et Planwil fusionne l'ensemble. Deux personnes peuvent donc modifier le planning en même temps ; si elles changent la même case, la dernière saisie l'emporte.
- `sauvegardes/` : une copie complète par jour d'utilisation, les 30 dernières étant conservées. Pour en reprendre une : menu en bas à gauche, **Restaurer une sauvegarde**.

Ne modifiez pas et ne supprimez pas les fichiers `poste-*.json` : ensemble, ils contiennent le planning. En cas de coupure réseau, les modifications restent sur le poste et repartent au retour du partage.

## Limites connues

- Firefox et Safari ne permettent pas d'enregistrer dans un dossier : seul l'exemple y fonctionne.
- Certaines entreprises interdisent au navigateur de modifier des fichiers. Planwil affiche alors une erreur.
- Les droits d'accès sont ceux du partage Windows : toute personne qui peut écrire dans le dossier peut modifier le planning.

## Développement

Il faut Node.js 20 ou plus récent.

```
npm ci
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

`npm run build` assemble `src/` dans `Planwil.html`. Ce fichier est versionné : reconstruisez-le avant chaque commit.

| Fichier | Rôle |
| --- | --- |
| `src/engine.js` | Calendrier, liens, conflits, créneaux libres |
| `src/store.js` | Fusion des modifications et dossier partagé |
| `src/app.js`, `src/style.css` | Interface |
| `src/vendor-htm-preact.js` | Bibliothèques HTM et Preact |

Pour publier une version, changez le numéro dans `package.json`, reconstruisez, complétez `CHANGELOG.md`, puis poussez une étiquette `v1.0.1` par exemple. GitHub lance les tests et joint `Planwil.html` à la version publiée.

## Licences

Planwil n'a pas encore de licence : sans elle, tous les droits sont réservés.

Il embarque [Preact](https://github.com/preactjs/preact) (MIT) et [HTM](https://github.com/developit/htm) (Apache 2.0), dont les textes sont dans `licences/`.
