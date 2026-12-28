import { create } from 'zustand';

interface UiState {
  mobileNavOpen: boolean;
  previewBgMode: 'checker-dark' | 'checker-light' | 'solid-white' | 'solid-black';
  pendingFile: File | null;
  setMobileNavOpen: (open: boolean) => void;
  setPreviewBgMode: (mode: UiState['previewBgMode']) => void;
  setPendingFile: (file: File | null) => void;
  consumePendingFile: () => File | null;
}

export const useUiStore = create<UiState>((set, get) => ({
  mobileNavOpen: false,
  previewBgMode: 'checker-dark',
  pendingFile: null,
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setPreviewBgMode: (previewBgMode) => set({ previewBgMode }),
  setPendingFile: (pendingFile) => set({ pendingFile }),
  consumePendingFile: () => {
    const file = get().pendingFile;
    if (file) set({ pendingFile: null });
    return file;
  },
}));
