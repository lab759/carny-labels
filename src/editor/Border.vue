<script setup>
import { computed } from 'vue';
import DecorativeBorder from './DecorativeBorder.vue';
import { borders } from './labels';
const props = defineProps(['w', 'h', 'id', 'split']);
// A whole-sticker outline extends past the panel viewport. The linked half
// completes the outline, so neither the editor nor the print adds a fold stroke.
const width = computed(() => props.w * (props.split === 'vertical' ? 2 : 1));
const height = computed(() => props.h * (props.split === 'horizontal' ? 2 : 1));
</script>
<template>
  <DecorativeBorder v-if="id >= 6" :name="borders[id]" :width :height :split />
  <g v-else-if="id" fill="none" stroke="black"
    ><rect
      x="5"
      y="5"
      :width="width - 10"
      :height="height - 10"
      :rx="id === 5 ? 50 : id === 3 ? 0 : 8"
      :stroke-width="id === 2 ? 1.5 : 2"
      :stroke-dasharray="id === 4 ? '5 3' : null" /><rect
      v-if="id === 2"
      x="9"
      y="9"
      :width="width - 18"
      :height="height - 18"
      rx="5"
  /></g>
</template>
