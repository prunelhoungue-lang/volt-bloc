# Ewa : réservation en ligne pour les salons de coiffure du Bénin

Le client choisit un salon, un service, un coiffeur et un créneau, puis paie un acompte par Mobile Money.
Le site existe en français, anglais, yoruba et fon.

## Où en est le projet

| Étape | Contenu | État |
|---|---|---|
| 1 | Base de données, pages client en 4 langues, réservation, paiement **simulé** | ✅ fait |
| 2 | Espace salon (services, coiffeurs, horaires, rendez-vous) et espace administrateur | ✅ fait |
| 3 | Vrai paiement (FedaPay ou KKiaPay), WhatsApp/SMS, mise en ligne | à faire |

## Deux modes de fonctionnement

- **Mode démo** (par défaut) : aucune base de données n'est nécessaire. Le site utilise les 5 salons d'exemple
  de `src/lib/demo-data.json` et garde les réservations dans le navigateur.
- **Mode production** : dès que les deux clés Supabase sont renseignées (voir plus bas), le site lit et écrit
  dans la vraie base de données.

## Où se trouve quoi dans volt-bloc

- `ewa-app/` : le code source (ce dossier).
- `ewa/` : le site prêt à publier, servi par GitHub Pages à l'adresse
  https://prunelhoungue-lang.github.io/volt-bloc/ewa/
- Pour mettre à jour `ewa/` après une modification : `npm run site` dans `ewa-app/`, puis enregistrer et envoyer sur GitHub.

## Espace pro (étape 2)

Lien « Espace pro » en haut du site (adresse `…/ewa/#espace`).

- **Gérant** : crée son compte, inscrit son salon (statut « en attente »), ajoute ses services et prix,
  ses coiffeurs (avec les services que chacun sait faire), ses horaires et sa présentation en 4 langues.
  Il voit ses rendez-vous jour par jour et les marque « Terminé », « Absent » ou « Annulé ».
- **Administrateur** : valide ou suspend les salons, règle la commission (par défaut ou salon par salon),
  et voit chaque mois les réservations payées, les acomptes, les commissions et ce qu'il faut reverser à chaque salon.
- **En démo** : boutons « Gérant de salon (démo) » et « Administrateur (démo) » sur l'écran de connexion
  (gerant@ewa.demo / admin@ewa.demo, mot de passe `demo`). Tout est gardé dans le navigateur.
- **En production** : après avoir créé ton compte sur le site, deviens administrateur en exécutant dans
  *SQL Editor* de Supabase :
  `insert into platform_admins select id from auth.users where email = 'ton-email@exemple.com';`
  Pour donner un salon existant à un gérant :
  `update salons set owner_id = (select id from auth.users where email = 'gerant@exemple.com') where slug = 'nom-du-salon';`

## Photo de l'accueil

Dépose une photo nommée `hero.jpg` (paysage, environ 2000 px de large) dans `ewa-app/public/`, puis `npm run site`.
Sans photo, l'accueil affiche le motif adire.

## Lancer le site sur un ordinateur

Il faut installer [Node.js](https://nodejs.org) (version 20 ou plus), puis dans un terminal :

```bash
npm install     # une seule fois
npm run dev     # ouvre le site sur http://localhost:5173
npm test        # vérifie le calcul des créneaux, des acomptes et des numéros
```

## Mettre en ligne (étape 3, résumé)

1. **Supabase** (base de données, gratuit au départ) : créer un projet sur supabase.com en choisissant la région
   la plus proche (Europe). Dans *SQL Editor*, coller puis exécuter `supabase/migrations/0001_init.sql`,
   puis `supabase/migrations/0002_espaces_salon_admin.sql`, puis `supabase/seed.sql` si tu veux les salons d'exemple.
2. Dans Supabase, *Project Settings > API* : copier l'**URL** et la clé **anon public**.
3. **Vercel** (hébergement, gratuit au départ) : importer le dépôt GitHub du projet, puis ajouter les variables
   `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` avec les deux valeurs de l'étape 2.
   Commande de build : `npm run build`, dossier publié : `dist`.
   (Ou plus simple : garder GitHub Pages et mettre les deux clés dans un fichier `.env` avant `npm run site`.
   La clé « anon public » peut être publique : la sécurité est assurée par les règles de la base de données.)

## Modifier les textes et les traductions

- Textes du site : `src/i18n/fr.json`, `en.json`, `yo.json`, `fon.json`. Chaque ligne a la forme
  `"clé": "texte"` : on modifie seulement le texte, à droite.
- Une clé absente d'une langue s'affiche en français : on peut donc traduire petit à petit.
- **Yoruba** : première traduction, **à faire relire** par une personne qui parle couramment avant la mise en ligne.
- **Fon** : la traduction reste à faire par une personne qui parle couramment. En attendant, le site s'affiche
  en français et un message le signale.
- Les noms des services et les descriptions des salons sont traduits dans la base de données
  (champ `{"fr": "...", "en": "...", "yo": "...", "fon": "..."}`).

## Règles de réservation

- Créneaux toutes les 30 minutes, dans les horaires du salon, au moins 1 heure à l'avance (30 min côté serveur).
- Le service doit se terminer avant la fermeture.
- **Double réservation impossible** : la base de données refuse deux rendez-vous qui se chevauchent pour le même coiffeur.
- Pendant le paiement, le créneau est bloqué **15 minutes**. Ensuite, il est libéré.
- Acompte = pourcentage choisi par le salon (30 % par défaut), arrondi à la centaine de FCFA supérieure.
- Commission Ewa = 10 % du prix par défaut (réglage `commission_percent`), modifiable salon par salon.
- Le public ne peut jamais lire les réservations : le site passe uniquement par trois fonctions sécurisées
  (`get_busy_intervals`, `create_booking`, `simulate_payment`).
- Un gérant ne voit et ne modifie que ses propres salons ; il ne peut changer ni le statut, ni la commission.

## Réglages de la plateforme (table `platform_settings`)

| Clé | Défaut | Rôle |
|---|---|---|
| `commission_percent` | 10 | Commission Ewa en % du prix |
| `payment_hold_minutes` | 15 | Durée de blocage du créneau pendant le paiement |
| `simulated_payments` | true | **À passer à `false`** quand le vrai paiement sera branché |

## À vérifier avant d'encaisser de l'argent

Si Ewa encaisse l'acompte puis reverse leur part aux salons, la plateforme gère de l'argent pour le compte de tiers.
Il faut en parler avec FedaPay ou KKiaPay (paiements partagés entre plusieurs comptes) et vérifier les règles BCEAO
applicables avant le lancement.

## Organisation du code

```
src/
  components/       pages et écrans (accueil, salon, réservation)
  i18n/             traductions
  lib/
    api/            accès aux données : demo.ts (navigateur) ou supabase.ts (production)
    slots.ts        calcul des créneaux libres
    money.ts        acompte et format FCFA
    phone.ts        numéros béninois (10 chiffres, 01…)
    demo-data.json  salons d'exemple
supabase/
  migrations/       structure de la base de données
  seed.sql          salons d'exemple (généré par `npm run seed`)
```
