# TODO — prochaines releases

## Prévu pour la prochaine release

- [ ] **Pagination de la page Devices** (les deux onglets, MultiBat et Tapis
  chauffants) : aujourd'hui les listes chargent et affichent tout le parc d'un
  coup (aucune pagination, ni côté front ni côté API `GET /api/devices` /
  `GET /api/heating-pads`). À faire avant que le parc de tapis clients ne
  grossisse — par exemple pagination à partir de 100 lignes, côté serveur de
  préférence (le front graphes et le DeviceAccessPicker consomment les mêmes
  routes). Décidé le 21/12/2026 (release 0.10.0 sortie sans).

## En vrac (non planifié)

- [ ] Icône `['fas','clock']` du bouton « Devices en attente » non enregistrée
  dans `src/plugins/fontawesome.js` → elle ne se rend pas (préexistant).
- [ ] Modale utilisateurs : le bouton Créer est hors du `<form>`, la validation
  HTML native ne joue pas (le backend valide de toute façon).
- [ ] StatsView : `drawChart` ne purge pas les anciens tooltips du graphe de
  flux au resize (divs invisibles qui s'accumulent, sans effet visible).
