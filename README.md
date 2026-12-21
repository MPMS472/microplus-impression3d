# Micro+ Impression 3D — boutique complète v2

## Inclus
- Boutique publique responsive, catalogue et recherche
- Panier conservé dans le navigateur
- Administration privée : produits, clients, commandes et statuts
- Paiement carte via Stripe Checkout
- PayPal Checkout
- Virement Interac avec commande en attente
- Données persistées dans `data/store.json`, images dans `uploads/`

## Installation locale
1. Installer Node.js 20 ou plus.
2. Copier `.env.example` vers `.env`.
3. Remplir `ADMIN_PASSWORD` et `ADMIN_SESSION_SECRET`.
4. `npm install`
5. `npm start`
6. Ouvrir `http://localhost:3000` et `/admin.html`.

## Déploiement Render
- Build command : `npm install`
- Start command : `npm start`
- Ajouter un disque persistant Render monté sur `/opt/render/project/src/data` (1 Go). Pour conserver aussi les images, monter un disque sur `/opt/render/project/src/uploads` et adapter la configuration si nécessaire.
- Ajouter les variables d'environnement de `.env.example` dans Render.
- `BASE_URL` doit être l'URL publique HTTPS exacte.
- Ne jamais publier les clés secrètes dans le code ou dans GitHub.

## Paiements
### Stripe
Créer un compte Stripe, récupérer la clé secrète, puis configurer `STRIPE_SECRET_KEY`.
Créer un webhook Stripe vers `https://VOTRE-DOMAINE/webhooks/stripe` pour l'événement `checkout.session.completed`; copier sa clé de signature dans `STRIPE_WEBHOOK_SECRET`.
Les paiements carte restent désactivés tant que les clés ne sont pas configurées.

### PayPal
Créer une application dans le portail développeur PayPal et copier `PAYPAL_CLIENT_ID` et `PAYPAL_CLIENT_SECRET`.
Commencer avec `PAYPAL_MODE=sandbox` pour les essais. Passer à `live` seulement après les tests.

### Interac
Configurer `INTERAC_EMAIL` avec l'adresse qui reçoit les virements. Les commandes Interac restent « En attente » jusqu'à validation manuelle dans l'administration.

## Sécurité et limites à régler avant la mise en production
- Utiliser un mot de passe administrateur long et unique et un secret de session aléatoire.
- Configurer les webhooks de paiement et tester en mode sandbox.
- Les taxes, frais d'expédition, politiques de remboursement/confidentialité et courriels transactionnels ne sont pas encore automatisés.
- Le stockage JSON convient à une petite boutique initiale; pour une croissance importante, migrer vers PostgreSQL.
- Les stocks sont affichés et validés au passage en caisse, mais le décrément automatique et la réservation concurrente doivent être ajoutés avant une exploitation à volume élevé.
- Le stockage des images nécessite un disque persistant séparé ou un service de stockage d'objets sur Render.
