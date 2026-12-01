import { html } from 'lit';
import { spread } from '../../directives/spread';
import '../icon/icon';
import { cloudArrowUp } from '../icon/glyphs';
import { registerIcons } from '../icon/registry';
import './file-upload';

registerIcons({ 'cloud-arrow-up': cloudArrowUp });

export default {
  title: 'Atoms/Form/File Upload',
  component: 'al-file-upload',
  tags: [ 'autodocs' ],
  parameters: {
    status: { type: 'beta' },
    actions: {
      handles: ['onFileUploadFileRemove', 'onFileUploadFileUpload']
    }
  },
  args: {
    name: 'attachments',
    label: 'Attachments',
    fieldNote: 'PDF or PNG, up to 10 MB each.',
    accept: '.pdf, .png',
    fileSizeLimit: '10',
  }
};

/**
 * The drop-zone content is decorative text and an icon only: the whole zone is
 * the file input, so a button slotted here would be a dead tab stop.
 */
const Template = (args) => html`
  <al-file-upload ${spread(args)}>
    <al-icon name="cloud-arrow-up" size="xxl"></al-icon>
    <span><strong>Drag files here</strong> or click to browse</span>
  </al-file-upload>
`;

/**
 * A labelled drop zone that validates type and size on pick. It uploads
 * nothing itself: read each `File` from `onFileUploadFileUpload` and report the
 * real status back through `uploadFiles`.
 */
export const Default = (args) => html`
  <al-file-upload ${spread(args)} ?multiple=${true}>
    <al-icon name="cloud-arrow-up" size="xxl"></al-icon>
    <span><strong>Drag files here</strong> or click to browse</span>
  </al-file-upload>
`;
Default.args = {};

/** One file per pick. */
export const Single = Template.bind({});
Single.args = {
  label: 'Signed contract',
  name: 'contract',
  accept: 'application/pdf',
  fieldNote: 'One PDF, up to 10 MB.',
};

/** Images of any type, via a MIME wildcard. */
export const ImagesOnly = Template.bind({});
ImagesOnly.args = {
  label: 'Product photos',
  name: 'photos',
  accept: 'image/*',
  fieldNote: 'Any image format, up to 10 MB each.',
};

export const Error = Template.bind({});
Error.args = {
  isError: true,
  errorNote: 'Attach at least one document before you submit.',
};

export const HiddenLabel = Template.bind({});
HiddenLabel.args = {
  hideLabel: true,
};

export const Disabled = Template.bind({});
Disabled.args = {
  isDisabled: true
};
