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

const mockSaveAsync = jest.fn();
const mockResize = jest.fn();
let mockDims = { width: 4000, height: 3000 };
let mockManipFails = false;
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: () => {
      const ref = () => ({
        get width() {
          return mockDims.width;
        },
        get height() {
          return mockDims.height;
        },
        saveAsync: (o: unknown) => mockSaveAsync(o),
      });
      const ctx = {
        renderAsync: async () => {
          if (mockManipFails) throw new Error('decode');
          return ref();
        },
        resize: (o: unknown) => {
          mockResize(o);
          return ctx;
        },
        release: jest.fn(),
      };
      return ctx;
    },
  },
}));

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
    // Async like expo-file-system 58: the copy is only done once the promise resolves.
    async copy(dest: File) {
      await Promise.resolve();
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
  mockManipFails = false;
  mockDims = { width: 4000, height: 3000 };
  mockSaveAsync.mockResolvedValue({ uri: 'file:///cache/ImageManipulator/out.jpg' });
});

describe('saveAttachment', () => {
  it('finishes copying the photo before deleting the cache source', async () => {
    const order: string[] = [];
    mockCopy.mockImplementation(() => order.push('copy'));
    mockDelete.mockImplementation(() => order.push('delete'));
    await saveAttachment('file:///cache/ImagePicker/ABC.PNG');
    expect(order).toEqual(['copy', 'delete']);
  });

  it('downscales to 1600px, saves JPEG 0.7 into the attachments folder, returns a relative path', async () => {
    const rel = await saveAttachment('file:///cache/ImagePicker/ABC.PNG?x=1');
    expect(rel).toMatch(/^attachments\/[a-z0-9]+-[a-z0-9]+\.jpg$/);
    expect(mockDirCreate).toHaveBeenCalledWith('file:///docs/attachments', {
      idempotent: true,
      intermediates: true,
    });
    expect(mockResize).toHaveBeenCalledWith({ width: 1600 });
    expect(mockSaveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.7 });
    expect(mockCopy).toHaveBeenCalledWith(
      'file:///cache/ImageManipulator/out.jpg',
      `file:///docs/${rel}`,
    );
  });

  it('resizes by height for portrait photos and skips resizing small ones', async () => {
    mockDims = { width: 3000, height: 4000 };
    await saveAttachment('file:///cache/p.jpg');
    expect(mockResize).toHaveBeenCalledWith({ height: 1600 });
    mockResize.mockClear();
    mockDims = { width: 800, height: 600 };
    await saveAttachment('file:///cache/s.jpg');
    expect(mockResize).not.toHaveBeenCalled();
  });

  it('copies the original unchanged when the image cannot be processed', async () => {
    mockManipFails = true;
    const rel = await saveAttachment('file:///cache/ImagePicker/ABC.PNG');
    expect(rel).toMatch(/\.png$/);
    expect(mockCopy).toHaveBeenCalledWith(
      'file:///cache/ImagePicker/ABC.PNG',
      `file:///docs/${rel}`,
    );
  });

  it('gives unique names', async () => {
    const a = await saveAttachment('file:///cache/photo');
    const b = await saveAttachment('file:///cache/photo');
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
  it('keeps the stored path when nothing was picked', async () => {
    expect(await commitAttachment({ path: 'attachments/a.jpg', pendingUri: null })).toBe(
      'attachments/a.jpg',
    );
    expect(mockCopy).not.toHaveBeenCalled();
    expect(await commitAttachment({ path: null, pendingUri: null })).toBeNull();
  });
  it('copies a picked file and deletes the replaced one only on finalize', async () => {
    const next = await commitAttachment({
      path: 'attachments/old.jpg',
      pendingUri: 'file:///c/x.jpg',
    });
    expect(next).toMatch(/^attachments\//);
    expect(mockDelete).not.toHaveBeenCalledWith('file:///docs/attachments/old.jpg');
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

describe('attachment path helpers', () => {
  const { attachmentFileName, fitWithin, newAttachmentName } =
    jest.requireActual<typeof import('../attachmentPaths')>('../attachmentPaths');

  it('extracts the file name only from safe paths', () => {
    expect(attachmentFileName('attachments/a1.jpg')).toBe('a1.jpg');
    expect(attachmentFileName('attachments/../x.jpg')).toBeNull();
    expect(attachmentFileName('other/a1.jpg')).toBeNull();
    expect(attachmentFileName(null)).toBeNull();
  });

  it('builds safe unique names', () => {
    const name = newAttachmentName('jpg', 1700000000000, 0.123456789);
    expect(isSafeAttachmentPath(`attachments/${name}`)).toBe(true);
  });

  it('fits within a max side without enlarging', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000, 1600)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
});

describe('keptPhotoExtension', () => {
  const { keptPhotoExtension } =
    jest.requireActual<typeof import('../attachmentPaths')>('../attachmentPaths');

  it('keeps plain photo formats under their own extension', () => {
    expect(keptPhotoExtension('image/jpeg')).toBe('jpg');
    expect(keptPhotoExtension('image/HEIC')).toBe('heic');
    expect(keptPhotoExtension('image/png; charset=binary')).toBe('png');
  });

  it('refuses non-photos, SVG and unknown types', () => {
    expect(keptPhotoExtension('video/mp4')).toBeNull();
    expect(keptPhotoExtension('application/pdf')).toBeNull();
    expect(keptPhotoExtension('image/svg+xml')).toBeNull();
    expect(keptPhotoExtension('')).toBeNull();
  });
});
