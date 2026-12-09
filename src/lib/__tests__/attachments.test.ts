import * as ImagePicker from 'expo-image-picker';

import {
  commitAttachment,
  deleteAllAttachments,
  deleteAttachment,
  finalizeAttachment,
  isSafeAttachmentPath,
  pickImage,
  previewUri,
  resolveAttachmentUri,
  saveAttachment,
} from '../attachments';

const mockCopy = jest.fn();
const mockDelete = jest.fn();
const mockDirCreate = jest.fn();
let mockExists = true;

jest.mock('expo-file-system', () => {
  const join = (...parts: unknown[]) =>
    parts.map((p) => (typeof p === 'string' ? p : (p as { uri: string }).uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    get exists() {
      return mockExists;
    }
    copy(dest: File) {
      mockCopy(this.uri, dest.uri);
    }
    delete() {
      mockDelete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = join(...parts);
    }
    create(opts: unknown) {
      mockDirCreate(this.uri, opts);
    }
    get exists() {
      return mockExists;
    }
    delete() {
      mockDelete(this.uri);
    }
  }
  return { File, Directory, Paths: { document: new Directory('file:///docs') } };
});

jest.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

const picker = jest.mocked(ImagePicker);

beforeEach(() => {
  jest.clearAllMocks();
  mockExists = true;
});

describe('saveAttachment', () => {
  it('copies into the document attachments folder and returns a relative path', () => {
    const rel = saveAttachment('file:///cache/ImagePicker/ABC.PNG?x=1');
    expect(rel).toMatch(/^attachments\/[a-z0-9]+-[a-z0-9]+\.png$/);
    expect(mockDirCreate).toHaveBeenCalledWith('file:///docs/attachments', {
      idempotent: true,
      intermediates: true,
    });
    expect(mockCopy).toHaveBeenCalledWith(
      'file:///cache/ImagePicker/ABC.PNG?x=1',
      `file:///docs/${rel}`,
    );
  });

  it('defaults to jpg when the source has no extension and gives unique names', () => {
    const a = saveAttachment('file:///cache/photo');
    const b = saveAttachment('file:///cache/photo');
    expect(a).toMatch(/\.jpg$/);
    expect(a).not.toBe(b);
  });
});

describe('paths', () => {
  it('accepts only plain attachments/<name> paths', () => {
    expect(isSafeAttachmentPath('attachments/a-b.jpg')).toBe(true);
    expect(isSafeAttachmentPath('attachments/../x.jpg')).toBe(false);
    expect(isSafeAttachmentPath('../attachments/x.jpg')).toBe(false);
    expect(isSafeAttachmentPath('/etc/passwd')).toBe(false);
    expect(isSafeAttachmentPath('attachments/sub/x.jpg')).toBe(false);
    expect(isSafeAttachmentPath('attachments/.')).toBe(false);
    expect(isSafeAttachmentPath('attachments/')).toBe(false);
    expect(isSafeAttachmentPath('attachments/.hidden')).toBe(false);
  });

  it('resolves stored paths to a uri and rejects bad ones', () => {
    expect(resolveAttachmentUri('attachments/a.jpg')).toBe('file:///docs/attachments/a.jpg');
    expect(resolveAttachmentUri(null)).toBeNull();
    expect(resolveAttachmentUri('../a.jpg')).toBeNull();
  });
});

describe('deleteAttachment', () => {
  it('deletes an existing file', () => {
    deleteAttachment('attachments/a.jpg');
    expect(mockDelete).toHaveBeenCalledWith('file:///docs/attachments/a.jpg');
  });
  it('ignores null, unsafe paths and missing files', () => {
    deleteAttachment(null);
    deleteAttachment('../a.jpg');
    mockExists = false;
    deleteAttachment('attachments/a.jpg');
    expect(mockDelete).not.toHaveBeenCalled();
  });
  it('does not throw when the file system fails', () => {
    mockDelete.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => deleteAttachment('attachments/a.jpg')).not.toThrow();
  });
});

describe('commit and finalize', () => {
  it('keeps the stored path when nothing was picked', () => {
    expect(commitAttachment({ path: 'attachments/a.jpg', pendingUri: null })).toBe(
      'attachments/a.jpg',
    );
    expect(mockCopy).not.toHaveBeenCalled();
    expect(commitAttachment({ path: null, pendingUri: null })).toBeNull();
  });
  it('copies a picked file and deletes the replaced one only on finalize', () => {
    const next = commitAttachment({ path: 'attachments/old.jpg', pendingUri: 'file:///c/x.jpg' });
    expect(next).toMatch(/^attachments\//);
    expect(mockDelete).not.toHaveBeenCalled();
    finalizeAttachment('attachments/old.jpg', next);
    expect(mockDelete).toHaveBeenCalledWith('file:///docs/attachments/old.jpg');
  });
  it('deletes the old file when the attachment was removed, not when unchanged', () => {
    finalizeAttachment('attachments/old.jpg', null);
    expect(mockDelete).toHaveBeenCalledTimes(1);
    finalizeAttachment('attachments/same.jpg', 'attachments/same.jpg');
    expect(mockDelete).toHaveBeenCalledTimes(1);
  });
  it('previews the pending file before the stored one', () => {
    expect(previewUri({ path: 'attachments/a.jpg', pendingUri: 'file:///c/x.jpg' })).toBe(
      'file:///c/x.jpg',
    );
    expect(previewUri({ path: 'attachments/a.jpg', pendingUri: null })).toBe(
      'file:///docs/attachments/a.jpg',
    );
  });
});

describe('pickImage', () => {
  it('returns the picked uri from the library', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///c/p.jpg' } as ImagePicker.ImagePickerAsset],
    });
    await expect(pickImage('library')).resolves.toEqual({
      status: 'picked',
      uri: 'file:///c/p.jpg',
    });
    expect(picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  });
  it('reports cancel', async () => {
    picker.launchImageLibraryAsync.mockResolvedValue({ canceled: true, assets: null });
    await expect(pickImage('library')).resolves.toEqual({ status: 'canceled' });
  });
  it('reports denied camera permission without opening the camera', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: false,
    } as ImagePicker.CameraPermissionResponse);
    await expect(pickImage('camera')).resolves.toEqual({ status: 'denied' });
    expect(picker.launchCameraAsync).not.toHaveBeenCalled();
  });
  it('opens the camera when permitted', async () => {
    picker.requestCameraPermissionsAsync.mockResolvedValue({
      granted: true,
    } as ImagePicker.CameraPermissionResponse);
    picker.launchCameraAsync.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///c/cam.jpg' } as ImagePicker.ImagePickerAsset],
    });
    await expect(pickImage('camera')).resolves.toEqual({
      status: 'picked',
      uri: 'file:///c/cam.jpg',
    });
  });
});

describe('deleteAllAttachments', () => {
  it('deletes the attachments folder when it exists', () => {
    deleteAllAttachments();
    expect(mockDelete).toHaveBeenCalledWith('file:///docs/attachments');
  });

  it('does nothing when the folder is missing', () => {
    mockExists = false;
    deleteAllAttachments();
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
