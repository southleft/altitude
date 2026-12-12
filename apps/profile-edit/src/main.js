import '@southleft/al-web-components/components/alert';
import '@southleft/al-web-components/components/avatar';
import '@southleft/al-web-components/components/button';
import '@southleft/al-web-components/components/card';
import '@southleft/al-web-components/components/divider';
import '@southleft/al-web-components/components/file-upload';
import '@southleft/al-web-components/components/heading';
import '@southleft/al-web-components/components/icon';
import '@southleft/al-web-components/components/input';
import '@southleft/al-web-components/components/layout';
import '@southleft/al-web-components/components/text-block';
import '@southleft/al-web-components/components/textarea';
import '@southleft/al-web-components/components/theme';
import './styles.css';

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
