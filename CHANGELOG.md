# Journal des modifications — AUBAINE JOB

Toutes les évolutions notables de l’application web AUBAINE JOB (hors extension, versionnée séparément dans `extension/manifest.json`).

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
