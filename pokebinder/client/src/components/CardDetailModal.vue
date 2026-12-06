<script setup>
import { reactive, computed } from 'vue';
import { CONDITIONS, variantLabel, money, marketPrice, TYPE_COLORS } from '../utils';

const props = defineProps({
  card: { type: Object, required: true }, // the Card document
  item: { type: Object, default: null }, // the CollectionItem when editing, null when adding
  ownedCount: { type: Number, default: 0 },
});
const emit = defineEmits(['close', 'save', 'remove']);

const isEditing = computed(() => !!props.item);

// Printings the API has prices for (holofoil, reverseHolofoil...). Fall back to "normal".
const variants = computed(() => {
  const priced = (props.card.prices || []).map((p) => p.variant);
  const list = [...new Set([...priced, ...(props.card.variants || [])])];
  return list.length ? list : ['normal'];
});

// Form starts with the item's current values when editing.
const form = reactive({
  quantity: props.item?.quantity ?? 1,
  condition: props.item?.condition ?? 'Near Mint',
  variant: props.item?.variant ?? variants.value[0],
  notes: props.item?.notes ?? '',
});

const unitPrice = computed(() => marketPrice(props.card, form.variant));
const estValue = computed(() => (unitPrice.value != null ? unitPrice.value * (Number(form.quantity) || 0) : null));

function submit() {
  emit('save', { ...form, quantity: Number(form.quantity) });
}
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')">
    <div class="modal" role="dialog" :aria-label="card.name">
      <button class="close-btn" aria-label="Close" @click="emit('close')">✕</button>

      <div class="modal-body">
        <!-- High-res image from the API -->
        <img class="detail-image" :src="card.imageLarge || card.imageSmall" :alt="card.name" />

        <div class="detail-info">
          <h2>{{ card.name }}</h2>
          <p class="muted">
            {{ card.set?.name }} ({{ card.set?.series }}) · #{{ card.number }}/{{ card.set?.printedTotal }}
          </p>

          <div class="tags">
            <span
              v-for="t in card.types?.length ? card.types : [card.supertype]"
              :key="t"
              class="type-tag"
              :style="{ background: TYPE_COLORS[t] || '#777' }"
              >{{ t }}</span
            >
            <span class="tag">{{ card.rarity }}</span>
            <span v-if="card.hp" class="tag">HP {{ card.hp }}</span>
          </div>

          <table v-if="card.prices?.length" class="price-table">
            <thead>
              <tr><th>Printing</th><th>Low</th><th>Market</th><th>High</th></tr>
            </thead>
            <tbody>
              <tr v-for="p in card.prices" :key="p.variant" :class="{ highlight: p.variant === form.variant }">
                <td>{{ variantLabel(p.variant) }}</td>
                <td>{{ money(p.low) }}</td>
                <td><strong>{{ money(p.market) }}</strong></td>
                <td>{{ money(p.high) }}</td>
              </tr>
            </tbody>
          </table>
          <p v-else class="muted">No price data available for this card.</p>
          <p v-if="card.pricesUpdatedAt" class="small muted">
            TCGplayer prices updated {{ card.pricesUpdatedAt }}
            <a v-if="card.tcgplayerUrl" :href="card.tcgplayerUrl" target="_blank" rel="noopener">view on TCGplayer</a>
          </p>

          <form class="card-form" @submit.prevent="submit">
            <h3>{{ isEditing ? 'Edit your copy' : 'Add to your binder' }}</h3>
            <p v-if="!isEditing && ownedCount" class="small muted">You already own {{ ownedCount }} of this card.</p>

            <div class="form-row">
              <label>
                Quantity
                <input v-model.number="form.quantity" type="number" min="1" max="999" required />
              </label>
              <label>
                Printing
                <select v-model="form.variant">
                  <option v-for="v in variants" :key="v" :value="v">{{ variantLabel(v) }}</option>
                </select>
              </label>
              <label>
                Condition
                <select v-model="form.condition">
                  <option v-for="c in CONDITIONS" :key="c" :value="c">{{ c }}</option>
                </select>
              </label>
            </div>

            <label>
              Notes
              <textarea v-model="form.notes" rows="2" maxlength="500" placeholder="e.g. pulled from a booster at my birthday, slight whitening on the back"></textarea>
            </label>

            <p class="est-value">Estimated value: <strong>{{ money(estValue) }}</strong></p>

            <div class="form-actions">
              <button v-if="isEditing" type="button" class="btn danger" @click="emit('remove', item)">Remove</button>
              <span class="spacer"></span>
              <button type="button" class="btn" @click="emit('close')">Cancel</button>
              <button type="submit" class="btn primary">{{ isEditing ? 'Save changes' : 'Add to binder' }}</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
</template>
