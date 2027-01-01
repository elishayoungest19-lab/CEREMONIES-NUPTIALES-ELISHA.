CNE — CÉRÉMONIES NUPTIALES ELISHA
PAQUET DE CORRECTIONS V5-V6

CONTENU
- index.html : accueil public
- app.js : application Firebase, gestion événements/invitations/agents/QR/photos
- styles.css : interface responsive et galerie
- firestore.rules : règles Firestore à publier après vérification
- manifest.webmanifest : manifeste PWA

ADRESSES
- Adresse unique (accueil + administration) : https://elishayoungest19-lab.github.io/CEREMONIES-NUPTIALES-ELISHA./
- Accès administration : bouton/menu « Administration » qui mène à la section #administration de la même page.

IMPORTANT AVANT MISE EN LIGNE
1. Téléverser le contenu du ZIP dans la branche test-v3-v4, sans modifier main.
3. Les règles Firestore doivent être publiées dans Firebase Console après revue. Ne pas les remplacer avant sauvegarde des règles actuellement actives.
4. Les photos sont envoyées à Cloudinary (preset unsigned cne_unsigned, cloud y1muxa6v).
5. Les téléphones sont maintenant séparés dans invitationPrivate; les agents ne doivent pas pouvoir lire cette collection.
6. Le portail d’administration est intégré à la page d’accueil. Le bouton ouvre la connexion Firebase sur cette même adresse. Les règles Firestore restent la protection réelle des données.

LIMITES DE VALIDATION
- La syntaxe JavaScript peut être contrôlée localement; ce paquet n'a pas été exécuté contre votre projet Firebase réel.
- Les règles Firestore doivent être testées dans le simulateur Firebase avant publication.
- La disponibilité Cloudinary dépend du preset et des quotas du compte.
- GitHub Pages sert le site statique; il ne fournit pas de fonctions serveur.
