/**
 * @file stockHelpers.js
 * @description Fonctions utilitaires pour l'affichage et la gestion des stocks.
 */

/**
 * Formate l'affichage de la localisation pour un mouvement.
 * Gère les deux cas :
 * 1. Transfert : Affiche "Source → Destination"
 * 2. Simple : Affiche "Lieu unique"
 * * @param {Object} movement - L'objet mouvement de stock
 * @returns {String} Le texte formaté (ex: "REVAW → TOTO" ou "REVAW")
 */
export function getLocationDisplay(movement) {
  if (movement.from_location && movement.to_location) {
    return `${movement.from_location} → ${movement.to_location}`
  }
  return movement.location || '-'
}

/** Libellés français des motifs de mouvement (les codes bruts type
 * sav_replacement ne doivent apparaître nulle part à l'écran ni en export). */
export const REASON_LABELS = {
  manual: 'Manuel',
  production: 'Production',
  sav_replacement: 'Remplacement SAV',
  inventory_adjustment: 'Inventaire',
}

export const reasonLabel = (reason) => REASON_LABELS[reason] || reason

/** Prix formaté (EUR, 2 décimales) — un 3.3333333333333335 legacy ne doit
 * pas s'afficher brut. Renvoie '—' si la valeur est absente. */
export function formatPrice(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(value)
}
