# Épure · démonstration publique sans connexion

## Séparation

Un service HTTP autonome Node 22 écoute exclusivement sur 127.0.0.1. Il ne charge ni Next, ni PostgreSQL, ni Ollama. Seuls le HTML, le JavaScript, la feuille de style, les quatre PDF du catalogue et leurs empreintes sont servis. Toutes les routes privées sont absentes de ce processus, y compris les actions serveur, l’export, le partage, les mails, les SMS, l’OCR et le chat distant. Ne jamais router un chemin inconnu vers le serveur privé.

## Configuration de la variante

Dans un processus dédié et un environnement vide de secrets, sans DATABASE_URL, depuis la racine du dépôt après `npm ci --include=dev` (TypeScript est utilisé au démarrage pour assembler en mémoire la liste fermée des composants React de `demo-publique/interface.mjs`, avec les deux illustrations SVG publiques), utiliser `EPURE_PUBLIC_DEMO=true PORT=3198 npm run demo:publique`. Le lanceur public s’arrête sans le drapeau explicite ou en présence d’une URL de base. La variable est lue dans l’environnement du processus. Le serveur ne charge aucun fichier .env. La commande habituelle npm start conserve Next si le drapeau est absent ou false. Ne jamais utiliser le lanceur privé comme solution de secours publique.

Le cookie de session est HttpOnly, SameSite=Strict et Secure par défaut. Réserver EPURE_COOKIE_SECURE=false aux tests HTTP sur la boucle locale. Pour une éventuelle diffusion ultérieure, prévoir un hôte HTTPS dédié sans cookies partagés, une seule instance du service sans identifiants privés et sans accès réseau sortant, sans repli vers les anciennes routes. Exclure corps, en-têtes, cookies et paramètres des journaux du frontal, désactiver son stockage des corps et fixer des limites par origine et de taille. Aucun frontal ni VPS configuré par cette PR.

## Recette

1. Depuis /courtier, créer le scénario Camille et Jordan, puis une invitation. Ouvrir le lien dans une deuxième session. Une session invitée est limitée au côté client du dossier partagé. Le créateur peut simuler les deux rôles. La bascule ne représente aucune authentification.
2. Utiliser un spécimen ou télécharger son PDF et le réimporter dans le bon emplacement. Le client contrôle l’empreinte avant transmission. Le serveur refuse les formats autres que application/pdf, longueurs incorrectes et contenus non conformes, y compris un PDF du kit placé dans la mauvaise rubrique. Seul l’identifiant est retenu après vérification SHA-256 en flux, sans conserver le nom ou le contenu reçu. Le catalogue est vérifié au démarrage et ses fichiers sont gardés en mémoire.
3. Transmettre, actualiser côté courtier, commencer la vérification, demander un complément. Ajouter de nouvelles pièces avant de retransmettre. Vérifier les sources des réponses locales aux questions sur les bulletins. Valider après réception des quatre spécimens puis actualiser côté client. Les valeurs affichées sont celles du scénario préparé, sans analyse automatique des fichiers entrants.
4. Avec Chrome installé et npm ci effectué, lancer `node scripts/recette-publique.mjs`. La recette démarre son serveur local, vérifie le refus des entrées arbitraires, l’isolement, l’expiration et les quotas puis ferme le service. La recette privée reste distincte sur une base jetable.

## État, limites et retour arrière

Les questions et montants saisis dans les calculatrices restent dans le navigateur. Le chat utilise les règles locales et conserve au maximum 30 tours en mémoire, sans Ollama. Les projets sont choisis parmi trois variantes avec les mêmes emprunteurs. Un seul dossier actif par session. Le journal contient des étapes horodatées. Les vues agence et cabinet simulent des rôles, sans droits réels. Le contrôle de Thomas Martin est un exercice indépendant sans sauvegarde. Les montants des PDF sont ceux du catalogue vérifié, sans OCR libre. Les sessions contiennent des états fermés, des références de spécimens et un indicateur de message. Jetons aléatoires, expiration absolue après 30 minutes, invitation à usage unique pendant 10 minutes au maximum, transmise par fragment, jamais en paramètres serveur. Le redémarrage perd tout le suivi.

Par instance, 400 sessions actives au maximum, 80 connexions, 1 800 requêtes, 240 mutations, 30 créations ou entrées et 30 invitations par minute. 120 tentatives de dépôt par minute dont 16 par dossier. Maximum 64 Kio et un seul fichier par requête. Les quotas globaux peuvent pénaliser plusieurs visiteurs et ne remplacent pas le filtrage en frontal. Les spécimens sont librement téléchargeables.

Pour retirer la démo, fermer le routage public puis arrêter le service dédié. Les sessions et invitations disparaissent. Ne pas remplacer la cible publique par Next. La version privée continue séparément avec son environnement habituel.

[Première recette publique et privée](https://github.com/kussYT/projet-jacques/actions/runs/53011597873) sur e465d00. Le dernier run de la PR couvre en plus la clôture, les droits invités et le renouvellement.
