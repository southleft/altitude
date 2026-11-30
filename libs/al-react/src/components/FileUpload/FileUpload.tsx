'use client';

import React from 'react';
import { createComponent, type EventName } from '@lit/react';
import { ALFileUpload as ALWebFileUpload } from '@southleft/al-web-components/components/file-upload';
import register from '@southleft/al-web-components/directives/register';
import PackageJson from '../../../package.json' with { type: 'json' };

/**
 * One listed file, as both events report it. Mirrors `filesStateConfig` in
 * `@southleft/al-web-components/components/file-upload`.
 */
export interface FileUploadEntry {
  /** The `File` the user picked or dropped. */
  file: File;
  /** @deprecated Use `file`; this is the `[index, File]` pair. */
  fileObject: [string, File];
  /** The id to report this file's status under, as `uploadFiles[].fileId`. */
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

/** `event.detail` of `onFileUploadFileUpload`: the files this pick or drop added. */
export interface FileUploadAddDetail {
  uploadedFiles: FileUploadEntry[];
}

/** `event.detail` of `onFileUploadFileRemove`: what is left, and what was removed. */
export interface FileUploadRemoveDetail {
  updatedFiles: FileUploadEntry[];
  removedFile: FileUploadEntry;
}

const elementMap = register({
  elements: [ALWebFileUpload.el, ALWebFileUpload],
  suffix: PackageJson.version
});

export const ALFileUpload = createComponent({
  react: React,
  tagName: elementMap.get(ALWebFileUpload.el),
  elementClass: ALWebFileUpload,
  events: {
    onFileUploadFileRemove: 'onFileUploadFileRemove' as EventName<CustomEvent<FileUploadRemoveDetail>>,
    onFileUploadFileUpload: 'onFileUploadFileUpload' as EventName<CustomEvent<FileUploadAddDetail>>
  }
});
