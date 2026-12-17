# Tournée Générale : instructions pour Claude

Jeux à boire multijoueurs : chaque joueur joue sur son téléphone. Le site est en ligne sur
https://gonabricot.github.io/tournee-generale/ (GitHub Pages, branche `main`, dossier racine).
Le propriétaire écrit en français : réponds en français.

## Structure

- `index.html` contient tout le jeu : HTML, CSS et JS, sans étape de build. Ne pas ajouter de bundler.
- `tests/bot.mjs` simule des parties complètes avec Playwright (des bots qui cliquent).

## Architecture (dans `index.html`)

- **Réseau** : PeerJS (CDN jsdelivr) en WebRTC. Le téléphone de l'hôte fait office de serveur : il
  détient l'état `S` et le diffuse en entier à chaque changement (`commit()`). Les clients envoient
  des actions `{t:'act', a:{t:'…'}}` qui sont traitées par `hostAct(pid, a)`.
- **Mode test** : avec `?local` dans l'URL, PeerJS est remplacé par un BroadcastChannel, ce qui
  permet de jouer avec plusieurs onglets sur la même machine.
- **Modes de jeu** : `S.mode` vaut `'tg'` (Tournée Générale) ou `'98'` (Le 98).
  - Tournée Générale : phases `lobby → turn → mg → shop → … → end`.
  - Le 98 : phases `lobby → g98 → auto → end`. L'état est dans `S.g` (deck, mains, total, péage)
    et `S.auto` (l'autoroute).
- **Gorgées** : passer toujours par `drink(pid, n, why, {from, raw})`. Cette fonction applique le
  coefficient du Mood (`scale`), le miroir, le bouclier, la malédiction et le plafond (pas de
  plafond au 98).
- **Garde-fou** : les actions liées à une étape envoient `pk` (clé de phase). L'hôte ignore
  celles dont le `pk` est périmé. Après chaque changement d'étape, appeler `bump()`.
- **Rendu** : `screen()` renvoie `{key, html}`. `#main` n'est reconstruit que si `key` change, ce
  qui protège les saisies et les timers en cours. Les clics passent par délégation via
  `data-a="nomAction"` et l'objet `UI`.
- Les textes affichés viennent de l'état ou des joueurs : toujours les passer par `esc()`.

## Procédure de mise à jour (y compris depuis le téléphone, sans navigateur)

1. Ajouter le dépôt avec `add_repo` (`gonabricot/tournee-generale`, accès `push`), le cloner, puis
   modifier `index.html`.
2. Vérifier la syntaxe :
   `node -e "const s=require('fs').readFileSync('index.html','utf8');new Function(s.match(/<script>\n\{([\s\S]*)\}\n<\/script>/)[1])"`
3. Lancer les tests (Playwright et Chrome sont présents dans l'espace de travail) :
   ```
   ln -sf /opt/npm-tools/node_modules node_modules   # si besoin
   python3 -m http.server 8765 &                     # à la racine du dépôt
   N=3 node tests/bot.mjs                            # Tournée Générale
   N=3 MODE=98 COP=1 node tests/bot.mjs              # Le 98 avec copilote
   ```
   Le test doit finir sur `phase final end` avec `ERRORS 0`. Des lignes `FORCE` isolées pendant
   une distribution, c'est le bot qui clique au hasard, pas un bug.
4. Commit, puis `git push origin main` (`-c push.negotiate=true` si le clone est superficiel).
   GitHub Pages redéploie tout seul en 1 à 2 minutes. Si un navigateur est disponible, vérifier
   sur le site (vider le cache avec `?v=N`). WebFetch ne voit pas le contenu rendu par le JS.
5. Ne jamais committer `node_modules`.
