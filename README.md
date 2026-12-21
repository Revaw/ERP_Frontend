# ERP_Frontend — Revaw ERP (front)

Front de l'ERP Revaw : application **desktop Tauri** « Revaw ERP » (Windows),
également lançable **en web pour le développement** (Vite, port 5173). Elle
consomme l'API du repo voisin `ERP_backend` (Express + MongoDB) et couvre le
suivi des batteries (production, SAV, garanties, passeport UE), les pièces
détachées et les devices IoT.

La version de l'application est portée par `src-tauri/tauri.conf.json`
(champ `version`, actuellement 0.8.0) — le `version` de `package.json` n'est
pas maintenu.

## Stack réelle

- **Vue 3** (Composition API, `<script setup>`) + **Vite 7**
- **Pinia 3** (stores `auth`, `theme`, `toast`) et **Vue Router 4**
- **Axios** : client HTTP, header `Authorization: Bearer <JWT>` global,
  intercepteur 401 → déconnexion automatique (configuré dans `src/main.js`)
- **SCSS** (variables + mixins injectées via `vite.config.js`), thème
  clair/sombre (`data-theme`, store `theme`)
- **Font Awesome** (plugin `src/plugins/fontawesome.js`)
- **d3** : courbes mensuelles de la page Statistiques
- **jspdf + jspdf-autotable** : rapport PDF d'inventaire
- **xlsx** : exports Excel (composant `ExportExcelButton`)
- **Tauri 2** + plugins `updater`, `dialog`, `process`, `shell`

## Arborescence `src/`

```
src/
├── main.js            # Bootstrap Vue + Pinia + router + intercepteur Axios 401
├── App.vue            # Layout (sidebar + router-view + toasts) et check updater au lancement
├── config/api.js      # API_BASE_URL = (VITE_API_URL || http://localhost:3000) + /api
├── router/index.js    # Routes + guard global (auth, mot de passe temporaire, rôles)
├── stores/            # auth (token/rôle/scopes), theme (clair/sombre), toast
├── services/          # Un fichier par domaine d'API : batteries, sav, spareParts,
│                      # stock, bom, locations, clients, modele, versions, users,
│                      # devices, heatingPads (lien graphes-devices)
├── views/             # Pages (voir liste ci-dessous) : racine, Batterie-views/,
│                      # Spare-parts/, Admin/
├── components/
│   ├── Structure/     # Sidebar
│   ├── batteries/     # BatteryCard, BatteryDetailsInfo, BatterySavForm,
│   │                  # BatterySavHistory, BatteryResume, BatteryCommentaryForm
│   └── ui/            # Modal, CustomBloc, CustomTag, Loader, Pagination,
│                      # ExportExcelButton, ToastContainer, ButtonBack
├── utils/             # batteryHelpers (statut dérivé, kWh, statuts SAV),
│                      # savDates (parse UTC des dates naïves de sav_history),
│                      # formatDate, stockHelpers, tauri (détection Tauri)
├── plugins/           # fontawesome
└── assets/scss/       # variables, mixins, main.scss
```

## Lancer en développement

Prérequis : Node `^20.19 || >=22.12`, et un `ERP_backend` qui tourne.

```powershell
npm install
npm run dev        # web sur http://localhost:5173
```

Sans configuration, le front vise `http://localhost:3000` (`src/config/api.js`).
Le backend de dev est souvent lancé sur un **port custom** ; dans ce cas il faut
aligner les deux côtés (PowerShell) :

```powershell
# côté ERP_backend (server.js lit process.env.PORT, défaut 3000)
$env:PORT = '4000'; npm run dev

# côté ERP_Frontend
$env:VITE_API_URL = 'http://localhost:4000'; npm run dev
```

Pour la fenêtre desktop en dev : `npm run tauri:dev`.
Lint / format : `npm run lint`, `npm run format`.

## Release, updater

Le build de production (`npm run tauri:build`) et toute la chaîne de
publication (signature intégrée, `latest.json`, upload sur le VPS
`erp-update.revaw.fr`) sont documentés dans **[MAJ.md](./MAJ.md)**. Au lancement,
l'app desktop interroge l'updater Tauri (`App.vue`) et propose la mise à jour
dans une boîte de dialogue ; en mode web (dev) ce check est sauté.

⚠ Build de prod : `VITE_API_URL=https://erp-api.revaw.fr` dans `.env.production`
ou `.env` (hors git). Le build **refuse** de se lancer avec une autre valeur
(garde-fou dans `vite.config.js`, voir MAJ.md).

## Rôles et accès (tels que le front les gère)

- **Connexion** : le login exige le scope `ERP_USER` (store `auth`) ; un compte
  sans ce scope (rôle `graph_user` « Accès graphes », réservé à l'interface de
  supervision) est rejeté. Un mot de passe temporaire force le passage par
  `/change-password` (guard du router).
- **`isAdmin`** = rôle `superadmin` ou `moderator` : édition des pièces,
  mouvements de stock, inventaire, BOM, locations, actions batterie (test,
  annulation, garantie, version), interventions SAV, configuration des devices.
- **`isSuperAdmin`** = rôle `superadmin` : seule route protégée côté router
  (`/admin/users`, `meta: { roles: ['superadmin'] }`) ; édition du référentiel
  clients et comptes d'accès (boutons masqués sinon, verrouillage réel côté
  backend).
- Le reste des vues est accessible à tout utilisateur ERP connecté : le front
  masque les boutons d'édition, le backend fait autorité.

Rôles proposés à la création d'un utilisateur (`AdminUsersView`) : `user`,
`moderator`, `superadmin`, `graph_user` (« Accès graphes » : compte externe
rattaché à une fiche client et limité à l'interface de supervision ; ses
devices visibles se cochent dans la modale — par client entier, grant
dynamique, ou device par device, composant `DeviceAccessPicker`).

## Les vues (cf. `src/router/index.js`)

| Route | Vue | Rôle de la page |
|---|---|---|
| `/login` | LoginView | Connexion (scope ERP_USER requis) |
| `/change-password` | ChangePasswordView | Changement forcé du mot de passe temporaire |
| `/` | HomeView | Tableau de bord : résumé parc + mois, accès rapides, mail de fin de mois |
| `/allBatteries` | ShowAllBatteriesView | Liste paginée des batteries, filtres (statut, période, modèle, client, serial), export |
| `/battery/:serial` | BatterieDetailsView | Fiche batterie complète (infos, passeport, tapis, SAV, garantie, actions) |
| `/sav` | ShowSavBatteriesView | Batteries actuellement en SAV, badges 3 états |
| `/sav/history` | SavHistoryView | Historique de tous les passages SAV (une ligne par passage), filtres, export |
| `/dashboard-spareparts` | DashBoardSParepartsView | Hub pièces détachées : stocks par entrepôt + outils |
| `/spare-parts/list` | SparePartsListView | Catalogue des références (+ archives, édition admin) |
| `/stock/list/:location` | StockListView | Stock d'un entrepôt, seuils critiques, export |
| `/stock/movement/form` | MovementFormView | Saisie d'un mouvement : entrée / sortie / transfert |
| `/stock/movement/list` | MovementListView | Journal paginé des mouvements, filtres, export |
| `/inventory/:location` | InventoryView | Inventaire d'un entrepôt : saisie du réel, régularisations + PDF |
| `/devices` | DevicesView | Devices MQTT (MultiBat uniquement), configuration label/tenant |
| `/devices/pending` | PendingDevicesView | Devices pré-enregistrés pas encore vus sur le broker |
| `/admin/modeles` (+ `/admin/versions`) | ModelesVersionsView | Référentiel produit à onglets : fiches modèles + versions firmware |
| `/admin/modeles/:nom` | AdminModeleDetailsView | Fiche modèle : données du passeport batterie UE 2023/1542 |
| `/admin/clients` | AdminClientsView | Référentiel clients/distributeurs (lecture pour tous) |
| `/admin/clients/:slug` | AdminClientDetailsView | Fiche client : conditions commerciales (garanties), contacts, livraison, comptes d'accès |
| `/admin/bom` et `/admin/bom/:id` | AdminBomView / AdminBomDetailsView | Nomenclatures (BOM) par type de batterie |
| `/admin/locations` | AdminLocationsView | Lieux de stockage |
| `/admin/users` | AdminUsersView | Comptes et rôles (superadmin uniquement) |
| `/stats` | StatsView | Courbes mensuelles stock / expéditions (d3) |

## Documents liés

- [MAJ.md](./MAJ.md) — publier une mise à jour (build, signature, VPS, updater)
- [RAPPORT_WORKFLOW_PRODUCTION.md](./RAPPORT_WORKFLOW_PRODUCTION.md) — cycle de vie batterie vu de l'ERP
- [RAPPORT_WORKFLOW_PRODUCTION_SIMPLIFIED.md](./RAPPORT_WORKFLOW_PRODUCTION_SIMPLIFIED.md) — résumé une page
- [RAPPORT_WORKFLOW_SPARE_PARTS.md](./RAPPORT_WORKFLOW_SPARE_PARTS.md) — flux pièces détachées
