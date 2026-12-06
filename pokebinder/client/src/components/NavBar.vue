<script setup>
import { money } from '../utils';

// Props: data passed down from App.vue
defineProps({
  view: { type: String, required: true },
  totalCards: { type: Number, default: 0 },
  totalValue: { type: Number, default: 0 },
});
// Events: tell App.vue which page to show
const emit = defineEmits(['navigate']);

const tabs = [
  { id: 'search', label: 'Search Cards' },
  { id: 'binder', label: 'My Binder' },
  { id: 'stats', label: 'Collection Value' },
];
</script>

<template>
  <header class="navbar">
    <div class="navbar-inner container">
      <div class="brand">
        <span class="pokeball" aria-hidden="true"></span>
        <span>PokéBinder</span>
      </div>

      <nav class="tabs">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          :class="['tab', { active: view === tab.id }]"
          @click="emit('navigate', tab.id)"
        >
          {{ tab.label }}
        </button>
      </nav>

      <div class="nav-summary">
        <span><strong>{{ totalCards }}</strong> cards</span>
        <span class="value-pill">{{ money(totalValue) }}</span>
      </div>
    </div>
  </header>
</template>
