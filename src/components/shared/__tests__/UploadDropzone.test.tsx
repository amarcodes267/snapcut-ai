import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { UploadDropzone } from '@/components/shared/UploadDropzone';

describe('UploadDropzone', () => {
  it('renders drag/drop, browse, and paste instructions without extra action buttons', () => {
    render(<UploadDropzone onFileAccepted={vi.fn()} />);
    expect(screen.getByText(/Drag & drop your image here/i)).toBeInTheDocument();
    expect(screen.getByText(/browse files/i)).toBeInTheDocument();
    expect(screen.getByText(/to paste/i)).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(1);
  });

  it('accepts a valid PNG dropped onto the dropzone', () => {
    const onFileAccepted = vi.fn();
    render(<UploadDropzone onFileAccepted={onFileAccepted} />);
    const zone = screen.getByRole('button', {
      name: /drop, browse, or paste an image/i,
    });

    const file = new File([new Uint8Array([137, 80, 78, 71])], 'sample.png', {
      type: 'image/png',
    });

    fireEvent.drop(zone, {
      dataTransfer: {
        files: [file],
        types: ['Files'],
      },
    });

    expect(onFileAccepted).toHaveBeenCalledTimes(1);
    expect(onFileAccepted).toHaveBeenCalledWith(file);
  });

  it('rejects unsupported files dropped onto the dropzone', () => {
    const onFileAccepted = vi.fn();
    render(<UploadDropzone onFileAccepted={onFileAccepted} />);
    const zone = screen.getByRole('button', {
      name: /drop, browse, or paste an image/i,
    });

    const badFile = new File(['text'], 'notes.txt', { type: 'text/plain' });
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [badFile],
        types: ['Files'],
      },
    });

    expect(onFileAccepted).not.toHaveBeenCalled();
  });

  it('accepts an image pasted via clipboard shortcut', () => {
    const onFileAccepted = vi.fn();
    render(<UploadDropzone onFileAccepted={onFileAccepted} />);

    const pastedFile = new File([new Uint8Array([255, 216, 255])], 'clip.jpg', {
      type: 'image/jpeg',
    });

    const pasteEvent = new Event('paste', { bubbles: true, cancelable: true }) as Event & {
      clipboardData: { files: File[]; items: unknown[] };
    };
    pasteEvent.clipboardData = {
      files: [pastedFile],
      items: [],
    };

    act(() => {
      window.dispatchEvent(pasteEvent);
    });

    expect(onFileAccepted).toHaveBeenCalledTimes(1);
    expect(onFileAccepted.mock.calls[0][0].name).toBe('clip.jpg');
  });
});
