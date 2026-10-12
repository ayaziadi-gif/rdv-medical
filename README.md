# RDV Médical — prise de rendez-vous en ligne avec SMS

Application web pour un cabinet médical (plusieurs praticiens) :

- **Patients** : réservation en ligne en 3 étapes (praticien, créneau, coordonnées), sans compte. Ils reçoivent un **SMS de confirmation** avec un lien personnel pour **annuler ou déplacer** leur rendez-vous, puis un **SMS de rappel** avant la consultation.
- **Secrétariat** : agenda du jour par praticien, saisie de rendez-vous par téléphone, statuts (venu / absent), déplacement et annulation avec SMS automatique, fiches patients, journal des SMS avec renvoi des échecs.
- **Administrateur** : praticiens, horaires hebdomadaires, congés, délais (rappel, annulation, ouverture), textes des SMS avec aperçu et nombre de SMS facturés, comptes du secrétariat.

Stack : Next.js 15 (App Router, Server Actions) · TypeScript · PostgreSQL · Drizzle ORM · Luxon (fuseaux horaires).

---

## Démarrage rapide (développement)

Prérequis : Node.js 20+ et PostgreSQL 14+.

```bash
npm install
cp .env.example .env          # puis renseigner DATABASE_URL, AUTH_SECRET, CRON_SECRET
npm run db:migrate            # crée les tables
npm run db:seed               # compte admin + 3 praticiens de démonstration
npm run dev                   # http://localhost:3000
```

- Site patient : `http://localhost:3000`
- Secrétariat : `http://localhost:3000/admin` — compte de démo `admin@cabinet.tn` / `admin1234`
  (personnalisable : `ADMIN_EMAIL=… ADMIN_PASSWORD=… npm run db:seed`). **Changez-le avant la mise en ligne.**

Avec `SMS_PROVIDER=console` (par défaut), aucun SMS n'est réellement envoyé : le texte s'affiche dans le terminal et dans le journal SMS de l'admin.

## Mise en production avec Docker

```bash
cp .env.example .env     # APP_URL, AUTH_SECRET, CRON_SECRET, SMS_* …
docker compose up -d --build
docker compose exec app npx tsx scripts/seed.ts   # première fois seulement
```

Le fichier `docker-compose.yml` lance PostgreSQL, l'application (migrations appliquées au démarrage) et un petit service `cron` qui déclenche l'envoi des rappels toutes les 10 minutes. Placez un reverse proxy HTTPS (Caddy, Nginx, Traefik) devant le port 3000 : **le cookie de session exige HTTPS en production**.

Sans Docker : `npm run build && npm run db:migrate && npm start`, puis planifiez les rappels (voir ci-dessous).

## SMS

### Choisir le fournisseur

`SMS_PROVIDER` dans `.env` :

| Valeur | Usage | Variables |
|---|---|---|
| `console` | Développement / démo, rien n'est envoyé | — |
| `twilio` | Twilio (international) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` (numéro ou `MG…` Messaging Service) |
| `http` | N'importe quelle passerelle HTTP (opérateur ou agrégateur local) | `SMS_HTTP_URL`, `SMS_HTTP_METHOD`, `SMS_HTTP_HEADERS`, `SMS_HTTP_BODY`, `SMS_SENDER` |

Exemple de passerelle HTTP en JSON :

```env
SMS_PROVIDER="http"
SMS_HTTP_URL="https://api.mon-fournisseur.tn/v1/sms"
SMS_HTTP_HEADERS='{"Authorization":"Bearer MA_CLE"}'
SMS_HTTP_BODY='{"to":"{to}","message":"{message}","sender":"{sender}"}'
SMS_SENDER="CABINET"
```

Exemple en GET (paramètres dans l'URL) :

```env
SMS_HTTP_METHOD="GET"
SMS_HTTP_URL="https://gateway.exemple.tn/send?key=XXX&to={to}&text={message}&from={sender}"
SMS_HTTP_BODY=""
```

Pour un fournisseur avec une API particulière, ajoutez une implémentation de `SmsProvider` dans `src/lib/sms/providers.ts` (une méthode `send(to, body)`) et enregistrez-la dans `getProvider()`.

### Fonctionnement

- Chaque SMS est d'abord **enregistré** (table `sms_messages`), puis envoyé avec **3 tentatives**. Un échec n'empêche jamais la réservation ; il apparaît dans *SMS → Échecs* avec le message d'erreur et un bouton *Renvoyer*.
- Les numéros sont normalisés au format international (`+216…`). L'indicatif par défaut est `DEFAULT_COUNTRY_CODE`.
- Un patient peut refuser les SMS (case sur sa fiche) : plus aucun message ne lui est envoyé.
- Les textes se modifient dans *Paramètres*. L'aperçu indique le nombre de SMS facturés : é, è, à restent dans l'alphabet standard (160 caractères), mais ê, ô, ç ou un emoji font passer le message à 70 caractères par SMS.

### Rappels

Les rappels partent `reminderHoursBefore` heures avant le rendez-vous (24 h par défaut). Il faut appeler régulièrement (toutes les 10–15 min) **l'une** de ces deux commandes :

```bash
# 1. Par HTTP (cron système, cron du serveur, ou service de cron en ligne)
curl -H "Authorization: Bearer $CRON_SECRET" https://rdv.mon-cabinet.tn/api/cron/reminders

# 2. En ligne de commande sur le serveur
npm run reminders
```

Exemple de crontab : `*/10 * * * * curl -fsS -H "Authorization: Bearer XXX" https://rdv.mon-cabinet.tn/api/cron/reminders`

Garanties : un rappel n'est **jamais envoyé deux fois** (réservation atomique en base, même si deux exécutions tournent en même temps) ; un rendez-vous déplacé reçoit un nouveau rappel ; un rendez-vous réservé il y a moins de 2 h attend avant de recevoir son rappel (le patient vient d'avoir sa confirmation). Le secrétariat peut aussi envoyer un rappel immédiatement depuis l'agenda.

## Règles de réservation

- Les créneaux sont calculés à partir des **horaires hebdomadaires** du praticien (plusieurs plages par jour, ex. 08:30–12:30 et 14:00–17:30), de la **durée de créneau**, des **congés** et des rendez-vous existants.
- Fuseau horaire du cabinet : `APP_TIMEZONE` (défaut `Africa/Tunis`). Les dates sont stockées en UTC.
- Pas de créneau proposé à moins d'une heure ; réservation ouverte sur `bookingWindowDays` jours.
- **Pas de double réservation** : verrou par praticien pendant la transaction + index unique en base. Si deux patients valident le même créneau au même moment, un seul passe ; l'autre voit « Ce créneau vient d'être pris ».
- Annulation / déplacement en ligne possible jusqu'à `cancelLimitHours` heures avant ; ensuite le patient est invité à appeler.
- Le secrétariat peut forcer un horaire hors grille (case « hors horaires »), jamais un chevauchement.

## Sécurité

- Mots de passe hachés (bcrypt), session signée (JWT HS256) dans un cookie `httpOnly`, vérifiée par le middleware **et** dans chaque page / action.
- Deux rôles : *Administrateur* (paramètres, praticiens, comptes) et *Secrétariat* (agenda, patients, SMS).
- Lien de gestion patient : jeton aléatoire de 144 bits, page non indexée, numéro de téléphone masqué.
- Limitation de débit sur la connexion et la réservation, champ piège anti-robots, validation des entrées (zod).
- Le limiteur est en mémoire : suffisant pour une instance ; utilisez Redis si vous en lancez plusieurs.

## Structure

```
src/
  app/
    page.tsx                  Réservation patient
    r/[token]/                Page de gestion du RDV (lien SMS)
    admin/login/              Connexion
    admin/(app)/              Agenda, nouveau RDV, patients, praticiens, SMS, paramètres
    api/slots/                Créneaux libres (JSON)
    api/cron/reminders/       Déclenchement des rappels
    actions/                  Server Actions (patient, admin, auth)
  db/schema.ts                Schéma PostgreSQL (Drizzle)
  lib/
    appointments.ts           Réserver, déplacer, annuler, notifier
    slots.ts                  Calcul des créneaux (fonction pure)
    reminders.ts              Envoi des rappels
    sms/                      Fournisseurs, modèles, envoi + journal, segments
    phone.ts, time.ts, auth.ts, settings.ts
drizzle/                      Migrations SQL
scripts/                      migrate, seed, send-reminders
tests/                        Tests unitaires + intégration PostgreSQL
```

## Tests

```bash
npm test                                   # tests unitaires
TEST_DATABASE_URL=postgresql://…/rdv_test npm test   # + tests d'intégration (base dédiée, VIDÉE à chaque lancement)
```

Les tests d'intégration couvrent : confirmation par SMS, refus du double, réservations simultanées, horaires hors grille, rappel unique même en exécutions parallèles, déplacement / annulation, refus des SMS.

## Modifier le schéma

1. Éditer `src/db/schema.ts`
2. `npm run db:generate` (crée une migration SQL dans `drizzle/`)
3. `npm run db:migrate`

## Pistes d'évolution

- Réponse SMS « ANNULER » (webhook entrant du fournisseur)
- Liste d'attente : proposer par SMS un créneau qui se libère
- Rappel e-mail en complément, export CSV, statistiques d'absentéisme
- Interface en arabe (les textes sont centralisés dans les composants)
