# Guide de l'extension AUBAINE JOB

L'extension remplit les formulaires de candidature des portails externes (LinkedIn, Indeed, sites d'entreprises…) avec les informations de votre **Profil maître**. Sur les formulaires compatibles, elle peut aussi activer le bouton d'envoi **après votre vérification et votre confirmation explicite**. Aucun envoi en masse ou sans contrôle.

## 1. Télécharger et installer

1. Connectez-vous à AUBAINE JOB, ouvrez **Paramètres**, puis cliquez sur **Télécharger l'extension**.
2. Décompressez le fichier `aubaine-job-extension.zip`. Vous obtenez un dossier `aubaine-job-extension`.
3. Ouvrez `chrome://extensions` (Chrome) ou `edge://extensions` (Edge).
4. Activez le **Mode développeur** (interrupteur en haut à droite).
5. Cliquez sur **Charger l'extension non empaquetée**, puis choisissez le dossier `aubaine-job-extension`.

L'icône AUBAINE JOB apparaît dans la barre d'outils. Épinglez-la pour la garder visible.

> Chrome peut afficher un avertissement lors d'une mise à jour de l'extension. Il suffit de recharger l'extension depuis la page des extensions.

## 2. Première utilisation

1. Ouvrez une offre d'emploi et son formulaire de candidature.
2. Cliquez sur l'icône **AUBAINE JOB**.
3. Connectez-vous avec votre adresse e-mail et votre mot de passe AUBAINE JOB.
   Le mot de passe sert uniquement à obtenir une session ; il n'est jamais enregistré par l'extension.
4. Le panneau affiche le site détecté et le nombre de champs trouvés.
5. Cliquez sur **Remplir cette page**.

L'IA prépare les réponses à partir de votre profil, de l'intitulé du poste et des champs du formulaire. Les champs remplis sont encadrés en **vert**.

## 3. Vérifier et envoyer

- Relisez chaque champ, en particulier la lettre de motivation et les listes déroulantes.
- Ajoutez votre CV si le site le demande : l'extension ne touche jamais aux fichiers.
- Cochez les consentements vous-même.
- Cliquez sur **Vérifier avant l’envoi**. Si le formulaire est complet, que le bouton final est identifié sans ambiguïté et qu’aucun CAPTCHA n’est présent, vérifiez le site et le bouton affichés.
- Cochez la confirmation de relecture, puis cliquez sur **Envoyer cette candidature**. L’extension active **une seule fois** le bouton du site.
- Si le site présente un autre écran ou refuse le dossier, terminez manuellement. **Un clic n’est pas une preuve de réception** : ne marquez « Candidature envoyée » qu’après confirmation du site employeur.

Sur les sites sans formulaire standard, avec plusieurs boutons d’envoi, un CAPTCHA ou des informations manquantes, l’extension refuse l’envoi assisté : envoyez manuellement.

Le bouton **Annuler le remplissage** restaure les valeurs précédentes.

## 4. Ce que l'extension ne fait pas

| Élément | Comportement |
|---|---|
| Mot de passe, code à usage unique | Jamais rempli |
| Case à cocher, bouton radio | Jamais modifié |
| Pièce jointe / CV | Jamais touché |
| Bouton d'envoi | Activé uniquement après contrôle, confirmation explicite et absence de blocage ; jamais en masse |
| Données absentes du profil | Non inventées : le champ reste vide |

Si une information manque (date de disponibilité, prétentions salariales…), complétez-la dans votre **Profil maître** puis relancez le remplissage.

## 5. Confidentialité

- Seuls votre profil, les libellés des champs et l'intitulé de l'offre sont envoyés au service IA.
- Le contenu des autres champs de la page et vos mots de passe ne sont pas transmis.
- La session est stockée localement dans le navigateur (`chrome.storage.local`) et peut être supprimée avec **Se déconnecter**.
- La clé `service_role` n'est jamais utilisée : l'extension s'authentifie avec votre session utilisateur.

## 6. Moteur IA

Le service utilise **Gemini** en priorité, avec **Cloudflare Workers AI** en secours automatique. Le nom du moteur utilisé est affiché sous le résultat du remplissage.

- Avec une clé Gemini gratuite, les modèles « flash-lite » sont utilisés : rapides et suffisants pour remplir un formulaire.
- Les modèles Pro exigent un projet Google Cloud avec facturation activée ; l'abonnement grand public « Gemini Pro » ne s'applique pas à l'API.
- En cas d'indisponibilité de Gemini, le remplissage continue avec Cloudflare.

## 7. Dépannage

| Problème | Solution |
|---|---|
| « Aucun champ détecté » | Ouvrez le formulaire complet de l'offre, attendez son chargement, puis rouvrez l'extension. |
| « Session expirée » | Reconnectez-vous dans l'extension. |
| « Cette page est protégée » | Les pages internes du navigateur (`chrome://`, `edge://`) ne peuvent pas être remplies. |
| Rien ne se remplit sur un site | Certains sites utilisent des champs personnalisés non standard. Remplissez ces champs à la main. |
| Le panneau se ferme pendant le remplissage | Le remplissage continue en arrière-plan ; rouvrez le panneau pour voir le résultat. |

## 8. Mettre à jour l'extension

Téléchargez à nouveau le ZIP depuis **Paramètres**, remplacez le contenu du dossier, puis cliquez sur **Actualiser** (icône circulaire) sur la carte de l'extension dans `chrome://extensions`.
