<script setup lang="ts">
import { ref } from 'vue';
import type { LiveClient } from './live';
const props = defineProps<{ live: LiveClient }>();
const error = ref('');
async function refresh() {
  error.value = '';
  try {
    await props.live.discover();
  } catch (e) {
    error.value = String(e);
  }
}
</script>
<template>
  <div v-if="live.enabled" class="station-picker">
    <label
      >Print destination
      <select
        :value="live.target"
        @change="live.target = ($event.target as HTMLSelectElement).value"
      >
        <option value="">This browser</option>
        <option v-for="s in live.stations" :key="s.id" :value="s.id">
          {{ s.name }} · {{ s.device }} · {{ s.color }} · {{ s.ready ? 'Ready' : 'Busy' }}
        </option>
      </select></label
    >
    <button @click="refresh">Find shared printers</button>
    <small v-if="error">{{ error }}</small>
    <small v-else-if="live.selected">Requires approval on the connected device</small>
    <small v-else-if="!live.stations.length">No shared printers listed.</small>
  </div>
</template>
<style scoped>
.station-picker {
  display: grid;
  gap: 6px;
  border-top: 1px solid #d5e0df;
  padding-top: 10px;
  min-width: 0;
}
select {
  display: block;
  width: 100%;
  margin-top: 5px;
  border: 1px solid #cad9d9;
  padding: 7px;
  border-radius: 8px;
}
button {
  justify-self: start;
  color: #007972;
  font-weight: 600;
  cursor: pointer;
}
</style>
