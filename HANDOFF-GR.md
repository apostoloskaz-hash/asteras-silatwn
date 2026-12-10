# Σημείωμα μεταφοράς (για νέα συνεδρία)

## Τι υπάρχει ήδη
- Site Astro με 8 σελίδες (αρχική, νέα, βαθμολογία, αποτελέσματα, χορηγοί, επικοινωνία, 404). Χτίζεται με `npm run build`.
- Scraper ΕΠΣ (`scripts/scrape-eps.mjs`, `league_id=113`, Β΄ Νότιος όμιλος). Τρέχει με `npm run scrape`. Δοκιμάστηκε με τις πραγματικές σελίδες: 7 ομάδες, 17 αποτελέσματα, 25 αγώνες.
- Workflow GitHub Actions κάθε 3 ώρες (`.github/workflows/update-league-data.yml`). Κάνει commit μόνο αν αλλάξουν τα δεδομένα.
- CMS `/admin` (Sveltia CMS) με συλλογές: άρθρα, χορηγοί, στοιχεία συλλόγου. Το login δεν έχει ρυθμιστεί ακόμα.
- README και SETUP-GUIDE-GR.md (οδηγός ρύθμισης βήμα-βήμα στα ελληνικά).

## Στοιχεία συλλόγου
- Χρώματα: πράσινο και λευκό (placeholder, `src/styles/global.css`).
- Facebook: https://www.facebook.com/p/%CE%91%CF%83%CF%84%CE%AD%CF%81%CE%B1%CF%82-%CE%9D%CE%AD%CF%89%CE%BD-%CE%A3%CE%B9%CE%BB%CE%AC%CF%84%CF%89%CE%BD-61590168133958/
- Instagram: https://www.instagram.com/asteras_neon_silaton/
- Λογότυπο: θα παρθεί από τα social. Δεν υπάρχει ακόμα.
- Domain: `silatafc.gr` (Papaki). Οι nameservers δείχνουν στο Cloudflare.

## Ανοιχτά ζητήματα
1. Το «α.α.» στα αποτελέσματα της ΕΠΣ: δεν είναι γνωστό τι σημαίνει.
2. Ο αγώνας 29/11 ΑΣΤΕΡΑΣ – ΑΝΑΓΕΝΝΗΣΗ είναι στο πρόγραμμα χωρίς αποτέλεσμα, ενώ η ημερομηνία έχει περάσει. Κρύβεται από τη σελίδα αποτελεσμάτων.
3. Login CMS: χρειάζεται Cloudflare Worker και GitHub App (η επίσημη τεκμηρίωση του Worker). Η εναλλακτική Sveltia CMS Additions δεν έχει διαβαστεί, γιατί το sveltiacms.app δεν είναι προσβάσιμο από το περιβάλλον. Απαιτεί έγκριση στο δίκτυο.
4. Instagram: δεν έχει ξεκινήσει. Πρέπει πρώτα να ελεγχθεί η επίσημη τεκμηρίωση της Meta (Instagram API με Instagram Login). Ο λογαριασμός πρέπει να γίνει Professional. Το token ανανεώνεται αυτόματα με PAT στα GitHub Secrets (απόφαση χρήστη: ναι).
5. Ο κώδικας δεν έχει ανέβει στο GitHub. Το repository `asteras-silatwn` δεν έχει δημιουργηθεί.

## Προτιμήσεις χρήστη
- Απαντήσεις στα ελληνικά, σύντομες, με αριθμημένα βήματα για χειροκίνητες ενέργειες.
- Να ρωτάς πριν από κάθε απόφαση που κοστίζει χρήματα ή είναι δύσκολο να αναιρεθεί.
- Το site πρέπει να είναι 100% δωρεάν. Το μόνο κόστος είναι το domain.
- Κείμενα κώδικα σχολίων στα αγγλικά.

## Preview (δοκιμαστική έκδοση)
- Οι αλλαγές γίνονται πρώτα σε ξεχωριστό branch. Το Cloudflare (Builds for preview branches) χτίζει από αυτό ένα preview link `*.apostolis-kaz.workers.dev`.
- Στο live site (`silatafc.gr`) πάει μόνο ό,τι μπει στο `main`.
- Οι ώρες στα Deployments του Cloudflare είναι σε UTC (ώρα Ελλάδας = UTC+2 τον χειμώνα).
