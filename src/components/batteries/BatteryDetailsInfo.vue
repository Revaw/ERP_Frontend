<template>
  <div class="battery-details">
    <div v-if="loading" class="battery-details__loading">
      <Loader />
    </div>
    <div v-else-if="!battery" class="battery-details__error">Erreur : Aucune donnée</div>

    <div v-else class="battery-details__content">
      <!-- Annulation -->
      <CustomBloc v-if="battery.isCanceled" title="Cette batterie a été annulée">
        <div v-if="authStore.isAdmin" class="alert-state alert-state--warning">
          <p>Vous pouvez réintégrer cette batterie si c'était une erreur.</p>
          <button class="btn-primary" @click="toggleCancellation(false)">
            <FontAwesomeIcon :icon="['fas', 'rotate-left']" /> Réintégrer
          </button>
        </div>
      </CustomBloc>

      <!-- En test -->
      <CustomBloc v-if="battery.isInTest" title="Cette batterie est en test">
        <div v-if="authStore.isAdmin" class="alert-state alert-state--warning">
          <p>Vous pouvez sortir cette batterie du mode test.</p>
          <button class="btn-primary" @click="toggleTestStatus(false)">
            <FontAwesomeIcon :icon="['fas', 'rotate-left']" /> Sortir du test
          </button>
        </div>
      </CustomBloc>

      <!-- Informations générales -->
      <CustomBloc title="Informations générales">
        <div class="details-grid">
          <div class="info-row">
            <span class="info-row__label">Numéro de série</span>
            <span class="info-row__value info-row__value--highlight">{{
              battery.NumeroSerie
            }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Lien passport</span>
            <button @click="openPassport" class="info-row__link">
              <FontAwesomeIcon :icon="['fas', 'eye']" /> Afficher
            </button>
          </div>
          <div class="info-row">
            <span class="info-row__label"
              >Version
              <button
                class="action-icon-btn"
                v-if="authStore.isAdmin"
                @click="openVersionModal"
                title="Modifier la version"
              >
                <font-awesome-icon icon="pen-to-square" /></button
            ></span>

            <span class="info-row__value">{{ battery.version || 'Non renseigné' }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Score</span>
            <span class="info-row__value">{{ battery.score || 'Non renseigné' }}</span>
          </div>
          <!-- Source et Type : spécifiques aux batteries seconde vie (UI Hivitec).
               Masqués si absents (futurs produits / autres prestataires). -->
          <div class="info-row" v-if="sourceType">
            <span class="info-row__label">Source</span>
            <span class="info-row__value">{{ sourceType }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Modèle</span>
            <!-- Absent si batterie non finalisée (le modèle est choisi au finish) -->
            <RouterLink
              v-if="battery.modele && authStore.isAdmin"
              :to="`/admin/modeles/${battery.modele}`"
              class="info-row__link"
              title="Voir la fiche modèle"
            >
              {{ battery.modele }}
            </RouterLink>
            <span v-else class="info-row__value">{{ battery.modele || '—' }}</span>
          </div>
          <div class="info-row" v-if="battery.type">
            <span class="info-row__label">Type</span>
            <span class="info-row__value">{{ battery.type }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Client</span>
            <!-- Écrit par l'atelier à l'expédition — vide avant, ou pour une sortie interne -->
            <!-- Fiche client consultable par tous les utilisateurs ERP -->
            <RouterLink
              v-if="battery.client"
              :to="`/admin/clients/${encodeURIComponent(battery.client)}`"
              class="info-row__link"
              title="Voir la fiche client"
            >
              {{ battery.client }}
            </RouterLink>
            <span v-else class="info-row__value">{{ battery.client || '—' }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Capacité</span>
            <span class="info-row__value">{{ batteryCapacity || 'Non renseigné' }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Tapis chauffant</span>
            <!-- Jointure par le battery_sn publié par les tapis (firmware V0.4+).
                 La date du dernier status rend visible un appairage périmé
                 (batterie remplacée, cache NVS du tapis jamais effacé). -->
            <!-- « — » = info indisponible (cluster broker down), « N/A » = aucun tapis -->
            <span v-if="tapisPads === null" class="info-row__value">—</span>
            <span v-else-if="tapisPads.length === 0" class="info-row__value">N/A</span>
            <span v-else class="info-row__value info-row__value--pads">
              <button
                v-for="pad in tapisPads"
                :key="pad.deviceId"
                class="info-row__link"
                :title="`Voir ce tapis sur multibat-interface (dernier status : ${formatDate(pad.last_status_at)})`"
                @click="openTapis(pad.deviceId)"
              >
                {{ pad.deviceId }}
              </button>
            </span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Statut</span>
            <!-- Statut DÉRIVÉ (dates + flags), comme les badges de la liste.
                 Le champ battery.status stocké est mort (jamais écrit) — voir inventaire-statuts.md -->
            <span class="info-row__value">{{ getStatusText(battery) }}</span>
          </div>
        </div>
      </CustomBloc>
      <!-- Version history -->
      <CustomBloc
        title="Historique des Versions"
        icon="code-branch"
        class="mt-4"
        v-if="battery.version_history && battery.version_history.length > 0"
      >
        <div class="table-responsive">
          <table class="table custom-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Ancienne</th>
                <th>Nouvelle</th>
                <th>Motif</th>
                <th>Auteur</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(log, index) in [...battery.version_history].reverse()" :key="index">
                <td>{{ formatDate(log.date) }}</td>
                <td>{{ log.previous_version }}</td>
                <td class="fw-bold">{{ log.new_version }}</td>
                <td>{{ log.reason }}</td>
                <td>{{ log.author || '-' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </CustomBloc>
      <!-- Version modal -->
      <Modal :isOpen="isVersionModalOpen" @close="closeVersionModal" title="Modifier la Version">
        <form @submit.prevent="handleUpdateVersion">
          <div class="form-group mb-3">
            <label class="form-label">Nouvelle Version</label>
            <select class="form-control" v-model="form.newVersion" required>
              <option value="" disabled>Sélectionner une version…</option>
              <option v-for="v in versionOptions" :key="v._id" :value="v.version">
                {{ v.version }}{{ v.description ? ` — ${v.description}` : '' }}
              </option>
            </select>
          </div>

          <div class="form-group mb-4">
            <label class="form-label">Motif du changement</label>
            <textarea
              class="form-control"
              rows="3"
              v-model="form.reason"
              placeholder="Pourquoi changez-vous la version ?"
            ></textarea>
          </div>

          <div class="d-flex justify-content-end gap-2">
            <button type="button" class="btn btn-secondary" @click="closeVersionModal">
              Annuler
            </button>
            <button type="submit" class="btn btn-primary" :disabled="isSubmitting">
              <span v-if="isSubmitting"
                ><font-awesome-icon icon="spinner" spin /> Enregistrement...</span
              >
              <span v-else>Enregistrer</span>
            </button>
          </div>
        </form>
      </Modal>

      <!-- Dates importantes -->
      <CustomBloc title="Dates importantes">
        <div class="details-grid">
          <div class="info-row">
            <span class="info-row__label">Impression</span>
            <span class="info-row__value">{{ formatDate(battery.TimestampImpression) }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Fin de test</span>
            <span class="info-row__value">{{ formatDate(battery.TimestampTestDone) }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Expédition</span>
            <span class="info-row__value">{{ formatDate(battery.TimestampExpedition) }}</span>
          </div>
          <div class="info-row">
            <span class="info-row__label">Fin de garantie</span>
            <span v-if="battery.isWarrantyRevoked" class="info-row__value info-row__value--error">
              <FontAwesomeIcon :icon="['fas', 'ban']" /> RÉVOQUÉE
            </span>
            <span
              v-else
              class="info-row__value"
              :class="{ 'info-row__value--success': warrantyEndDate !== '-' }"
            >
              {{ warrantyEndDate }}
              <!-- !== null : une garantie de 0 an est une vraie valeur ("sans garantie") -->
              <small v-if="warrantyDuration !== null">({{ warrantyDuration }} ans)</small>
            </span>
          </div>
        </div>
      </CustomBloc>

      <!-- Statut SAV -->
      <CustomBloc v-if="hasSav" title="Statut SAV">
        <div class="sav-header">
          <CustomTag :text="displayStatus" :variant="badgeVariant" />
          <button
            v-if="authStore.isAdmin && !isEditingSav"
            class="btn-secondary btn-sm"
            @click="isEditingSav = true"
          >
            <FontAwesomeIcon :icon="['fas', activeIntervention ? 'pen-to-square' : 'plus']" />
            {{ activeIntervention ? "Modifier l'intervention" : "Créer l'intervention" }}
          </button>
        </div>

        <BatterySavForm
          v-if="isEditingSav"
          :initialStatus="activeIntervention?.status"
          :initialMotif="activeIntervention?.motif"
          :spareParts="spareParts"
          :usedParts="activeIntervention?.parts_used || []"
          @save="handleSaveSav"
          @cancel="isEditingSav = false"
        />
      </CustomBloc>

      <!-- Historique SAV -->
      <CustomBloc title="Historique SAV">
        <BatterySavHistory :history="mergedSavHistory" />
      </CustomBloc>

      <!-- Commentaire -->
      <CustomBloc title="Commentaire">
        <BatteryCommentaryForm
          :initialCommentary="battery.commentary"
          :isAdmin="authStore.isAdmin"
          @save="handleSaveCommentary"
        />
      </CustomBloc>

      <!-- Actions Admin -->
      <div v-if="authStore.isAdmin" class="admin-actions">
        <CustomBloc v-if="!battery.isCanceled" title="Actions">
          <div class="admin-actions__buttons">
            <button
              v-if="!battery.isInTest"
              class="btn-secondary"
              @click="toggleTestStatus(true)"
            >
              <FontAwesomeIcon :icon="['fas', 'flask']" /> Mettre en test
            </button>
            <button class="btn-danger" @click="toggleCancellation(true)">
              <FontAwesomeIcon :icon="['fas', 'trash']" /> Annuler cette batterie
            </button>
          </div>
        </CustomBloc>

        <CustomBloc title="Garantie">
          <div v-if="battery.isWarrantyRevoked" class="alert-state alert-state--error">
            <p><strong>La garantie de cette batterie est révoquée.</strong></p>
            <button class="btn-primary" @click="toggleWarrantyRevocation(false)">
              <FontAwesomeIcon :icon="['fas', 'rotate-left']" /> Rétablir la garantie
            </button>
          </div>
          <div v-else>
            <button class="btn-danger" @click="toggleWarrantyRevocation(true)">
              <FontAwesomeIcon :icon="['fas', 'ban']" /> Révoquer la garantie
            </button>
            <p class="text-muted mt-2">Ouverture client, dommage, etc.</p>
          </div>
        </CustomBloc>
      </div>
    </div>
  </div>
  <Modal
    :isOpen="isConfirmModalOpen"
    :title="confirmConfig.title"
    @close="isConfirmModalOpen = false"
  >
    <p>{{ confirmConfig.message }}</p>

    <template #footer>
      <button class="btn-secondary" @click="isConfirmModalOpen = false">Annuler</button>
      <button :class="confirmConfig.btnVariant" @click="executeConfirm">
        <FontAwesomeIcon :icon="['fas', 'check']" />
        {{ confirmConfig.btnText }}
      </button>
    </template>
  </Modal>
</template>

<script setup>
import { ref, computed, onMounted, watch, reactive } from 'vue'
import { isTauri } from '@/utils/tauri'
//store
import { useAuthStore } from '@/stores/auth.js'
import { useToastStore } from '@/stores/toast'
// Services API
import {
  addOrUpdateCommentary,
  updateBatteryCancellation,
  updateBatteryTestStatus,
  updateWarrantyRevocation,
  updateBatteryVersion,
} from '@/services/batteries'
import { saveIntervention, getActiveIntervention } from '@/services/sav'
import { getPadsByBatterySerial, MULTIBAT_UI_BASE } from '@/services/heatingPads'
import { getAllSpareParts } from '@/services/spareParts'
import { getAllVersions } from '@/services/versions'
// Composants UI
import CustomTag from '../ui/CustomTag.vue'
import CustomBloc from '../ui/CustomBloc.vue'
import Loader from '../ui/Loader.vue'
import BatterySavForm from './BatterySavForm.vue'
import BatterySavHistory from './BatterySavHistory.vue'
import BatteryCommentaryForm from './BatteryCommentaryForm.vue'
import Modal from '../ui/Modal.vue'
// Utilitaires
import { formatDate } from '@/utils/formatDate'
import { parseSavDateMs } from '@/utils/savDates'
import { getBatteryKwh, getStatusText } from '@/utils/batteryHelpers'

const authStore = useAuthStore() // Initialisation du store
const toast = useToastStore()
const props = defineProps({
  battery: {
    type: Object, // Objet batterie complet
    required: true,
  },
  loading: {
    type: Boolean,
    default: false, // Optionnel, faux par défaut
  },
})
// Événement pour demander au parent de recharger les données (ex: après une modif SAV)
const emit = defineEmits(['refresh'])

const battery = computed(() => props.battery)
const hasSav = computed(() => battery.value?.sav_status === true)

const spareParts = ref([]) // Liste complète du catalogue de pièces (pour le select)
const activeIntervention = ref(null) // Stocke les données techniques (SavIntervention)
// Durée de garantie (années) : résolue par le backend via le référentiel
// clients (battery.client × battery.modele) et renvoyée avec la batterie.
const warrantyDuration = computed(() => battery.value?.garantieAns ?? null)

const isEditingSav = ref(false)

// --- Logique du Modal d'édition ---
const isVersionModalOpen = ref(false)
const isSubmitting = ref(false)
const versionOptions = ref([])

const form = reactive({
  newVersion: '',
  reason: '',
})
// Calcul de la capacité
const batteryCapacity = computed(() => {
  return getBatteryKwh(battery.value)
})

// --- État pour la modale de confirmation ---
const isConfirmModalOpen = ref(false)
const confirmConfig = ref({
  title: '',
  message: '',
  action: null,
  btnVariant: 'btn-primary',
  btnText: 'Confirmer',
})

/**
 * Ouvre la modale de confirmation avec une configuration spécifique
 */
const openConfirm = (title, message, action, btnVariant = 'btn-primary', btnText = 'Confirmer') => {
  confirmConfig.value = { title, message, action, btnVariant, btnText }
  isConfirmModalOpen.value = true
}

/**
 * Exécute l'action stockée après validation dans la modale
 */
const executeConfirm = async () => {
  if (confirmConfig.value.action) {
    await confirmConfig.value.action()
  }
  isConfirmModalOpen.value = false
}

// --- LOGIQUE GARANTIE ---
/**
 * @description Calcule la date de fin de garantie (affichage uniquement).
 * Formule : Date d'expédition + garantieAns (résolu par le backend via le
 * référentiel clients). Retourne '-' si non expédiée ou garantie inconnue
 * (condition commerciale non renseignée sur la fiche client).
 */
const warrantyEndDate = computed(() => {
  const expDateStr = battery.value?.TimestampExpedition
  const duration = warrantyDuration.value
  // duration == null (et pas !duration) : 0 an est une garantie valide,
  // la date de fin est alors la date d'expédition elle-même.
  if (!expDateStr || duration == null) return '-'
  const d = new Date(expDateStr)
  if (isNaN(d.getTime())) return '-'
  d.setFullYear(d.getFullYear() + duration)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}/${month}/${year}`
})

// --- LOGIQUE API ---
/**
 * @description Récupère les données "métier" qui ne sont pas dans le flux CSV logistique.
 * L'intervention SAV technique (Motif, Pièces changées, Statut réel).
 * (La garantie, elle, arrive déjà résolue avec la batterie — plus de fetch BOM.)
 */
const fetchTechnicalDetails = async () => {
  // Reset : sans ça, un changement de batterie laisserait affichés les
  // tapis (et l'intervention) de la batterie précédente pendant la requête
  tapisPads.value = null
  activeIntervention.value = null

  // Pas de requête si pas de numéro de série
  if (!battery.value?.NumeroSerie) return

  try {
    // Charger l'intervention SAV (existant)
    activeIntervention.value = await getActiveIntervention(battery.value.NumeroSerie)
  } catch {
    // Silencieux : pas de toast car donnée secondaire, l'UI reste fonctionnelle
  }

  try {
    // Tapis annonçant cette batterie (jointure par battery_sn, cluster broker)
    tapisPads.value = await getPadsByBatterySerial(battery.value.NumeroSerie)
  } catch {
    // Silencieux : cluster broker indisponible ≠ page batterie cassée
    tapisPads.value = null
  }
}

// null = pas encore chargé ou cluster indisponible (affiché « — »),
// [] = aucun tapis ne signale cette batterie, sinon liste des tapis
const tapisPads = ref(null)

/** Ouvre la page du tapis sur multibat-interface (navigateur externe en Tauri). */
const openTapis = async (mac) => {
  const url = `${MULTIBAT_UI_BASE}/heating-pad/${mac}`
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-shell')
    open(url)
  } else {
    window.open(url, '_blank')
  }
}

// Recharger les détails techniques quand la batterie change
watch(() => props.battery, fetchTechnicalDetails, { immediate: true })

// --- LOGIQUE HISTORIQUE SAV (Fusion) ---
/**
 * @description Fusionne deux sources de vérité pour l'historique SAV :
 * 1. Le CSV (Logistique) : Fournit les dates d'arrivée/départ (Fiable).
 * 2. La BDD (Technique) : Fournit le motif, les pièces et le statut technique.
 *
 * Algorithme : On parcourt l'historique CSV et si une date d'arrivée correspond
 * à celle de l'intervention technique active, on enrichit l'objet.
 */
const mergedSavHistory = computed(() => {
  const csvHistory = battery.value?.sav_history || []
  const sortedHistory = [...csvHistory].sort(
    (a, b) => new Date(b.date_arrivee) - new Date(a.date_arrivee),
  )

  return sortedHistory.map((entry) => {
    // parseSavDateMs : date_arrivee est une chaîne NAÏVE (atelier) alors que
    // linked_date_arrivee vient du serveur en UTC — un Date.parse nu dans un
    // navigateur non-UTC décale la première et la jointure ne matche jamais
    const isActiveEntry =
      activeIntervention.value &&
      parseSavDateMs(entry.date_arrivee) ===
        parseSavDateMs(activeIntervention.value.linked_date_arrivee)

    if (isActiveEntry) {
      return {
        ...entry,
        status: activeIntervention.value.status,
        motif: activeIntervention.value.motif,
        parts_used: activeIntervention.value.parts_used,
        location: activeIntervention.value.location,
        technical_status: activeIntervention.value.status,
      }
    }
    return entry
  })
})

/**
 * @description Détermine quel statut afficher dans le badge principal.
 * Priorité au statut technique ("Réparée", "En attente").
 */
const displayStatus = computed(() => {
  // Aligné sur le modèle 3 états des listes (getSavStatusText) : pas de
  // fiche technique = alerte, pas un faux « En cours »
  if (activeIntervention.value?.status === 'réparée') return 'Réparée'
  if (activeIntervention.value?.status === 'en cours') return 'En cours'
  return '⚠ Sans intervention'
})

// Couleur du badge SAV — même mapping que getSavStatusVariant des listes
const badgeVariant = computed(() => {
  if (activeIntervention.value?.status === 'réparée') return 'green-tag'
  if (activeIntervention.value?.status === 'en cours') return 'red-tag'
  return 'orange-tag'
})

// --- HANDLERS ENFANTS ---
/**
 * @description Sauvegarde l'intervention SAV.
 * @param payload
 */
const handleSaveSav = async (payload) => {
  try {
    await saveIntervention(battery.value.NumeroSerie, payload)
    isEditingSav.value = false
    await fetchTechnicalDetails()
    emit('refresh')
  } catch (err) {
    // Le backend renvoie des causes exploitables (motif manquant, batterie
    // non déclarée en SAV, BOM absente…) : on les montre telles quelles.
    toast.error(err.response?.data?.message || 'Erreur sauvegarde SAV')
  }
}

/**
 * @description Sauvegarde le commentaire de la batterie.
 * @param newText
 */
const handleSaveCommentary = async (newText) => {
  try {
    await addOrUpdateCommentary(battery.value.NumeroSerie, { commentary: newText })
    emit('refresh')
  } catch {
    toast.error('Erreur lors de la sauvegarde du commentaire')
  }
}
/**
 * @description Bascule le statut "Annulé" de la batterie.
 * @param {Boolean} newState - true pour annuler, false pour réintégrer.
 */
const toggleCancellation = (newState) => {
  const title = newState ? 'Annuler la batterie' : 'Réintégrer la batterie'
  const message = newState
    ? `Voulez-vous vraiment annuler la batterie ${battery.value.NumeroSerie} ?`
    : `Voulez-vous réintégrer la batterie ${battery.value.NumeroSerie} dans la production ?`

  const action = async () => {
    try {
      await updateBatteryCancellation(battery.value.NumeroSerie, newState)
      toast.success(newState ? 'Batterie annulée' : 'Batterie réintégrée')
      emit('refresh')
    } catch {
      toast.error("Erreur lors de l'opération")
    }
  }

  openConfirm(
    title,
    message,
    action,
    newState ? 'btn-danger' : 'btn-primary',
    newState ? 'Annuler la batterie' : 'Réintégrer',
  )
}

/**
 * @description Bascule le statut "En test" de la batterie.
 * @param {Boolean} newState - true pour mettre en test, false pour en sortir.
 */
const toggleTestStatus = (newState) => {
  const title = newState ? 'Mettre en test' : 'Sortir du test'
  const message = newState
    ? `Voulez-vous vraiment mettre la batterie ${battery.value.NumeroSerie} en test ?`
    : `Voulez-vous sortir la batterie ${battery.value.NumeroSerie} du mode test ?`

  const action = async () => {
    try {
      await updateBatteryTestStatus(battery.value.NumeroSerie, newState)
      toast.success(newState ? 'Batterie mise en test' : 'Batterie sortie du test')
      emit('refresh')
    } catch {
      toast.error("Erreur lors de l'opération")
    }
  }

  openConfirm(
    title,
    message,
    action,
    newState ? 'btn-secondary' : 'btn-primary',
    newState ? 'Mettre en test' : 'Sortir du test',
  )
}
// --- DATA SOURCE ---
const sourceType = computed(() => {
  const types = {
    A: ' 28.8kwh Alu',
    B: ' 14.4kwh Alu',
    C: ' 14.4kwh Acier',
    D: ' 9.6kwh Alu',
    E: ' 9.6kwh Acier',
  }
  // null si type absent ou inconnu → la ligne Source est masquée
  return types[battery.value?.type] || null
})

const openVersionModal = async () => {
  form.newVersion = props.battery.version || ''
  form.reason = ''
  isVersionModalOpen.value = true
  try {
    const all = await getAllVersions()
    versionOptions.value = all.filter((v) => v.isActive !== false)
    // Si la version actuelle n'est pas dans la liste, la pré-sélectionner quand même
    if (form.newVersion && !versionOptions.value.find((v) => v.version === form.newVersion)) {
      form.newVersion = versionOptions.value[0]?.version || ''
    }
  } catch {
    toast.error('Impossible de charger la liste des versions')
  }
}

const closeVersionModal = () => {
  isVersionModalOpen.value = false
}

const handleUpdateVersion = async () => {
  if (!form.newVersion || !form.reason) {
    toast.error('Veuillez remplir la version et le motif.')
    return
  }

  // Vérif basique pour ne pas envoyer la même version
  if (form.newVersion === props.battery.version) {
    toast.error("La nouvelle version est identique à l'actuelle.")
    return
  }

  try {
    isSubmitting.value = true
    const authorName = authStore.username || 'Utilisateur ERP'
    await updateBatteryVersion(props.battery.NumeroSerie, {
      newVersion: form.newVersion,
      reason: form.reason,
      author: authorName,
    })

    toast.success('Version mise à jour avec succès')
    emit('refresh') // Demande au parent de recharger les données
    closeVersionModal()
  } catch (error) {
    console.error('Erreur update version:', error)
    // Le gestionnaire d'erreur global ou le store toast affichera l'erreur via l'intercepteur axios souvent,
    // sinon on force l'affichage ici :
    toast.error(error.response?.data?.message || 'Erreur lors de la mise à jour')
  } finally {
    isSubmitting.value = false
  }
}
// ouvrir le passport
const openPassport = async () => {
  const url = `https://www.revaw.fr/passport/${battery.value.NumeroSerie}/${battery.value.CodeQr}`
  if (isTauri()) {
    const { open } = await import('@tauri-apps/plugin-shell')
    open(url)
  } else {
    window.open(url, '_blank')
  }
}

onMounted(async () => {
  try {
    spareParts.value = await getAllSpareParts()
  } catch {
    toast.error('Erreur lors du chargement des pièces')
  }
})

// --- Action Révocation Garantie ---
const toggleWarrantyRevocation = (newState) => {
  const actionText = newState ? 'RÉVOQUER' : 'RÉTABLIR'
  const title = `${actionText} la garantie`
  const message = `Êtes-vous sûr de vouloir ${actionText.toLowerCase()} la garantie de cette batterie ?`

  const action = async () => {
    try {
      await updateWarrantyRevocation(battery.value.NumeroSerie, newState)
      toast.success(newState ? 'Garantie révoquée' : 'Garantie rétablie')
      emit('refresh')
    } catch (e) {
      toast.error(e.response?.data?.message || 'Erreur lors de la mise à jour')
    }
  }

  openConfirm(title, message, action, newState ? 'btn-danger' : 'btn-primary', actionText)
}
</script>
<style lang="scss" scoped>
.battery-details {
  display: flex;
  flex-direction: column;
  gap: $spacing-5;

  &__loading,
  &__error {
    padding: $spacing-10;
    text-align: center;
  }

  &__content {
    display: flex;
    flex-direction: column;
    gap: $spacing-5;
  }
}

.details-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: $spacing-5;
}

.info-row {
  display: flex;
  flex-direction: column;
  gap: $spacing-1;

  &__label {
    font-size: $font-size-xs;
    font-weight: $font-weight-semibold;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.03em;
  }

  &__value {
    font-size: $font-size-base;
    color: var(--text-primary);

    &--highlight {
      color: var(--revaw-primary);
      font-weight: $font-weight-semibold;
    }

    &--success {
      color: var(--color-success);
    }

    &--error {
      color: var(--color-error);
      font-weight: $font-weight-bold;
    }
  }

  &__link {
    display: inline-flex;
    align-items: center;
    gap: $spacing-1;
    color: var(--revaw-primary);
    font-weight: $font-weight-medium;
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }

  // Plusieurs tapis possibles pour un même serial (banc de test, cache NVS) :
  // un lien par ligne, aligné comme les autres valeurs
  &__value--pads {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: $spacing-1;
  }
}

.sav-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: $spacing-4;
}

.alert-state {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: $spacing-4;
  border-radius: $radius-md;
  gap: $spacing-4;

  p {
    margin: 0;
  }

  &--warning {
    background-color: var(--color-warning-bg);
    border: 1px solid var(--color-warning);
  }

  &--error {
    background-color: var(--color-error-bg);
    border: 1px solid var(--color-error);

    p {
      color: var(--color-error);
    }
  }

  @media (max-width: $breakpoint-sm) {
    flex-direction: column;
    align-items: flex-start;
  }
}

.admin-actions {
  display: flex;
  flex-direction: column;
  gap: $spacing-5;

  &__buttons {
    display: flex;
    flex-wrap: wrap;
    gap: $spacing-3;
  }
}

.text-muted {
  font-size: $font-size-sm;
  color: var(--text-tertiary);
}
</style>
