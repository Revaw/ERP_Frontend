# Cycle de vie d'une batterie — vu de l'ERP (front)

> Document aligné sur le code de `ERP_Frontend` (v0.8.0, décembre 2026).
> Il décrit ce que l'application montre et permet réellement. Les écritures
> « atelier » (création, test, expédition, entrées/sorties SAV) viennent de
> l'interface de production et arrivent dans MongoDB par sa synchronisation :
> l'ERP les lit, il ne les écrit jamais.

## 1. Répartition des rôles entre systèmes

- **Interface de production (atelier)** : écrit les jalons de vie
  (`TimestampImpression`, `TimestampTestDone`, `TimestampExpedition`), le
  client à l'expédition, et le fait physique SAV (`sav_status`,
  `sav_history[]` avec `date_arrivee` / `date_depart`). Source de vérité.
- **ERP (cette app)** : consultation du parc, et écritures propres à l'ERP :
  intervention SAV technique (`savinterventions`), commentaire, version +
  motif, flags « annulée » / « en test », révocation de garantie,
  référentiels (clients, modèles, versions, BOM, locations, pièces),
  mouvements de stock.
- Règle invariante (audit SAV 30/11) : l'ERP ne touche **jamais**
  `sav_status` ni les entrées de `sav_history` ; ses statuts d'intervention
  ne font qu'habiller l'affichage.

## 2. Statut d'une batterie : un statut DÉRIVÉ

Le front ne lit aucun champ `status` stocké (champ mort, jamais écrit). Le
statut affiché (badge des listes, ligne « Statut » de la fiche) est calculé
par `src/utils/batteryHelpers.js` (`getStatusText`), dans cet ordre de
priorité :

1. `isCanceled` → **Annulée** (rouge)
2. `isInTest` → **En test** (gris)
3. `sav_status` → **SAV** (rouge)
4. `TimestampExpedition` → **Expédiée** (vert)
5. `TimestampTestDone` → **En stock** (bleu)
6. sinon → **En production** (jaune)

La capacité (13 / 12 / 8 kWh) est elle aussi dérivée, par regex sur le
numéro de série (`48v271` / `48v250` / `48v167`).

## 3. Tableau de bord et liste de production

- **Accueil (`/`)** : résumé global (total, expédiées, SAV en cours), mois en
  cours (créées / expédiées, dernière créée), accès rapides, et génération du
  **mail de fin de mois** (récapitulatif des expéditions d'un mois choisi,
  copié au presse-papier).
- **Production (`/allBatteries`)** : liste paginée (cartes), filtres
  combinables — statuts (En production / Expédiée / SAV / En stock / Annulée /
  En test), période d'expédition, modèle (13/12/8 kWh), **client** (liste
  issue du référentiel clients, filtre par slug), numéro de série — et export
  Excel.
- **Statistiques (`/stats`)** : courbes mensuelles stock / expéditions (d3),
  données servies par le backend.

## 4. Fiche batterie (`/battery/:serial`)

### Informations générales
- Numéro de série, **lien passeport** (ouvre
  `https://www.revaw.fr/passport/<serial>/<CodeQr>`, navigateur externe sous
  Tauri).
- **Version** : affichée, modifiable par un admin via un référentiel de
  versions actives, avec motif obligatoire ; chaque changement alimente un
  bloc « Historique des versions » (date, ancienne/nouvelle, motif, auteur).
- Score, Source/Type (spécifiques seconde vie, masqués si absents).
- **Modèle** : lien vers la fiche modèle (données passeport UE).
- **Client** : écrit par l'atelier à l'expédition ; lien vers la fiche client
  (consultable par tous les utilisateurs ERP).
- **Tapis chauffant** : liste des tapis dont le dernier status MQTT annonce ce
  numéro de série (`battery_sn`, publié par les firmwares tapis V0.4+). Chaque
  tapis est un lien vers multibat-interface. Le backend reconnaît aussi le
  **code court écrit par le banc** (ex. `A0096` pour `RW-48v2710096`), pas
  seulement le serial complet. Affichage : « — » = info indisponible (broker
  injoignable), « N/A » = aucun tapis ne signale cette batterie.
- Statut dérivé (cf. §2).

### Dates importantes et garantie
- Impression, fin de test, expédition.
- **Fin de garantie** = date d'expédition + durée de garantie en années. La
  durée (`garantieAns`) est **résolue par le backend via le référentiel
  clients** (croisement `battery.client` × `battery.modele`, conditions
  commerciales de la fiche client). « - » si non expédiée ou condition non
  renseignée ; une garantie de 0 an est une valeur valide.
- **Révocation de garantie** (admin) : bascule `isWarrantyRevoked` avec
  confirmation ; la fiche affiche alors « RÉVOQUÉE » ; rétablissement possible.

### Actions admin
- Mettre en test / sortir du test, annuler / réintégrer la batterie (chaque
  action passe par une modale de confirmation).
- Commentaire libre (ajout/modification).

## 5. SAV : le modèle à 3 états (refonte du 30/11)

La **présence** d'une batterie dans la liste SAV est pilotée par `sav_status`
(fait physique atelier). L'intervention ERP (`savinterventions`) ne fait
qu'habiller l'affichage, avec **trois états** :

| Badge | Signification | Couleur |
|---|---|---|
| **⚠ Sans intervention** | Le passage SAV en cours n'a pas encore de fiche technique dans l'ERP | orange |
| **En cours** | Intervention créée, statut « en cours » | rouge |
| **Réparée** | Intervention clôturée côté ERP (prête à expédier) | vert |

Le statut **« annulée » n'existe plus** (retiré de l'enum au 30/11) : une
intervention créée par erreur se clôture en « réparée » avec un motif
« erreur de SAV ».

La jointure liste/fiche est **stricte par passage** : le backend ne renvoie
l'intervention que si elle est ancrée sur la `date_arrivee` du séjour en
cours (`linked_date_arrivee`). Une batterie revenue une seconde fois ne
réaffiche pas le « Réparée » du passage précédent.

### Liste SAV (`/sav`)
Cartes des batteries en SAV, avec badge 3 états et compteur « Depuis N j »
(jours depuis la dernière arrivée), export Excel, lien vers l'historique.

### Bloc « Statut SAV » de la fiche
Badge 3 états + bouton admin au libellé conditionnel : **« Créer
l'intervention »** si le passage n'en a pas, **« Modifier l'intervention »**
sinon.

### Formulaire d'intervention (`BatterySavForm`)
- Statut : « En cours » ou « Réparée ».
- **Motif obligatoire** (bloqué côté front, refusé aussi côté backend).
- **Pièces utilisées** : combobox de recherche (filtre nom + référence,
  insensible à la casse — remplace le select natif, inutilisable sur un long
  catalogue). **Garde anti-pièce-non-sélectionnée** : une pièce tapée mais
  jamais cliquée dans la liste n'a pas de SKU et bloque l'enregistrement
  (l'ignorer en silence sauterait la déduction de stock).
- **Bloc « Pièces déjà déduites pour ce SAV »** (lecture seule) : rappelle les
  `parts_used` de l'intervention active, avec l'avertissement que toute
  nouvelle ligne sera déduite **en plus** du stock (mécanique additive).
- **Correction d'une erreur de saisie** : pas d'édition des pièces déjà
  déduites — on passe un **mouvement de stock manuel inverse** commenté
  « correction SAV &lt;serial&gt; : &lt;raison&gt; » (retrouvable dans le
  journal) ; `parts_used` n'est pas corrigé, c'est accepté.
- Détail stock/BOM : voir RAPPORT_WORKFLOW_SPARE_PARTS.md §5.

### Historique SAV de la fiche
Fusion de deux sources : le squelette vient de `sav_history` (atelier :
arrivée, départ, durée), enrichi de l'intervention ERP du passage en cours
(motif, statut technique, pièces, localisation). La jointure de dates utilise
`src/utils/savDates.js` : les dates de `sav_history` sont des chaînes ISO
naïves (heure locale du PC atelier) et se parsent **comme UTC** pour matcher
l'ancre serveur — convention partagée avec le backend.

### Historique SAV global (`/sav/history`)
**Une ligne par passage** (entrée `sav_history`), exhaustif par construction,
intervention optionnelle. Colonnes : serial (lien fiche), date d'arrivée,
**date de sortie**, motif, statut avec badges — « ⚠ Sans intervention » et
« ⚠ Expédiée — à clôturer » (batterie sortie alors que l'intervention est
restée « en cours » : l'oubli est rendu visible, jamais corrigé en douce) —
localisation, pièces. Filtres (serial, statut, période d'arrivée), pagination,
export Excel aligné sur les badges.

## 6. Clients et garanties (`/admin/clients`)

Référentiel des distributeurs/revendeurs (chantier de novembre) :
- **Slug définitif** : clé de jointure avec `Battery.client`, `User.tenantId`
  et `Device.tenantId` (+ liste clients de l'UI atelier). Le nom est
  renommable, jamais le slug.
- **Fiche client** : identité, **« Modèles & garanties »** (conditions
  commerciales modèle × garantie en années — c'est de là que découle la fin
  de garantie affichée sur les batteries), contacts, adresses de livraison,
  notes, et **comptes d'accès aux données** (logins `tenantId = slug`,
  accès multibat-interface limité à leurs devices).
- Consultation ouverte à tous les utilisateurs ERP ; édition et comptes
  d'accès réservés au superadmin (masqués sinon, verrouillés côté backend).
- Avertissement affiché dans la fiche : ne pas modifier la garantie d'un
  modèle dont des batteries sont déjà expédiées (effet rétroactif).

## 7. Passeport UE (`/admin/modeles`)

Chantier de novembre (règlement batteries UE 2023/1542) :
- **Fiches modèles** : référentiel produit (ex. RW-48V27113) portant les
  données fixes du passeport ; nom non modifiable (clé d'association des
  batteries), historisation des champs modifiés, désactivation/réactivation
  (jamais de suppression). Écriture superadmin/moderator.
- La page « Modèles & versions » regroupe en onglets les fiches modèles et le
  référentiel des **versions firmware**.
- Sur la fiche batterie : lien « passeport » public
  (`revaw.fr/passport/<serial>/<CodeQr>`) et lien vers la fiche modèle.

## 8. Devices (`/devices` et `/devices/pending`)

- Liste des devices vus sur le broker MQTT : statut configuré/non configuré,
  label, MAC, type, tenant, dernière activité ; lien vers multibat-interface ;
  export.
- **Onglet verrouillé MultiBat** : le champ Type est figé à « MultiBat » (les
  tapis s'identifient seuls via `battery_sn` et ne s'enregistrent pas à la
  main).
- **Tenant via le référentiel clients** : select alimenté par les clients
  (slug), plus de texte libre — une faute de frappe rendrait le device
  invisible pour le compte client. Une valeur héritée hors référentiel reste
  affichée « hors référentiel ».
- Devices en attente : pré-enregistrement (MAC, type multibat/heatingPad,
  label, tenant, notes) avant la première connexion au broker.

## 9. Ce que le front ne fait pas (et ne documente plus)

- Pas de portail prestataire ni de « demandes SAV prestataire » : la
  collection `savrequests` est **archivée** et n'est plus utilisée.
- Pas d'écriture des jalons atelier (création, test, expédition, entrées et
  sorties SAV) ni de clôture automatique d'intervention à l'expédition.
- Pas d'édition rétroactive des pièces d'une intervention (voir §5).
