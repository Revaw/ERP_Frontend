<template>
  <div class="page">
    <div class="page__header">
      <ButtonBack />
      <h1 class="page__title">
        <FontAwesomeIcon :icon="['fas', 'chart-pie']" />
        Statistiques
      </h1>
      <p class="page__subtitle">Évolution mensuelle de la production</p>
    </div>

    <div v-if="loading" class="loading-state">
      <Loader text="Chargement des statistiques..." />
    </div>

    <div v-else-if="errorMsg" class="error-state">
      <FontAwesomeIcon :icon="['fas', 'circle-exclamation']" />
      <p>{{ errorMsg }}</p>
    </div>

    <template v-else>
      <!-- Carte graphique : flux mensuels -->
      <div class="chart-card">
        <div class="chart-card__header">
          <div>
            <h2 class="chart-card__title">Flux mensuels de production</h2>
            <p class="chart-card__subtitle">
              Batteries mises en stock et expédiées <strong>au cours de chaque mois</strong> — pas un cumul.
            </p>
          </div>
          <div class="legend">
            <span class="legend__item legend__item--stock">
              <span class="legend__dot" />
              Mises en stock dans le mois
            </span>
            <span class="legend__item legend__item--exp">
              <span class="legend__dot" />
              Expédiées dans le mois
            </span>
          </div>
        </div>
        <div class="chart-wrapper" ref="chartWrapper">
          <svg ref="svgEl" class="chart-svg" />
        </div>
      </div>

      <!-- Camemberts : photo actuelle du parc -->
      <div class="pies-grid">
        <div class="chart-card">
          <div class="chart-card__header">
            <div>
              <h2 class="chart-card__title">Parc par statut</h2>
              <p class="chart-card__subtitle">
                Photo actuelle de toutes les batteries, annulées incluses.
              </p>
            </div>
          </div>
          <div class="pie-wrapper" ref="statusPieWrapper">
            <svg ref="statusPieSvg" class="chart-svg" />
          </div>
          <ul class="pie-legend">
            <li v-for="s in statusItems" :key="s.label">
              <span class="pie-legend__dot" :style="{ backgroundColor: s.color }" />
              <span class="pie-legend__label">{{ s.label }}</span>
              <strong>{{ s.count }}</strong>
              <span class="pie-legend__pct">{{ pct(s.count, statusTotal) }}</span>
            </li>
          </ul>
        </div>

        <div class="chart-card">
          <div class="chart-card__header">
            <div>
              <h2 class="chart-card__title">Parc par modèle</h2>
              <p class="chart-card__subtitle">
                Photo actuelle, batteries annulées exclues.
              </p>
            </div>
          </div>
          <div class="pie-wrapper" ref="modelPieWrapper">
            <svg ref="modelPieSvg" class="chart-svg" />
          </div>
          <ul class="pie-legend">
            <li v-for="m in modelItems" :key="m.label">
              <span class="pie-legend__dot" :style="{ backgroundColor: m.color }" />
              <span class="pie-legend__label">{{ m.label }}</span>
              <strong>{{ m.count }}</strong>
              <span class="pie-legend__pct">{{ pct(m.count, modelTotal) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import * as d3 from 'd3'
import { getMonthlyStats, getParcStats } from '@/services/batteries.js'
import ButtonBack from '@/components/ui/ButtonBack.vue'
import Loader from '@/components/ui/Loader.vue'

const loading = ref(true)
const errorMsg = ref('')
const chartData = ref([])
const svgEl = ref(null)
const chartWrapper = ref(null)

// --- Camemberts (répartition actuelle du parc) ---
const parcData = ref(null)
const statusPieSvg = ref(null)
const statusPieWrapper = ref(null)
const modelPieSvg = ref(null)
const modelPieWrapper = ref(null)

// Ordre FIXE des statuts (= priorité de batteryHelpers.getStatusText) et
// couleurs validées daltonisme (script dataviz, tranches chromatiques
// adjacentes OK ; les gris = statuts de mise à l'écart, hors validation).
const STATUS_ORDER = [
  { label: 'Expédiée', color: '#22c55e' },
  { label: 'En stock', color: '#3b82f6' },
  { label: 'En production', color: '#ca8a04' },
  { label: 'SAV', color: '#b91c1c' },
  { label: 'En test', color: '#94a3b8' },
  { label: 'Annulée', color: '#475569' },
]

// Palette modèles (ordre fixe par effectif décroissant, validée) ;
// au-delà de 5 modèles, le reste est replié dans « Autres » (gris).
const MODEL_COLORS = ['#6366f1', '#0ea5e9', '#f59e0b', '#22c55e', '#b91c1c']
const OTHER_COLOR = '#94a3b8'

const statusItems = computed(() => {
  const counts = Object.fromEntries(
    (parcData.value?.byStatus ?? []).map((s) => [s.statut, s.count]),
  )
  return STATUS_ORDER.map((s) => ({ ...s, count: counts[s.label] || 0 })).filter(
    (s) => s.count > 0,
  )
})
const statusTotal = computed(() => statusItems.value.reduce((t, s) => t + s.count, 0))

const modelItems = computed(() => {
  const models = parcData.value?.byModel ?? []
  const main = models.slice(0, MODEL_COLORS.length)
  const rest = models.slice(MODEL_COLORS.length)
  const items = main.map((m, i) => ({
    label: m.modele,
    count: m.count,
    color: MODEL_COLORS[i],
  }))
  const otherCount = rest.reduce((t, m) => t + m.count, 0)
  if (otherCount > 0) items.push({ label: 'Autres', count: otherCount, color: OTHER_COLOR })
  return items.filter((m) => m.count > 0)
})
const modelTotal = computed(() => modelItems.value.reduce((t, m) => t + m.count, 0))

const pct = (count, total) => (total ? `${Math.round((count / total) * 100)} %` : '—')

// --- Couleurs (adapté au thème REVAW) ---
const COLOR_STOCK_HEX = '#6366f1'
const COLOR_EXP_HEX = '#22c55e'

// --- ResizeObserver pour responsive ---
let resizeObserver = null

function formatMonthLabel(monthStr) {
  // "2024-03" → "Mar 24"
  const [year, month] = monthStr.split('-')
  const date = new Date(Number(year), Number(month) - 1, 1)
  return date.toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })
}

function drawChart() {
  const data = chartData.value
  if (!data.length || !svgEl.value || !chartWrapper.value) return

  const container = chartWrapper.value
  const totalWidth = container.clientWidth || 800
  const totalHeight = 380

  const margin = { top: 20, right: 24, bottom: 56, left: 48 }
  const width = totalWidth - margin.left - margin.right
  const height = totalHeight - margin.top - margin.bottom

  // Nettoyer le SVG précédent
  d3.select(svgEl.value).selectAll('*').remove()

  const svg = d3
    .select(svgEl.value)
    .attr('width', totalWidth)
    .attr('height', totalHeight)
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`)

  // --- Scales ---
  const x = d3
    .scalePoint()
    .domain(data.map((d) => d.month))
    .range([0, width])
    .padding(0.3)

  const maxVal = d3.max(data, (d) => Math.max(d.stock, d.expeditions)) || 1
  const y = d3.scaleLinear().domain([0, maxVal * 1.15]).range([height, 0]).nice()

  // --- Grille horizontale ---
  svg
    .append('g')
    .attr('class', 'grid')
    .call(
      d3
        .axisLeft(y)
        .tickSize(-width)
        .tickFormat('')
        .ticks(5),
    )
    .call((g) => g.select('.domain').remove())
    .call((g) =>
      g
        .selectAll('.tick line')
        .attr('stroke', 'var(--border-light)')
        .attr('stroke-dasharray', '4,3'),
    )

  // --- Axe X ---
  svg
    .append('g')
    .attr('transform', `translate(0,${height})`)
    .call(d3.axisBottom(x).tickFormat(formatMonthLabel))
    .call((g) => g.select('.domain').attr('stroke', 'var(--border-default)'))
    .call((g) => g.selectAll('.tick line').remove())
    .call((g) =>
      g
        .selectAll('.tick text')
        .attr('fill', 'var(--text-secondary)')
        .attr('font-size', '11px')
        .attr('dy', '1.2em'),
    )

  // --- Axe Y ---
  svg
    .append('g')
    .call(d3.axisLeft(y).ticks(5).tickFormat(d3.format('d')))
    .call((g) => g.select('.domain').remove())
    .call((g) => g.selectAll('.tick line').remove())
    .call((g) =>
      g
        .selectAll('.tick text')
        .attr('fill', 'var(--text-secondary)')
        .attr('font-size', '11px'),
    )

  // --- Line generators ---
  const lineStock = d3
    .line()
    .x((d) => x(d.month))
    .y((d) => y(d.stock))
    .curve(d3.curveMonotoneX)

  const lineExp = d3
    .line()
    .x((d) => x(d.month))
    .y((d) => y(d.expeditions))
    .curve(d3.curveMonotoneX)

  // --- Lignes ---
  svg
    .append('path')
    .datum(data)
    .attr('fill', 'none')
    .attr('stroke', COLOR_STOCK_HEX)
    .attr('stroke-width', 2.5)
    .attr('d', lineStock)

  svg
    .append('path')
    .datum(data)
    .attr('fill', 'none')
    .attr('stroke', COLOR_EXP_HEX)
    .attr('stroke-width', 2.5)
    .attr('d', lineExp)

  // --- Tooltip ---
  const tooltip = d3
    .select(container)
    .append('div')
    .attr('class', 'chart-tooltip')
    .style('opacity', 0)
    .style('position', 'absolute')
    .style('pointer-events', 'none')

  // --- Points stock ---
  svg
    .selectAll('.dot-stock')
    .data(data)
    .join('circle')
    .attr('class', 'dot-stock')
    .attr('cx', (d) => x(d.month))
    .attr('cy', (d) => y(d.stock))
    .attr('r', 4)
    .attr('fill', COLOR_STOCK_HEX)
    .attr('stroke', 'var(--bg-primary)')
    .attr('stroke-width', 2)
    .on('mouseover', (event, d) => showTooltip(event, d, tooltip, container))
    .on('mouseleave', () => hideTooltip(tooltip))

  // --- Points expéditions ---
  svg
    .selectAll('.dot-exp')
    .data(data)
    .join('circle')
    .attr('class', 'dot-exp')
    .attr('cx', (d) => x(d.month))
    .attr('cy', (d) => y(d.expeditions))
    .attr('r', 4)
    .attr('fill', COLOR_EXP_HEX)
    .attr('stroke', 'var(--bg-primary)')
    .attr('stroke-width', 2)
    .on('mouseover', (event, d) => showTooltip(event, d, tooltip, container))
    .on('mouseleave', () => hideTooltip(tooltip))
}

function showTooltip(event, d, tooltip, container) {
  const rect = container.getBoundingClientRect()
  const x = event.clientX - rect.left
  const y = event.clientY - rect.top

  tooltip
    .style('opacity', 1)
    .style('left', `${x + 12}px`)
    .style('top', `${y - 12}px`)
    .html(
      `<div class="tooltip-month">${formatMonthLabel(d.month)}</div>
       <div class="tooltip-row"><span class="tooltip-dot tooltip-dot--stock"></span>En stock : <strong>${d.stock}</strong></div>
       <div class="tooltip-row"><span class="tooltip-dot tooltip-dot--exp"></span>Expédiées : <strong>${d.expeditions}</strong></div>`,
    )
}

function hideTooltip(tooltip) {
  tooltip.style('opacity', 0)
}

/**
 * Dessine un camembert (donut) : tranches séparées par un liseré de 2px,
 * étiquettes directes (nom) sur les tranches assez larges, total au centre,
 * tooltip au survol. La légende HTML sous le graphe porte tous les effectifs,
 * y compris ceux des tranches trop fines pour une étiquette.
 */
function drawPie(svgRef, wrapperRef, items, total) {
  if (!svgRef || !wrapperRef || !items.length) return

  const container = wrapperRef
  const totalWidth = container.clientWidth || 320
  const size = Math.min(totalWidth, 300)
  const radius = size / 2 - 10
  const inner = radius * 0.58

  d3.select(svgRef).selectAll('*').remove()
  d3.select(container).selectAll('.chart-tooltip').remove()

  const svg = d3
    .select(svgRef)
    .attr('width', totalWidth)
    .attr('height', size)
    .append('g')
    .attr('transform', `translate(${totalWidth / 2},${size / 2})`)

  const pie = d3.pie().value((d) => d.count).sort(null) // ordre fixe, jamais trié
  const arc = d3.arc().innerRadius(inner).outerRadius(radius)
  const labelArc = d3.arc().innerRadius(radius * 0.8).outerRadius(radius * 0.8)

  const tooltip = d3
    .select(container)
    .append('div')
    .attr('class', 'chart-tooltip')
    .style('opacity', 0)
    .style('position', 'absolute')
    .style('pointer-events', 'none')

  svg
    .selectAll('path')
    .data(pie(items))
    .join('path')
    .attr('d', arc)
    .attr('fill', (d) => d.data.color)
    .attr('stroke', 'var(--bg-primary)') // liseré : sépare les tranches (CVD)
    .attr('stroke-width', 2)
    .on('mousemove', (event, d) => {
      const rect = container.getBoundingClientRect()
      tooltip
        .style('opacity', 1)
        .style('left', `${event.clientX - rect.left + 12}px`)
        .style('top', `${event.clientY - rect.top - 12}px`)
        .html(
          `<div class="tooltip-month">${d.data.label}</div>
           <div class="tooltip-row">Batteries : <strong>${d.data.count}</strong></div>
           <div class="tooltip-row">Part : <strong>${pct(d.data.count, total)}</strong></div>`,
        )
    })
    .on('mouseleave', () => hideTooltip(tooltip))

  // Étiquettes directes : seulement sur les tranches >= 7 % (les fines
  // restent lisibles via la légende et le tooltip)
  svg
    .selectAll('.pie-label')
    .data(pie(items).filter((d) => d.data.count / total >= 0.07))
    .join('text')
    .attr('class', 'pie-label')
    .attr('transform', (d) => `translate(${labelArc.centroid(d)})`)
    .attr('text-anchor', 'middle')
    .attr('dy', '0.35em')
    .attr('fill', '#ffffff')
    .attr('font-size', '11px')
    .attr('font-weight', '600')
    .attr('pointer-events', 'none')
    .text((d) => pct(d.data.count, total))

  // Total au centre
  svg
    .append('text')
    .attr('text-anchor', 'middle')
    .attr('dy', '-0.2em')
    .attr('fill', 'var(--text-primary)')
    .attr('font-size', '26px')
    .attr('font-weight', '700')
    .text(total)
  svg
    .append('text')
    .attr('text-anchor', 'middle')
    .attr('dy', '1.4em')
    .attr('fill', 'var(--text-secondary)')
    .attr('font-size', '11px')
    .text('batteries')
}

function drawPies() {
  drawPie(statusPieSvg.value, statusPieWrapper.value, statusItems.value, statusTotal.value)
  drawPie(modelPieSvg.value, modelPieWrapper.value, modelItems.value, modelTotal.value)
}

onMounted(async () => {
  try {
    // En parallèle : flux mensuels + photo du parc
    const [monthly, parc] = await Promise.all([getMonthlyStats(), getParcStats()])
    chartData.value = monthly
    parcData.value = parc
  } catch {
    errorMsg.value = 'Impossible de charger les statistiques.'
  } finally {
    loading.value = false
  }

  await nextTick()
  drawChart()
  drawPies()

  resizeObserver = new ResizeObserver(() => {
    drawChart()
    drawPies()
  })
  if (chartWrapper.value) resizeObserver.observe(chartWrapper.value)
  if (statusPieWrapper.value) resizeObserver.observe(statusPieWrapper.value)
})

onUnmounted(() => {
  resizeObserver?.disconnect()
})
</script>

<style lang="scss" scoped>
.page__title {
  display: flex;
  align-items: center;
  gap: $spacing-3;

  svg {
    color: var(--role-superadmin-text);
  }
}

.loading-state,
.error-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: $spacing-12;
  text-align: center;
}

.error-state {
  color: var(--color-error);
  gap: $spacing-3;

  svg {
    font-size: 48px;
    opacity: 0.5;
  }
}

// Carte graphique
.chart-card {
  @include card($spacing-6);
  margin-bottom: $spacing-6;

  &__header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: $spacing-4;
    margin-bottom: $spacing-5;

    @media (max-width: $breakpoint-md) {
      flex-direction: column;
    }
  }

  &__title {
    font-size: $font-size-base;
    font-weight: $font-weight-semibold;
    color: var(--text-primary);
    margin: 0;
  }

  &__subtitle {
    font-size: $font-size-xs;
    color: var(--text-secondary);
    margin: $spacing-1 0 0 0;
    max-width: 520px;

    strong {
      color: var(--text-primary);
    }
  }
}

// Camemberts côte à côte
.pies-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: $spacing-6;

  @media (max-width: $breakpoint-md) {
    grid-template-columns: 1fr;
  }
}

.pie-wrapper {
  position: relative;
  width: 100%;
  display: flex;
  justify-content: center;
}

.pie-legend {
  list-style: none;
  margin: $spacing-4 0 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: $spacing-2;

  li {
    display: flex;
    align-items: center;
    gap: $spacing-2;
    font-size: $font-size-sm;
    color: var(--text-secondary);
  }

  strong {
    margin-left: auto;
    color: var(--text-primary);
  }

  &__dot {
    width: 12px;
    height: 12px;
    border-radius: $radius-sm;
    flex-shrink: 0;
  }

  &__pct {
    width: 44px;
    text-align: right;
    font-size: $font-size-xs;
    color: var(--text-tertiary);
  }
}

.chart-wrapper {
  position: relative;
  width: 100%;
  overflow: visible;
}

.chart-svg {
  display: block;
  width: 100%;
  overflow: visible;
}

// Légende
.legend {
  display: flex;
  gap: $spacing-5;

  &__item {
    display: flex;
    align-items: center;
    gap: $spacing-2;
    font-size: $font-size-sm;
    color: var(--text-secondary);
  }

  &__dot {
    width: 12px;
    height: 12px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  &__item--stock .legend__dot {
    background-color: #6366f1;
  }

  &__item--exp .legend__dot {
    background-color: #22c55e;
  }
}
</style>

<!-- Styles globaux pour le tooltip D3 (non scoped) -->
<style lang="scss">
.chart-tooltip {
  background: var(--bg-primary);
  border: 1px solid var(--border-default);
  border-radius: $radius-md;
  padding: $spacing-3;
  font-size: $font-size-xs;
  box-shadow: $shadow-md;
  min-width: 140px;
  z-index: 10;
  transition: opacity 0.1s ease;

  .tooltip-month {
    font-weight: $font-weight-semibold;
    color: var(--text-primary);
    margin-bottom: $spacing-2;
    font-size: $font-size-sm;
  }

  .tooltip-row {
    display: flex;
    align-items: center;
    gap: $spacing-2;
    color: var(--text-secondary);
    margin-bottom: $spacing-1;

    strong {
      color: var(--text-primary);
      margin-left: auto;
      padding-left: $spacing-2;
    }
  }

  .tooltip-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;

    &--stock { background-color: #6366f1; }
    &--exp { background-color: #22c55e; }
  }
}
</style>
