# FoodConnect

Application de commande de repas pour Cotonou (Bénin) : le client commande, le restaurant prépare, le livreur livre.

## Ce que contient la version 1 (démo)

| Espace | Écrans |
|---|---|
| Client | Accueil, inscription / connexion, restaurants à proximité (liste + carte), page restaurant (menu, avis, infos), panier, adresse de livraison (carte + GPS), paiement (MTN MoMo, Moov Money, Celtiis Cash, espèces), suivi de commande en direct, historique, profil |
| Restaurant | Tableau de bord du jour, commandes (accepter / refuser / « prête »), gestion du menu (ajouter, modifier, marquer épuisé), ouvert / fermé |
| Livreur | En ligne / hors ligne, commandes disponibles, course en cours avec carte, bouton « Naviguer » (Google Maps), récupérée / livrée, gains |
| Administration | Clients, restaurants, livreurs, commandes, chiffre d'affaires sur 7 jours, commissions (7 %), suspendre un restaurant |

**Données en ligne (Firebase, projet `foodconnect-a269d`) :** comptes, restaurants, menus et commandes sont partagés en temps réel entre tous les téléphones. Le téléphone garde seulement le panier et l'adresse.

**Rôles :** tout le monde s'inscrit comme client. Le compte du numéro 01 62 24 99 23 est administrateur. Dans Administration → Utilisateurs, l'admin fait d'un compte un livreur ou le gérant d'un restaurant.

**Mise en route Firebase (une seule fois) :**
1. Authentication → Sign-in method → activer « Adresse e-mail/Mot de passe ».
2. Firestore Database → créer la base (europe-west1, mode production).
3. Firestore Database → Règles : coller le contenu de `firestore.rules`, puis « Publier ».

## Obtenir l'APK

1. Sur GitHub, ouvre l'onglet **Actions**.
2. Choisis **Construire FoodConnect (APK)**. La compilation se lance toute seule à chaque modification du dossier `foodconnect/` (ou bouton **Run workflow**).
3. Quand c'est vert (environ 5 minutes), ouvre l'exécution et télécharge **foodconnect-apk** en bas de la page.
4. Décompresse le zip sur ton téléphone et installe `app-debug.apk` (autorise « sources inconnues » si Android le demande).

## Prochaines étapes

1. **Paiement réel** : brancher un agrégateur Mobile Money du Bénin (par exemple FedaPay ou KKiaPay) pour MTN, Moov et Celtiis.
2. **Notifications** : prévenir le restaurant et le livreur à chaque nouvelle commande.
3. Vraies photos des plats, et restaurants partenaires réels.

## Fichiers

- `index.html` : styles et structure de la page
- `app.js` : toute l'application (écrans, données de démo, logique des commandes)
- `firebase.js` : SDK Firebase 11.10.0 (app, auth, firestore), licence Apache 2.0
- `firestore.rules` : règles de sécurité de la base, à publier dans la console Firebase
- `leaflet.js`, `leaflet.css` : bibliothèque de cartes (Leaflet 1.9.4, licence BSD-2), fonds de carte © OpenStreetMap © CARTO
- `.github/workflows/build-foodconnect.yml` : recette de compilation de l'APK
