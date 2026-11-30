import { fixture, html } from '@open-wc/testing-helpers';
import { describe, expect, it } from 'vitest';
import './file-upload';
import type { ALFileUpload, FileUploadAddDetail, FileUploadRemoveDetail } from './file-upload';

const input = (el: ALFileUpload) => el.shadowRoot!.querySelector('input[type="file"]') as HTMLInputElement;

/** Simulate a drop of these files onto the input, the path `handleOnFileChange` reads. */
async function drop(el: ALFileUpload, files: File[]) {
  const transfer = new DataTransfer();
  files.forEach((f) => transfer.items.add(f));
  const evt = new DragEvent('drop', { bubbles: true, composed: true, cancelable: true, dataTransfer: transfer });
  input(el).dispatchEvent(evt);
  await el.updateComplete;
}

const file = (name: string, type: string, bytes = 10) => new File([new Uint8Array(bytes)], name, { type });

function added(el: ALFileUpload) {
  const seen: FileUploadAddDetail[] = [];
  el.addEventListener('onFileUploadFileUpload', (e) => seen.push((e as CustomEvent<FileUploadAddDetail>).detail));
  return seen;
}

describe('al-file-upload', () => {
  it('reports each File itself in the event detail (fileObject was an [index, File] tuple)', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments"></al-file-upload>`);
    const seen = added(el);
    const pdf = file('report.pdf', 'application/pdf');
    await drop(el, [pdf]);

    expect(seen).toHaveLength(1);
    const [entry] = seen[0].uploadedFiles;
    expect(entry.file).toBe(pdf);
    expect(entry.fileObject[1]).toBe(pdf); // deprecated tuple still there
    expect(entry.status).toBe('Uploading');
    expect(entry.fieldId).toBeTruthy();
  });

  it('accepts the documented ".pdf, .png" extension form, trimmed and case-insensitive', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments" accept=".pdf, .PNG"></al-file-upload>`);
    const seen = added(el);
    await drop(el, [file('a.pdf', 'application/pdf'), file('B.png', 'image/png'), file('c.gif', 'image/gif')]);

    const byName = Object.fromEntries(seen[0].uploadedFiles.map((f) => [f.file.name, f]));
    expect(byName['a.pdf'].fileFormatError).toBe(false);
    expect(byName['B.png'].fileFormatError).toBe(false);
    expect(byName['c.gif'].fileFormatError).toBe(true);
    expect(byName['c.gif'].status).toBe('Failed');
  });

  it('accepts MIME types and wildcards with spaces after the commas', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Media" accept="application/pdf, image/*"></al-file-upload>`);
    const seen = added(el);
    await drop(el, [file('a.pdf', 'application/pdf'), file('b.jpg', 'image/jpeg'), file('c.txt', 'text/plain')]);

    expect(seen[0].uploadedFiles.map((f) => f.fileFormatError)).toEqual([false, false, true]);
  });

  it('enforces fileSizeLimit', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments" fileSizeLimit="1"></al-file-upload>`);
    const seen = added(el);
    await drop(el, [file('small.pdf', 'application/pdf', 10), file('big.pdf', 'application/pdf', 2 * 1024 * 1024)]);
    expect(seen[0].uploadedFiles.map((f) => f.fileSizeExceeded)).toEqual([false, true]);
  });

  it('names each remove button after its file and reports the removed entry', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments"></al-file-upload>`);
    await drop(el, [file('report.pdf', 'application/pdf'), file('photo.png', 'image/png')]);

    const removeButtons = [...el.shadowRoot!.querySelectorAll('.al-c-file-upload__close-button')] as HTMLElement[];
    expect(removeButtons.map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Remove report.pdf', 'Remove photo.png']);

    const removed: FileUploadRemoveDetail[] = [];
    el.addEventListener('onFileUploadFileRemove', (e) => removed.push((e as CustomEvent<FileUploadRemoveDetail>).detail));
    removeButtons[0].click();
    await el.updateComplete;

    expect(removed).toHaveLength(1);
    expect(removed[0].removedFile.file.name).toBe('report.pdf');
    expect(removed[0].updatedFiles.map((f) => f.file.name)).toEqual(['photo.png']);
  });

  it('applies uploadFiles status reports, and ignores a report that arrives before any file', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments" uploadTime="60"></al-file-upload>`);
    // Used to throw `Cannot read properties of undefined (reading 'findIndex')`.
    el.uploadFiles = [{ fileId: 'nope', file: 'x.pdf', status: 'Failed', statusText: 'Server said no' }];
    await el.updateComplete;

    const seen = added(el);
    await drop(el, [file('report.pdf', 'application/pdf')]);
    const id = seen[0].uploadedFiles[0].fieldId;

    el.uploadFiles = [{ fileId: id, file: 'report.pdf', status: 'Failed', statusText: 'Virus scan failed' }];
    // updated() re-assigns filesState, which schedules a second render.
    while (!(await el.updateComplete));
    expect(el.shadowRoot!.querySelector('.al-c-file-upload__item')!.textContent).toContain('Virus scan failed');
  });

  it('sets aria-invalid and references the error note only while isError is on', async () => {
    const el = await fixture<ALFileUpload>(
      html`<al-file-upload label="Attachments" fieldNote="PDF only." errorNote="Attach a file." isError></al-file-upload>`
    );
    const ids = input(el).getAttribute('aria-describedby')!.split(' ');
    expect(ids).toHaveLength(2);
    for (const id of ids) expect(el.shadowRoot!.querySelector(`[id="${id}"]`)).not.toBeNull();
    expect(input(el).getAttribute('aria-invalid')).toBe('true');

    el.isError = false;
    await el.updateComplete;
    expect(input(el).getAttribute('aria-describedby')!.split(' ')).toHaveLength(1);
    expect(input(el).hasAttribute('aria-invalid')).toBe(false);
  });

  it('ignores drops while disabled', async () => {
    const el = await fixture<ALFileUpload>(html`<al-file-upload label="Attachments" isDisabled></al-file-upload>`);
    const seen = added(el);
    await drop(el, [file('report.pdf', 'application/pdf')]);
    expect(seen).toHaveLength(0);
    expect(el.shadowRoot!.querySelectorAll('.al-c-file-upload__item')).toHaveLength(0);
  });
});
