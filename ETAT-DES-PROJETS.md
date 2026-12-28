# État des projets AUBAINE

Fiche de mémoire (aucun secret ici). Mise à jour : 28 décembre 2026.

**État consolidé au 28/12/2026 :** AUBAINE JOB **v1.5.0** (`tsc -b`, `eslint`, **322 tests**, couverture 91,07/83,08/93/93,87, E2E 9/9, axe 0 violation sur 12 sections, build, `check:chunks`, `smoke:live` 16/16, asset `assets/index-CuqdlMH8.js`, Worker `f27bab37-ed49-47d8-87ad-95f67d53b2fe`, **contrôle anti-tics d’écriture IA** sur CV, lettres, dossiers Word/ZIP/ATS et réponses IA, **génération IA illimitée**, espace **AUBAINE FORMATION GRATUIT** dans la navigation et tuile sur la Vue d’ensemble, recherche approfondie strictement liée au profil, section Organisations & communautés, accès invité) · AUBAINE SCHOOL **3.6.2** (13/13 suites, Pages + Worker alignés) · Site vitrine Aubaine Service Pro (5 pages, 2 balises GSC, canonical, JSON-LD, sitemap) · Veille emploi alignée sur le CV Data Manager/HIS, démarrage Windows actif · 135 dossiers dans AUBAINE JOB, 5 déclarés envoyés (« Confirmation à vérifier »), aucun envoi automatique.

## Nouveautés AUBAINE JOB (décembre 2026)

- **28 décembre 2026 (contrôle anti-tics d’écriture IA — version 1.5.0)** : module partagé `src/lib/ai-writing.ts` fondé sur Wikipédia:Signs of AI writing (détection FR/EN, score 0–100, détail des occurrences, nettoyage sûr sans altérer les faits), consignes `HUMAN_WRITING_RULES` injectées dans tous les prompts du Worker et nettoyage des réponses IA (`worker/cv.ts`, `worker/preparation.ts`, `worker/ai.ts`, `worker/index.ts`). Nettoyage appliqué avant tout export (CV Word, dossier complet Word/ZIP, e-mail, ATS Texte/Word/ZIP) et dans le générateur local `veille-emploi/cv-professionnels/generer-cv.mjs` (3 CV contrôlés à 0/4/0 sur 100). Indicateur visible FR/EN dans « Mes CVs » et « Préparation », script `scripts/check-ai-writing.mjs` (`--fix`, `--strict`, `--json`). `tsc -b`, `eslint`, **322 tests**, couverture **91,07/83,08/93/93,87**, build, `check:chunks`, E2E 9/9, axe 0 violation, `smoke:live` 16/16 ; asset `assets/index-CuqdlMH8.js`, Worker `f27bab37-ed49-47d8-87ad-95f67d53b2fe`.
- **27 décembre 2026 (génération IA illimitée — version 1.4.2)** : suppression du plafond horaire de 30 requêtes sur `POST /api/ai/cv` (import, adaptation de CV, préparation lettre/entretien/test), `POST /api/ai/fill`, `POST /api/ai/evaluate`, `POST /api/cv/extract-pdf`, `POST /api/offers/parse-text` et `POST /api/jobs/discover`. L’erreur « Limite atteinte : patientez avant de relancer l’analyse » ne bloque plus l’adaptation de CV. Les plafonds anti-abus restent actifs uniquement pour l’import d’un lien externe et la publication/suppression d’offres d’organisation (30 actions par heure et par compte). Test de non-régression ajouté (35 appels consécutifs sans 429), guides et FAQ mis à jour.
- **27 décembre 2026 (espace AUBAINE Formation gratuit — version 1.4.1)** : la page **Formation gratuite** (21 plateformes officielles gratuites ONU, humanitaire et développement, dont **UNICEF Agora – Global Nutrition Cluster (GNC Learn)**) devient un espace dédié : groupe **AUBAINE FORMATION GRATUIT** dans la navigation avec entrée **Formation gratuite** et badge **GRATUIT** (FR/EN), tuile **AUBAINE FORMATION GRATUIT** sur la Vue d’ensemble à côté de Boussole de carrière et Aubaine Talent, titre **Espace AUBAINE Formation gratuit**. Toujours accessible sans compte via l’accès invité. Les 12 liens raccourcis `lnkd.in` sont remplacés par les liens officiels directs des plateformes (UNITAR, UNESCO, ONU Femmes, OIT, HCR, UNODC, PNUD, PNUE, IFRC, MSF, Amnesty International, Oxfam). Aucun cours n’est dispensé par AUBAINE JOB et aucun compte n’est collecté sur les plateformes.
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
- **25 décembre 2026** : classement et catégorisation des offres dans **Mes candidatures** : catégories **Toutes / Déjà postulées / Brouillons gardés / À postuler**, tri par date récente, score, date d’envoi, entreprise ou statut, panneau de classement des offres déjà postulées (groupes par statut + top 5), et action **Garder en brouillon** sans envoi. `tsc -b` OK, **152 tests** verts, build OK, Worker déployé et asset aligné (`assets/index-CAQBzE8R.js`).
- **25 décembre 2026** : les 5 offres déclarées envoyées par le candidat (n° 5–9) sont passées en **Confirmation à vérifier** avec date d’envoi déclarée ; le classement « Déjà postulées » affiche 5 dossiers. Ajout d’un contrôle anti-doublon partagé (`src/lib/offer-duplicate.ts`) sur lien canonique et couple poste/entreprise pour tous les ajouts et imports. Ajout de **Formation** (20 plateformes gratuites officielles) et des portails **Julisha, TonJob, MonCongo Jobs, Carrières RDC** dans les raccourcis de recherche. Recherche approfondie selon le CV réel (Data Manager / DHIS2 / KoboToolbox / Power BI / QGIS / Bukavu) : **23 nouvelles offres** enregistrées, 1 doublon ignoré, 117 dossiers au total. Rapport : `veille-emploi/candidatures/rapport-cv-bukavu-2026-12-25.md`. `tsc -b` OK, **155 tests** verts, build OK, Worker déployé et asset aligné (`assets/index-VieuP7Zt.js`). Aucun envoi automatique.
- **25 décembre 2026 (alignement veille)** : `veille-emploi/profil.json` aligné sur le CV réel (Data Manager / HIS, DHIS2, KoboToolbox, ODK, Power BI, SQL, QGIS, Bukavu) ; exclusions senior affinées pour ne pas écarter « Data Manager ». `--rescore` recalcule les scores sans rescanner ; export mis à jour (18 offres retenues sur l’historique).
- **26 décembre 2026 (correctif design)** : `src/main.tsx` importe désormais `pages/aubaine-talent.css` globalement. Avant ce correctif, la feuille n’était chargée qu’en ouvrant Boussole/Aubaine Talent, ce qui affichait les cartes de « Vue d’ensemble » en boutons bruts centrés et collait le titre des tarifs au kicker. Vérifié dans le navigateur : deux cartes égales alignées, kicker/titre séparés, aucune erreur console, asset `assets/index-ZoEdyuV5.css`.
- **26 décembre 2026 (CV ATS & ARPS)** : trois CV professionnels ATS générés dans `veille-emploi/cv-professionnels/` (DOCX + Markdown : Data Manager/HIS, MEAL, SIG/QGIS), 1 colonne, 0 image, 0 tableau, mots-clés FR/EN, faits vérifiés uniquement ; diagnostic `ATS-DIAGNOSTIC.md`. Anti-doublon affiné pour distinguer plusieurs postes sur une même page multi-offres (normalisation `RDC`/« République démocratique du Congo »), **227 tests** verts. Ajout des **6 postes ARPS-RDC / PAM (Nord-Kivu)** avec les 4 liens officiels et mention « recrutement gratuit » ; total **135 dossiers**. Aucune candidature envoyée automatiquement. Scan complet du 25 décembre : 83 offres analysées, 5 retenues selon le CV (Expert en suivi-évaluation ×2, Strategic Information and Evaluation Specialist, Expert SIG / Cartographie, Programme Support Assistant). Import dans AUBAINE JOB : **11 nouvelles fiches**, compteur passé de **117 à 128**, doublons bloqués (409 attendu).
- **25 décembre 2026 (sécurité, quota durable, performance, CI)** : en-têtes de sécurité ajoutés sur tout le site et l’API (`worker/security.ts` + `public/_headers` : CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS) ; quota d’utilisation IA rendu durable via un namespace KV Cloudflare (`RATE_LIMIT_KV`, binding `6d3089f3…`), avec repli en mémoire si KV indisponible ; découpage du bundle en chunks `vendor-react`, `vendor-supabase`, `vendor-docx`, `vendor-jszip`, `vendor-icons` (chunk applicatif ramené de ~1 003 Ko à ~252 Ko) ; workflow CI GitHub Actions (`.github/workflows/ci.yml` : `tsc -b`, `vitest`, `build`, déploiement Cloudflare optionnel si les secrets `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` sont configurés). `tsc -b` OK, **159 tests** verts, build OK, Worker déployé (version `7fe9a83d`). Contrôle navigateur : 11 sections chargées sans erreur console sous CSP.
- **25 décembre 2026 (e-mails de contact, chargement différé, version 1.2.0, veille automatique)** : extraction automatique de l’adresse e-mail de candidature à l’import d’une offre (lien, PDF, texte collé) via `extractContactEmail` (filtre des adresses techniques, des exemples et des fichiers d’images, liens `mailto:` inclus), avec préremplissage et champ **Contact recruteur** dans « Ajouter une offre » et le formulaire complet. Chargement différé de **Boussole carrière** et **Aubaine Talent** (`React.lazy` + `Suspense`, CSS associée) : chunk applicatif ramené à ~197 Ko et CSS principal à ~56 Ko. Accessibilité : libellé de la zone de collage du CV, cibles tactiles d’au moins 34–36 px dans Aubaine Talent. Version applicative centralisée (`src/lib/app-version.ts`, `1.2.0`) affichée dans Paramètres, `CHANGELOG.md` créé. Veille automatique : workflow `.github/workflows/veille.yml` (2 passages/jour + lancement manuel) et `scripts/veille-collect.mjs` qui lit Humanitaires Jobs, ReliefWeb et Emploi.cd, note les offres selon le profil Data/DHIS2/MEAL et publie un export `aubaine-veille-emploi/v1` en artifact importable dans AUBAINE JOB ; hôte `humanitairejobs.org` ajouté aux sources autorisées de l’import de veille. `tsc -b` OK, **165 tests** verts, build OK, `check:chunks` OK, Worker déployé (version `edabe651`, asset `assets/index-CvsYG53l.js`). Contrôle navigateur : 11 sections sans erreur console, chunks Boussole/Talent chargés à la demande, `aria-label` CV et cibles tactiles conformes, mention `AUBAINE JOB v1.2.0` visible.
- **25 décembre 2026 (qualité et supervision)** : ESLint 10 + typescript-eslint configurés (`eslint.config.js`, `npm run lint` : 0 erreur ; corrections mineures dans `worker/ai.ts` et `worker/index.ts`), étape `eslint` ajoutée à la CI GitHub Actions. Script `npm run smoke:live` (`scripts/smoke-live.mjs`) : 14 contrôles de production (santé, page d’accueil, asset JS, CSP et en-têtes de sécurité, guide, manifeste PWA, refus 401 des endpoints protégés) intégré à la CI après déploiement. `eslint` OK, `tsc -b` OK, **165 tests** verts, build OK, `check:chunks` OK, `smoke:live` 14/14 OK, Worker redéployé (version `063c3280`).
- **26 décembre 2026 (accessibilité, E2E, couverture, i18n, découpage — version 1.3.0)** : contrastes portés au niveau WCAG AA (4,5:1) dans l’application et **Aubaine Talent**, étoiles de notation avec `role="img"`, lien d’évitement, navigation clavier, menu mobile sans débordement horizontal et audit axe-core à **0 violation** sur les onze sections. Suite **Playwright** de 8 tests (parcours et pages différées, ajout d’offre et anti-doublon, import de veille sans envoi, lien d’évitement et clavier, export HTML, mobile, langue persistante, axe) intégrée à la CI avec `eslint`, `tsc -b`, `test:coverage`, `build` et `check:chunks`. Couverture V8 : **89,08 % statements / 81,67 % branches / 90,32 % functions / 91,95 % lines** (seuils 85/75/85/88), **227 tests** unitaires (30 fichiers) dont les modules `repository`, `report`, `ats-export`, `job-discovery`, `auto-pilot`, `i18n` et `cv-import`. Inclut aussi le correctif CSS global (`aubaine-talent.css` importé dans `src/main.tsx`), l’anti-doublon multi-offres et les métadonnées SEO (sitemap, robots, canonical, JSON-LD, vérification Google). Socle i18n français/anglais (`src/lib/i18n.ts`) avec sélecteur dans **Paramètres**, persistance locale, `<html lang>` et dates localisées ; contenu détaillé des autres pages à traduire progressivement. `src/App.tsx` ramené d’environ 3 944 à environ 640 lignes (pages et composants extraits dans `src/pages/` et `src/components/ui.tsx`, logique de dossier dans `src/lib/application-record.ts`) ; correction du titre de l’éditeur de dossier via un horodatage unique dans `blankApplication()`. `eslint` OK, `tsc -b` OK, `test:coverage` OK, build OK, `check:chunks` OK, E2E 8/8 OK, `smoke:live` 14/14 OK, Worker redéployé (version `9aaaf703`, asset `assets/index-CvWKyUz4.js`).
- **26 décembre 2026 (recherche par profil, organisations, accès à tous — version 1.4.0)** : la recherche approfondie ne retient désormais que les offres réellement en rapport avec le profil du candidat (moteur partagé `src/lib/job-match.ts` : poste ciblé distinctif, compétence explicite ou plusieurs éléments d’expérience ; la ville seule et les mots de rôle génériques ne suffisent jamais, comparaison par mots entiers pour les synonymes FR/EN). Plan de recherche propre à chaque candidat (`src/lib/search-plan.ts`) : requêtes ReliefWeb, page pays et domaines Humanitaires Jobs, recherches Emploi.cd, puis offres des organisations AUBAINE ; `/api/jobs/discover` transmet un profil structuré sans coordonnées, renvoie les requêtes effectuées et les compteurs analysées/écartées, et répond 422 sans profil exploitable. L’import de région, la veille locale, les offres des organisations et la veille automatique (seuil minimal 45/100) filtrent aussi par profil. Nouvelle section **Organisations & communautés** ouverte gratuitement aux entreprises, ONG, associations, écoles, coopératives et communautés : publication validée, lecture publique, ajout au suivi uniquement si le profil correspond, suppression par l’auteur ; API `/api/org/offers` (GET public, POST authentifié, DELETE propriétaire, plafond 20 offres par compte) stockée dans le KV Cloudflare existant, sans migration Supabase et sans jamais exposer le propriétaire. Inscription avec rôle (candidat, entreprise, communauté) et mode **Découvrir sans compte** (espace en mémoire, sans écriture locale). `eslint` OK, `tsc -b` OK, **293 tests** (37 fichiers), couverture **90,52 % statements / 83,21 % branches / 92,28 % functions / 93,33 % lines**, E2E **9/9**, axe **0 violation sur 12 sections**, build OK (`assets/index-BfHcwU69.js`, CSS `assets/index-DI-wvIap.css`), `check:chunks` OK, `smoke:live` **16/16**, Worker déployé (version `de580924`). Aucune candidature envoyée automatiquement.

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
| AUBAINE JOB | https://aubaine-job.josuemitimajoseph.workers.dev | en ligne (200), version `cf9e3d4b` |

## Dépôts GitHub (compte josuemitimajoseph-dot)

- **25 décembre 2026 — synchronisation GitHub AUBAINE JOB terminée** : dépôt local `aubaine-job` initialisé sur `origin/main` (https://github.com/josuemitimajoseph-dot/aubaine-job) et poussé via GitHub Desktop. Le commit `2306318` du 23 décembre (version déployée : recherche multi-sources, import fiabilisé, veille locale, brouillons d’e-mails, offres expirées) est en ligne sur `main` ; le dépôt public est désormais aligné sur la version déployée. `.gitignore` complété : `.wrangler/`, `supabase/.temp/`, `.dev.vars*`, ancien zip de déploiement. Git portable : `C:\Users\Ir Jomjobin\AppData\Local\GitHubDesktop\app-4.0.1\resources\app\git\cmd\git.exe`.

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
npx.cmd eslint .
npx.cmd tsc -b
npm.cmd run test:coverage
npm.cmd run build
npm.cmd run check:chunks
npm.cmd run e2e
npx.cmd wrangler deploy
npm.cmd run smoke:live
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
