import '@southleft/al-web-components/css/main.css';
import '@southleft/al-web-components/project/altitude.css';
import '@southleft/al-web-components';
import { camera, check, globe, mapPin } from '@southleft/al-web-components/components/icon/glyphs';
import { registerIcons } from '@southleft/al-web-components/components/icon/registry';
import './styles.css';

registerIcons({ camera, check, globe, 'map-pin': mapPin });

const saveButton = document.querySelector('#save-button');
const cancelButton = document.querySelector('#cancel-button');
const confirmation = document.querySelector('#save-confirmation');
const form = document.querySelector('#profile-form');

saveButton?.addEventListener('click', () => {
  confirmation?.setAttribute('isActive', '');
  saveButton.textContent = 'Saved';
  window.setTimeout(() => {
    saveButton.innerHTML = '<al-icon slot="before" name="check"></al-icon>Save changes';
  }, 1800);
});

cancelButton?.addEventListener('click', () => {
  form?.reset();
  confirmation?.removeAttribute('isActive');
});
