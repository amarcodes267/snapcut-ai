import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';
import { ImagePlus, ShieldCheck, Sparkles, UploadCloud } from 'lucide-react';
import { UPLOAD_LIMITS } from '@/lib/constants';
import { cn, formatBytes } from '@/lib/utils';
import { toast } from 'sonner';

interface UploadDropzoneProps {
  onFileAccepted: (file: File) => void;
  disabled?: boolean;
  className?: string;
}

const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp)$/i;

function isSupportedImage(file: File): boolean {
  const allowed = UPLOAD_LIMITS.ALLOWED_MIME_TYPES as readonly string[];
  if (file.type && allowed.includes(file.type.toLowerCase())) {
    return true;
  }
  // Fallback for Windows Desktop drags where MIME type can be empty
  return ALLOWED_EXT_REGEX.test(file.name);
}

function normalizePastedFile(file: File): File {
  if (file.name && ALLOWED_EXT_REGEX.test(file.name)) {
    return file;
  }
  const ext =
    file.type === 'image/jpeg'
      ? 'jpg'
      : file.type === 'image/webp'
        ? 'webp'
        : 'png';
  const type = file.type || `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  return new File([file], `pasted-image-${Date.now()}.${ext}`, { type });
}

export function UploadDropzone({
  onFileAccepted,
  disabled = false,
  className,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [isDragActive, setIsDragActive] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = useCallback(
    (rawFile: File | null | undefined, source: 'drop' | 'browse' | 'paste') => {
      if (!rawFile || disabled) return;

      const file = source === 'paste' ? normalizePastedFile(rawFile) : rawFile;

      if (!isSupportedImage(file)) {
        toast.error('Unsupported format. Please use a JPG, PNG, or WEBP image.');
        return;
      }

      if (file.size <= 0) {
        toast.error('The selected image appears to be empty.');
        return;
      }

      if (file.size > UPLOAD_LIMITS.MAX_FILE_SIZE_BYTES) {
        toast.error(`File is too large. Max size is ${UPLOAD_LIMITS.MAX_FILE_SIZE_LABEL}.`);
        return;
      }

      const nextUrl = URL.createObjectURL(file);
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setSelectedName(`${file.name} (${formatBytes(file.size)})`);

      if (source === 'paste') {
        toast.success('Image pasted from clipboard');
      }

      onFileAccepted(file);
    },
    [disabled, onFileAccepted],
  );

  // Direct Ctrl+V / Cmd+V clipboard paste support (no separate button)
  useEffect(() => {
    if (disabled) return;

    const onWindowPaste = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isEditable) return;

      const clipboard = event.clipboardData;
      if (!clipboard) return;

      // 1. Check copied files (e.g. Ctrl+C on an image on Windows Desktop/Explorer)
      if (clipboard.files && clipboard.files.length > 0) {
        const imageFile = Array.from(clipboard.files).find(
          (f) => f.type.startsWith('image/') || ALLOWED_EXT_REGEX.test(f.name),
        );
        if (imageFile) {
          event.preventDefault();
          handleFile(imageFile, 'paste');
          return;
        }
      }

      // 2. Check clipboard image items (e.g. screenshots / right-click Copy Image)
      if (clipboard.items && clipboard.items.length > 0) {
        for (const item of Array.from(clipboard.items)) {
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const pasted = item.getAsFile();
            if (pasted) {
              event.preventDefault();
              handleFile(pasted, 'paste');
              return;
            }
          }
        }
      }
    };

    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
  }, [disabled, handleFile]);

  // Prevent browser from opening dropped files in a new tab if dropped slightly outside
  useEffect(() => {
    const prevent = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    };
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  const openFilePicker = () => {
    if (disabled) return;
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.click();
    }
  };

  const onDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    dragDepthRef.current += 1;
    setIsDragActive(true);
  };

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (disabled) return;
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (!isDragActive) setIsDragActive(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragActive(false);
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragActive(false);
    if (disabled) return;

    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      handleFile(files[0], 'drop');
      return;
    }

    const items = e.dataTransfer?.items;
    if (items && items.length > 0) {
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const dropped = item.getAsFile();
          if (dropped) {
            handleFile(dropped, 'drop');
            return;
          }
        }
      }
    }
  };

  const isMac =
    typeof navigator !== 'undefined' && /mac/i.test(navigator.platform || navigator.userAgent);
  const pasteShortcut = isMac ? '⌘ + V' : 'Ctrl + V';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Drop, browse, or paste an image for AI background removal"
      onClick={openFilePicker}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFilePicker();
        }
      }}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'group relative cursor-pointer overflow-hidden rounded-xl border-2 border-dashed p-10 sm:p-14 text-center transition-all duration-200 select-none',
        isDragActive
          ? 'border-neon-cyan bg-neon-cyan/15 shadow-neon-cyan scale-[1.01]'
          : 'border-neon-blue/40 bg-card/55 hover:border-neon-cyan hover:bg-card/80 hover:shadow-neon-blue',
        disabled && 'pointer-events-none opacity-60',
        className,
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="sr-only"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file, 'browse');
        }}
      />

      <div className="pointer-events-none absolute inset-0 bg-grid-subtle opacity-60" />

      <div className="pointer-events-none relative z-10 flex flex-col items-center gap-4">
        {previewUrl && !isDragActive ? (
          <div className="relative h-28 w-28 overflow-hidden rounded-2xl border border-neon-cyan/50 bg-neon-bg/80 p-1 shadow-neon-cyan">
            <img
              src={previewUrl}
              alt="Selected image preview"
              className="h-full w-full rounded-xl object-contain"
            />
          </div>
        ) : (
          <div
            className={cn(
              'flex h-16 w-16 items-center justify-center rounded-2xl border border-neon-blue/40 bg-cta-gradient/20 text-neon-cyan shadow-neon-blue transition-transform duration-200',
              isDragActive ? 'scale-110' : 'group-hover:scale-105',
            )}
          >
            {isDragActive ? (
              <Sparkles className="h-8 w-8" />
            ) : (
              <UploadCloud className="h-8 w-8" />
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <h3 className="text-lg sm:text-xl font-display font-semibold text-foreground">
            {isDragActive ? 'Drop your image to upload' : 'Drag & drop your image here'}
          </h3>
          <p className="text-sm text-muted-foreground">
            or{' '}
            <span className="font-semibold text-neon-purple underline underline-offset-4">
              browse files
            </span>{' '}
            from your desktop · press{' '}
            <kbd className="rounded border border-border/90 bg-neon-bg/80 px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
              {pasteShortcut}
            </kbd>{' '}
            to paste
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-neon-bg/70 px-3 py-1">
            <ImagePlus className="h-3.5 w-3.5 text-neon-cyan" /> JPG, PNG, WEBP
          </span>
          <span className="rounded-full border border-border/80 bg-neon-bg/70 px-3 py-1">
            Max {UPLOAD_LIMITS.MAX_FILE_SIZE_LABEL}
          </span>
          <span className="rounded-full border border-border/80 bg-neon-bg/70 px-3 py-1">
            Up to {UPLOAD_LIMITS.MAX_DIMENSION_PX}×{UPLOAD_LIMITS.MAX_DIMENSION_PX}px
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Auto-deleted in {UPLOAD_LIMITS.AUTO_DELETE_HOURS}h
          </span>
        </div>

        {selectedName && (
          <p className="text-xs font-mono text-neon-cyan pt-1">Selected: {selectedName}</p>
        )}
      </div>
    </div>
  );
}
