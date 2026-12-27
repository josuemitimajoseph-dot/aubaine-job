# Guide AUBAINE JOB

Version 1.0 · Aubaine Service · Bukavu, RDC

AUBAINE JOB organise votre recherche d'emploi, propose des offres classées selon votre profil et prépare le remplissage des formulaires de candidature sur les portails externes (LinkedIn, Indeed, sites d'entreprises). Vous gardez toujours le contrôle : aucune candidature n'est envoyée sans votre accord explicite pour l'offre concernée.

---

## Sommaire

1. [Créer votre compte](#1-créer-votre-compte)
2. [Compléter votre profil maître](#2-compléter-votre-profil-maître)
3. [Importer votre CV et l'adapter aux offres](#3-importer-votre-cv-et-ladapter-aux-offres)
4. [Chercher des offres](#4-chercher-des-offres)
5. [Ajouter et suivre une candidature](#5-ajouter-et-suivre-une-candidature)
6. [Préparer une lettre de motivation](#6-préparer-une-lettre-de-motivation)
7. [Exporter un rapport](#7-exporter-un-rapport)
8. [Installer l'extension](#8-installer-lextension)
9. [Remplir un formulaire de candidature](#9-remplir-un-formulaire-de-candidature)
10. [Ce que l'extension ne fait jamais](#10-ce-que-lextension-ne-fait-jamais)
11. [L'IA : moteurs et limites](#11-lia--moteurs-et-limites)
12. [Dépannage](#12-dépannage)
13. [Confidentialité et sécurité](#13-confidentialité-et-sécurité)
14. [Administration et déploiement](#14-administration-et-déploiement)
15. [Nous contacter](#15-nous-contacter)

---

## 1. Créer votre compte

1. Ouvrez **https://aubaine-job.josuemitimajoseph.workers.dev**
2. Cliquez sur **Première visite ? Créer un compte**.
3. Indiquez votre nom, votre adresse e-mail et un mot de passe (8 caractères minimum).
4. Votre espace s'ouvre immédiatement : la confirmation par e-mail est désactivée, le compte est actif dès l'inscription.

Votre profil et vos préférences de recherche sont créés automatiquement.

**Mot de passe oublié ?** Cliquez sur **Mot de passe oublié ?**, saisissez votre adresse, puis suivez le lien reçu pour choisir un nouveau mot de passe. Un lien expiré affiche un message clair : demandez-en simplement un nouveau.

---

## 2. Compléter votre profil maître

Le profil maître est la source unique de vérité utilisée par l'application et par l'IA.

| Champ | Conseil |
|---|---|
| Nom complet | Tel qu'il doit apparaître sur les candidatures |
| Titre professionnel | Ex. « Développeur web full-stack » |
| Résumé | 3 à 5 phrases : métier, expérience, valeur apportée |
| Expérience | Poste, entreprise, période, réalisations chiffrées |
| Formation | Diplôme, établissement, année |
| Certifications | Certificat, organisme, année et référence vérifiable |
| Autres qualifications | Permis, habilitations, formations complémentaires vérifiées |
| Compétences | Séparées par des virgules |
| Langues | Avec le niveau (courant, professionnel, débutant) |
| Réalisations | Projets, résultats mesurables |
| Informations manquantes | À compléter au fur et à mesure |

> **Important :** l'IA ne complète pas les informations absentes. Plus votre profil est précis, plus les réponses sont complètes. Si un champ manque (date de disponibilité, prétentions salariales), l'IA le laisse vide plutôt que d'inventer.

Cliquez sur **Enregistrer** après chaque modification.

---

## 3. Importer votre CV et l'adapter aux offres

La section **Mes CVs** transforme votre CV existant en profil complet, puis permet de créer une version adaptée à chaque annonce.

### Importer le CV

1. Ouvrez **Mes CVs**.
2. Choisissez un fichier **PDF, Word (.docx) ou texte (.txt/.md)** — 6 Mo maximum pour un PDF.
3. Ou dépliez **Ou coller le texte du CV** et collez son contenu.
4. Cliquez sur **Analyser avec l'IA**.

L'IA extrait vos coordonnées, votre titre, votre résumé, vos expériences, votre formation, vos compétences et vos langues. Elle ne crée **aucune** information : les champs absents restent vides et sont signalés dans « Informations manquantes ».

5. Vérifiez les informations détectées.
6. Cochez **Remplacer aussi les champs déjà remplis** uniquement si vous voulez écraser votre profil actuel.
7. Cliquez sur **Enregistrer le CV et compléter mon profil**.

Le premier CV importé devient le **CV principal** : c'est lui qui sert de base aux adaptations. Vous pouvez importer plusieurs versions et changer le CV principal à tout moment.

> L'ancien format `.doc` n'est pas pris en charge. Enregistrez le fichier en `.docx` ou `.pdf`.

### Adapter le CV à une offre

1. Ouvrez le dossier dans **Candidatures** et collez l'annonce dans **Description de l'offre**.
2. Allez dans **Préparation** et sélectionnez le dossier.
3. Cliquez sur **Adapter mon CV avec l'IA**.

L'IA produit :

- un titre et un résumé orientés vers l'offre ;
- les compétences réellement présentes, remises en avant ;
- les expériences et la formation reformulées sans modifier les faits ;
- une **lettre de motivation** personnalisée (350 mots maximum) ;
- **6 à 10 questions d'entretien** probables avec des pistes de réponse.

4. Relisez chaque section. Utilisez **Utiliser la lettre dans le brouillon** pour la reprendre dans le dossier.
5. Cliquez sur **Enregistrer cette version** pour la conserver.
6. Cliquez sur **Exporter en Word** pour télécharger le CV adapté (`.docx`).

**Règles de sécurité :** l'IA ne peut pas inventer un diplôme, une date, un employeur ou un chiffre. Elle reformule uniquement ce qui figure dans votre CV et votre profil. Vous restez responsable de la relecture avant tout envoi.

### Préparer un dossier complet avec diplômes et justificatifs

Dans **Préparation → Dossier complet pour cette offre**, l’application assemble automatiquement les coordonnées du profil, le CV principal ou sa version adaptée, la lettre de motivation, les diplômes, certifications, autres qualifications et le message au recruteur. Elle affiche une liste des éléments manquants et bloque l’export d’un dossier incomplet.

1. Complétez les champs indiqués dans **Profil maître**, **Mes CVs** et le brouillon de candidature.
2. Ajoutez si nécessaire les **scans de diplômes, certificats, attestations ou permis** depuis votre appareil (PDF, PNG, JPG ; 5 Mo par fichier et 20 Mo au total).
3. Choisissez **Exporter le dossier Word** (sans justificatifs) ou **Télécharger le ZIP avec justificatifs**. Le ZIP contient le dossier Word et les fichiers sélectionnés.
4. Vérifiez tous les faits et déposez les fichiers demandés sur le site employeur. L’extension ne joint aucun fichier automatiquement.

Les fichiers justificatifs ne sont **pas stockés** par AUBAINE JOB : ils sont lus sur votre appareil uniquement lors de l’export ZIP. Le Word et le ZIP téléchargés ne sont **pas chiffrés** ; conservez-les de manière sécurisée. La sauvegarde chiffrée couvre les champs du profil mais pas les scans sélectionnés ponctuellement.

---

## 4. Chercher des offres

La section **Recherche** propose des raccourcis vers LinkedIn Jobs, Indeed RDC et Google Jobs, ainsi que des accès directs à [Emploi.cd](https://www.emploi.cd/), [Optioncarriere RDC](https://www.optioncarriere.cd/), [MediaCongo — offres d’emploi](https://www.mediacongo.net/emplois.html) et [Tala-Com — offres d’emploi](https://www.tala-com.com/offres-demploi).

Le groupe **Nations Unies · emplois et volontariat** rassemble les pages officielles de [ONU Carrières](https://careers.un.org/), [PAM](https://www.wfp.org/careers), [OMS](https://www.who.int/careers), [UNICEF](https://www.unicef.org/careers), [PNUD](https://www.undp.org/careers), [UNV](https://app.unv.org/) (volontariat), HCR, OIM, FAO, UNFPA, ONU Femmes, UNESCO, OIT, UNOPS et UIT. C’est une sélection des principaux portails, pas un catalogue exhaustif de tous les organismes des Nations Unies. Ces liens directs s’ouvrent même sans mots-clés lorsque le canal **Offres publiées** est activé. Des recherches de candidatures spontanées et de contacts RH sont également proposées.

Le groupe **Emploi humanitaire · ONG et développement** rassemble les dix sites proposés : [ReliefWeb Jobs](https://reliefweb.int/jobs), [Humanitaire Jobs](https://www.humanitairejobs.org/fr), [NGO Jobs Africa](https://jobs.ngoportal.africa/), [Impactpool](https://www.impactpool.org/jobs), [UNjobs](https://unjobs.org/), [Devex Jobs](https://www.devex.com/jobs), [PollsAfrica Jobs](https://pollsafrica.com/jobs), [Coordination SUD](https://www.coordinationsud.org/espace-emploi/), [JobnetAfrica](https://www.jobnetafrica.com/) et [AfriCareers](https://www.africareers.net/). **UNjobs est un site indépendant, pas un portail officiel de l’ONU.** Devex peut refuser l’accès automatisé ; ouvrez-le dans votre navigateur. Certains sites tiers proposent des services payants facultatifs : AUBAINE JOB ne recommande aucun paiement. Ces liens s’ouvrent sans mots-clés lorsque **Offres publiées** est activé.

Le bouton **Chercher des offres adaptées** interroge à la demande le flux RSS public de ReliefWeb à partir de vos titres, secteurs et lieux cibles, puis classe les annonces selon votre profil maître. Aucune coordonnée n’est transmise à ReliefWeb. Le classement est indicatif : lisez l’annonce complète, vérifiez la date limite et vos qualifications. **Enregistrer et préparer** crée une fiche de candidature à relire ; aucun envoi n’a lieu.

Un **pilotage automatique** peut être activé dans **Paramètres → Pilotage automatique des offres** : une fois par jour, il lance la recherche et ajoute jusqu’à 3 offres pertinentes au suivi. Ce réglage est propre au navigateur utilisé. Vous pouvez le désactiver ou lancer un cycle immédiatement. **Aucune candidature n’est jamais envoyée par ce cycle.**

Tous les canaux, modes de travail et types de contrat sont actifs par défaut. Si votre espace a été créé avant cette version, utilisez **Activer toutes les options** dans **Recherche**, puis **Enregistrer mes critères**. Les liens ciblés (LinkedIn, Indeed, Google, candidatures spontanées, contacts) nécessitent un titre ou un secteur ; les portails généraux restent accessibles immédiatement.

- Seul ReliefWeb est interrogé automatiquement pour l’instant ; les autres portails restent des raccourcis à ouvrir vous-même.
- Vérifiez toujours la date et le statut de l'annonce sur le site source.
- Aucune candidature n’est envoyée automatiquement, ni en masse.
- MediaCongo indique que ses annonces sont certifiées et qu’aucun frais ne doit être exigé pour postuler, passer un entretien ou suivre une formation. Vérifiez néanmoins chaque offre vous-même et ne versez jamais d’argent pour une candidature.

---

## 5. Ajouter et suivre une candidature

1. Ouvrez **Candidatures → Nouvelle candidature**.
2. Renseignez l'entreprise, le poste, le lieu, la source et le lien de l'offre.
3. La **grille de compatibilité** (sur 100 points) évalue compétences, expérience, formation, lieu et conditions. Un critère éliminatoire rend l'offre non recommandée. Le bouton **Évaluer toutes les offres** fait passer les offres par l'IA par lots de 24, en ignorant celles déjà notées (génération illimitée : relancez simplement si un lot signale un échec temporaire).
4. Suivez l'avancement avec les statuts : découverte, analysée, préparée, en attente de validation, envoyée, relance, entretien, refusée, offre reçue, clôturée.

Le tableau de bord met en avant la prochaine action utile (compléter le profil, relancer une candidature…).

---

## 6. Préparer une lettre de motivation

Dans **Préparation**, l'application prépare la lettre, le message recruteur et le CV adapté à partir de votre profil, de votre CV importé et de l'offre.

- **Adapter mon CV avec l'IA** génère le CV reformulé, la lettre et les questions d'entretien.
- Le brouillon reste **modifiable** : relisez et personnalisez chaque section.
- **Exporter en Word** télécharge le CV adapté au format `.docx`.
- Rien n'est envoyé automatiquement.

---

## 7. Exporter un rapport

**Rapports** génère un récapitulatif de vos candidatures, filtrable par date, en HTML ou en Word (`.docx`). Il reprend la source, le lien de l’offre et la date de relance ; l’interface signale les relances échues. Le compteur d’envois reste **déclaratif** : seul le site employeur peut confirmer la réception. Les fichiers sont créés dans votre navigateur : aucune donnée n'est transmise à un service externe.

---

## 8. Installer l'extension

L'extension fonctionne sur **Chrome** et **Edge**. Elle est nécessaire pour remplir les formulaires des autres sites : un site web ne peut pas modifier les formulaires d'un autre site sans autorisation du navigateur.

### Téléchargement

1. Connectez-vous à AUBAINE JOB.
2. Ouvrez **Paramètres → Remplissage automatique des formulaires**.
3. Cliquez sur **Télécharger l'extension** (fichier `aubaine-job-extension.zip`).
4. Décompressez le fichier : vous obtenez un dossier `aubaine-job-extension`.

### Installation dans Chrome

1. Ouvrez `chrome://extensions`.
2. Activez le **Mode développeur** (en haut à droite).
3. Cliquez sur **Charger l'extension non empaquetée**.
4. Sélectionnez le dossier `aubaine-job-extension`.
5. Épinglez l'icône AUBAINE JOB dans la barre d'outils.

### Installation dans Edge

Même procédure avec `edge://extensions`.

> Chrome peut afficher un avertissement lors d'une mise à jour. Rechargez simplement l'extension depuis la page des extensions.

---

## 9. Remplir un formulaire de candidature

1. Ouvrez l'offre et son **formulaire de candidature** dans un onglet normal.
2. Cliquez sur l'icône **AUBAINE JOB**.
3. Connectez-vous avec votre compte AUBAINE JOB (une seule fois).
4. Le panneau indique le site détecté et le nombre de champs trouvés.
5. Cliquez sur **Remplir cette page**.
6. Les champs remplis sont **encadrés en vert**. Relisez-les.

### Options utiles

- **Ne pas écraser les champs déjà remplis** (cochée par défaut) : vos saisies manuelles sont préservées.
- **Annuler le remplissage** : restaure les valeurs précédentes.
- L'extension affiche le moteur IA utilisé sous le résultat.

### Après le remplissage

- Vérifiez la lettre de motivation et les listes déroulantes.
- **Ajoutez votre CV vous-même** si le site le demande.
- Cochez les consentements vous-même.
- Sur un formulaire compatible, cliquez sur **Vérifier avant l’envoi**. L’extension refuse si un champ obligatoire manque, si le bouton final est ambigu ou si un CAPTCHA est présent.
- Vérifiez le site et le bouton affichés, cochez l’attestation de relecture, puis cliquez sur **Envoyer cette candidature**. L’extension active le bouton une seule fois.
- Vérifiez la confirmation sur le site employeur. **Le clic ne prouve pas la réception** : si le site présente une autre étape, terminez-la manuellement.

---

## 10. Ce que l'extension ne fait jamais

| Élément | Comportement |
|---|---|
| Mot de passe, code à usage unique | Jamais rempli |
| Case à cocher, bouton radio | Jamais modifié |
| Pièce jointe / CV | Jamais touché |
| Bouton d'envoi | Activé uniquement après contrôle et accord explicite pour cette candidature ; jamais en masse |
| Information absente du profil | Non inventée, champ laissé vide |
| Champs de recherche du site | Ignorés |

---

## 11. L'IA : moteurs et limites

Le service utilise **Gemini** en priorité, avec **Cloudflare Workers AI** en secours automatique.

| Situation | Moteur utilisé |
|---|---|
| Fonctionnement normal | Gemini Flash Lite (rapide et fiable) |
| Gemini indisponible ou surchargé | Gemini 3.7 / 3.8 Flash, puis Cloudflare |
| Panne totale de Gemini | Cloudflare Workers AI (Llama 3.3 70B) |

**Bon à savoir :**

- Les modèles **Gemini Pro** nécessitent un projet Google Cloud avec facturation activée. L'abonnement grand public « Gemini Pro » de l'application web ne donne aucun quota à l'API.
- Chaque modèle est coupé après **12 secondes** : si un moteur est saturé, le suivant prend le relais sans bloquer le formulaire.
- **Génération illimitée** : import et adaptation de CV, préparation de lettres et d’entretiens, évaluation des offres, analyse d’annonces et recherche approfondie ne sont plus plafonnés par heure. Seules les actions anti-abus (import d’un lien externe, publication ou suppression d’une offre d’organisation) gardent un plafond de 30 actions par heure et par compte.
- Seuls le profil, les libellés des champs et l'intitulé de l'offre sont transmis à l'IA.

---

## 12. Dépannage

| Problème | Solution |
|---|---|
| « Aucun champ détecté » | Ouvrez le formulaire complet, attendez son chargement, rouvrez l'extension. |
| « Session expirée » | Reconnectez-vous dans l'extension. |
| « Cette page est protégée » | Les pages `chrome://` et `edge://` ne peuvent pas être remplies. |
| Rien ne se remplit sur un site | Certains sites utilisent des champs personnalisés : complétez-les à la main. |
| Le panneau se ferme pendant le remplissage | Le travail continue en arrière-plan ; rouvrez le panneau. |
| « Limite atteinte » | La génération IA est illimitée ; ce message ne concerne plus que l’import de lien ou la publication d’offres (30 actions par heure). Patientez si vous publiez de nombreuses offres. |
| Le ZIP ne s'ouvre pas | Utilisez l'explorateur Windows : clic droit → Extraire tout. |
| L'extension disparaît après redémarrage | Réinstallez-la depuis `chrome://extensions` ; le dossier décompressé ne doit pas être supprimé. |
| Lien de réinitialisation expiré | Refaites « Mot de passe oublié ? ». |

---

## 13. Confidentialité et sécurité

- Seule la clé **publishable** de Supabase est utilisée côté client. La clé `service_role` et la clé Gemini restent côté serveur (secrets Cloudflare), jamais dans le navigateur ni dans le dépôt.
- Les données de chaque compte sont isolées par les règles **RLS** de PostgreSQL.
- L'extension stocke uniquement votre session dans `chrome.storage.local`; **Se déconnecter** l'efface.
- L'extension ne lit pas le contenu de vos autres champs et n'envoie rien d'autre que les libellés des champs du formulaire.
- Ne partagez jamais votre mot de passe : l'équipe AUBAINE ne vous le demandera jamais.

---

## 14. Administration et déploiement

### Prérequis

- Node.js 20 ou plus récent
- Un compte Cloudflare avec Workers et Workers AI
- Un projet Supabase configuré (schéma dans `supabase/migrations`)

### Commandes

```bash
npm install
npm run test          # 35 tests
npm run build         # application React
npx wrangler deploy   # Worker + assets + IA
```

### Secrets et variables

| Nom | Emplacement | Contenu |
|---|---|---|
| `SUPABASE_URL` | `wrangler.jsonc` (var) | URL du projet Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | `wrangler.jsonc` (var) | Clé publishable |
| `GEMINI_API_KEY` | secret Cloudflare | Clé API Gemini |

Mettre à jour la clé Gemini :

```bash
npx wrangler secret put GEMINI_API_KEY --name aubaine-job
```

### Extension

Après modification du dossier `extension/` :

1. Recompressez le dossier en `public/aubaine-job-extension.zip`.
2. Relancez `npm run build && npx wrangler deploy`.
3. Les utilisateurs retéléchargent le ZIP et cliquent sur **Actualiser** dans `chrome://extensions`.

### Points de contrôle

```bash
curl https://aubaine-job.josuemitimajoseph.workers.dev/api/health
```

Réponse attendue : `{"ok":true,"ai":"gemini+cloudflare",...}`

---

## 15. Nous contacter

**Aubaine Service** · Bukavu, République démocratique du Congo

- +243 851 306 600
- 0962 864 878
- 0823 634 117
- aubaineservice6@gmail.com
- josuemitimajoseph@gmail.com

---

© Aubaine Service — AUBAINE JOB. Les envois de candidatures restent soumis à votre autorisation.

## Sauvegarder et restaurer votre espace

Dans **Paramètres → Sauvegarder votre espace**, choisissez une phrase secrète personnelle
d'au moins 12 caractères, puis créez une sauvegarde chiffrée :

- **Sauvegarde cloud automatique** : bouton toujours actif. Sans identifiant Google, il enregistre immédiatement la sauvegarde chiffrée dans votre espace privé Supabase ; avec un ID client OAuth configuré, il envoie vers Google Drive.
- **Supabase** : sauvegarde privée rattachée à votre compte, disponible immédiatement.
- **Téléchargement** : fichier `.json` chiffré que vous pouvez déposer manuellement sur Drive.
- **Google Drive** : envoi direct disponible lorsque l'ID client OAuth public de votre projet Google est saisi dans le panneau « Configurer Google Drive ». Aucun secret Google n'est demandé.

La phrase secrète n'est pas stockée par AUBAINE JOB. **Sans elle, la sauvegarde est
irrécupérable.** Pour restaurer, saisissez la phrase secrète et cliquez sur « Restaurer »
à côté d'une sauvegarde Supabase, ou sélectionnez un fichier téléchargé depuis Drive
dans le même panneau et confirmez. La restauration remplace votre profil et vos
préférences, ajoute les candidatures et ne supprime aucune candidature existante.

### Configurer l'envoi direct sur Google Drive (administrateur)

Activez Google Drive API dans le projet Google Cloud ; configurez Google Auth Platform
(Audience externe, compte de test si nécessaire), ajoutez uniquement le scope
`https://www.googleapis.com/auth/drive.file`, puis créez un client OAuth
**Application Web** avec comme origine JavaScript autorisée
`https://aubaine-job.josuemitimajoseph.workers.dev`.
Placez l'**ID client public** dans `VITE_GOOGLE_CLIENT_ID` (jamais le secret client).
Relancez `npm run build` et `npx wrangler deploy`. L'authentification Google se fait
dans une fenêtre Google et le jeton Drive n'est conservé qu'en mémoire pour l'envoi.
Si vous ne pouvez pas reconstruire l'application, utilisez dans **Paramètres → Sauvegarder
votre espace → Configurer Google Drive (ID client public)** le même ID client public : il
sera conservé uniquement dans ce navigateur. Un ID erroné peut être corrigé ou retiré
dans ce panneau. Ne collez jamais un secret client OAuth dans ce champ. Cette
configuration ne peut pas créer le client OAuth ni contourner les vérifications de
connexion demandées par Google.

Si l'envoi échoue, le message indique la cause : fenêtre bloquée, autorisation refusée,
origine non autorisée dans le client OAuth, ou cookies tiers refusés. Aucune donnée
n'est envoyée avant votre accord, et le fichier transmis reste chiffré.
