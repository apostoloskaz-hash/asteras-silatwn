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

Το Cloudflare Web Analytics είναι ήδη ενεργό για το silatafc.gr (δωρεάν, χωρίς cookies, δεν χρειάζεται banner).

**Ε1. Μία φορά:** στο Cloudflare: **Analytics & Logs** → **Web Analytics** → στο `silatafc.gr` πάτα **Manage site** και διάλεξε **Enable** (όχι το «Enable, excluding visitor data in the EU»). Αλλιώς δεν μετριούνται οι επισκέπτες από Ελλάδα και Ευρώπη.
**Ε2. Για να δεις νούμερα:** **Analytics & Logs** → **Web Analytics** → `silatafc.gr`. Βλέπεις επισκέψεις (Visits), προβολές σελίδων (Page views), ποιες σελίδες, από ποια χώρα, κινητό ή υπολογιστή. Πάνω δεξιά αλλάζεις περίοδο (24 ώρες, 7 μέρες, 30 μέρες).
**Ε3. Από κινητό:** ανοίγεις το dash.cloudflare.com στον browser του κινητού και κάνεις τα ίδια. Βάλε το σε σελιδοδείκτη ή «Προσθήκη στην αρχική οθόνη».
**Ε4.** Για να δώσεις πρόσβαση σε άλλο μέλος: **Manage account** → **Members** → **Invite**, με ρόλο *Analytics* ή *Read*.

## Ε2. Φόρμα επικοινωνίας (σελίδα Επικοινωνία)

Η φόρμα στέλνει τα μηνύματα στο **asterasneonsilaton@gmail.com** από τον αποστολέα «silatafc.gr» (noreply@silatafc.gr), με θέμα «Μήνυμα από silatafc.gr: <όνομα>». Με «Απάντηση» στο Gmail απαντάς κατευθείαν στον επισκέπτη. Ο κώδικας είναι στο `worker/index.js`, η προστασία από spam είναι κρυφό πεδίο-παγίδα και έλεγχος χρόνου.

**Μία φορά στο Cloudflare:**
1. **silatafc.gr** → **Email** → **Email Routing** → **Get started / Enable**. Πάτα **Add records and enable** για να μπουν αυτόματα οι εγγραφές DNS.
2. **Destination addresses** → **Add destination address** → `asterasneonsilaton@gmail.com`.
3. Άνοιξε το Gmail του συλλόγου και πάτα το link επιβεβαίωσης από το Cloudflare.
4. Στείλε ένα δοκιμαστικό μήνυμα από τη σελίδα Επικοινωνία. Αν δεν έρθει, κοίτα και στα Ανεπιθύμητα (Spam) και σημείωσέ το «Όχι ανεπιθύμητο».

## ΣΤ. Domain (όταν το αγοράσεις)

**ΣΤ1.** Αγοράζεις το domain (π.χ. από έναν ελληνικό registrar). Εσύ αποφασίζεις και πληρώνεις.
**ΣΤ2.** Στο Cloudflare Pages → το project → **Custom domains** → **Set up a custom domain** → γράφεις το domain.
**ΣΤ3.** Ακολούθησε τις οδηγίες για τις εγγραφές DNS. Μου λες το domain και αλλάζω τη διεύθυνση στον κώδικα.

## Ζ. Λογότυπο

Το λογότυπο θα το πάρεις από τη σελίδα Facebook ή το προφίλ Instagram του συλλόγου, στη μεγαλύτερη διαθέσιμη ανάλυση. Αν έχεις, προτίμησε το αρχείο του λογότυπου αντί για τη φωτογραφία προφίλ. Ανέβασέ το στο repository στη διαδρομή `public/images/logo.png` (ή πες μου να το βάλω εγώ).

## Facebook αυτόματα (τελευταία ανάρτηση)

Η τελευταία ανάρτηση της σελίδας Facebook του συλλόγου τραβιέται αυτόματα 3 φορές τη μέρα μέσω του επίσημου Facebook Graph API (χωρίς scraping) και εμφανίζεται στην αρχική. Χρειάζεται μία φορά ρύθμιση, από λογαριασμό που είναι **διαχειριστής της σελίδας**:

1. **Εφαρμογή Meta:** μπες στο https://developers.facebook.com/apps → **Create app**. Στη χρήση (use case) διάλεξε κάτι σαν **"Manage everything on your Page"** (διαχείριση σελίδας). Δεν χρειάζεται έγκριση από τη Meta, γιατί η εφαρμογή διαβάζει μόνο τη δική σου σελίδα.
2. **Προσωρινό token:** άνοιξε το **Graph API Explorer** (https://developers.facebook.com/tools/explorer). Πάνω δεξιά διάλεξε την εφαρμογή σου. Στα **Permissions** πρόσθεσε `pages_show_list` και `pages_read_engagement` και πάτα **Generate Access Token**. Στο παράθυρο του Facebook επίλεξε τη σελίδα του συλλόγου.
3. **Token μεγάλης διάρκειας:** αντίγραψε το token, άνοιξε το **Access Token Debugger** (https://developers.facebook.com/tools/debug/accesstoken), επικόλλησέ το, πάτα **Debug** και κάτω πάτα **Extend Access Token**. Αντίγραψε το νέο token.
4. **Token της σελίδας (δεν λήγει):** γύρνα στο Graph API Explorer, βάλε στο πεδίο Access Token το νέο token, γράψε στο πεδίο του ερωτήματος `me/accounts` και πάτα **Submit**. Στο αποτέλεσμα βρες τη σελίδα του συλλόγου και αντίγραψε το δικό της `access_token`. Αυτό είναι το token της σελίδας. Επειδή φτιάχτηκε από token μεγάλης διάρκειας, κανονικά δεν λήγει.
5. **Μυστικό στο GitHub:** στο repository → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**. Όνομα: `FB_PAGE_TOKEN`, τιμή: το token της σελίδας.
6. **Δοκιμή:** στο **Actions** → **Update Facebook post** → **Run workflow**. Αν γίνει πράσινο, σε λίγα λεπτά η ανάρτηση εμφανίζεται στην αρχική.

**Προσοχή:** το token σταματά να δουλεύει αν αλλάξεις κωδικό στο Facebook, αν πάψεις να είσαι διαχειριστής της σελίδας ή αν αφαιρέσεις την εφαρμογή. Τότε το site κρατά την τελευταία ανάρτηση, το run στο GitHub δείχνει σφάλμα, και επαναλαμβάνεις τα βήματα 2 έως 5. Μην δώσεις ποτέ το token σε κανέναν και μην το γράψεις σε αρχείο του repository.

Η ώρα εκτέλεσης είναι στο αρχείο `.github/workflows/update-facebook.yml`. Χωρίς token η εκτέλεση απλώς παραλείπεται (πράσινη, χωρίς σφάλμα).

**Χειροκίνητη ανάρτηση από το `/admin`:** στο `/admin` → "Τελευταία ανάρτηση Facebook" μπορείς να βάλεις ανάρτηση με το χέρι και δεν χάνεται:
- Αν ανοίξεις το **"Κράτα αυτή την ανάρτηση"**, η αυτόματη λήψη δεν την αλλάζει ποτέ, μέχρι να το κλείσεις.
- Αν το αφήσεις κλειστό, η αυτόματη λήψη την αλλάζει μόνο όταν ανέβει στο Facebook ανάρτηση με **νεότερη ημερομηνία** από αυτή που έγραψες.
