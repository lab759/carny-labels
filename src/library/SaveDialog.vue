<script setup>
import { onMounted, ref } from 'vue';
const props = defineProps(['initial', 'saving', 'error', 'copy']);
defineEmits(['save', 'close']);
const dialog = ref(),
  input = ref(),
  name = ref(props.initial.slice(0, 80));
onMounted(() => {
  dialog.value.showModal();
  input.value.select();
});
</script>
<template>
  <Teleport to="body">
    <dialog
      ref="dialog"
      aria-labelledby="save-title"
      @keydown.stop
      @cancel.prevent="!saving && $emit('close')"
    >
      <form @submit.prevent="name.trim() && $emit('save', name.trim())">
        <h2 id="save-title">{{ copy ? 'Save as' : 'Save label' }}</h2>
        <label
          >Label name<input ref="input" v-model="name" maxlength="80" required autofocus
        /></label>
        <p v-if="error" role="alert">{{ error }}</p>
        <p v-else>
          {{ copy ? 'Creates a new copy in My labels.' : 'Saved in this browser under My labels.' }}
        </p>
        <footer>
          <button type="button" :disabled="saving" @click="$emit('close')">Cancel</button
          ><button class="save" :disabled="saving || !name.trim()">
            {{ copy ? 'Save a copy' : 'Save' }}
          </button>
        </footer>
      </form>
    </dialog>
  </Teleport>
</template>
<style scoped>
dialog {
  margin: auto;
  width: min(380px, 92vw);
  padding: 22px;
  border: none;
  border-radius: 16px;
  color: #203638;
  background: white;
  box-shadow: 0 12px 64px #10232733;
}
dialog::backdrop {
  background: #10232766;
}
h2 {
  font-size: 19px;
  font-weight: 700;
  margin-bottom: 16px;
}
label {
  font-weight: 600;
}
input {
  display: block;
  width: 100%;
  margin: 6px 0;
  padding: 9px 10px;
  border: 1px solid #d5e0df;
  border-radius: 8px;
  font-size: 16px;
  font-weight: 400;
}
p {
  font-size: 13px;
  color: #607477;
}
p[role='alert'] {
  color: #a53626;
}
footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 20px;
}
button {
  padding: 10px 16px;
  border-radius: 9px;
  font-weight: 600;
}
.save {
  color: white;
  background: #007972;
}
</style>
