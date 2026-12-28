import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

Object.defineProperty(globalThis.URL, 'createObjectURL', {
  writable: true,
  configurable: true,
  value: vi.fn(() => 'blob:http://localhost/mock-preview'),
});

Object.defineProperty(globalThis.URL, 'revokeObjectURL', {
  writable: true,
  configurable: true,
  value: vi.fn(),
});
