# Page restaurant — guide rapide

## Pour un nouveau restaurant (Prinel)

1. Copier le dossier `services/demo-resto/` vers un nouveau dossier (ex. `chez-mama/`).
2. Dans `index.html`, modifier le bloc **RÉGLAGES DU RESTAURANT** :
   - `nom`, `whatsapp` (numéro du restaurant, avec 229),
   - `ouverture` / `fermeture`,
   - `momo` (numéros MTN / Moov / Celtiis ; un numéro vide n'est pas affiché),
   - `zones` de livraison et leurs prix,
   - `menu` (ou `sheet`, voir ci-dessous), `avis`.
3. Enlever le bandeau « Démo Prinel » et le `🧪 *DÉMO*` du message.
4. Mettre le nom dans `manifest.json` et remplacer `icon-192.png` / `icon-512.png` par son logo.
5. Refaire l'affiche QR avec le lien du restaurant.

## Le restaurant change son menu lui-même (Google Sheets)

1. Créer un Google Sheets avec ces colonnes :
   `categorie, id, nom, description, prix, ancien_prix, image, etiquette, disponible`
2. Une ligne par plat. Catégorie **Plat du jour** = mis en avant en haut de la page.
   - `disponible` : **OUI** ou **NON** (NON = « Épuisé »)
   - `ancien_prix` : pour afficher une promo barrée
   - `image` : un emoji, ou le lien d'une photo
3. Fichier → Partager → **Publier sur le Web** → format **CSV** → copier le lien.
4. Coller ce lien dans `sheet:'…'`.
5. Partager le tableau avec le Gmail du restaurant (Éditeur). Il modifie depuis
   l'appli Google Sheets ; la page se met à jour en quelques minutes.

## Photos des plats

Mettre les photos dans un dossier `photos/` et écrire `photos/nom.jpg` dans la colonne
`image`. Format carré, bien éclairé, fond propre.

## Affiche QR

`affiche-qr.png` : à imprimer (A4/A5) pour les tables, le comptoir et les flyers.
