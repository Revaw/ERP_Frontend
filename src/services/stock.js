/**
 * @file stock.js
 * @description Fonctions utilitaires pour l'affichage et la gestion des stocks.
 */
import axios from 'axios'
import { API_BASE_URL } from '@/config/api.js'

const API_URL = `${API_BASE_URL}/stocks`

/**
 * Régularisation d'inventaire transactionnelle : envoie les COMPTAGES RÉELS
 * d'un emplacement en une seule requête. Le backend relit le théorique dans
 * la transaction, calcule les écarts et crée tous les mouvements d'un bloc
 * (tout ou rien) — fini les N createMovement en Promise.all dont un échec
 * au milieu laissait des régularisations fantômes.
 * @param {String} location - Code de l'emplacement
 * @param {Array<{sku: string, counted_qty: number}>} counts - Comptages réels
 * @returns {Promise<{inventory_id, adjustments, counted, unchanged}>}
 */
export async function performInventory(location, counts) {
  const res = await axios.post(`${API_URL}/inventory`, { location, counts })
  return res.data
}

// Créer un mouvement de stock
export async function createMovement(payload) {
  try {
    const res = await axios.post(`${API_URL}/movement`, payload)
    return res.data
  } catch (err) {
    console.error('Erreur API createMovement:', err)
    throw err
  }
}

/**
 * Récupère le stock filtré par emplacement.
 * @param {String} location - Code de l'emplacement (ex: REVAW)
 * @returns {Promise<Array<Object>>} Tableau des stocks (pièces avec quantité)
 */
export async function getFilteredStocks(location) {
  try {
    const res = await axios.get(`${API_URL}`, { params: { location } })
    return res.data.data
  } catch (err) {
    console.error('Erreur API getFilteredStocks:', err)
    throw err
  }
}

// Historique paginé des mouvements avec filtres
export async function getMovementsPaginated(params = {}) {
  try {
    const types = []
    if (params.in) types.push('in')
    if (params.out) types.push('out')
    if (params.transfer) types.push('transfer')

    const res = await axios.get(`${API_URL}/movements`, {
      params: {
        page: params.page || 1,
        limit: params.limit || 50,
        name: params.name || undefined,
        types: types.length > 0 ? types.join(',') : undefined,
        source: params.source || undefined,
        dateStart: params.dateStart || undefined,
        dateEnd: params.dateEnd || undefined,
        all: params.all || undefined,
      },
    })
    return res.data
  } catch (err) {
    console.error('Erreur API getMovementsPaginated:', err)
    throw err
  }
}

// 10 derniers mouvements
export async function getRecentMovements() {
  try {
    const res = await axios.get(`${API_URL}/movements/recent`)
    return res.data.data
  } catch (err) {
    console.error('Erreur API getRecentMovements:', err)
    throw err
  }
}

export async function updateCriticalStock(sku, location, criticalStock) {
  try {
    const res = await axios.patch(`${API_URL}/critical`, { sku, location, criticalStock })
    return res.data
  } catch (err) {
    console.error('Erreur API updateCriticalStock:', err)
    throw err
  }
}

export async function getAllSparePartWithStock() {
  try {
    const res = await axios.get(`${API_URL}/catalog`)
    return res.data.data
  } catch (err) {
    console.error('Erreur API getAllSparePartWithStock:', err)
    throw err
  }
}
