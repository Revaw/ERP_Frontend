<template>
  <div class="picker">
    <input
      v-model="filter"
      type="text"
      class="picker__filter"
      placeholder="Filtrer par client, label ou MAC…"
    />

    <div class="picker__list">
      <div v-for="group in filteredGroups" :key="group.key" class="group">
        <!-- En-tête de groupe : case « client » = grant dynamique du tenant -->
        <label v-if="group.slug" class="group__header" :class="{ granted: isTenantGranted(group.slug) }">
          <input
            type="checkbox"
            :checked="isTenantGranted(group.slug)"
            @change="toggleTenant(group.slug)"
          />
          <span class="group__name">{{ group.nom }}</span>
          <span class="group__slug">{{ group.slug }}</span>
          <span v-if="isTenantGranted(group.slug)" class="group__grant-hint">
            tous les devices, actuels et futurs
          </span>
        </label>
        <div v-else class="group__header group__header--static">
          <span class="group__name">{{ group.nom }}</span>
        </div>

        <!-- Devices du groupe -->
        <label
          v-for="d in group.devices"
          :key="d.mac"
          class="device"
          :class="{ covered: group.slug && isTenantGranted(group.slug) }"
        >
          <input
            type="checkbox"
            :checked="isDeviceChecked(d, group.slug)"
            :disabled="group.slug && isTenantGranted(group.slug)"
            @change="toggleMac(d.mac)"
          />
          <span class="device__type" :class="`device__type--${d.type}`">
            {{ d.type === 'heatingPad' ? 'Tapis' : 'MultiBat' }}
          </span>
          <span class="device__label">{{ d.label || '—' }}</span>
          <span class="device__mac">{{ d.mac }}</span>
        </label>

        <p v-if="group.slug && group.devices.length === 0" class="group__empty">
          Aucun device enregistré pour ce client aujourd'hui.
        </p>
      </div>

      <!-- MACs cochées dont le device n'existe plus dans le registre -->
      <div v-if="orphanMacs.length > 0" class="group">
        <div class="group__header group__header--static">
          <span class="group__name">Devices hors registre</span>
          <span class="group__slug">grants à nettoyer ?</span>
        </div>
        <label v-for="mac in orphanMacs" :key="mac" class="device">
          <input type="checkbox" checked @change="toggleMac(mac)" />
          <span class="device__label">— device supprimé du registre —</span>
          <span class="device__mac">{{ mac }}</span>
        </label>
      </div>

      <p v-if="filteredGroups.length === 0" class="picker__empty">
        Aucun client ou device ne correspond au filtre.
      </p>
    </div>

    <p class="picker__summary">
      Accès : <strong>{{ modelValue.tenants.length }}</strong> client(s) complet(s),
      <strong>{{ modelValue.macs.length }}</strong> device(s) individuel(s)
    </p>
  </div>
</template>

<script setup>
/**
 * Sélecteur des devices autorisés d'un compte « Accès graphes » (graph_user).
 *
 * Deux niveaux de grant, reflet exact de User.deviceAccess côté backend :
 *  - cocher un CLIENT ajoute son slug à `tenants` : grant dynamique, le compte
 *    voit tous les devices de ce tenant, y compris ceux enregistrés plus tard ;
 *  - cocher un DEVICE ajoute sa MAC à `macs` : grant unitaire.
 * Quand le client est coché, ses devices apparaissent cochés et grisés : ils
 * sont couverts par le grant dynamique, leur MAC n'est pas stockée en plus.
 */
import { computed, ref } from 'vue'

const props = defineProps({
  /** { tenants: string[], macs: string[] } — ACL en cours d'édition */
  modelValue: {
    type: Object,
    required: true,
  },
  /** Registre léger : [{ mac, label, type, tenantId }] (GET /devices/registry) */
  devices: {
    type: Array,
    default: () => [],
  },
  /** Référentiel clients : [{ slug, nom, isActive }] */
  clients: {
    type: Array,
    default: () => [],
  },
})

const emit = defineEmits(['update:modelValue'])

const filter = ref('')

// ── Groupes : un par client (slug), + « Sans client » pour tenantId null ─────
const groups = computed(() => {
  const bySlug = new Map()

  // Tous les clients du référentiel, même sans device (on peut vouloir
  // cocher un client dont les devices seront enregistrés plus tard)
  for (const c of props.clients) {
    bySlug.set(c.slug, { key: c.slug, slug: c.slug, nom: c.nom, devices: [] })
  }

  const noTenant = { key: '__none__', slug: null, nom: 'Sans client (interne)', devices: [] }

  for (const d of props.devices) {
    if (!d.tenantId) {
      noTenant.devices.push(d)
      continue
    }
    // Tenant présent sur un device mais absent du référentiel (hérité)
    if (!bySlug.has(d.tenantId)) {
      bySlug.set(d.tenantId, {
        key: d.tenantId,
        slug: d.tenantId,
        nom: `${d.tenantId} (hors référentiel)`,
        devices: [],
      })
    }
    bySlug.get(d.tenantId).devices.push(d)
  }

  // Grant vers un tenant absent du référentiel ET du registre (client supprimé
  // depuis) : sans ce groupe synthétique, le grant serait invisible et
  // indécochable alors qu'il donne toujours accès aux devices futurs du slug.
  for (const slug of props.modelValue.tenants ?? []) {
    if (!bySlug.has(slug)) {
      bySlug.set(slug, {
        key: slug,
        slug,
        nom: `${slug} (hors référentiel)`,
        devices: [],
      })
    }
  }

  const list = [...bySlug.values()].sort((a, b) => a.nom.localeCompare(b.nom))
  if (noTenant.devices.length > 0) list.push(noTenant)
  return list
})

// MACs cochées dont le device a disparu du registre : affichées à part pour
// rester décochables (sinon le grant survivrait sans aucun moyen de le voir).
const orphanMacs = computed(() =>
  (props.modelValue.macs ?? []).filter((m) => !props.devices.some((d) => d.mac === m)),
)

const filteredGroups = computed(() => {
  const q = filter.value.trim().toLowerCase()
  if (!q) return groups.value
  return groups.value
    .map((g) => {
      // Le groupe matche par son nom/slug → gardé entier ; sinon filtré par devices
      const groupMatch =
        g.nom.toLowerCase().includes(q) || (g.slug && g.slug.includes(q))
      const devices = groupMatch
        ? g.devices
        : g.devices.filter(
            (d) =>
              (d.label || '').toLowerCase().includes(q) ||
              d.mac.toLowerCase().includes(q),
          )
      return groupMatch || devices.length > 0 ? { ...g, devices } : null
    })
    .filter(Boolean)
})

// ── Grants ───────────────────────────────────────────────────────────────────
const isTenantGranted = (slug) => props.modelValue.tenants.includes(slug)

const isDeviceChecked = (d, slug) =>
  (slug && isTenantGranted(slug)) || props.modelValue.macs.includes(d.mac)

const toggleTenant = (slug) => {
  const tenants = isTenantGranted(slug)
    ? props.modelValue.tenants.filter((t) => t !== slug)
    : [...props.modelValue.tenants, slug]
  emit('update:modelValue', { ...props.modelValue, tenants })
}

const toggleMac = (mac) => {
  const macs = props.modelValue.macs.includes(mac)
    ? props.modelValue.macs.filter((m) => m !== mac)
    : [...props.modelValue.macs, mac]
  emit('update:modelValue', { ...props.modelValue, macs })
}
</script>

<style lang="scss" scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: $spacing-2;

  &__filter {
    width: 100%;
    padding: $spacing-2 $spacing-3;
    border: 1px solid var(--border-light);
    border-radius: $radius-sm;
    font-size: $font-size-sm;
    background-color: var(--bg-primary);
    color: var(--text-primary);
  }

  &__list {
    max-height: 320px;
    overflow-y: auto;
    border: 1px solid var(--border-light);
    border-radius: $radius-sm;
    background-color: var(--bg-primary);
  }

  &__empty {
    padding: $spacing-4;
    font-size: $font-size-sm;
    color: var(--text-tertiary);
    text-align: center;
  }

  &__summary {
    font-size: $font-size-xs;
    color: var(--text-secondary);
    margin: 0;
  }
}

.group {
  &__header {
    display: flex;
    align-items: center;
    gap: $spacing-2;
    padding: $spacing-2 $spacing-3;
    background-color: var(--bg-secondary);
    border-bottom: 1px solid var(--border-light);
    cursor: pointer;
    position: sticky;
    top: 0;

    &--static {
      cursor: default;
    }

    &.granted {
      background-color: var(--color-success-bg);
    }

    input[type='checkbox'] {
      width: 16px;
      height: 16px;
      cursor: pointer;
      accent-color: var(--revaw-primary);
    }
  }

  &__name {
    font-weight: $font-weight-semibold;
    font-size: $font-size-sm;
    color: var(--text-primary);
  }

  &__slug {
    font-family: monospace;
    font-size: $font-size-xs;
    color: var(--text-tertiary);
  }

  &__grant-hint {
    margin-left: auto;
    font-size: $font-size-xs;
    color: var(--color-success);
  }

  &__empty {
    padding: $spacing-2 $spacing-3 $spacing-2 $spacing-6;
    font-size: $font-size-xs;
    color: var(--text-tertiary);
    margin: 0;
  }
}

.device {
  display: flex;
  align-items: center;
  gap: $spacing-2;
  padding: $spacing-2 $spacing-3 $spacing-2 $spacing-5;
  border-bottom: 1px solid var(--border-light);
  cursor: pointer;
  font-size: $font-size-sm;

  &:hover {
    background-color: var(--bg-secondary);
  }

  &.covered {
    opacity: 0.6;
    cursor: default;
  }

  input[type='checkbox'] {
    width: 15px;
    height: 15px;
    accent-color: var(--revaw-primary);
  }

  &__type {
    font-size: $font-size-xs;
    font-weight: $font-weight-semibold;
    padding: 1px $spacing-2;
    border-radius: $radius-sm;
    border: 1px solid var(--border-light);
    color: var(--text-secondary);
    background-color: var(--bg-tertiary);
    white-space: nowrap;

    &--heatingPad {
      background-color: var(--color-warning-bg);
      color: var(--color-warning);
      border-color: transparent;
    }
  }

  &__label {
    color: var(--text-primary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__mac {
    margin-left: auto;
    font-family: monospace;
    font-size: $font-size-xs;
    color: var(--text-tertiary);
  }
}
</style>
