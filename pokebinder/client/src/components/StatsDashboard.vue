<script setup>
import { computed } from 'vue';
import { money, variantLabel, TYPE_COLORS } from '../utils';

// All numbers here come from GET /api/collection/stats,
// which MongoDB calculates with an aggregation pipeline.
const props = defineProps({
  stats: { type: Object, default: null },
});
const emit = defineEmits(['go-search']);

const maxRarityValue = computed(() => Math.max(1, ...(props.stats?.byRarity || []).map((r) => r.value)));
const maxTypeCount = computed(() => Math.max(1, ...(props.stats?.byType || []).map((t) => t.count)));
</script>

<template>
  <section>
    <div class="page-header">
      <h1>Collection Value</h1>
      <p class="muted">Calculated by MongoDB from your binder and the latest TCGplayer market prices.</p>
    </div>

    <div v-if="!stats" class="loading">Loading stats…</div>

    <div v-else-if="!stats.totals.totalCards" class="empty">
      <p>Add some cards to see what your collection is worth.</p>
      <button class="btn primary" @click="emit('go-search')">Search for cards</button>
    </div>

    <template v-else>
      <div class="stat-row">
        <div class="stat">
          <div class="stat-label">Total value</div>
          <div class="stat-value">{{ money(stats.totals.totalValue) }}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Cards owned</div>
          <div class="stat-value">{{ stats.totals.totalCards }}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Unique cards</div>
          <div class="stat-value">{{ stats.totals.uniqueCards }}</div>
        </div>
        <div class="stat">
          <div class="stat-label">Sets started</div>
          <div class="stat-value">{{ stats.bySet.length }}</div>
        </div>
      </div>

      <div class="panel">
        <h2>Most valuable cards</h2>
        <div class="top-cards">
          <div v-for="(item, i) in stats.mostValuable" :key="item._id" class="top-card">
            <span class="rank">{{ i + 1 }}</span>
            <img :src="item.card.imageSmall" :alt="item.card.name" />
            <div class="top-card-name">{{ item.card.name }}</div>
            <div class="small muted">{{ variantLabel(item.variant) }} · {{ item.condition }}</div>
            <div class="price">{{ money(item.unitPrice) }}</div>
          </div>
        </div>
      </div>

      <div class="panel">
        <h2>Set completion</h2>
        <div v-for="set in stats.bySet" :key="set.setId" class="set-row">
          <img v-if="set.logo" :src="set.logo" :alt="set.name" class="set-logo" />
          <div class="set-main">
            <div class="set-title">
              <strong>{{ set.name }}</strong>
              <span class="muted small">{{ set.series }}</span>
            </div>
            <div class="bar">
              <div class="bar-fill" :style="{ width: (set.completion || 0) + '%' }"></div>
            </div>
            <div class="small muted">
              {{ set.ownedUnique }} / {{ set.printedTotal }} cards ({{ set.completion ?? 0 }}%) · {{ money(set.value) }}
            </div>
          </div>
        </div>
      </div>

      <div class="two-col">
        <div class="panel">
          <h2>Value by rarity</h2>
          <div v-for="r in stats.byRarity" :key="r.rarity" class="hbar-row">
            <span class="hbar-label">{{ r.rarity }}</span>
            <div class="hbar"><div class="hbar-fill" :style="{ width: (r.value / maxRarityValue) * 100 + '%' }"></div></div>
            <span class="hbar-num">{{ money(r.value) }}</span>
          </div>
        </div>

        <div class="panel">
          <h2>Cards by type</h2>
          <div v-for="t in stats.byType" :key="t.type" class="hbar-row">
            <span class="hbar-label">{{ t.type }}</span>
            <div class="hbar">
              <div
                class="hbar-fill"
                :style="{ width: (t.count / maxTypeCount) * 100 + '%', background: TYPE_COLORS[t.type] || '#888' }"
              ></div>
            </div>
            <span class="hbar-num">{{ t.count }}</span>
          </div>
        </div>
      </div>
    </template>
  </section>
</template>
