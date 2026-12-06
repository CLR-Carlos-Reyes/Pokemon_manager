<script setup>
// App.vue is the parent component. It owns the shared data (the collection and stats),
// talks to the API through api.js, and passes data DOWN to child components as props.
// Children send actions back UP with emitted events (select, save, remove...).
import { ref, computed, onMounted } from 'vue';
import { api } from './api';
import NavBar from './components/NavBar.vue';
import CardSearch from './components/CardSearch.vue';
import BinderView from './components/BinderView.vue';
import StatsDashboard from './components/StatsDashboard.vue';
import CardDetailModal from './components/CardDetailModal.vue';

const view = ref('search'); // 'search' | 'binder' | 'stats'

const allItems = ref([]); // every card in the binder (used for "owned" badges and filter options)
const binderItems = ref([]); // what the binder shows after filters/sorting from the server
const binderQuery = ref({ sort: 'recent', set: '', rarity: '', type: '' });
const stats = ref(null);
const loading = ref(false);

const selected = ref(null); // { card, item } shown in the detail modal
const toast = ref(null);
let toastTimer;

function showToast(message, kind = 'success') {
  toast.value = { message, kind };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.value = null), 3500);
}

// ---- Loading data from the API --------------------------------------------
const hasFilters = computed(() => {
  const q = binderQuery.value;
  return q.sort !== 'recent' || q.set || q.rarity || q.type;
});

async function loadCollection() {
  loading.value = true;
  try {
    const all = await api.getCollection();
    allItems.value = all.items;
    binderItems.value = hasFilters.value ? (await api.getCollection(binderQuery.value)).items : all.items;
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    loading.value = false;
  }
}

async function loadStats() {
  try {
    stats.value = await api.getStats();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

const refreshAll = () => Promise.all([loadCollection(), loadStats()]);

onMounted(refreshAll);

// ---- Data passed to children as props --------------------------------------
// cardId -> how many copies the user owns (all printings/conditions together)
const ownedCounts = computed(() => {
  const map = {};
  for (const item of allItems.value) map[item.cardId] = (map[item.cardId] || 0) + item.quantity;
  return map;
});

const filterOptions = computed(() => {
  const sets = new Map();
  const rarities = new Set();
  const types = new Set();
  for (const { card } of allItems.value) {
    if (card.set?.id) sets.set(card.set.id, card.set.name);
    if (card.rarity) rarities.add(card.rarity);
    (card.types || []).forEach((t) => types.add(t));
  }
  return {
    sets: [...sets].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
    rarities: [...rarities].sort(),
    types: [...types].sort(),
  };
});

const navTotals = computed(() => stats.value?.totals || { totalCards: 0, totalValue: 0 });

// ---- Handlers for events emitted by children -------------------------------
function openCard(card) {
  selected.value = { card, item: null };
}

function openItem(item) {
  selected.value = { card: item.card, item };
}

async function saveCard(form) {
  const { card, item } = selected.value;
  try {
    if (item) {
      await api.updateItem(item._id, form);
      showToast(`Updated ${card.name}`);
    } else {
      await api.addToCollection({ cardId: card.cardId, ...form });
      showToast(`Added ${card.name} to your binder`);
    }
    selected.value = null;
    await refreshAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function removeItem(item) {
  if (!confirm(`Remove ${item.card.name} (${item.condition}) from your binder?`)) return;
  try {
    await api.deleteItem(item._id);
    showToast(`Removed ${item.card.name}`);
    selected.value = null;
    await refreshAll();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function updateQuery(query) {
  binderQuery.value = query;
  await loadCollection();
}

async function refreshPrices() {
  showToast('Refreshing prices from the TCGdex API…', 'info');
  try {
    const result = await api.refreshPrices();
    await refreshAll();
    showToast(`Prices updated for ${result.updated} card${result.updated === 1 ? '' : 's'}`);
  } catch (err) {
    showToast(err.message, 'error');
  }
}
</script>

<template>
  <NavBar
    :view="view"
    :total-cards="navTotals.totalCards"
    :total-value="navTotals.totalValue"
    @navigate="view = $event"
  />

  <main class="container">
    <CardSearch v-if="view === 'search'" :owned-counts="ownedCounts" @select="openCard" />

    <BinderView
      v-else-if="view === 'binder'"
      :items="binderItems"
      :filter-options="filterOptions"
      :query="binderQuery"
      :loading="loading"
      @select="openItem"
      @remove="removeItem"
      @update-query="updateQuery"
      @refresh-prices="refreshPrices"
      @go-search="view = 'search'"
    />

    <StatsDashboard v-else :stats="stats" @go-search="view = 'search'" />
  </main>

  <CardDetailModal
    v-if="selected"
    :card="selected.card"
    :item="selected.item"
    :owned-count="ownedCounts[selected.card.cardId] || 0"
    @close="selected = null"
    @save="saveCard"
    @remove="removeItem"
  />

  <transition name="fade">
    <div v-if="toast" :class="['toast', toast.kind]">{{ toast.message }}</div>
  </transition>
</template>
