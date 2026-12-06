# E-mails d'Enkiba (« Mot de passe oublié »)

L'app envoie un **code à 6 chiffres** par e-mail (pas de lien). Le service d'e-mail intégré de
Supabase n'écrit qu'aux membres de l'équipe Supabase et à quelques e-mails par heure : il faut un
service d'envoi. On utilise **Resend** (gratuit jusqu'à 3 000 e-mails par mois).

À faire **sur dev d'abord**, tester, puis **sur la prod**. Personne d'autre que toi ne manipule la clé.

## 1. Resend
1. Crée un compte sur resend.com.
2. **Domains → Add domain** : ajoute ton domaine (ex. `enkiba.km`) et les enregistrements DNS
   demandés chez ton hébergeur, jusqu'à « Verified ». Sans domaine vérifié, Resend n'envoie
   qu'à ta propre adresse (pratique pour un premier test, pas pour les boutiques).
3. **API Keys → Create** : droit « Sending access ». Copie la clé (elle ne s'affiche qu'une fois).

## 2. Supabase (Dashboard du projet)
1. **Authentication → Emails → SMTP Settings** → activer « Custom SMTP » :
   - Sender email : `noreply@<ton domaine>` · Sender name : `Enkiba`
   - Host : `smtp.resend.com` · Port : `465`
   - Username : `resend` · Password : **la clé API Resend**
2. **Authentication → Emails → Templates → Reset password** :
   - Subject : `Votre code Enkiba pour changer de mot de passe`
   - Body : coller le contenu de `recovery.html` (il contient `{{ .Token }}`).
3. **Authentication → Rate Limits** : « emails per hour » à 30 suffit.

## 3. Tester
Dans l'app : Connexion → « Mot de passe oublié ? » → e-mail → code reçu → nouveau mot de passe.
