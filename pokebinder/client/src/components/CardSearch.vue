<script setup>
import { ref } from 'vue';
import { api } from '../api';
import { marketPrice } from '../utils';
import CardTile from './CardTile.vue';

const props = defineProps({
  ownedCounts: { type: Object, default: () => ({}) }, // cardId -> quantity owned
});
const emit = defineEmits(['select']);

const query = ref('');
const results = ref([]);
const loading = ref(false);
const error = ref('');
const warning = ref('');
const searched = ref(false);

const suggestions = ['Charizard', 'Pikachu', 'Mewtwo', 'Umbreon', 'Gengar'];

async function search(text = query.value) {
  const q = text.trim();
  if (!q) return;
  query.value = q;
  loading.value = true;
  error.value = '';
  warning.value = '';
  try {
    // Vue -> Express (/api/cards/search) -> TCGdex API -> MongoDB -> back to Vue
    const data = await api.searchCards(q);
    results.value = data.cards;
    warning.value = data.warning || '';
  } catch (err) {
    error.value = err.message;
    results.value = [];
  } finally {
    loading.value = false;
    searched.value = true;
  }
}
</script>

<template>
  <section>
    <div class="page-header">
      <h1>Find your cards</h1>
      <p class="muted">Search by Pokémon name, then click a card to add it to your binder.</p>
    </div>

    <form class="search-bar" @submit.prevent="search()">
      <input v-model="query" type="search" placeholder="e.g. Charizard, Pikachu, Mew ex" autofocus />
      <button class="btn primary" type="submit" :disabled="loading">{{ loading ? 'Searching…' : 'Search' }}</button>
    </form>

    <div v-if="!searched" class="chips">
      <span class="muted">Try:</span>
      <button v-for="s in suggestions" :key="s" class="chip" @click="search(s)">{{ s }}</button>
    </div>

    <p v-if="warning" class="notice warn">{{ warning }}</p>
    <p v-if="error" class="notice error">{{ error }}</p>

    <div v-if="loading" class="loading">Searching the TCGdex API… (the first search can take a few seconds)</div>

    <template v-else-if="results.length">
      <p class="muted result-count">{{ results.length }} cards found</p>
      <div class="card-grid">
        <CardTile
          v-for="card in results"
          :key="card.cardId"
          :card="card"
          :owned="props.ownedCounts[card.cardId] || 0"
          :price="marketPrice(card)"
          @select="emit('select', card)"
        />
      </div>
    </template>

    <p v-else-if="searched && !error" class="empty">No cards found for “{{ query }}”. Check the spelling and try again.</p>
  </section>
</template>
