import './assets/main.css';

import { createApp } from 'vue';
import App from './App.vue';
import router from './router';

const app = createApp(App);

app.use(router);

app.mount('#app');

if (
  import.meta.env.PROD &&
  location.protocol !== 'file:' &&
  window.self === window.top &&
  'serviceWorker' in navigator
) {
  navigator.serviceWorker
    .register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' })
    .catch((error) => console.warn('Offline support unavailable:', error));
}
