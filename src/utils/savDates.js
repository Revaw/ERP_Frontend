/**
 * @file savDates.js
 * @description Parse des dates de sav_history (chaînes ISO NAÏVES écrites par
 * l'atelier via pymongo, heure locale du PC atelier, sans fuseau).
 *
 * Convention partagée avec le backend (ERP_backend/src/utils/savDates.js) :
 * toute chaîne naïve se parse comme UTC (suffixe Z), pour obtenir la même clé
 * de comparaison que le serveur. Sans ça, le navigateur (Europe/Paris) parsait
 * la chaîne dans SON fuseau alors que l'ancre linked_date_arrivee venait du
 * serveur (UTC) : la jointure ne matchait jamais en production.
 *
 * À n'utiliser que pour COMPARER ; l'affichage garde formatDate (parse local),
 * qui restitue l'heure telle que l'atelier l'a écrite.
 */

/**
 * @param {string|Date} value - Chaîne ISO (naïve ou non) ou Date
 * @returns {number} Timestamp stable inter-machines (NaN si inexploitable)
 */
export function parseSavDateMs(value) {
  if (value instanceof Date) return value.getTime()
  if (typeof value !== 'string') return NaN
  const hasTz = /(Z|[+-]\d{2}:?\d{2})$/.test(value)
  return Date.parse(hasTz ? value : `${value}Z`)
}
