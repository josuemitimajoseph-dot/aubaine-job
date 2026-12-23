# État des projets AUBAINE

Fiche de mémoire (aucun secret ici). Mise à jour : 23 décembre 2026.

## Nouveautés AUBAINE JOB (décembre 2026)

- **Aubaine Talent** (ex-Palm Access, renommé) : SIRH, présences, paie, marketplace de talents vérifiés, tarifs, FAQ et contacts officiels. Siège affiché : **Kivu, RDC**. Déploiements RDC et Afrique.
- **Boussole de carrière** : score de préparation, compétences à renforcer, fourchettes salariales par marché (RDC, Afrique, monde, télétravail), plan 90 jours et export texte.
- **Nettoyage des offres expirées** : date limite dans le dossier, détection automatique, filtre « Offres expirées », badge et bouton de suppression groupée avec confirmation. Aucune suppression automatique.
- **Tarifs adaptés à la RDC** : JOB reste gratuit pour les talents. Côté recruteurs, offre **Communauté gratuite** (associations, coopératives, écoles), **À l’usage 4,90 $**, **Essentiel 14,90 $/mois**, **Pro 34,90 $/mois**. SIRH dès **9 $/mois**. Affichage commutable **CDF / USD** (1 $ ≈ 2 850 CDF, taux indicatif), paiement **M-Pesa, Orange Money, Airtel Money, virement ou carte**. Placements à 3 % (Afrique) / 6 % (international). FAQ dédiée aux tarifs et au paiement local.
- Manifeste PWA, métadonnées Open Graph, écran de connexion enrichi.
- Vérifications du 7 décembre : `tsc -b` OK, **132/132 tests**, build OK, navigation des 10 sections sans erreur console, Lighthouse accessibilité 0,96 / bonnes pratiques 1 / SEO 1. Worker déployé (version `8364c0b6`).
- **13 décembre 2026** : import de l’export JSON d’AUBAINE VEILLE EMPLOI dans **Recherche → Veille locale AUBAINE**. Les offres sont créées en statut `discovered` (à vérifier), sans envoi et sans coordonnées transmises. `tsc -b` OK, **144 tests** verts, build OK. Déploiement vérifié le 13 décembre : l’asset de production `assets/index-3c0Yu17k.js` correspond exactement au build local, et les chaînes de l’import de veille sont présentes en ligne.
- **13 décembre 2026 (ajout)** : l’import de veille accepte aussi les offres d’Africarrieres, UN Jobs App et JobRapide. `tsc -b` OK, **147 tests** verts, build OK, Worker redéployé et asset de production aligné (`assets/index-Be4zBPAH.js`).
- **19 décembre 2026** : import réel effectué dans l’espace connecté via **Recherche → Veille locale AUBAINE** : **20 nouvelles fiches** créées, compteur de candidatures passé de **70 à 90**. Deux offres du fichier étaient déjà présentes (réponse 409 attendue lors du second passage). Aucune candidature envoyée.
- **19 décembre 2026 (correctif IA)** : l’erreur « L’IA n’a pas pu adapter le CV » (502) venait du secret Cloudflare `GEMINI_API_KEY` obsolète. Secret remplacé sur le Worker `aubaine-job` sans affichage ni stockage de sa valeur. Test réel avec la session connectée : `/api/ai/cv` répond **200**, provider `gemini`, modèle `gemini-3.5-flash-lite`.
- **20 décembre 2026** : remplissage automatique des champs d’une offre collée en texte, avec le même moteur IA (endpoint `/api/offers/parse-text`, secours Cloudflare). Boutons ajoutés dans **Ajouter une offre** (formulaire complet) et **Préparation → Ajouter une offre** (formulaire rapide). Aucune information n’est inventée : les champs absents restent vides. Test réel dans les deux formulaires : titre, entreprise, lieu, type de contrat et modalité remplis correctement ; formulaires fermés sans enregistrement, aucun envoi. `tsc -b` OK, **152 tests** verts, build OK, Worker déployé et asset aligné (`assets/index-BxXufny6.js`).

## Corrections AUBAINE JOB (13 décembre 2026)

- **Recherche multi-sources** : ReliefWeb + page pays Humanitaires Jobs (RD Congo) + Emploi.cd lorsque le site accepte la lecture (Emploi.cd bloque souvent les adresses Cloudflare : les liens directs et l’import de la veille locale prennent le relais). Déduplication par URL, classement par pertinence du profil, synonymes français/anglais (informatique ↔ IT/data, santé ↔ health…) et priorité au pays demandé (une ville congolaise dans les préférences couvre aussi les annonces « RD Congo »). Les annonces actives d’un site d’agrégation ne sont pas écartées par le délai de fraîcheur.
- **Import d’une annonce par lien** : lecture JSON-LD `JobPosting`, secours via miroir de traduction puis service de lecture Markdown ; navigation Markdown supprimée, entreprise et lieu déduits quand c’est possible (employeur réel d’une annonce Humanitaires Jobs plutôt que les offres liées affichées en bas de page). Message explicite si Emploi.cd refuse la lecture automatique.
- **Brouillons d’e-mails** : un destinataire inconnu ne bloque plus la génération (le brouillon s’ouvre avec le champ To vide) ; dossiers « préparés/analysés » traités en priorité, noms de fichiers rendus uniques. Aucun envoi automatique.
- **Veille locale AUBAINE** : import dans la page Recherche d’un export JSON produit par `veille-emploi`, enregistré comme dossier « à vérifier ».
- **Extension** : `background.test.ts` retiré du zip distribué.
- Vérifications : `tsc -b` OK, **149/149 tests**, build OK, `/api/health` OK. Worker déployé (version `7bc98042`).
- À ajuster côté compte : le seuil de recommandation enregistré est à **100/100** ; placez-le entre 70 et 85 dans Recherche → Conditions pour que le filtre « Recommandées » affiche des offres.

## AUBAINE SCHOOL 3.4.0

- Impression des reçus : **feuille A4 centrée** (170 mm) et rouleaux thermiques **85 × 70 mm**, **80 × 80 mm**, **58 × 80 mm**.
- Tests de fumée ajoutés (`tests/smoke.test.cjs`) : syntaxe des 42 scripts, cache du service worker, scripts critiques, manifeste PWA, règles d’impression. `npm test` : **5/5 OK**.
- **Correction du 7 décembre** : `aubaine-school.pages.dev` servait encore l’ancienne version sans l’impression A4/thermique. Le site à jour a été redéployé sur Pages ; les deux URL servent désormais la même version.
- Parcours vérifié dans le navigateur : connexion `admin/admin123`, tableau de bord et pages principales, sans erreur console.

## AUBAINE ONE (Platform)

- Impression des ventes : facture **A4** ou ticket thermique **58 / 80 / 85 mm** depuis la liste et la fiche détail.
- Vérifications du 6 décembre : `npm run typecheck`, **23 tests** et `npm run build` verts.
- Le dossier source `aubaine-platform` n’est plus présent dans l’espace de travail actuel.

## Production

| Projet | Site | Statut |
| --- | --- | --- |
| AUBAINE SCHOOL v3.4.0 | https://aubaine-school.pages.dev · https://aubaine-school.josuemitimajoseph.workers.dev | en ligne (200), versions alignées |
| Aubaine du Kivu | https://aubaine-medicament.pages.dev | en ligne (200) |
| Aubaine Service Pro | https://aubaine-service-pro.pages.dev | en ligne (200) |
| Aubaine Ciné+ | https://aubaine-cine-plus.pages.dev · API https://aubaine-cine-plus-api.josuemitimajoseph.workers.dev | en ligne (200), `/api/health` OK |
| AUBAINE JOB | https://aubaine-job.josuemitimajoseph.workers.dev | en ligne (200), version `7bc98042` |

## Dépôts GitHub (compte josuemitimajoseph-dot)

- **23 décembre 2026 — préparation de la synchronisation AUBAINE JOB** : dépôt Git local initialisé dans `aubaine-job` sur `origin/main` (https://github.com/josuemitimajoseph-dot/aubaine-job, dernier commit distant `e678ebd` du 2 décembre). Commit local créé avec la version déployée (29 fichiers modifiés/ajoutés, `.gitignore` complété : `.wrangler/`, `supabase/.temp/`, `.dev.vars*`, ancien zip de déploiement). **Push restant à faire** : aucun identifiant Git n’est disponible en ligne de commande ; ouvrir GitHub Desktop → *Add existing repository* → dossier `aubaine-job` → *Push origin*, ou lancer `git push` depuis un terminal authentifié. Git portable utilisé : `C:\Users\Ir Jomjobin\AppData\Local\GitHubDesktop\app-4.0.1\resources\app\git\cmd\git.exe`.

| Projet | Dépôt |
| --- | --- |
| AUBAINE JOB | https://github.com/josuemitimajoseph-dot/aubaine-job |
| AUBAINE SCHOOL | https://github.com/josuemitimajoseph-dot/aubaine-school |
| Aubaine du Kivu | https://github.com/josuemitimajoseph-dot/aubaine-medicament |
| Aubaine Ciné+ | https://github.com/josuemitimajoseph-dot/aubaine-cine-plus |
| Aubaine Service Pro | https://github.com/josuemitimajoseph-dot/aubaine-service-pro |

## Contacts officiels

- WhatsApp : +243 851 306 600 · +243 899 858 093
- E-mail : josuemitimajoseph@gmail.com

## Services

- Supabase JOB : `rqfmlnxkrnbldcktoeph` (clé publishable uniquement ; jamais de service_role)
- Cloudflare : Worker `aubaine-job`, Worker `aubaine-school`, API Ciné+ `aubaine-cine-plus-api` (D1 `aubaine-cine`), Pages `aubaine-school` / `aubaine-service-pro` / `aubaine-medicament` / `aubaine-cine-plus`
- Compte Cloudflare : josuemitimajoseph@gmail.com

## Commandes AUBAINE JOB

```powershell
npx.cmd tsc -b
npx.cmd vitest run
npm.cmd run build
npx.cmd wrangler deploy
```

## Commandes AUBAINE SCHOOL

```powershell
npm.cmd test
npx.cmd wrangler deploy                      # Worker
npx.cmd wrangler pages deploy site --project-name aubaine-school --branch main
```

## Règles à conserver

- Aucune candidature envoyée sans accord explicite.
- Jamais de secret (service_role, PAT, clé Gemini) dans un dépôt ou un fichier.
- Révoquer les jetons après usage.
