# Pièces détachées — flux réel vu de l'ERP (front)

> Document aligné sur le code de `ERP_Frontend` (v0.8.0, décembre 2026) :
> vues `src/views/Spare-parts/`, `src/views/Admin/` (BOM, locations) et
> formulaire SAV de la fiche batterie. Point d'entrée dans l'app :
> `/dashboard-spareparts` (hub : stocks par entrepôt + outils + espace admin).

## 1. Catalogue (`/spare-parts/list`)

Référentiel des pièces (`spareparts`) :
- Une pièce = **SKU** (clé, non modifiable après création), nom, fournisseur
  (+ lien), unité, délai de livraison (jours), **dernier prix unitaire**
  (alimenté par les mouvements d'entrée, affiché en lecture seule).
- Recherche par nom/SKU, tri alphabétique, export Excel.
- Édition réservée aux admins (superadmin/moderator) : création, modification,
  **désactivation** (soft delete — possible uniquement si les stocks de la
  pièce sont vides partout), **archives** des pièces désactivées avec
  réactivation.

## 2. Lieux de stockage (`/admin/locations`)

Entrepôts (`locations`) : code (ex. REVAW) + nom, création/modification/
désactivation (admin). Le code sert de clé partout : stocks, mouvements,
BOM, intervention SAV.

## 3. Stock par entrepôt (`/stock/list/:location`)

- Une ligne par pièce présente dans l'entrepôt : quantité, **seuil critique**
  (modifiable à la volée par un admin ; ligne et badge en alerte quand
  quantité ≤ seuil), date de dernière mise à jour.
- Compteurs : nombre de références, nombre de stocks critiques.
- Recherche, export Excel, et accès à l'**inventaire** (admin).

Le stock n'est jamais édité directement : il n'évolue que par mouvements.

## 4. Mouvements (`/stock/movement/form` et `/stock/movement/list`)

### Journal append-only
Chaque opération crée un document dans le journal (`sparepartmovements`) ;
rien n'est modifié ni supprimé a posteriori. **Corriger = passer un mouvement
inverse**, avec un commentaire qui explique.

### Saisie d'un mouvement (admin)
Trois modes :
- **Entrée** (`qty` positive) : pièce, emplacement, quantité, **coût total**
  optionnel (saisi en € total, converti par le front en prix unitaire pour le
  backend — met à jour le « dernier prix » du catalogue).
- **Sortie** (`qty` envoyée négative) : pièce, emplacement, quantité.
- **Transfert** : pièce, source, destination (destination ≠ source imposée
  par le formulaire), quantité.

Champs communs : **motif** (entrée/sortie/transfert « manuel »,
« Remplacement SAV » pour une sortie, « Ajustement / correctif inventaire »),
seuil critique optionnel, commentaire, et `createdBy` = username de
l'utilisateur connecté. La recherche de pièce filtre le select par nom/SKU.
Les 10 derniers mouvements s'affichent sous le formulaire en feedback.

### Historique (`/stock/movement/list`)
Journal paginé avec filtres : type (entrées / sorties / transferts), nom de
pièce, **source** (manuel / production / inventaire / SAV), période. Chaque
ligne montre date, pièce, quantité signée (+ prix unitaire éventuel), motif,
localisation (ou « source → destination » pour un transfert), auteur, note.
**Export Excel** (tout l'historique filtré, `all=true`).

## 5. Consommation SAV (depuis la fiche batterie)

Les pièces consommées en SAV ne se saisissent pas dans le module stock mais
dans le **formulaire d'intervention SAV** de la fiche batterie
(`BatterySavForm`) :

- **Combobox de recherche** (nom ou référence, insensible à la casse) ; une
  pièce doit être **sélectionnée dans la liste** — une pièce tapée mais non
  cliquée n'a pas de SKU et **bloque l'enregistrement** (garde-fou : l'ignorer
  en silence sauterait la déduction de stock).
- Mécanique **additive** : chaque enregistrement déduit les lignes saisies
  **en plus** des précédentes. Le formulaire affiche en lecture seule le bloc
  « **Pièces déjà déduites pour ce SAV** » (les `parts_used` de l'intervention
  active) avec un avertissement explicite.
- **Location / BOM résolues à la première saisie de pièces** (décision du
  30/11) : une intervention sans pièces ne consulte aucune BOM et ne fige pas
  de `location`. À la première saisie de pièces, le backend fige la location
  via la BOM **active** du type de batterie — à défaut, la BOM la plus
  récente du type, active ou non ; un type sans aucune BOM est une erreur
  explicite. Le stock est déduit dans cette location.
- **Correction d'une erreur de saisie** : mouvement de stock **manuel
  inverse** (module stock, motif ajustement ou manuel) avec le commentaire
  normalisé « **correction SAV &lt;serial&gt; : &lt;raison&gt;** »,
  retrouvable par recherche dans le journal. Les `parts_used` de
  l'intervention ne sont pas retouchés : c'est accepté.
- Les pièces du passage apparaissent ensuite dans l'historique SAV de la
  fiche et dans `/sav/history`.

## 6. Inventaire (`/inventory/:location`, admin)

- Tableau de toutes les références de l'entrepôt : stock théorique affiché,
  saisie du **stock réel** ligne par ligne (une ligne non saisie = considérée
  juste).
- À la validation (avec confirmation du nombre d'ajustements) : un
  **mouvement de régularisation par écart** (`reason:
  inventory_adjustment`, quantité = réel − théorique, commentaire
  « Inventaire du &lt;date&gt; », `createdBy: inventory_app`), puis
  génération d'un **rapport PDF** complet (SKU, désignation, théorique, réel,
  écart coloré) téléchargé localement.

## 7. Nomenclatures — BOM (`/admin/bom`, admin)

- Une BOM = type de batterie (A, B, C…) + **emplacement de stock** (c'est
  elle qui dit dans quelle location le SAV déduit, cf. §5) + version + liste
  de lignes {pièce, quantité}.
- **Versioning** : créer une BOM désactive automatiquement l'ancienne BOM
  active du même type ; une BOM peut aussi être **remplacée** depuis sa fiche
  (`/admin/bom/:id`) ou désactivée (soft delete, historique conservé, filtre
  « afficher les BOM inactives »).

## 8. Qui écrit quoi (résumé)

| Donnée | Écrite par |
|---|---|
| Catalogue pièces, locations, BOM | Admin ERP (vues dédiées) |
| Mouvements manuels (entrée/sortie/transfert) | Admin ERP (formulaire mouvement) |
| Mouvements SAV | Formulaire d'intervention SAV (fiche batterie) |
| Mouvements d'inventaire | Vue inventaire (régularisations) |
| Mouvements source « production » | Hors front ERP (visibles dans le journal via le filtre source) |
| Stocks (`sparepartstocks`) | Jamais directement : recalculés par les mouvements (seul le seuil critique s'édite) |
