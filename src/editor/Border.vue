<script setup>
defineProps(['w', 'h', 'id']);
</script>
<template>
  <g v-if="id" fill="none" stroke="black"
    ><rect
      x="5"
      y="5"
      :width="w - 10"
      :height="h - 10"
      :rx="id === 5 ? 50 : id === 3 ? 0 : 8"
      :stroke-width="id === 2 ? 1.5 : 2"
      :stroke-dasharray="id === 4 ? '5 3' : null" /><rect
      v-if="id === 2"
      x="9"
      y="9"
      :width="w - 18"
      :height="h - 18"
      rx="5"
  /></g>
</template>
