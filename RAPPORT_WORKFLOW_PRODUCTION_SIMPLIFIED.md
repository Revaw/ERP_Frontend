# Cycle de vie batterie — résumé une page

> Version courte de [RAPPORT_WORKFLOW_PRODUCTION.md](./RAPPORT_WORKFLOW_PRODUCTION.md)
> (qui fait foi pour le détail). Aligné sur le code v0.8.0, décembre 2026.

## Qui écrit quoi

- **L'atelier** (interface de production) écrit les jalons : création
  (impression), fin de test, expédition, client, entrées/sorties SAV
  (`sav_status`, `sav_history`). L'ERP ne touche jamais à ces champs.
- **L'ERP** écrit ses données propres : intervention SAV technique,
  commentaire, version (+ motif), flags « annulée » / « en test »,
  révocation de garantie, référentiels (clients, modèles, versions, BOM,
  pièces, lieux de stockage), mouvements de stock.

## Le parcours d'une batterie dans l'ERP

1. **En production** — créée par l'atelier, aucune date de test.
2. **En stock** — test effectué (`TimestampTestDone`).
3. **Expédiée** — `TimestampExpedition` + client ; la fin de garantie =
   expédition + durée issue des **conditions commerciales de la fiche client**
   (modèle × garantie en années).
4. **SAV** (éventuel) — tant que `sav_status` est vrai (fait physique
   atelier).

Deux états transverses posés depuis l'ERP : **Annulée** et **En test**.
Le statut affiché est toujours **dérivé** de ces dates et flags (dans cet
ordre de priorité : annulée, en test, SAV, expédiée, en stock, en
production) — aucun champ « status » stocké n'est utilisé.

## SAV : 3 états (plus de statut « annulée »)

La liste `/sav` montre les batteries dont `sav_status` est vrai, habillées par
l'intervention ERP du **passage en cours** :

- **⚠ Sans intervention** (orange) : pas encore de fiche technique ;
- **En cours** (rouge) : intervention ouverte ;
- **Réparée** (vert) : traitée, prête à expédier (la sortie reste un scan
  atelier).

Le formulaire d'intervention impose un **motif**, propose une **recherche de
pièces** (une pièce doit être sélectionnée dans la liste, sinon
l'enregistrement est bloqué), affiche les **pièces déjà déduites** (chaque
enregistrement déduit EN PLUS), et une erreur se corrige par **mouvement de
stock manuel inverse** commenté « correction SAV &lt;serial&gt; ».

`/sav/history` liste **tous les passages** (une ligne par entrée atelier,
avec **date de sortie**) et signale « ⚠ Sans intervention » et « ⚠ Expédiée —
à clôturer ».

## Le reste en une ligne chacun

- **Fiche batterie** : infos, lien passeport public, version + historique,
  tapis chauffant appairé (lien multibat-interface, code court du banc type
  A0096 reconnu côté backend), garantie, SAV, commentaire, actions admin.
- **Clients** (`/admin/clients`) : référentiel distributeurs, slug définitif,
  garanties par modèle, comptes d'accès (édition superadmin).
- **Modèles** (`/admin/modeles`) : fiches passeport UE 2023/1542 + versions
  firmware.
- **Devices** (`/devices`) : MultiBat uniquement, tenant choisi dans le
  référentiel clients.
- **Accès** : scope `ERP_USER` obligatoire ; `superadmin`/`moderator` =
  admin ; `/admin/users` réservé au superadmin.

Il n'y a **plus** de portail prestataire ni de « demandes SAV » dans ce
front (collection `savrequests` archivée).
