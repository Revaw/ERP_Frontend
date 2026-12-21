import axios from 'axios'
import { API_BASE_URL } from '@/config/api.js'

const API_URL = `${API_BASE_URL}/heating-pads`

/**
 * Base des liens vers l'interface de visualisation des appareils (graphes-devices,
 * ex multibat-interface sur Render). Routeur en hash : garder « /index.html# ».
 * Utilisée par « Voir ce tapis » (fiche batterie) et le bouton graphes (page Devices).
 */
export const MULTIBAT_UI_BASE = 'https://graphes-devices.revaw.fr/index.html#'

/**
 * Liste des tapis chauffants vus par le broker, enrichis du registre ERP
 * (registered, registry.label / tenantId / notes). Même forme que
 * GET /api/devices pour les MultiBat, la dernière activité étant portée
 * par last_seen (collection devices du broker).
 * Alimente l'onglet « Tapis » de la page Devices.
 */
export async function getAllHeatingPads() {
  const res = await axios.get(API_URL)
  return res.data
}

/**
 * Tapis dont le dernier status annonce ce serial de batterie.
 * Liste vide si aucun tapis ne signale cette batterie (batterie sans tapis,
 * ou tapis en firmware antérieur à V0.4 qui ne publie pas battery_sn).
 *
 * @param {string} serial - Numéro de série de la batterie
 * @returns {Promise<Array<{deviceId, battery_sn, last_status_at, fw_version, battery_comm_ok}>>}
 */
export async function getPadsByBatterySerial(serial) {
  const res = await axios.get(`${API_URL}/by-battery/${encodeURIComponent(serial)}`)
  return res.data
}
