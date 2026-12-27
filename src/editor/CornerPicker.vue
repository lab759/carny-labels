<script setup>
defineProps(['line', 'value']);
const emit = defineEmits(['change']);
const corners = [
  { id: 'sharp', name: 'Sharp corners', path: 'M4 20V4H20' },
  { id: 'round', name: 'Rounded corners', path: 'M4 20V14A10 10 0 0 1 14 4H20' },
  { id: 'bevel', name: 'Beveled corners', path: 'M4 20V12L12 4H20' },
];
const ends = [
  { id: 'sharp', name: 'Flat ends', path: 'M2 5H22V19H2Z' },
  { id: 'round', name: 'Rounded ends', path: 'M2 5H15A7 7 0 0 1 15 19H2Z' },
  { id: 'bevel', name: 'Beveled ends', path: 'M2 5H17L22 10V14L17 19H2Z' },
];
</script>
<template>
  <div class="row text-sm" role="group" :aria-label="line ? 'Line ends' : 'Corners'">
    {{ line ? 'Line ends' : 'Corners' }}
    <div class="corner-picker">
      <button
        v-for="option in line ? ends : corners"
        :key="option.id"
        :title="option.name"
        :aria-label="option.name"
        :aria-pressed="value === option.id"
        :class="{ chosen: value === option.id }"
        @click="value !== option.id && emit('change', option.id)"
      >
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          :fill="line ? 'currentColor' : 'none'"
          :stroke="line ? 'none' : 'currentColor'"
          stroke-width="3"
        >
          <path :d="option.path" />
        </svg>
      </button>
    </div>
  </div>
</template>
