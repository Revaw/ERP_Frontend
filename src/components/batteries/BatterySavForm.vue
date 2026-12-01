<template>
  <div class="sav-form">
    <!-- Statut -->
    <div class="form-group">
      <label for="status">Statut</label>
      <select id="status" v-model="form.status">
        <option value="en cours">En cours</option>
        <option value="réparée">Réparée</option>
      </select>
    </div>

    <!-- Motif -->
    <div class="form-group">
      <label for="motif">Motif SAV <span class="required">*</span></label>
      <textarea id="motif" v-model="form.motif" rows="3" placeholder="Description du problème..." />
      <p v-if="motifError" class="field-error">{{ motifError }}</p>
    </div>

    <!-- Pièces déjà déduites du stock pour ce SAV (lecture seule) -->
    <div v-if="usedParts.length > 0" class="form-group">
      <label>Pièces déjà déduites pour ce SAV</label>
      <div class="used-parts">
        <span v-for="p in usedParts" :key="p.sku" class="used-parts__chip">
          {{ p.sku }} × {{ p.qty }}
        </span>
      </div>
      <p class="used-parts__warning">
        ⚠ Toute pièce saisie ci-dessous sera déduite du stock <strong>en plus</strong> de
        celles-ci. Pour corriger une erreur : mouvement de stock manuel inverse.
      </p>
    </div>

    <!-- Pièces utilisées -->
    <div class="form-group">
      <label>Pièces utilisées</label>
      <div class="parts-editor">
        <div v-for="(p, index) in savParts" :key="p._tempId" class="part-line">
          <div class="part-search">
            <input
              type="text"
              v-model="p.query"
              placeholder="Rechercher une pièce (nom ou référence)..."
              :class="{ 'part-search__input--invalid': p.query && !p.sku }"
              @focus="p.open = true"
              @blur="p.open = false"
              @input="onQueryInput(p)"
            />
            <ul v-if="p.open && matchesFor(p).length" class="part-search__list">
              <li v-for="part in matchesFor(p)" :key="part.sku" @mousedown.prevent="selectPart(p, part)">
                {{ part.name }} <span class="part-search__sku">({{ part.sku }})</span>
              </li>
            </ul>
          </div>
          <input
            type="number"
            min="1"
            v-model.number="p.qty"
            placeholder="Qté"
            class="part-line__qty"
          />
          <button type="button" class="btn-icon btn-icon--danger" @click="removePartLine(index)">
            <FontAwesomeIcon :icon="['fas', 'xmark']" />
          </button>
        </div>

        <button type="button" class="btn-add" @click="addPartLine">
          <FontAwesomeIcon :icon="['fas', 'plus']" />
          Ajouter une pièce
        </button>
      </div>
      <p v-if="partsError" class="field-error">{{ partsError }}</p>
    </div>

    <!-- Actions -->
    <div class="form-actions">
      <button class="btn-secondary" @click="$emit('cancel')">Annuler</button>
      <button class="btn-primary" @click="handleSubmit">
        <FontAwesomeIcon :icon="['fas', 'check']" />
        Enregistrer
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

const props = defineProps({
  initialStatus: {
    type: String,
    default: 'en cours',
  },
  initialMotif: {
    type: String,
    default: '',
  },
  spareParts: {
    type: Array,
    default: () => [],
  },
  // parts_used de l'intervention active : affichées en lecture seule pour
  // éviter la double saisie (chaque enregistrement déduit EN PLUS du stock)
  usedParts: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['save', 'cancel'])

const form = ref({
  status: 'en cours',
  motif: '',
})

// Compteur plutôt que Date.now() : deux lignes créées dans la même
// milliseconde donneraient des clés v-for dupliquées
let tempIdSeq = 0
const newPartLine = () => ({ _tempId: ++tempIdSeq, sku: '', qty: 1, query: '', open: false })

const savParts = ref([newPartLine()])
const motifError = ref('')
const partsError = ref('')

const addPartLine = () => {
  savParts.value.push(newPartLine())
}

// Recherche de pièce : filtre nom + référence, insensible à la casse.
// Un select natif navigue lettre à lettre (taper « b » puis « s » saute aux
// pièces en S) : inutilisable sur un long catalogue.
const matchesFor = (p) => {
  const q = (p.query || '').trim().toLowerCase()
  const parts = q
    ? props.spareParts.filter(
        (part) =>
          part.name.toLowerCase().includes(q) || part.sku.toLowerCase().includes(q),
      )
    : props.spareParts
  return parts.slice(0, 50)
}

const selectPart = (p, part) => {
  p.sku = part.sku
  p.query = `${part.name} (${part.sku})`
  p.open = false
}

const onQueryInput = (p) => {
  // Modifier le texte invalide la sélection : seule une pièce cliquée compte
  p.sku = ''
  p.open = true
}

const removePartLine = (index) => {
  savParts.value.splice(index, 1)
}

const handleSubmit = () => {
  // Motif obligatoire (le backend refuse aussi une création sans motif)
  if (!form.value.motif || !form.value.motif.trim()) {
    motifError.value = 'Le motif est obligatoire.'
    return
  }
  motifError.value = ''

  // Garde-fou stock : une pièce tapée mais jamais cliquée dans la liste n'a
  // pas de sku — l'ignorer en silence sauterait la déduction de stock
  const orphan = savParts.value.find((p) => p.query && p.query.trim() && !p.sku)
  if (orphan) {
    partsError.value = `« ${orphan.query.trim()} » n'est pas une pièce sélectionnée : choisissez-la dans la liste, ou videz le champ.`
    return
  }
  // Pièce sélectionnée mais quantité vidée/invalide : bloquer aussi (elle
  // était silencieusement ignorée — même classe d'oubli que la pièce non
  // cliquée). Décimales admises : consommables au prorata possibles.
  const badQty = savParts.value.find(
    (p) => p.sku && (!Number.isFinite(Number(p.qty)) || Number(p.qty) <= 0),
  )
  if (badQty) {
    partsError.value = `Quantité manquante ou invalide pour « ${badQty.query || badQty.sku} » : nombre > 0, ou supprimez la ligne.`
    return
  }
  partsError.value = ''

  // Nettoyage des pièces vides
  const partsToAdd = savParts.value.filter((p) => p.sku && p.qty > 0)

  emit('save', {
    status: form.value.status,
    motif: form.value.motif.trim(),
    parts: partsToAdd,
  })
}

onMounted(() => {
  if (props.initialStatus) form.value.status = props.initialStatus
  if (props.initialMotif) form.value.motif = props.initialMotif
})
</script>

<style lang="scss" scoped>
.sav-form {
  margin-top: $spacing-5;
  padding: $spacing-5;
  border-radius: $radius-lg;
  background-color: var(--bg-secondary);
  border: 1px solid var(--border-default);
}

.required {
  color: var(--color-error);
}

.field-error {
  margin: $spacing-1 0 0;
  font-size: $font-size-sm;
  color: var(--color-error);
}

.used-parts {
  display: flex;
  flex-wrap: wrap;
  gap: $spacing-2;

  &__chip {
    background-color: var(--bg-secondary);
    border: 1px solid var(--border-default);
    border-radius: $radius-sm;
    padding: 2px $spacing-2;
    font-size: $font-size-xs;
    white-space: nowrap;
  }

  &__warning {
    margin: $spacing-2 0 0;
    font-size: $font-size-sm;
    color: var(--color-warning);
  }
}

.parts-editor {
  display: flex;
  flex-direction: column;
  gap: $spacing-3;
}

.part-line {
  display: flex;
  gap: $spacing-3;
  align-items: center;

  &__qty {
    width: 80px;
    text-align: center;
  }

  @media (max-width: $breakpoint-sm) {
    flex-wrap: wrap;

    &__qty {
      flex: 1;
    }
  }
}

.part-search {
  position: relative;
  flex: 1;

  input {
    width: 100%;
  }

  &__input--invalid {
    border-color: var(--color-error) !important;
  }

  &__list {
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    z-index: 20;
    margin: $spacing-1 0 0;
    padding: 0;
    list-style: none;
    max-height: 240px;
    overflow-y: auto;
    background-color: var(--bg-primary);
    border: 1px solid var(--border-default);
    border-radius: $radius-md;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12);

    li {
      padding: $spacing-2 $spacing-3;
      font-size: $font-size-sm;
      cursor: pointer;

      &:hover {
        background-color: var(--bg-hover);
      }
    }
  }

  &__sku {
    color: var(--text-secondary);
    font-size: $font-size-xs;
  }

  @media (max-width: $breakpoint-sm) {
    width: 100%;
    flex: none;
  }
}

.btn-add {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: $spacing-2;
  width: 100%;
  padding: $spacing-3;
  background-color: transparent;
  border: 1px dashed var(--border-default);
  border-radius: $radius-md;
  color: var(--text-secondary);
  font-size: $font-size-sm;
  font-weight: $font-weight-medium;
  cursor: pointer;
  transition: all $transition-base;

  &:hover {
    border-color: var(--revaw-primary);
    color: var(--revaw-primary);
    background-color: var(--revaw-primary-light);
  }
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: $spacing-3;
  margin-top: $spacing-5;
  padding-top: $spacing-4;
  border-top: 1px solid var(--border-light);
}
</style>
