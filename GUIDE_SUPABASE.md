# Guide pas à pas — connecter Supabase à AUBAINE JOB

Ce guide explique comment activer la **persistance hébergée** (base de données + connexion) pour AUBAINE JOB.

Sans ces étapes, l’application fonctionne quand même : elle utilise le `localStorage` du navigateur et affiche des exemples fictifs. Les données restent alors sur l’appareil utilisé et ne sont pas synchronisées.

> ⚠️ Ne placez **jamais** de clé `service_role` ou de secret dans le projet, dans `.env`, dans le dépôt ou dans le chat. Seule la clé **publishable** (ou la clé `anon` des projets plus anciens) est destinée au frontend.

---

## Étape 1 — Créer le projet Supabase

1. Allez sur <https://supabase.com> et connectez-vous (ou créez un compte).
2. Cliquez sur **New project**.
3. Choisissez :
   - un **nom** (ex. `aubaine-job`) ;
   - un **mot de passe de base de données** solide (notez-le, il ne sera pas réaffiché) ;
   - une **région** proche de vos utilisateurs (ex. Europe Ouest) ;
   - le plan gratuit suffit pour commencer.
4. Attendez la fin de l’initialisation (quelques minutes). Le projet passe au statut **Active**.

## Étape 2 — Récupérer l’URL et la clé publishable

1. Dans le projet, ouvrez **Project Settings** (icône engrenage) → **API**.
2. Repérez :
   - **Project URL** → par exemple `https://abcdefghijkl.supabase.co` ;
   - **Publishable key** → une clé qui commence par `sb_publishable_…`.
   - Sur les projets plus anciens, utilisez la clé **anon / public** (`eyJ…`) à la place de la publishable key.
3. Ne prenez surtout pas la clé **service_role** : elle contourne les règles de sécurité RLS.

## Étape 3 — Appliquer la migration SQL

1. Dans le projet Supabase, ouvrez **SQL Editor**.
2. Cliquez sur **New query**.
3. Copiez **tout le contenu** du fichier `supabase/migrations/20261115000000_initial_schema.sql` et collez-le dans l’éditeur.
4. Cliquez sur **Run** (ou `Ctrl+Entrée`). Vous devez voir `Success. No rows returned`.
5. Créez une **nouvelle requête**, collez cette fois tout le contenu de `supabase/migrations/20261117000000_auth_signup.sql`, puis cliquez sur **Run**.

La première migration crée trois tables (`profiles`, `search_preferences`, `applications`), les index utiles, les déclencheurs `updated_at` et active **Row Level Security** avec des politiques qui limitent chaque personne à ses propres données.

La seconde migration installe le trigger `on_auth_user_created` : à chaque **inscription**, Supabase crée automatiquement une ligne dans `profiles` (avec le nom fourni et l’e-mail) et les critères de recherche par défaut. Elle prépare aussi l’espace des comptes déjà existants.

Vérification : ouvrez **Table Editor** → vous devez voir les trois tables. Vous pouvez aussi exécuter :

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public';
```

Les trois tables doivent avoir `rowsecurity = true`.

> La migration est idempotente : vous pouvez la réexécuter sans danger si besoin.

## Étape 4 — Configurer l’authentification

1. Ouvrez **Authentication** → **Providers** et vérifiez que **Email** est activé.
2. Dans **Authentication** → **Settings** → **Email Auth** :
   - **Confirm email** : laissez activé pour exiger la confirmation de l’adresse, ou désactivez-le pour simplifier les tests locaux.
   - Si la confirmation est activée, lesmtp par défaut de Supabase envoie un e-mail de confirmation. Pour un usage réel, configurez votre propre serveur SMTP dans **Project Settings → Auth → SMTP Settings**.
3. Toujours dans **Authentication** → **Settings** → **URL Configuration** :
   - **Site URL** : `http://localhost:5173` en local (remplacez ensuite par l’URL de production).
   - **Redirect URLs** : ajoutez
     - `http://localhost:5173/**`
     - `http://localhost:5173`
     - l’URL de votre Worker Cloudflare, par exemple `https://aubaine-job.<votre-sous-domaine>.workers.dev/**`
     - puis l’URL exacte sans `/**` si nécessaire.
4. Enregistrez.

Sans ces redirections, la connexion ou la confirmation d’e-mail affichera une erreur `404` ou `Invalid redirect URL`.

## Étape 5 — Renseigner les variables dans le projet

1. À la racine du projet, copiez `.env.example` vers `.env.local` :

   ```sh
   copy .env.example .env.local
   ```

   (Sur macOS/Linux : `cp .env.example .env.local`.)

2. Ouvrez `.env.local` et remplacez les valeurs :

   ```env
   VITE_SUPABASE_URL=https://abcdefghijkl.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxx
   ```

3. Vérifiez que `.env.local` est bien ignoré par Git (il est listé dans `.gitignore`).
4. Redémarrez Vite si un serveur de développement était déjà lancé :

   ```sh
   npm run dev
   ```

Le bandeau « Mode local » doit disparaître et l’écran de connexion doit s’afficher.

## Étape 6 — Créer un compte et vérifier

1. Ouvrez l’application, cliquez sur **Première visite ? Créer un compte**.
2. Saisissez un e-mail et un mot de passe d’au moins 8 caractères.
3. Confirmez l’e-mail si la confirmation est activée, puis connectez-vous.
4. Créez une candidature, enregistrez le profil et les critères de recherche.
5. Dans Supabase → **Table Editor** → `applications`, vous devez voir vos lignes, chacune avec votre `user_id`.
6. Vérifiez l’isolation : connectez-vous avec un second compte, vous ne devez voir **aucune** donnée du premier compte. C’est la garantie apportée par les politiques RLS.

## Étape 7 — Déployer avec ces paramètres

Les variables `VITE_*` sont **intégrées au JavaScript au moment du build** : elles doivent donc être présentes dans `.env.local` **avant** de lancer la compilation.

```sh
npm run build      # lit .env.local et incorpore les valeurs dans dist/
npx wrangler deploy
```

Ou, sur Windows, double-cliquez sur `DEPLOY-CLOUDFLARE.bat` après avoir créé `.env.local`.

⚠️ Après le déploiement, vous ne pouvez pas modifier la configuration Supabase depuis le tableau de bord Cloudflare : il faut changer `.env.local`, reconstruire (`npm run build`) et redéployer.

Enfin, ajoutez l’URL publique du Worker aux **Redirect URLs** de Supabase (Étape 4), puis testez la connexion depuis l’URL déployée.

## Mot de passe oublié

1. Sur l’écran de connexion, cliquez sur **Mot de passe oublié ?**.
2. Saisissez l’adresse e-mail du compte, puis validez.
3. Ouvrez le lien reçu par e-mail.
4. L’application affiche **« Choisissez un nouveau mot de passe »** : saisissez le mot de passe deux fois, puis validez.
5. L’espace s’ouvre directement avec le nouveau mot de passe.

> Le lien de réinitialisation expire après une heure (valeur par défaut de Supabase). S’il est expiré, l’application affiche un message en français et invite à demander un nouveau lien.

## Limites des e-mails sur le plan gratuit

> **Réglage actuel du projet :** la **confirmation automatique** est activée. Les nouveaux comptes sont donc utilisables immédiatement, sans e-mail de confirmation. Le bouton « Renvoyer l’e-mail de confirmation » reste disponible pour d’anciens comptes non confirmés.

Sur le plan gratuit, Supabase utilise son propre service d’envoi et applique plusieurs restrictions :

- les modèles d’e-mail (confirmation, réinitialisation) ne peuvent pas être personnalisés ;
- le nombre d’e-mails envoyés par heure est fortement limité ;
- les messages peuvent arriver en **courrier indésirable**.

Pour un usage réel, configurez un service SMTP dans **Project Settings → Authentication → SMTP Settings** (Gmail avec un mot de passe d’application, Brevo, Resend, etc.). Sinon, vous pouvez désactiver **Confirm email** dans **Authentication → Sign In / Providers → Email** : les nouveaux comptes sont alors actifs immédiatement, sans e-mail (moins sécurisé).

## Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| L’application reste en « Mode local » | Variables absentes ou nom incorrect | Vérifiez les noms exacts dans `.env.local` et redémarrez Vite |
| `Invalid API key` ou `401` | Clé erronée ou clé `service_role` utilisée | Utilisez la clé publishable / anon uniquement |
| `relation "public.applications" does not exist` | Migration non exécutée | Réexécutez le fichier SQL dans le SQL Editor |
| `new row violates row-level security policy` | Politique absente ou `user_id` incorrect | Réexécutez la migration ; vérifiez que vous êtes connecté·e |
| `Invalid redirect URL` / page blanche après connexion | URL non autorisée | Ajoutez l’URL aux Redirect URLs (Étape 4) |
| E-mail de confirmation non reçu | SMTP par défaut limité | Configurez votre SMTP ou désactivez la confirmation pour tester |
| `Email not confirmed` à la connexion | Adresse non confirmée | Ouvrez le lien reçu ou cliquez sur **Renvoyer l’e-mail de confirmation** ; sinon confirmez le compte dans Supabase → Authentication → Users |
| Erreur après avoir changé `.env.local` | Ancien build en cache | Relancez `npm run build` puis redéployez |

## Sécurité

- Ne partagez jamais l’URL complète avec des jetons, ni la clé `service_role`.
- Utilisez une clé publishable par environnement (développement / production) si possible.
- Activez la confirmation d’e-mail et, si disponible, la protection contre les abus (CAPTCHA) dans Supabase Auth.
- Les données de profil et de candidatures sont transmises via la session authentifiée et protégées par RLS : aucun autre utilisateur ne peut les lire.

## Sauvegardes privées (Supabase Storage)

La migration `supabase/migrations/20261119000000_private_backups.sql` crée le bucket
**`aubaine-job-backups`** (non public) et les politiques permettant à chaque utilisateur
de voir et téléverser uniquement les fichiers de son dossier `user_id/`.
Elle a été appliquée au projet de production `rqfmlnxkrnbldcktoeph`. Pour une nouvelle
installation, exécutez-la dans le SQL Editor après la migration initiale.

Dans **Paramètres → Sauvegarder votre espace**, choisissez une phrase secrète personnelle
(au moins 12 caractères), puis cliquez sur **Sauvegarder sur Supabase**. Le profil, les
préférences et les candidatures sont chiffrés dans votre navigateur (AES-256-GCM,
PBKDF2-SHA-256) avant l'envoi. Le site ne stocke pas votre phrase secrète ; si vous la
perdez, la sauvegarde est irrécupérable. Chaque sauvegarde est téléchargeable depuis
la liste de vos sauvegardes privées, ou restaurable directement depuis cette liste après
saisie de la phrase secrète.

La restauration remplace le profil et les préférences, **ajoute** les candidatures du
fichier, et ne supprime aucune candidature existante. Elle demande une confirmation.
