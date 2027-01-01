# CNE — V3 + V4 combinées (préversion de validation)

## Contenu
- `index.html`, `styles.css`, `app.js` : site responsive en français.
- `firestore.rules` : règles Firestore de départ, à examiner avant production.
- `README-CNE-V3-V4.txt` : ce guide.

## Installation GitHub Pages
1. Garder une copie de la V2.
2. Dans le dépôt GitHub, créer une branche de test (ne pas remplacer `main`).
3. Téléverser `index.html`, `styles.css`, `app.js` à la racine de cette branche.
4. Firebase Console > Firestore > Règles : examiner puis publier `firestore.rules`.
5. Ouvrir le site de test et vérifier création de compte, connexion, création d'événement et invité.

## Firebase
Le code utilise le projet `ceremonies-nuptiales-elisha`, Firebase Authentication Email/Password et Cloud Firestore.
Ne jamais mettre de clé privée/service-account dans le site. Les paramètres Web Firebase sont des identifiants client publics ; la sécurité repose sur Authentication et les règles Firestore.

## Limites honnêtes de cette préversion
- Le parcours compte/connexion, sauvegarde d'événement, création d'invités, lien public, RSVP et contrôle manuel de l'entrée sont implémentés côté navigateur.
- Les photos sélectionnées sont uniquement affichées localement et ne sont PAS téléversées/synchronisées. Firebase Storage n'est pas configuré ; vérifier l'éligibilité Spark et les coûts avant de choisir un stockage.
- Les invitations publiques/RSVP ne sont pas encore prêtes pour un usage réel : la règle RSVP permet une création publique et doit être renforcée contre le spam/abus avant lancement.
- Le contrôle d'entrée dans cette préversion est manuel depuis le compte propriétaire. Le rôle agent multi-utilisateur, les permissions de réception et le scan caméra fiable nécessitent une phase de développement supplémentaire.
- Le QR affiché sur invitation publique code le lien public ; le contrôle sécurisé d'accès à usage unique n'est pas encore relié à ce QR. Ne pas l'utiliser pour contrôler un événement réel.
- Aucune fonctionnalité d'IA générative n'est appelée. « Création assistée » applique une composition prédéfinie modifiable.
- Le forfait Spark a des quotas et limites. Ne pas passer à Blaze sans accord explicite du propriétaire.

## Tests obligatoires avant publication
1. Créer un compte test.
2. Se déconnecter puis se reconnecter.
3. Créer une cérémonie et vérifier qu'elle apparaît après actualisation.
4. Ajouter un invité et ouvrir son lien dans un autre navigateur.
5. Tester RSVP.
6. Tester qu'un second compte ne peut pas lire les événements/invitations du premier.
7. Faire examiner les règles, en particulier les RSVP publics, par un développeur avant usage réel.

Cette livraison est une préversion fonctionnelle pour tests, pas une certification de sécurité ni une version prête pour des cérémonies réelles.

## Amélioration : publication publique et QR individuels
- La publication écrit une fiche `publicEvents/{eventId}` avec les informations de cérémonie seulement (sans téléphone d'invité).
- Chaque invité reçoit un lien individuel et un QR code qui pointe vers la fiche publique de la cérémonie.
- Le QR est un lien d'invitation, pas une preuve cryptographique d'identité. Le contrôle d'entrée doit être effectué par l'organisateur connecté.
- Les réponses RSVP sont enregistrées dans Firestore, mais leur endpoint public devra être protégé contre le spam avant lancement commercial.
