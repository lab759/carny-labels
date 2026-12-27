import { labelsPlugin } from './plugin.ts';
export const messages = labelsPlugin.messages({
  en: {
    title: 'Carny Labels',
    label: 'Thermal label',
    read: 'Read',
    write: 'Edit',
    invalid: 'Invalid label data',
    conflict: 'Label changed. Reload the current revision before editing.',
  },
  de: {
    title: 'Carny Labels',
    label: 'Thermoetikett',
    read: 'Lesen',
    write: 'Bearbeiten',
    invalid: 'Ungültiges Etikett',
    conflict: 'Etikett geändert. Bitte neu laden.',
  },
});
