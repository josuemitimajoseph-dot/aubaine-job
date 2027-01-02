# Journal des modifications — AUBAINE JOB

Toutes les évolutions notables de l’application web AUBAINE JOB (hors extension, versionnée séparément dans `extension/manifest.json`).

## [1.8.0] — 2 janvier 2027

### PWA hors-ligne
- Service Worker `public/sw.js` (cache `aubaine-job-shell-v1`) : précache de la coquille `/`, de `/offline.html`, du manifeste et des icônes ; **navigation** en réseau d’abord puis repli sur la coquille en cache puis sur la page hors-ligne ; **assets hachés `/assets/`** en cache d’abord ; autres fichiers same-origin en réseau puis cache ; nettoyage des anciens caches à l’activation (`skipWaiting` + `clients.claim`). Aucune interception de `/api/`, `/sw.js`, des requêtes non-GET ni des origines externes (Supabase, Google) ; aucune donnée utilisateur n’est mise en cache par le Service Worker.
- Enregistré uniquement en production (`import.meta.env.PROD`, scope `/`) dans `src/main.tsx` ; désactivé en développement et en E2E pour ne pas masquer les rechargements.
- Page `public/offline.html` bilingue FR/EN sans script ; bandeau hors-ligne `.offline-notice` dans `src/App.tsx` piloté par les événements `online`/`offline`, clés i18n `shell.offlineTitle`/`shell.offlineText` (FR/EN).

### Copilote carrière : exports, transparence et comparaison
- **Exports locaux** depuis le briefing : plan d’action HTML autonome imprimable (`aubaine-job-action-plan-AAAA-MM-JJ.html`) et agenda iCalendar RFC 5545 (`aubaine-job-calendar-AAAA-MM-JJ.ics`, lignes repliées à 75 octets, `VALARM` à J-1) regroupant les dates limites et relances à venir des dossiers actifs ; bouton `.ics` désactivé s’il n’y a aucun événement ; fichiers générés dans le navigateur (`src/lib/copilot-export.ts`, `downloadBlob`), aucune donnée envoyée.
- **Transparence du score** : bloc « Comment l’indice est calculé » détaillant les 5 pondérations (adéquation 30, délai 20, dossier 25, canal 15, étape 10) et somme explicite des 5 facteurs sur chaque dossier du radar.
- **Comparateur d’offres (2 à 3)** : cases « Comparer » dans le radar, plafond de 3 (`MAX_COMPARISON_ITEMS`, `toggleComparisonSelection`, `buildOpportunityComparison`, `sumOpportunityFactors` dans `src/lib/career-copilot.ts`), tableau côte à côte (indice, 5 facteurs, statut, prochaine étape), meilleurs scores signalés (dont texte lisible par lecteur d’écran), bouton « Tout effacer », mention « indice indicatif, ni probabilité ni garantie ».
- Tests : `src/lib/copilot-export.test.ts`, `worker/service-worker.test.ts` (Service Worker exécuté dans `node:vm` avec `caches`/`fetch` simulés), helpers de comparaison dans `src/lib/career-copilot.test.ts`, 2 tests E2E supplémentaires (exports + transparence + comparaison + axe ; PWA, bandeau hors-ligne, `/sw.js`, `/offline.html`). `scripts/smoke-live.mjs` enrichi : Service Worker et page hors-ligne servis en 200, enregistrement du Service Worker dans le bundle principal, chunk `CareerCopilot` contenant « Comparer 2 à 3 offres ».

### Qualité et vérifications locales
- `tsc -b` OK, `eslint .` 0 erreur, **415 tests** (44 fichiers), couverture **91,72 / 80,58 / 93,47 / 94,42**, build Vite OK, `check:chunks` OK (`dynamicDocx: true`, `dynamicJszip: true`, `staticDocx: false`, `staticJszip: false`), E2E **13/13**, axe-core **0 violation** sur **14 sections**.
- Build : entrée `assets/index-C9lDa3UA.js`, chunk `assets/CareerCopilot-QWUkqlUA.js`, CSS `assets/CareerCopilot-B5pEzB9t.css` et `assets/index-Bc19n92j.css`.
- **Déployé en production** sur `https://aubaine-job.josuemitimajoseph.workers.dev` (Worker `08ceb1fc-de07-4af2-b187-45b91c2f1552`) après CI GitHub Actions verte (run `53336995316`) ; `smoke:live` **27/27**. En-têtes vérifiés en production : `/sw.js` et `/offline.html` servis en 200 avec `cache-control: public, max-age=0, must-revalidate`, CSP `worker-src 'self' blob:` et `x-content-type-options: nosniff`. Vérification navigateur en production : Service Worker actif (scope `/`), 6 entrées précachées dans `aubaine-job-shell-v1-shell`, page contrôlée après rechargement, navigation hors-ligne vers une route inconnue servie depuis le cache avec 0 erreur de page.
- Migration Supabase `20270101010000_access_validity.sql` toujours en attente d’exécution dans le SQL Editor ; l’application n’envoie pas encore `p_validity_days` (repli 4-args automatique dans `scripts/owner-access.mjs` et `public/admin-acces.js`).

## [1.7.0] — 2 janvier 2027

### Copilote carrière : « plus qu’un jobboard »
- Nouvelle section **Copilote carrière** (`copilot`) placée juste après la Vue d’ensemble, badge **NEW**, lien direct `/copilote` (ou `#copilote`) synchronisé sans rechargement, page `src/pages/CareerCopilot.tsx` chargée en lazy avec feuille dédiée `src/pages/career-copilot.css` (préfixe `cp-`) et tuile sur la Vue d’ensemble (bandeau à 4 tuiles en desktop, 2 en tablette, 1 en mobile).
- **Briefing du jour** : actions triées par priorité (date limite proche, entretien à préparer, relance due, candidature envoyée sans relance planifiée, dossier prêt à finaliser, opportunité prioritaire, CV manquant, profil maître incomplet, offres expirées à archiver, première offre). Chaque bouton ouvre la section concernée ; aucun message n’est envoyé automatiquement.
- **Radar d’opportunités** : indice indicatif 0–100 par dossier, additif et explicable (adéquation 30, délai 20, complétude du dossier 25, canal de contact 15, étape du suivi 10), plafonné à 100, avec bande de priorité et prochaine étape. Les offres expirées ou disqualifiées sont archivées. Message explicite : ce n’est ni une probabilité de réponse ni une garantie de recrutement.
- **Simulateur d’entretien STAR** : questions adaptées au poste et à l’annonce (motivation, technique, comportemental, mise en situation, questions à poser), réutilisation des questions déjà préparées dans l’adaptation de CV, analyse locale de la réponse en 4 dimensions (structure STAR, preuves, lien avec l’offre, clarté) avec mots-clés réutilisés/absents, chiffres détectés, question de relance et contrôle anti-tics d’écriture IA. Tentatives enregistrées sur l’appareil par compte (`aubaine-job.copilot.v1:<clé>`), limite 80, stockage corrompu ignoré sans erreur.
- Moteur pur et testable `src/lib/career-copilot.ts` (+ `src/lib/career-copilot.test.ts`, 15 tests) : aucune donnée envoyée à un service externe, aucun fait, diplôme, expérience ni résultat inventé par le Copilote.
- i18n FR/EN complète (`nav.copilot`, `overview.tileCopilot*`, textes de la page) ; nouvelle page accessible (onglets `tablist`/`tab`/`tabpanel`, navigation clavier `←`/`→`/`Début`/`Fin` avec focus et sélection synchronisés, titres hiérarchisés, contrastes AA).

### Qualité et vérifications locales
- `eslint .` 0 erreur, `tsc -b` OK, **393 tests** (42 fichiers), couverture **90,99 / 80,23 / 93,13 / 93,87**, build Vite OK, `check:chunks` OK (`dynamicDocx: true`, `dynamicJszip: true`, `staticDocx: false`, `staticJszip: false`), E2E **11/11** (nouveau test `/copilote` : navigation clavier des onglets, radar, simulateur et persistance), axe-core **0 violation** sur **14 sections**.
- `scripts/smoke-live.mjs` enrichi : **24 contrôles**, dont `/copilote` 200, présence du chunk `CareerCopilot` dans l’application et service du chunk en JavaScript.
- Build : entrée `assets/index-CbldmhYp.js`, chunk `assets/CareerCopilot-Dj6iqc5D.js`, CSS `assets/CareerCopilot-CHNK8cZW.css` et `assets/index-DCk0uaYV.css`.
- **Déployé en production** sur `https://aubaine-job.josuemitimajoseph.workers.dev` (Worker `5392ec6d-7043-44a6-b87c-942ba095c5f8`) après CI GitHub Actions verte (eslint, tsc, tests + couverture, build, `check:chunks`, E2E + axe) ; `smoke:live` **24/24**, `/copilote` et le chunk `CareerCopilot-Dj6iqc5D.js` servis en 200. Migration Supabase `20270101010000_access_validity.sql` toujours en attente d’exécution dans le SQL Editor.

## [1.6.0] — 1er janvier 2027

### Espace AUBAINE IMPACT & Financement (réellement intégré à AUBAINE JOB)
- Nouvelle section **Impact & financements** dans le groupe de navigation « AUBAINE IMPACT & FINANCEMENT » (badge `FINANCEMENT`, FR/EN) et **lien direct `/impact`** (ou `#impact`) : l’URL ouvre la section après connexion puis est synchronisée sans rechargement. Le module vit désormais dans `https://aubaine-job.josuemitimajoseph.workers.dev/impact`.
- Cinq onglets : **Tableau de bord**, **Projets** (liste, éditeur complet, budget et décaissements éditables, checklist de préparation, exports Word `.docx`, Excel `.csv`, PDF par impression HTML et HTML imprimable), **Générateur IA**, **Bailleurs & veille** (26 portails officiels filtrables, 15 priorités bailleurs, référentiel de 25 domaines extensibles avec domaines personnalisés persistés) et **Cycle de vie** (15 étapes, 6 statuts : idée, conception, soumis, financé, en cours, clôturé).
- Référentiels dans `src/lib/impact.ts` (provinces de la RDC, secteurs, étapes, calculs budget/financement, HTML/CSV), normalisation et invite IA dans `src/lib/impact-ai.ts`, persistance `localStorage` par compte (`aubaine-job.impact.v1:<clé>`, aucune migration Supabase), exports dans `src/lib/impact-export.ts`, appel Worker dans `src/lib/impact-client.ts`, page `src/pages/ImpactPage.tsx` chargée en lazy.
- Worker : nouvel endpoint authentifié `POST /api/impact/generate` (idée ≥ 10 caractères, Gemini → secours Cloudflare, `maxOutputTokens: 4096`, sortie assainie par `sanitizeGeneratedProject`). Si l’IA est indisponible, un brouillon structuré de secours (`provider: "brouillon structuré"`, champs `[À compléter]`) est renvoyé ; aucun chiffre, bénéficiaire ou appel à projets n’est inventé.
- **Aucune candidature ni demande de financement n’est envoyée automatiquement et aucun financement n’est garanti** : message affiché dans l’espace, les projets restent des brouillons locaux.

### Correction de l’adaptation de CV (« L’IA n’a pas pu adapter le CV »)
- `worker/cv.ts` : nouvelle invite compacte (`buildCompactCvAdaptationMessages`) relancée automatiquement, récupération des champs d’un JSON tronqué (`salvageAdaptationResult`) et adaptation de secours construite uniquement depuis le CV et le profil vérifiés (`buildFallbackAdaptation`, sans invention).
- `worker/index.ts` : `maxOutputTokens` transmis à `generateText`/`runCloudflareWorkerAI` ; si Gemini et Cloudflare échouent, la réponse reste un succès 200 avec `provider: "profil vérifié"` et un avertissement, au lieu d’une erreur 502. `PreparationPage` affiche un message dédié à ce mode de secours et `CvAdaptationApiResult` gagne `warning?: string`.

### Qualité et production
- ESLint 0 erreur, `tsc -b`, **372 tests** (40 fichiers), couverture **91,01 / 81,41 / 92,85 / 93,62**, build, `check:chunks` (`dynamicDocx: true`, `dynamicJszip: true`, `staticDocx: false`, `staticJszip: false`), E2E **10/10** (nouveau test Impact : lien direct `/impact`, projet, budget, persistance), axe-core **0 violation** sur 13 sections, `smoke:live` **21/21** (nouveaux contrôles `/impact` 200 et `/api/impact/generate` 401 sans session).
- Production : Worker `2d802198-c230-49e5-b3b9-0f57e3eff6e5`, asset principal `assets/index-CdvWvdCZ.js`, chunk `assets/ImpactPage-wwp8hXvF.js`, CSS `assets/index-StieMwuT.css`.
- Rappel : la migration `supabase/migrations/20270101010000_access_validity.sql` reste à exécuter dans le SQL Editor Supabase pour activer les durées 14/30/90/180/365 jours (repli automatique à 7 jours en attendant).

## [1.5.0] — 28 décembre 2026

### Contrôle anti-tics d’écriture IA sur tous les documents
- Nouveau module partagé `src/lib/ai-writing.ts` (sans dépendance, utilisé par le navigateur, le Worker et les scripts locaux), fondé sur **Wikipédia:Signs of AI writing** (WP:AISIGNS) : détection FR/EN du vocabulaire IA, de l’emphase artificielle sur l’importance, des parallélismes négatifs, de la règle de trois, des tirets cadratins de prose, des dérobades, des attributions vagues, des conclusions toutes faites, des placeholders et du gras Markdown, avec score 0–100, niveau de risque, suggestions et détail des occurrences. Les URLs, e-mails, puces factuelles de CV et séparateurs `|` ne déclenchent pas de faux positifs.
- `HUMAN_WRITING_RULES` injecté dans tous les prompts du Worker (`worker/cv.ts` import/adaptation, `worker/preparation.ts` humanisation/entretien/tests, `worker/ai.ts` remplissage de formulaires) et `rewriteAiWriting` appliqué aux réponses IA avant renvoi au client (`sanitizeImportResult`, `sanitizeAdaptationResult`, `sanitizeHumanizedDocuments`, `sanitizeInterviewPreparation`, `sanitizeHiringTestPreparation`, `sanitizeAnswers` en mode IA). Aucun fait, chiffre, date, employeur ni coordonnée n’est inventé ou altéré.
- Tous les exports sont nettoyés avant génération : CV Word (`createDocxCv`), dossier complet Word/ZIP et brouillon d’e-mail (`buildApplicationDossier`), dossiers ATS Texte/Word/ZIP (`buildAtsDossier`, `createAtsPack`, `createAtsZip`), kits de préparation relus depuis le stockage (`parsePreparationKit`) et CV professionnels générés localement (`veille-emploi/cv-professionnels/generer-cv.mjs`).
- Indicateur visible **Contrôle anti-tics IA** (FR/EN) dans « Mes CVs » et « Préparation » (`src/components/AiWritingAudit.tsx`), avec score, niveau et exemples relevés. Script de contrôle réutilisable `scripts/check-ai-writing.mjs` (`--fix`, `--strict`, `--json`, lecture `.txt`, `.md`, `.html`, `.docx`).
- Qualité : **322 tests** (38 fichiers), couverture V8 **91,07 / 83,08 / 93 / 93,87** (seuils 85/75/85/88), ESLint 0 erreur, `tsc -b`, build, `check:chunks`, E2E 9/9 et axe-core 0 violation. Version applicative portée à **1.5.0**.

## [1.4.2] — 27 décembre 2026

### Génération IA illimitée
- Suppression du plafond horaire de 30 requêtes sur toutes les fonctions de génération et d’analyse IA : `POST /api/ai/cv` (import, adaptation de CV, préparation de lettre, d’entretien et de test), `POST /api/ai/fill` (remplissage extension), `POST /api/ai/evaluate` (évaluation des offres), `POST /api/cv/extract-pdf`, `POST /api/offers/parse-text` et `POST /api/jobs/discover` (recherche approfondie). Le message « Limite atteinte : patientez avant de relancer l’analyse » ne bloque plus l’adaptation de CV.
- Les plafonds anti-abus restent actifs uniquement pour l’import d’un lien externe et la publication/suppression d’offres d’organisation (30 actions par heure et par compte).
- Test de non-régression ajouté : 35 appels consécutifs d’adaptation de CV et d’analyse d’annonce ne renvoient jamais 429. Guides et FAQ mis à jour ; version applicative portée à **1.4.2**.

## [1.4.1] — 27 décembre 2026

### Espace AUBAINE Formation gratuit
- La page **Formation gratuite** devient un espace dédié dans la navigation : groupe **AUBAINE FORMATION GRATUIT** avec entrée **Formation gratuite** et badge **GRATUIT** (FR/EN), toujours accessible sans compte via l’accès invité.
- Nouvelle tuile **AUBAINE FORMATION GRATUIT** sur la Vue d’ensemble (à côté de Boussole de carrière et Aubaine Talent), avec bandeau en trois colonnes puis empilé sur mobile, et renvoi direct vers les 21 plateformes officielles gratuites (recherche et filtre par catégorie).
- Ajout de la page **UNICEF Agora – Global Nutrition Cluster (GNC Learn)** (`https://agora.unicef.org/admin/tool/custompage/view.php?id=36`) dans la catégorie Humanitaire : nutrition, coordination humanitaire, gestion de l’information et urgences nutritionnelles (cours et parcours gratuits, interface disponible en français).
- Tous les liens raccourcis `lnkd.in` des 12 plateformes concernées (UNITAR, UNESCO, ONU Femmes, OIT, HCR, UNODC, PNUD, PNUE, IFRC, MSF, Amnesty International, Oxfam) sont remplacés par leurs **liens officiels directs** vérifiés, pour que chaque formation gratuite s’ouvre sur le bon site.
- Titre de la page porté à **Espace AUBAINE Formation gratuit** (FR) / **AUBAINE Free Training Space** (EN) ; note de transparence précisant qu’AUBAINE JOB référence les plateformes sans dispenser les cours ni collecter de compte.
- Barre latérale rendue défilante (avec marges de groupe réduites) pour que les trois espaces restent accessibles sur les écrans de faible hauteur.
- Version applicative portée à **1.4.1** ; tests i18n et parcours E2E mis à jour.

## [1.4.0] — 26 décembre 2026

### Recherche approfondie, strictement liée au profil
- Nouveau moteur de correspondance partagé (`src/lib/job-match.ts`) entre le navigateur et le Worker : une offre n’est retenue que si elle partage un poste ciblé distinctif, une compétence explicite ou plusieurs éléments d’expérience. La localisation seule et les mots de rôle génériques ne suffisent jamais ; les synonymes français/anglais restent pris en compte, avec une comparaison par mots entiers pour éviter les faux positifs.
- Planificateur de recherche propre à chaque candidat (`src/lib/search-plan.ts`) : postes ciblés, compétences, secteur et pays servent à construire les requêtes ReliefWeb, la page pays et les domaines Humanitaires Jobs, les recherches Emploi.cd, puis les offres des organisations AUBAINE.
- `/api/jobs/discover` reçoit un profil structuré sans aucune coordonnée, renvoie les requêtes effectuées, le nombre d’offres analysées et écartées, et ne conserve que les annonces réellement en rapport avec le profil (30 au maximum). Sans profil exploitable, la réponse est 422 avec un message explicite.
- Veille locale, import groupé par région, offres des organisations et veille automatique n’ajoutent plus aucune offre hors profil ; le seuil minimal de la veille automatique est fixé à 45/100.

### Ouvert aux entreprises et à toutes les communautés
- Nouvelle section **Organisations & communautés** : publication gratuite d’offres par les entreprises, ONG, associations, écoles, coopératives et communautés, lecture publique, import dans le suivi candidat uniquement si le profil correspond, suppression par l’auteur. Aucune candidature n’est envoyée automatiquement.
- Endpoints `/api/org/offers` (GET public, POST authentifié) et `/api/org/offers/:id` (DELETE authentifié, réservé au propriétaire), stockage dans le KV Cloudflare existant, validation des champs, plafond de 20 offres par compte et suppression de l’identifiant du propriétaire dans les réponses publiques.
- Inscription avec choix du rôle (candidat, entreprise, communauté), accès invité **Découvrir sans compte** (données de l’espace en mémoire, sans écriture dans le stockage local) et possibilité de créer un compte à tout moment.

### Qualité
- **293 tests** unitaires (37 fichiers), dont `job-match`, `search-plan`, `org-offers`, `organizations`, `account-role`, `org-store` et les endpoints des offres et de la découverte ; couverture V8 **90,52 % statements / 83,21 % branches / 92,28 % functions / 93,33 % lines** (seuils 85/75/85/88).
- Suite Playwright portée à **9 tests** (veille filtrée par le profil, publication et ajout conditionnel d’une offre d’organisation) et audit axe-core à **0 violation** sur les douze sections.
- `smoke:live` enrichi : **16 contrôles**, dont la lecture publique de `/api/org/offers` et le refus 401 de publication sans session. Version applicative portée à **1.4.0**.

## [1.3.0] — 26 décembre 2026

### Accessibilité
- Contrastes des textes, accents et badges relevés au niveau WCAG AA (4,5:1) dans l’application et dans **Aubaine Talent** ; étoiles de notation exposées avec `role="img"`.
- Lien d’évitement **Aller au contenu principal**, navigation clavier des sections avec `aria-current`, menu mobile complet et absence de débordement horizontal sur petit écran.
- Audit automatisé axe-core (WCAG A/AA) sur les onze sections : **0 violation**.

### Internationalisation
- Socle i18n français/anglais (`src/lib/i18n.ts`) : navigation, en-tête, messages système, titres et descriptions des sections, page **Vue d’ensemble** et Boussole de carrière.
- Sélecteur de langue dans **Paramètres**, préférence conservée dans le navigateur et attribut `<html lang>` mis à jour ; dates formatées selon la langue choisie. Le contenu détaillé des autres pages reste traduit progressivement.

### Qualité et tests
- Suite **Playwright** de bout en bout (8 tests) : parcours des onze sections et pages différées, ajout d’offre et refus des doublons, import de veille sans envoi, lien d’évitement et clavier, export HTML, menu mobile, changement de langue persistant, audit axe.
- Couverture V8 avec seuils de non-régression relevés à **85 % statements / 75 % branches / 85 % functions / 88 % lines** ; **227 tests** unitaires (30 fichiers), dont les modules `repository`, `report`, `ats-export`, `job-discovery`, `auto-pilot`, `i18n` et `cv-import`.
- CI GitHub Actions complétée : `eslint`, `tsc -b`, `test:coverage`, `build`, `check:chunks`, installation de Chromium puis `e2e`.

### Fonctionnalités, interface et SEO
- Anti-doublon affiné : normalisation `RDC` / « République démocratique du Congo » et autorisation de plusieurs postes distincts sur une même page multi-offres.
- Correctif d’affichage : `aubaine-talent.css` est importé globalement dans `src/main.tsx` pour que les cartes de **Vue d’ensemble** et le titre des tarifs soient correctement stylés avant l’ouverture de Boussole ou d’Aubaine Talent.
- SEO : `public/robots.txt` autorise l’indexation (hors `/api/`) et déclare le sitemap, `public/sitemap.xml` ajouté, page d’accueil enrichie (canonical, JSON-LD `WebApplication`, Open Graph, deux balises de vérification Google).

### Architecture et maintenabilité
- `src/App.tsx` ramené d’environ 3 944 à environ 640 lignes : pages et composants extraits dans `src/pages/` et `src/components/ui.tsx`, logique de dossier dans `src/lib/application-record.ts`.
- Correction du titre de l’éditeur de dossier : `blankApplication()` utilise un horodatage unique, ce qui rend déterministe l’affichage « Ajouter une offre ».
- Version applicative portée à **1.3.0**.

## [1.2.0] — 25 décembre 2026

### Sécurité
- En-têtes de sécurité appliqués à toutes les pages et à l’API : Content-Security-Policy, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, HSTS (`worker/security.ts`, `public/_headers`).
- Quota d’utilisation IA rendu durable par namespace Cloudflare KV (`RATE_LIMIT_KV`), avec repli en mémoire si KV est indisponible.

### Performance
- Découpage du bundle en chunks (`vendor-react`, `vendor-supabase`, `vendor-docx`, `vendor-jszip`, `vendor-icons`).
- `docx` et `jszip` chargés à la demande au moment des exports (Word, ZIP ATS, brouillons d’e-mails, rapport).
- Pages **Boussole carrière** et **Aubaine Talent** chargées à la demande (`React.lazy`).

### Fonctionnalités
- Classement et catégorisation des offres dans **Mes candidatures** (Toutes / Déjà postulées / Brouillons gardés / À postuler), tris variés et panneau de classement.
- Détection et préremplissage automatique de l’adresse e-mail de candidature lors de l’import d’une offre (lien, PDF, texte collé), avec filtre des adresses techniques et des exemples.
- Section **Formation** (plateformes gratuites officielles) et nouveaux portails de recherche (Julisha, TonJob, MonCongo Jobs, Carrières RDC).
- Contrôle anti-doublon unifié sur le lien canonique et le couple poste/entreprise.

### Qualité et outillage
- Scripts `npm run check:chunks` (vérifie que `docx` et `jszip` restent en import différé) et `npm run release:extension` (reconstruit `public/aubaine-job-extension.zip` sans les tests).
- ESLint 10 + typescript-eslint (`npm run lint`, 0 erreur) et contrôle de production `npm run smoke:live` (santé, asset JS, CSP et en-têtes, guide, manifeste, endpoints protégés en 401).
- Workflow GitHub Actions : `eslint`, `tsc -b`, `vitest`, `build`, `check:chunks`, puis déploiement Cloudflare optionnel et `smoke:live`.
- Version applicative centralisée (`src/lib/app-version.ts`) et affichée dans les paramètres.

## [1.1.0] — décembre 2026

- Recherche multi-sources (ReliefWeb, Humanitaires Jobs, Emploi.cd), veille locale et import d’offres.
- Brouillons d’e-mails `.eml` avec dossier Word en pièce jointe, sans aucun envoi automatique.
- Extension Chrome/Edge 1.1.4 : remplissage des formulaires et envoi uniquement après confirmation explicite.
- Score de compatibilité, seuil de 70, boussole de carrière, marketplace Aubaine Talent, sauvegardes chiffrées.
