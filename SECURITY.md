# Sécurité

## Signaler une faille

Ne décrivez pas la faille dans une demande publique. Sur GitHub, ouvrez l'onglet **Security** du dépôt, puis **Report a vulnerability**. Si ce bouton n'apparaît pas, ouvrez une [demande](https://github.com/abarthau/PlanWil/issues) sans détail, en indiquant seulement que vous souhaitez signaler un problème de sécurité.

Vous recevez une première réponse **sous 14 jours**. Une faille confirmée est corrigée dans une nouvelle version dès que possible, et la correction est indiquée dans le [CHANGELOG](CHANGELOG.md) et les notes de la version.

Seule la dernière version publiée est corrigée.

*In English: report a vulnerability privately with **Security → Report a vulnerability**. You will get a first answer within 14 days. Reports in English are welcome.*

## Ce que fait PlanWil, et ce qu'il ne fait pas

- Aucun serveur, aucun compte, aucune statistique d'utilisation. Les données restent dans le dossier choisi.
- Un seul accès à Internet : la recherche de mise à jour, vers GitHub, sur clic et une fois par jour au plus à l'ouverture. Elle se désactive dans les réglages.
- Les droits d'accès sont ceux du partage Windows. PlanWil ne chiffre pas les fichiers et ne vérifie pas l'identité des utilisateurs.

- Ce qui est enregistré, où et sous quelle forme : [Où sont vos données](https://github.com/abarthau/PlanWil/wiki/Protection-des-donnees).

## Vérifications automatiques

À chaque envoi sur GitHub :

- les tests de PlanWil (une version n'est publiée que s'ils réussissent), dont ceux de la [grille ANSSI](https://github.com/abarthau/PlanWil/wiki/Grille-ANSSI) : chaque recommandation applicable du guide de l'ANSSI sur la sécurité côté navigateur est vérifiée ;
- l'analyse du code par CodeQL et la note OpenSSF Scorecard, à chaque envoi et chaque semaine ;
- la copie de Preact et HTM, comparée à la version officielle ;
- `npm audit` sur les outils de test.

Chaque version publiée est accompagnée de son empreinte SHA-256 (`PlanWil.html.sha256`).

Le détail des protections, des limites et des conseils est dans le wiki : [Sécurité](https://github.com/abarthau/PlanWil/wiki/Securite).
