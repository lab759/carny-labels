<script setup>
import { ref } from 'vue';
import { onClickOutside } from '@vueuse/core';
defineProps(['label', 'disabled']);
const root = ref(),
  trigger = ref(),
  open = ref(false);
onClickOutside(root, () => {
  open.value = false;
});
function close() {
  open.value = false;
  trigger.value.focus();
}
</script>
<template>
  <div
    ref="root"
    class="toolbar-menu"
    @keydown.esc.stop="close"
    @focusout="!root.contains($event.relatedTarget) && (open = false)"
  >
    <button
      ref="trigger"
      :aria-label="label"
      :title="label"
      :aria-expanded="open"
      :disabled="disabled"
      @click="open = !open"
    >
      <slot name="icon" />
    </button>
    <div v-if="open" class="options" @mousedown.prevent @click="close"><slot /></div>
  </div>
</template>
<style scoped>
.toolbar-menu {
  position: relative;
  display: flex;
}
.toolbar-menu > button[aria-expanded='true'] {
  background: #edf3f3;
}
.options {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 10;
  padding: 4px;
  background: white;
  border-radius: 10px;
  box-shadow: 0 4px 20px #10232726;
  border: 1px solid var(--line);
  white-space: nowrap;
  display: grid;
  min-width: 145px;
}
.options :slotted(button) {
  justify-content: flex-start;
  padding-inline: 12px;
}
</style>
