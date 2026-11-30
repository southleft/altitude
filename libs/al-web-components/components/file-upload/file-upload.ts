import { TemplateResult, nothing, unsafeCSS } from 'lit';
import { property, state } from 'lit/decorators.js';
import { ifDefined } from 'lit/directives/if-defined.js';
import { html, unsafeStatic } from 'lit/static-html.js';
import { nanoid } from 'nanoid';
import register from '../../directives/register';
import PackageJson from '../../package.json';
import { ALElement } from '../ALElement';
import { ALButton } from '../button/button';
import { ALFieldNote } from '../field-note/field-note';
import { ALIconClose } from '../icon/icons/close';
import { ALIconDocument } from '../icon/icons/document';
import { ALIconSuccess } from '../icon/icons/success';
import { ALIconWarningCircle } from '../icon/icons/warning-circle';
import { ALProgress } from '../progress/progress';
import styles from './file-upload.scss';

/** The two built-in failure messages; see `textConfig`. */
export interface FileUploadTextConfig {
  /** Shown under a file whose type does not match `accept`. */
  fileFormatErrorText: string;
  /** Shown under a file larger than `fileSizeLimit`. */
  fileSizeErrorText: string;
}

/** One file in the list, as reported by both events. */
export interface filesStateConfig {
  /** The `File` the user picked or dropped. Read this one. */
  file: File;
  /**
   * The `[index, File]` pair from `Object.entries(fileList)`.
   *
   * @deprecated Use `file`. This was always a tuple, never a `File`: read
   * `fileObject[1]` if you still depend on it.
   */
  fileObject: [string, File];
  /** The id that identifies this file in `uploadFiles` (its `fileId`). */
  fieldId: string;
  /** `Uploading`, `Success` or `Failed`. */
  status: string;
  /** A failure message set through `uploadFiles`; empty otherwise. */
  statusText: string;
  /** The file is larger than `fileSizeLimit`. */
  fileSizeExceeded: boolean;
  /** The file's type does not match `accept`. */
  fileFormatError: boolean;
}

/** One entry of `uploadFiles`: the real upload status of one listed file. */
export interface FileUploadProgressStream {
  /** The `fieldId` of the file, taken from the event detail. */
  fileId: string;
  /** The file's name. Informational only; matching uses `fileId`. */
  file: string;
  /** `Uploading`, `Success` or `Failed`. */
  status: string;
  /** For `Failed`, the message shown under the file. */
  statusText: string;
}

/** `event.detail` of `onFileUploadFileUpload`. */
export interface FileUploadAddDetail {
  /** The files this pick or drop added, including any that failed validation. */
  uploadedFiles: filesStateConfig[];
}

/** `event.detail` of `onFileUploadFileRemove`. */
export interface FileUploadRemoveDetail {
  /** The files still listed after the removal. */
  updatedFiles: filesStateConfig[];
  /** The file that was removed. */
  removedFile: filesStateConfig;
}

/**
 * Does `file` match one `accept` token? Tokens follow the native `accept`
 * attribute: a MIME type (`image/png`), a wildcard (`image/*`) or an
 * extension (`.png`), all case-insensitive.
 */
function matchesAcceptToken(file: File, token: string): boolean {
  const t = token.toLowerCase();
  const type = (file.type || '').toLowerCase();
  if (t.startsWith('.')) return file.name.toLowerCase().endsWith(t);
  if (t.endsWith('/*')) return type.startsWith(t.slice(0, -1));
  return type === t;
}

export const defaultTextConfig: FileUploadTextConfig = {
  fileFormatErrorText: 'Failed, file format error',
  fileSizeErrorText: 'Failed, file size exceeded the size limit'
};

/**
 * A labelled drop zone for picking files, plus the list of picked files with
 * a status per file. The whole zone is the native file input, so clicking
 * anywhere in it (or pressing Enter / Space while it has focus) opens the
 * file browser, and files can be dropped onto it.
 *
 * It UPLOADS NOTHING. Your code reads the files from
 * `onFileUploadFileUpload` (each entry's `file` is the `File`), sends them,
 * and reports back through `uploadFiles`. Until you do, every accepted file
 * shows "uploading" with a SIMULATED progress bar that turns to "success"
 * after `uploadTime` seconds whether or not anything was sent; report
 * `Failed` (with a `statusText`) before then to show a failure instead.
 *
 * Validation happens on pick: a file larger than `fileSizeLimit` or not
 * matching `accept` is listed as failed, with the matching `textConfig`
 * message, and is still included in the event so you can decide what to do.
 * Without `multiple`, the picker allows one file per pick, but picks and
 * drops still add to the list; remove the old file yourself if you need a
 * single file.
 *
 * It is NOT form-associated: nothing is submitted with an owning `form`, and
 * `name` and `isRequired` only reach the internal input. Use the event to
 * collect the files.
 *
 * Use it for attaching documents or images to a record. Do not use it for a
 * single avatar or image crop (build on a plain file input with a preview),
 * or for picking from files already stored in your system (use a list or
 * table with selection).
 *
 * Accessibility: the label is associated with the input (visually hidden
 * with `hideLabel`); the field note and, while `isError`, the error note are
 * referenced by `aria-describedby`; `isError` sets `aria-invalid`. Keyboard
 * focus is shown as a ring around the drop zone. Each listed file has a
 * remove button named "Remove" plus the file name (fixed English). Slot no
 * interactive control into the drop zone: it sits under the invisible input,
 * so it would be a dead tab stop.
 *
 * @summary Drop zone + file list with per-file status; you upload the files from the event and report back via uploadFiles.
 *
 * @slot - The drop-zone content: typically a large decorative `al-icon` (`name="cloud-arrow-up"` or `name="file-text"`) and a short instruction such as "Drag files here or click to browse". Text only; no buttons or links (they would sit under the input and do nothing).
 * @slot field-note - Replaces the `fieldNote` text with your own content.
 * @slot error - Replaces the `errorNote` text with your own content. Shown only while `isError` is set.
 *
 * @fires {CustomEvent<FileUploadAddDetail>} onFileUploadFileUpload - Fired when files are picked or dropped. Detail: `{ uploadedFiles }`, one entry per file added by this interaction (failed ones included); read `entry.file` for the `File` and keep `entry.fieldId` to report its status through `uploadFiles`.
 * @fires {CustomEvent<FileUploadRemoveDetail>} onFileUploadFileRemove - Fired when the user removes a file from the list. Detail: `{ updatedFiles, removedFile }`: the files still listed, and the one removed (cancel its upload if it is in flight).
 */
export class ALFileUpload extends ALElement {
  static el = 'al-file-upload';

  private elementMap = register({
    elements: [
      [ALFieldNote.el, ALFieldNote],
      [ALIconClose.el, ALIconClose],
      [ALIconWarningCircle.el, ALIconWarningCircle],
      [ALIconSuccess.el, ALIconSuccess],
      [ALIconDocument.el, ALIconDocument],
      [ALProgress.el, ALProgress],
      [ALButton.el, ALButton]
    ],
    suffix: (globalThis as any).alAutoRegistry === true ? '' : PackageJson.version
  });

  private fieldNoteEl = unsafeStatic(this.elementMap.get(ALFieldNote.el));
  private iconCloseEl = unsafeStatic(this.elementMap.get(ALIconClose.el));
  private iconWarningEl = unsafeStatic(this.elementMap.get(ALIconWarningCircle.el));
  private iconDoneEl = unsafeStatic(this.elementMap.get(ALIconSuccess.el));
  private iconDocumentEl = unsafeStatic(this.elementMap.get(ALIconDocument.el));
  private progressEl = unsafeStatic(this.elementMap.get(ALProgress.el));
  private buttonEl = unsafeStatic(this.elementMap.get(ALButton.el));

  static get styles() {
    return unsafeCSS(styles.toString());
  }

  /**
   * The id of the internal file input, used to associate the label.
   * Generated when omitted.
   */
  @property()
  accessor fieldId: string;

  /**
   * The visible label and the drop zone's accessible name ("Attachments").
   * Always set it; hide it visually with `hideLabel`.
   */
  @property()
  accessor label: string;

  /**
   * Sets `name` on the internal file input.
   * This component is not form-associated, so nothing is submitted under it:
   * collect the files from `onFileUploadFileUpload`.
   */
  @property()
  accessor name: string;

  /**
   * Has no effect: browsers ignore `value` on a file input.
   *
   * @deprecated There is nothing to set. Read the files from
   * `onFileUploadFileUpload` instead.
   */
  @property()
  accessor value: string;

  /**
   * Helper text rendered inside the drop zone, under its content.
   * Referenced by the input's `aria-describedby`; say what is accepted ("PDF
   * or PNG, up to 10 MB each").
   */
  @property()
  accessor fieldNote: string;

  /**
   * Error text rendered while `isError` is set.
   * Referenced by the input's `aria-describedby` while it shows. For a failure
   * of one file, report it through `uploadFiles` instead.
   */
  @property()
  accessor errorNote: string;

  /**
   * The id given to the rendered field note, which the input's `aria-describedby` points at.
   * Generated when a field note is shown and no id was supplied. It names the
   * internal note; it is not a way to point at an element of your own.
   */
  @property()
  accessor ariaDescribedBy: string;

  /**
   * Sets `required` on the internal file input.
   * It shows no marker and blocks nothing: the component is not form-
   * associated, so no form sees it. Validate in your own code.
   */
  @property({ type: Boolean })
  accessor isRequired: boolean;

  /**
   * Disables the file input and dims the whole component; drops are ignored.
   */
  @property({ type: Boolean })
  accessor isDisabled: boolean;

  /**
   * Shows the error treatment, renders `errorNote` (or the `error` slot) and sets `aria-invalid="true"` on the input.
   */
  @property({ type: Boolean })
  accessor isError: boolean;

  /**
   * True while files are dragged over the drop zone.
   *
   * @internal
   */
  @state()
  accessor isDragging: boolean;

  /**
   * Hides the label visually while keeping it as the input's accessible name.
   */
  @property({ type: Boolean })
  accessor hideLabel: boolean;

  /**
   * The listed files.
   *
   * @internal
   */
  @state()
  accessor filesState: filesStateConfig[];

  /**
   * The two failure messages shown under a file that fails validation on pick.
   * Shape: `{ fileFormatErrorText, fileSizeErrorText }`. Defaults to "Failed,
   * file format error" and "Failed, file size exceeded the size limit". Set it
   * as a property (or a JSON attribute) to localise or reword them.
   */
  @property({ type: Object })
  accessor textConfig: FileUploadTextConfig = {
    fileFormatErrorText: defaultTextConfig.fileFormatErrorText,
    fileSizeErrorText: defaultTextConfig.fileSizeErrorText
  };

  /**
   * Your report of the real upload status of each listed file.
   * Shape: `[{ fileId, file, status, statusText }]`, where `fileId` is the
   * `fieldId` from the event detail and `status` is `Uploading`, `Success` or
   * `Failed` (with `statusText` as the message). Assign a NEW array (as a
   * property) each time; entries whose `fileId` is not listed are ignored.
   */
  @property({ type: Array })
  accessor uploadFiles: FileUploadProgressStream[];

  /**
   * Seconds before an accepted file still marked `Uploading` flips to `Success` on its own.
   * The progress bar is SIMULATED. Defaults to 1. Raise it past your real
   * upload time if you report statuses through `uploadFiles`.
   */
  @property({ type: Number })
  accessor uploadTime: number = 1;

  /**
   * The largest file accepted, in megabytes.
   * Defaults to 75. Larger files are listed as failed with
   * `textConfig.fileSizeErrorText`. A megabyte is 1,048,576 bytes on Windows
   * and 1,000,000 bytes elsewhere, matching what each system's file browser
   * reports.
   */
  @property({ type: Number })
  accessor fileSizeLimit: number = 75;

  /**
   * The accepted file types, as in the native `accept` attribute.
   * A comma-separated list of extensions (`.pdf, .png`), MIME types
   * (`application/pdf`) and wildcards (`image/*`), case-insensitive. It
   * filters the file browser and validates every picked or dropped file; a
   * file that matches no entry is listed as failed. Unset accepts anything.
   */
  @property()
  accessor accept: string;

  /**
   * Lets the file browser select several files at once.
   * Without it the browser allows one per pick, but picks and drops still add
   * to the list.
   */
  @property({ type: Boolean })
  accessor multiple: boolean;

  /** The `accept` entries, trimmed, empty ones dropped. */
  private get acceptTokens(): string[] {
    return (this.accept ?? '')
      .split(',')
      .map((token) => token.trim())
      .filter(Boolean);
  }

  /** Generated id for the ERROR note, separate from `ariaDescribedBy`. */
  private errorNoteId: string;

  private get hasFieldNote(): boolean {
    return Boolean(this.fieldNote || this.slotNotEmpty('field-note'));
  }

  private get hasErrorNote(): boolean {
    return Boolean((this.errorNote || this.slotNotEmpty('error')) && this.isError);
  }

  /** The ids `aria-describedby` should list: only notes actually rendered. */
  private get describedBy(): string | undefined {
    const ids = [this.hasFieldNote ? this.ariaDescribedBy : undefined, this.hasErrorNote ? this.errorNoteId : undefined].filter(
      Boolean
    );
    return ids.length ? ids.join(' ') : undefined;
  }

  constructor() {
    super();
    this.handleOnDragOver = this.handleOnDragOver.bind(this);
    this.handleOnDragEnd = this.handleOnDragEnd.bind(this);
    this.handleOnFileChange = this.handleOnFileChange.bind(this);
    this.handleOnFileRemove = this.handleOnFileRemove.bind(this);
  }

  /**
   * Connected callback lifecycle
   * 1. Sets a unique field ID if not already assigned using nanoid().
   * 2. Checks and assigns a unique ariaDescribedBy ID if fieldNote is present and no ariaDescribedBy is specified.
   */
  connectedCallback() {
    super.connectedCallback();
    /* 1 */
    this.fieldId = this.fieldId || nanoid();
    /* 2 */
    if (this.fieldNote) {
      this.ariaDescribedBy = this.ariaDescribedBy || nanoid();
    }
  }

  /**
   * Generate the note ids lazily too, so a `fieldNote` or `errorNote` assigned after the element connected is still referenced.
   */
  willUpdate() {
    if (this.hasFieldNote && !this.ariaDescribedBy) this.ariaDescribedBy = nanoid();
    if ((this.errorNote || this.slotNotEmpty('error')) && !this.errorNoteId) this.errorNoteId = nanoid();
  }

  /**
   * Updated lifecycle
   * 1. Iterates over the changed properties of the component after an update.
   * 2. Checks if the changed property is 'uploadFiles' and it has been modified.
   * 3. Creates a new array to update file states.
   * 4. Finds and updates the status and status text for each file in the file upload progress.
   * 5. Updates the component's file state with the modified file statuses.
   * @param changedProperties - A map of changed properties in the component after an update.
   */
  updated(changedProperties: Map<string, unknown>) {
    /* 1 */
    changedProperties.forEach((oldValue, propName) => {
      /* 2 */
      if (propName === 'uploadFiles' && this.uploadFiles !== oldValue) {
        /* A report that arrives before any file is listed (or is cleared)
           has nothing to update; this used to throw on `undefined.findIndex`. */
        if (!this.filesState || !Array.isArray(this.uploadFiles)) return;
        /* 3 */
        const updateFiles = this.filesState;
        this.uploadFiles.forEach((file) => {
          /* 4 */
          const index = updateFiles.findIndex((f: any) => f.fieldId === file.fileId);
          if (index > -1) {
            updateFiles[index].status = file.status;
            updateFiles[index].statusText = file.statusText;
          }
        });
        /* 5 */
        this.filesState = [];
        this.filesState = updateFiles;
      }
    });
  }

  /**
   * Set file size
   * 1. On Windows, a megabyte is 1,048,576 bytes (what Explorer reports).
   * 2. Everywhere else it is 1,000,000 bytes (what macOS, Linux, iOS and
   *    Android report). This used to return `undefined` on any platform it did
   *    not recognise (ChromeOS, for one), and `size > undefined` is false, so
   *    the limit silently stopped being enforced there.
   * @param fileSize - The size of the file in megabytes.
   * @returns The size of the file in bytes.
   *
   * @internal
   */
  setFileSize(fileSize: number) {
    const platform = typeof navigator === 'undefined' ? '' : navigator.appVersion || navigator.userAgent || '';
    if (platform.indexOf('Win') !== -1) {
      return fileSize * 1024 * 1024; /* 1 */
    }
    return fileSize * 1000 * 1000; /* 2 */
  }

  /**
   * Handle on drag over
   * 1. Prevent the default behavior for the drag event.
   * 2. Check if the dragging state is false, then set it to true to indicate the drag has ended.
   *
   * @internal
   */
  handleOnDragOver(e: DragEvent) {
    /* 1 */
    e.preventDefault();
    /* 2 */
    if (!this.isDragging) {
      this.isDragging = true;
    }
  }

  /**
   * Handle on drag end
   * 1. Prevent the default behavior for the drag event.
   * 2. Check if the dragging state is true, then set it to false to indicate the drag has ended.
   *
   * @internal
   */
  handleOnDragEnd(e: DragEvent) {
    /* 1 */
    e.preventDefault();
    /* 2 */
    if (this.isDragging) {
      this.isDragging = false;
    }
  }

  /**
   * Handle on file remove
   * 1. Filter out the files except the one being removed using its fieldId.
   * 2. If all files are removed, set 'filesState' to null.
   * 3. Dispatch an event to notify that files have been removed.
   *
   * @internal
   */
  handleOnFileRemove(fieldId: string) {
    /* 1 */
    const files = this.filesState ?? [];
    const removedFile = files.find((file) => file.fieldId === fieldId);
    const updatedFiles = files.filter((file) => file.fieldId !== fieldId);
    this.filesState = updatedFiles;
    /* 2 */
    if (updatedFiles.length === 0) {
      this.filesState = null;
    }
    /* 3 */
    this.dispatch({ eventName: 'onFileUploadFileRemove', detailObj: { updatedFiles, removedFile } });
  }

  /**
   * Handle on file change
   * 1. Copy existing files from state to a new variable
   * 2. Append new files to this new array, validating size and type
   * 3. Set new state with existing and newly selected files
   * 4. Transition 'Uploading' status to 'Success' after uploadTime
   *
   * `accept` is matched the way the native attribute is: every entry is
   * trimmed, and `.ext`, `type/sub` and `type/*` entries all work. It used to
   * be split on "," without trimming and compared with the MIME type only, so
   * the documented `.jpg, .png` form rejected every file.
   *
   * @internal
   */
  handleOnFileChange(e: any) {
    const fileObjects = e.dataTransfer?.files || e.target?.files;
    if (!fileObjects) return;
    if (this.isDisabled) return;

    /* 1 */
    const files: filesStateConfig[] = [...(this.filesState ?? [])];

    const uploadedFiles: filesStateConfig[] = [];

    const acceptTokens = this.acceptTokens;
    const sizeLimit = this.setFileSize(this.fileSizeLimit);

    /* 2 */
    Object.entries(fileObjects as FileList).forEach((entry) => {
      const file = entry[1];
      const filesizerror = file.size > sizeLimit;
      const fileformaterror = acceptTokens.length > 0 && !acceptTokens.some((token) => matchesAcceptToken(file, token));
      const fileObj: filesStateConfig = {
        file,
        fileObject: entry,
        status: filesizerror || fileformaterror ? 'Failed' : 'Uploading',
        fieldId: nanoid(),
        statusText: '',
        fileSizeExceeded: filesizerror,
        fileFormatError: fileformaterror
      };

      uploadedFiles.push(fileObj);

      files.push(fileObj);
    });

    this.dispatch({ eventName: 'onFileUploadFileUpload', detailObj: { uploadedFiles } });
    /* 3 */
    this.filesState = files;

    /* 4 */
    setTimeout(() => {
      if (!this.filesState) return;
      const updatedFiles = this.filesState.map((file) => {
        if (file.status === 'Uploading') {
          return {
            ...file,
            status: 'Success'
          };
        }
        return file;
      });
      this.filesState = updatedFiles;
    }, this.uploadTime * 1000);
  }

  render() {
    const componentClassNames = this.componentClassNames('al-c-file-upload', {
      'al-is-dragging': this.isDragging === true,
      'al-is-error': this.isError === true,
      'al-is-disabled': this.isDisabled,
      'al-has-hidden-label': this.hideLabel
    });

    return html`
      <div class="${componentClassNames}">
        <label class="al-c-file-upload__label" for="${this.fieldId}">${this.label}</label>
        <div
          class="al-c-file-upload__body"
          @dragover=${this.handleOnDragOver}
          @dragend=${this.handleOnDragEnd}
          @dragleave=${this.handleOnDragEnd}
          @drop=${this.handleOnDragEnd}
        >
          <input
            class="al-c-file-upload__input"
            type="file"
            id="${this.fieldId}"
            @drop=${this.handleOnFileChange}
            @change=${this.handleOnFileChange}
            accept="${ifDefined(this.accept)}"
            name="${ifDefined(this.name)}"
            value="${ifDefined(this.value)}"
            ?required="${this.isRequired}"
            ?disabled="${this.isDisabled}"
            ?multiple="${this.multiple}"
            aria-describedby="${ifDefined(this.describedBy)}"
            aria-invalid=${this.isError ? 'true' : nothing}
          />
          <slot></slot>
          ${this.hasFieldNote
            ? html`
                <slot name="field-note">
                  <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} id=${ifDefined(this.ariaDescribedBy)}> ${this.fieldNote} </${this.fieldNoteEl}>
                </slot>
              `
            : html``}
          ${this.hasErrorNote
            ? html`
                <slot name="error">
                  <${this.fieldNoteEl} ?isDisabled=${this.isDisabled} ?isError=${true} id=${ifDefined(this.errorNoteId)}> ${this.errorNote} </${this.fieldNoteEl}>
                </slot>
              `
            : html``}
        </div>
        <ul class="al-c-file-upload__list">
          ${this.filesState?.map(
            (file) => html`
            <li class="al-c-file-upload__item">
              <div class="al-c-file-upload__item-body">
                <div class="al-c-file-upload__item-first">
                  <${this.iconDocumentEl} class="al-c-file-upload__icon"></${this.iconDocumentEl}>
                  <span class="al-c-file-upload__item-text">${file.file.name}</span>
                </div>
                <div class="al-c-file-upload__item-second">
                  ${
                    file.status === 'Success'
                      ? html`
                        <div class="al-c-file-upload__status">
                          <${this.iconDoneEl}></${this.iconDoneEl}>
                        </div>
                      `
                      : ''
                  }
                  ${
                    file.status === 'Failed'
                      ? html`
                        <div class="al-c-file-upload__status">
                          <${this.iconWarningEl}></${this.iconWarningEl}>
                        </div>
                      `
                      : ''
                  }
                  <${this.buttonEl}
                    class="al-c-file-upload__close-button"
                    variant="bare"
                    ?hideText=${true}
                    type="button"
                    @click=${() => this.handleOnFileRemove(file.fieldId)}
                  >
                    Remove ${file.file.name}
                    <${this.iconCloseEl} slot="after"></${this.iconCloseEl}>
                  </${this.buttonEl}>
                </div>
              </div>
              ${
                file.status === 'Uploading'
                  ? html`
                    <div class="al-c-file-upload__status-uploading">
                      <${this.progressEl} duration=${this.uploadTime}></${this.progressEl}>
                    </div>
                  `
                  : ''
              }
              ${
                file.status === 'Failed' && file.fileSizeExceeded && !file.fileFormatError
                  ? html`
                    <${this.fieldNoteEl} ?isError=${true} class="al-c-file-upload__status-text">
                      ${this.textConfig.fileSizeErrorText}
                    </${this.fieldNoteEl}>
                  `
                  : ''
              }
              ${
                file.status === 'Failed' && file.fileFormatError
                  ? html`
                    <${this.fieldNoteEl} ?isError=${true} class="al-c-file-upload__status-text">
                      ${this.textConfig.fileFormatErrorText}
                    </${this.fieldNoteEl}>
                  `
                  : ''
              }
              ${
                file.status === 'Failed' && file.statusText
                  ? html`
                    <${this.fieldNoteEl} ?isError=${true} class="al-c-file-upload__status-text">
                      ${file.statusText}
                    </${this.fieldNoteEl}>
                  `
                  : ''
              }
            </li>
          `
          )}
        </ul>
      </div>
    ` as TemplateResult<1>;
  }
}

if ((globalThis as any).alAutoRegistry === true && customElements.get(ALFileUpload.el) === undefined) {
  customElements.define(ALFileUpload.el, ALFileUpload);
}

declare global {
  interface HTMLElementTagNameMap {
    'al-file-upload': ALFileUpload;
  }
}
