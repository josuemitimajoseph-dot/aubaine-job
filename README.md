# AUBAINE JOB

AUBAINE JOB est un espace personnel pour organiser les offres, maintenir un profil professionnel vérifié, préparer des brouillons modifiables et suivre chaque étape de la recherche d’emploi. Le service est édité par Aubaine Service.

[Consulter le guide d’utilisation](GUIDE_UTILISATION.md).

**Dépôt GitHub :** [github.com/josuemitimajoseph-dot/aubaine-job](https://github.com/josuemitimajoseph-dot/aubaine-job) — compte [josuemitimajoseph-dot](https://github.com/josuemitimajoseph-dot).

## Fonctionnalités actives

- Création, consultation, modification, suppression, recherche et filtrage des candidatures.
- Profil Maître avec coordonnées, expériences, formations, compétences, langues et réalisations.
- Import de CV en PDF, DOCX ou texte : l’IA extrait le parcours et complète le profil sans inventer de faits.
- Adaptation du CV et de la lettre à chaque offre, avec questions d’entretien et export Word.
- Dossier complet par offre avec profil, CV, lettre, diplômes, certifications et autres qualifications ; export Word ou ZIP local avec scans justificatifs choisis par l’utilisateur.
- Critères de recherche modifiables et raccourcis publics vers LinkedIn Jobs, Indeed RDC, Google Jobs, [Emploi.cd](https://www.emploi.cd/), [Optioncarriere RDC](https://www.optioncarriere.cd/), [MediaCongo](https://www.mediacongo.net/emplois.html), [Tala-Com](https://www.tala-com.com/offres-demploi) et 15 portails des Nations Unies (PAM, OMS, UNICEF, PNUD, [UNV](https://app.unv.org/), etc.), avec recherches de candidatures spontanées et de contacts RH.
- Groupe de dix sites pour l’emploi humanitaire et le développement : ReliefWeb, Humanitaire Jobs, NGO Jobs Africa, Impactpool, UNjobs (indépendant de l’ONU), Devex, PollsAfrica, Coordination SUD, JobnetAfrica et AfriCareers.
- Recherche automatique d’offres à la demande depuis le flux public ReliefWeb, classement selon le profil maître et enregistrement d’une offre en une fiche de candidature.
- **Veille locale AUBAINE** : import d’un export JSON produit par AUBAINE VEILLE EMPLOI (`Recherche → Veille locale AUBAINE`). Les offres sont enregistrées comme « à vérifier », sans coordonnées transmises et sans envoi automatique.
- Pilotage automatique quotidien (réglage local au navigateur) qui ajoute jusqu’à 3 offres pertinentes au suivi, sans jamais envoyer de candidature.
- Grille transparente de compatibilité sur 100 points, avec critères éliminatoires non compensables et badge « Recommandée » selon le seuil défini dans les critères de recherche.
- Brouillons modifiables de lettres de motivation et de messages recruteur.
- Rapports HTML et Word (`.docx`), avec filtre par date exacte de candidature.
- Mode de démonstration local et persistance facultative via Supabase Auth/Postgres avec Row Level Security.
- Extension Chrome/Edge qui prépare et remplit les formulaires de candidature et peut activer l'envoi après contrôle et confirmation explicite, sur les sites compatibles ([guide](GUIDE_EXTENSION.md)).

Les raccourcis ouvrent les sites externes ; ils ne récupèrent ni ne vérifient les résultats. Vérifiez l'annonce, sa date et son statut sur le site source avant de l'ajouter. La recherche automatique est limitée au flux RSS public de ReliefWeb : aucun site protégé n'est contourné, aucune tâche planifiée n'envoie de candidature et LinkedIn n'est pas modifié. L'extension exige votre accord avant d'activer un bouton d'envoi ; seul le site employeur peut confirmer la réception.

## Lancer en local

Prérequis : Node.js 20 ou plus récent.

```sh
npm install
npm run dev
```

Sans variables Supabase, l’application utilise le `localStorage` du navigateur et affiche des exemples fictifs clairement signalés. Supprimez-les avec **Retirer les exemples**. Les données locales restent dans ce navigateur et ne constituent pas une sauvegarde.

Vérifications :

```sh
npm test
npm run build
```

## Configurer Supabase

Pour un tutoriel détaillé (création du projet, migration SQL, Auth, redirections et dépannage), consultez le [guide Supabase pas à pas](GUIDE_SUPABASE.md).

1. Créez un projet Supabase.
2. Dans le SQL Editor, exécutez les migrations dans l’ordre : `supabase/migrations/20261115000000_initial_schema.sql`, puis `supabase/migrations/20261117000000_auth_signup.sql` (création automatique du profil à l’inscription).
3. Copiez `.env.example` vers `.env.local` et renseignez `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` depuis les paramètres API du projet.
4. Redémarrez Vite, puis créez un compte et connectez-vous. La confirmation d’adresse e-mail suit les réglages Auth du projet.
5. Ajoutez les URL locales et de production à la liste des redirections autorisées dans Supabase Auth.

Seule la clé **publishable** peut être exposée dans l’application web. N’ajoutez jamais de clé `service_role` ou secrète à `.env`, au dépôt ou au code frontend. La migration active Row Level Security et limite chaque personne authentifiée à ses propres données.

Supabase fournit ici la base de données et l’authentification; il n’héberge pas directement l’interface Vite. L’application est déployée sur Cloudflare Workers à l’adresse `https://aubaine-job.josuemitimajoseph.workers.dev` et le projet Supabase est configuré. Un compte est nécessaire pour accéder à votre espace personnel.

### Déployer sur Cloudflare Workers

**N’utilisez pas le chargeur manuel du tableau de bord Cloudflare pour envoyer les fichiers source ou le ZIP.** Ce projet contient du TypeScript et doit être compilé; cet outil ne lance pas le build. Le message qui conseille `wrangler deploy` est donc attendu.

Sur Windows, extrayez tous les fichiers de l’archive dans un dossier, puis double-cliquez sur `DEPLOY-CLOUDFLARE.bat`. Le script vérifie Node.js 20+ et npm, installe les dépendances si nécessaire, lance la connexion Cloudflare officielle dans le navigateur, puis construit et déploie l’application. Suivez la demande d’autorisation Cloudflare et relevez l’URL Worker affichée à la fin.

Vous pouvez aussi lancer ces commandes depuis PowerShell, dans le dossier contenant `package.json` :

```sh
npm install
npx wrangler login
npm run deploy
```

`npm run deploy` construit les fichiers TypeScript puis exécute `wrangler deploy`. Le fichier `wrangler.jsonc` sert les routes client React avec `index.html`. La connexion utilise le flux de connexion Wrangler; ne créez pas de jeton dans le dépôt et ne partagez pas de secret dans le chat.

Cloudflare héberge l’interface web; Supabase est un service séparé pour la base de données et l’authentification. Pour activer la persistance Supabase, créez un projet, exécutez la migration SQL ci-dessus, configurez `VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` dans `.env.local` avant le build, puis ajoutez l’URL Worker publiée aux redirections autorisées de Supabase Auth. Sans ces paramètres, l’application reste en mode local sur l’appareil.

### Déployer l’application avec Docker

Le fichier `Dockerfile` construit l’interface puis la sert avec Nginx, avec repli SPA et vérification de santé. Déployez l’image sur un hébergeur de conteneurs. Les deux valeurs transmises au build sont publiques et deviennent intégrées au JavaScript livré au navigateur :

```sh
docker build \
  --build-arg VITE_SUPABASE_URL=https://VOTRE-PROJET.supabase.co \
  --build-arg VITE_SUPABASE_PUBLISHABLE_KEY=VOTRE-CLE-PUBLISHABLE \
  -t aubaine-job .
docker run --rm -p 8080:80 aubaine-job
```

Ouvrez `http://localhost:8080` pour vérifier l’image. Configurez les mêmes variables de build dans l’hébergeur et ajoutez l’URL publique de l’application aux redirections autorisées de Supabase Auth. N’utilisez jamais de clé `service_role` ou autre secret dans les arguments, dans l’image ou dans le frontend.

Le conteneur, la migration SQL et le code d’authentification sont prêts. Le déploiement actif est celui de Cloudflare Workers décrit ci-dessus ; Docker reste une option pour un hébergement autonome.

## Données et confidentialité

Aucune API de plateforme d’emploi payante ni aucun processus de candidature externe automatisé n’est configuré. La recherche automatique lit uniquement le flux RSS public de ReliefWeb côté serveur ; seuls les critères de recherche sont envoyés, jamais vos coordonnées. Les autres raccourcis transmettent uniquement les mots-clés et la localisation saisis au site externe choisi. Avec Supabase, les données du profil et des candidatures sont envoyées au projet configuré via la session authentifiée et protégées par les règles RLS. L’attribution à Aubaine Service est affichée dans les paramètres de l’application.
