<script setup>
import { money } from '../utils';

// A single card in a grid. Reused by both the search results and the binder.
// All of its data arrives through props.
defineProps({
  card: { type: Object, required: true }, // Card document from MongoDB
  owned: { type: Number, default: 0 }, // how many copies the user owns
  price: { type: Number, default: null }, // market price to display
  subtitle: { type: String, default: '' }, // e.g. "Near Mint · Holofoil"
});
const emit = defineEmits(['select']);
</script>

<template>
  <button class="card-tile" @click="emit('select')">
    <div class="card-image-wrap">
      <!-- The image URL comes from the TCGdex API and is stored in MongoDB -->
      <img :src="card.imageSmall" :alt="card.name" loading="lazy" />
      <span v-if="owned" class="owned-badge">×{{ owned }}</span>
    </div>
    <div class="card-info">
      <div class="card-name">{{ card.name }}</div>
      <div class="card-meta">{{ card.set?.name }} · #{{ card.number }}</div>
      <div v-if="subtitle" class="card-meta">{{ subtitle }}</div>
      <div class="card-bottom">
        <span class="rarity">{{ card.rarity }}</span>
        <span v-if="price != null" class="price">{{ money(price) }}</span>
      </div>
    </div>
  </button>
</template>
