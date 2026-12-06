<script setup>
import { reactive, watch } from 'vue';
import { variantLabel } from '../utils';
import CardTile from './CardTile.vue';

const props = defineProps({
  items: { type: Array, required: true }, // collection items from GET /api/collection
  filterOptions: { type: Object, required: true }, // { sets, rarities, types }
  query: { type: Object, required: true }, // current { sort, set, rarity, type }
  loading: { type: Boolean, default: false },
});
const emit = defineEmits(['select', 'remove', 'update-query', 'refresh-prices', 'go-search']);

// Local copy of the filters. When one changes, ask App.vue to reload from the server.
const filters = reactive({ ...props.query });
watch(
  () => ({ ...filters }),
  (value) => emit('update-query', value)
);

function clearFilters() {
  Object.assign(filters, { sort: 'recent', set: '', rarity: '', type: '' });
}
</script>

<template>
  <section>
    <div class="page-header row">
      <div>
        <h1>My Binder</h1>
        <p class="muted">Every card you own in real life. Click a card to edit or remove it.</p>
      </div>
      <button class="btn" @click="emit('refresh-prices')">↻ Refresh prices</button>
    </div>

    <div class="filters">
      <label>
        Sort
        <select v-model="filters.sort">
          <option value="recent">Recently added</option>
          <option value="value">Total value (high → low)</option>
          <option value="price">Card price (high → low)</option>
          <option value="name">Name (A → Z)</option>
          <option value="set">Set (newest first)</option>
        </select>
      </label>
      <label>
        Set
        <select v-model="filters.set">
          <option value="">All sets</option>
          <option v-for="s in filterOptions.sets" :key="s.id" :value="s.id">{{ s.name }}</option>
        </select>
      </label>
      <label>
        Rarity
        <select v-model="filters.rarity">
          <option value="">All rarities</option>
          <option v-for="r in filterOptions.rarities" :key="r" :value="r">{{ r }}</option>
        </select>
      </label>
      <label>
        Type
        <select v-model="filters.type">
          <option value="">All types</option>
          <option v-for="t in filterOptions.types" :key="t" :value="t">{{ t }}</option>
        </select>
      </label>
      <button class="btn link" @click="clearFilters">Clear</button>
    </div>

    <div v-if="loading && !items.length" class="loading">Loading your binder…</div>

    <div v-else-if="!items.length" class="empty">
      <p>No cards here yet.</p>
      <button class="btn primary" @click="emit('go-search')">Search for cards to add</button>
    </div>

    <div v-else class="card-grid">
      <div v-for="item in items" :key="item._id" class="binder-slot">
        <CardTile
          :card="item.card"
          :owned="item.quantity"
          :price="item.totalValue"
          :subtitle="`${item.condition} · ${variantLabel(item.variant)}`"
          @select="emit('select', item)"
        />
        <button class="remove-btn" title="Remove from binder" @click="emit('remove', item)">✕</button>
      </div>
    </div>
  </section>
</template>
