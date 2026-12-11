# Οδηγός ρύθμισης (βήμα-βήμα)

Κάνε τα βήματα με τη σειρά. Μην προχωράς στο επόμενο αν το τρέχον δεν έχει ολοκληρωθεί.
Τα ονόματα κουμπιών στα sites αλλάζουν συχνά. Αν δεις κάτι διαφορετικό, πες μου το και θα σε καθοδηγήσω.

## Α. GitHub

**Α1.** Μπες στο https://github.com και φτιάξε δωρεάν λογαριασμό (αν δεν έχεις).

**Α2.** Πάνω δεξιά πάτα **+** → **New repository**.

**Α3.** Συμπλήρωσε:
- Repository name: `asteras-silatwn`
- Visibility: **Private** (ιδιωτικό)
- Μην τικάρεις τίποτα άλλο. Πάτα **Create repository**.

**Α4.** Ανέβασε τα αρχεία του site. Ο απλός τρόπος είναι από το **uploading an existing file** στη νέα σελίδα. Ο φάκελος `.github` είναι κρυφός και μπορεί να μην ανέβει. Αν συμβεί αυτό, πες μου και θα το ανεβάσω εγώ με άλλο τρόπο.

## Β. Cloudflare Pages (φιλοξενία)

**Β1.** Φτιάξε δωρεάν λογαριασμό στο https://dash.cloudflare.com.

**Β2.** Στο αριστερό μενού: **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.

**Β3.** Επίλεξε GitHub, δώσε άδεια στο Cloudflare και διάλεξε το repository `asteras-silatwn`.

**Β4.** Ρυθμίσεις build:
- Framework preset: **Astro**
- Build command: `npm run build`
- Build output directory: `dist`
- Environment variable: όνομα `NODE_VERSION`, τιμή `22`

**Β5.** Πάτα **Save and Deploy**. Μετά από λίγα λεπτά θα έχεις διεύθυνση σαν `asteras-silatwn.pages.dev`. Άνοιξέ την και έλεγξε ότι φαίνεται η σελίδα.

**Β6.** Κάθε φορά που αλλάζει κάτι στο GitHub (άρθρο ή αποτελέσματα), το Cloudflare ξαναχτίζει το site μόνο του.

## Γ. Σύνδεση του /admin (CMS)

Για το login χρειάζεται ένας μικρός βοηθός (Worker) στο Cloudflare και μια εφαρμογή στο GitHub. Αυτό είναι το πιο τεχνικό κομμάτι. Επειδή οι οδηγίες του εργαλείου αλλάζουν, θα τις επιβεβαιώσω μαζί σου την ώρα της ρύθμισης.

**Γ1.** Ανοίγεις το Worker στο Cloudflare (**Workers & Pages** → **Create** → **Worker**) και τον κάνεις deploy με τον κώδικα του `sveltia-cms-auth` (https://github.com/sveltia/sveltia-cms-auth). Θα πάρεις διεύθυνση σαν `https://sveltia-cms-auth.<όνομα>.workers.dev`. Κράτα την.

**Γ2.** Στο GitHub φτιάχνεις εφαρμογή για το login (**Settings** → **Developer settings** → **GitHub Apps** → **New GitHub App**), με:
- Callback URL: `<η διεύθυνση του Worker>/callback`
Το εργαλείο θέλει **GitHub App** (όχι απλή OAuth App). Θα σου δώσω τα ακριβή πεδία όταν φτάσουμε εκεί.

**Γ3.** Από το GitHub App παίρνεις **Client ID** και **Client secret**. Τα βάζεις στο Worker ως μεταβλητές:
- `GITHUB_CLIENT_ID`
- `GITHUB_CLIENT_SECRET` (τικ στο "Secret")
- `ALLOWED_DOMAINS` = η διεύθυνση του site σου (π.χ. `asteras-silatwn.pages.dev`)

**Γ4.** Στο αρχείο `public/admin/config.yml` του project, βάλε τη διεύθυνση του Worker στο `base_url`, και το `repo` σου (`όνομα-χρήστη/asteras-silatwn`).

**Γ5.** Άνοιξε `https://η-διεύθυνση-του-site/admin` και δοκίμασε σύνδεση.

**Σημείωση:** Υπάρχει και νεότερη επιλογή του ίδιου εργαλείου (**Sveltia CMS Additions**) που λέει ότι είναι δωρεάν και έχει οδηγό ρύθμισης. Δεν μπόρεσα ακόμα να διαβάσω τις οδηγίες της. Αν θέλεις να την εξετάσω, χρειάζεται να επιτρέψεις την πρόσβαση στο `sveltiacms.app`.

## Δ. Πρόσβαση για νέα μέλη

Κάθε μέλος που θα ανεβάζει άρθρα χρειάζεται:
1. Λογαριασμό στο github.com.
2. Πρόσκληση στο repository: **Settings** → **Collaborators** → **Add people** → όνομα → **Write**.

Η αναλυτική διαδικασία είναι στο README, ενότητα 3.

## Ε. Στατιστικά επισκεπτών (μόνο για τους διαχειριστές)

**Ε1.** Στο Cloudflare: **Analytics & Logs** → **Web Analytics** → **Add a site**.
**Ε2.** Διάλεξε το `asteras-silatwn.pages.dev` (ή το domain σου όταν μπει). Για Pages, το Cloudflare μπορεί να το ενεργοποιήσει αυτόματα.
**Ε3.** Τα στατιστικά βλέπονται μόνο όταν είσαι συνδεδεμένος στο Cloudflare. Για να δώσεις πρόσβαση σε άλλο μέλος: **Manage account** → **Members** → **Invite**, με ρόλο *Analytics* ή *Read*.

## ΣΤ. Domain (όταν το αγοράσεις)

**ΣΤ1.** Αγοράζεις το domain (π.χ. από έναν ελληνικό registrar). Εσύ αποφασίζεις και πληρώνεις.
**ΣΤ2.** Στο Cloudflare Pages → το project → **Custom domains** → **Set up a custom domain** → γράφεις το domain.
**ΣΤ3.** Ακολούθησε τις οδηγίες για τις εγγραφές DNS. Μου λες το domain και αλλάζω τη διεύθυνση στον κώδικα.

## Ζ. Λογότυπο

Το λογότυπο θα το πάρεις από τη σελίδα Facebook ή το προφίλ Instagram του συλλόγου, στη μεγαλύτερη διαθέσιμη ανάλυση. Αν έχεις, προτίμησε το αρχείο του λογότυπου αντί για τη φωτογραφία προφίλ. Ανέβασέ το στο repository στη διαδρομή `public/images/logo.png` (ή πες μου να το βάλω εγώ).

## Instagram αυτόματα (τελευταία ανάρτηση)

Η ανάρτηση τραβιέται αυτόματα κάθε μέρα μέσω του επίσημου Instagram API (χωρίς scraping). Χρειάζεται μία φορά ρύθμιση:

1. **Λογαριασμός Instagram:** ο λογαριασμός του συλλόγου πρέπει να είναι **Professional** (Business ή Creator). Ρύθμιση: Ρυθμίσεις → Λογαριασμός → Εναλλαγή σε επαγγελματικό λογαριασμό.
2. **Εφαρμογή Meta:** μπες στο https://developers.facebook.com/apps → **Create app** → τύπος **Business**. Πρόσθεσε το προϊόν **Instagram** (Instagram API με Instagram Login) και πρόσθεσε τον λογαριασμό του συλλόγου στους δοκιμαστικούς χρήστες (tester), αποδεχόμενος την πρόσκληση από το Instagram.
3. **Token:** στην ενότητα του Instagram API της εφαρμογής, πάτα **Generate token** για τον λογαριασμό του συλλόγου. Αντίγραψε το **long-lived** token.
4. **Μυστικό στο GitHub:** στο repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Όνομα: `IG_ACCESS_TOKEN`, τιμή: το token.
5. **Δοκιμή:** στο **Actions** → **Update Instagram post** → **Run workflow**. Αν πετύχει, η τελευταία ανάρτηση εμφανίζεται στην αρχική.

**Προσοχή:** το token λήγει μετά από περίπου **60 μέρες**. Κάθε ~50 μέρες φτιάξε νέο token (βήμα 3) και ενημέρωσε το μυστικό (βήμα 4). Αν λήξει, η ιστοσελίδα κρατά την τελευταία ανάρτηση που υπάρχει, και το run στο GitHub δείχνει σφάλμα.

Το κουμπί "Run workflow" και η ώρα εκτέλεσης είναι στο αρχείο `.github/workflows/update-instagram.yml`. Χωρίς token η εκτέλεση απλώς παραλείπεται (πράσινη, χωρίς σφάλμα).

**Χειροκίνητη ανάρτηση από το `/admin`:** στο `/admin` → "Τελευταία ανάρτηση Instagram" μπορείς να βάλεις ανάρτηση με το χέρι και δεν χάνεται:
- Αν ανοίξεις το **"Κράτα αυτή την ανάρτηση"**, η αυτόματη λήψη δεν την αλλάζει ποτέ, μέχρι να το κλείσεις.
- Αν το αφήσεις κλειστό, η αυτόματη λήψη την αλλάζει μόνο όταν ανέβει στο Instagram ανάρτηση με **νεότερη ημερομηνία** από αυτή που έγραψες.
