# Micro+ Impression 3D — boutique en ligne

Boutique en français (CAD) avec catalogue, filtres, panier conservé dans le navigateur, paiement Stripe Checkout et PayPal (API REST).

## Lancer le site en local
1. Installer Node.js 18 ou plus récent.
2. Décompresser le projet et ouvrir un terminal dans le dossier.
3. Exécuter `npm install`.
4. Copier `.env.example` vers `.env` et ajouter vos clés de paiement.
5. Exécuter `npm start`, puis ouvrir http://localhost:3000.

## Configurer les paiements
- **Stripe** : créer un compte Stripe, récupérer une clé secrète de test, puis la placer dans `STRIPE_SECRET_KEY`. Tester avant de passer en production.
- **PayPal** : créer une application dans le portail développeur PayPal et renseigner `PAYPAL_CLIENT_ID` et `PAYPAL_CLIENT_SECRET`. Garder `PAYPAL_MODE=sandbox` pour les tests; passer à `live` uniquement après validation.
- Définir `BASE_URL` avec l'adresse HTTPS publique du site une fois hébergé.
- Les secrets doivent rester côté serveur dans `.env`; ne jamais les publier dans le code ou dans le dépôt.

## Modifier les produits
Modifier `products.json`. Les prix sont en cents CAD : 2499 = 24,99 $. Les images/illustrations de démonstration utilisent des pictogrammes; remplacez-les par vos propres photos de produits pour la boutique finale.

## Avant la mise en ligne
- Remplacer l'adresse courriel de démonstration `ventes@microplus3d.ca` par votre adresse réelle.
- Ajouter vos coordonnées, politique de confidentialité, conditions de vente, politique de retour, délais de fabrication/livraison et frais de livraison.
- Configurer les taxes applicables selon votre situation et vos obligations d'inscription au Québec/Canada. Le total affiché actuellement est un sous-total; les taxes et la livraison ne sont pas calculées.
- Ajouter une base de données et un processus de gestion/confirmation des commandes pour un usage commercial à grande échelle. Ce modèle n'inclut pas encore un tableau de bord administrateur ni des courriels automatiques.
- Configurer HTTPS, sauvegardes, journalisation et protection anti-abus sur l'hébergement.

## Important
Le site est livré comme projet prêt à personnaliser et à déployer. Les paiements ne sont actifs qu'après configuration des comptes et des clés. Faites des commandes de test avant d'accepter de vrais paiements.
