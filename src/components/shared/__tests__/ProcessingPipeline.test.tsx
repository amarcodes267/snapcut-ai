import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { ProcessingPipeline } from '@/components/shared/ProcessingPipeline';
import { PrivacyPage } from '@/pages/public/PrivacyPage';
import { ApiDocsPage } from '@/pages/public/ApiDocsPage';

describe('ProcessingPipeline failedStage indicator', () => {
  it('marks only the actual failed stage red and preserves earlier completed stages', () => {
    const { container } = render(
      <ProcessingPipeline
        stage="error"
        failedStage="processing"
        uploadProgress={100}
        errorMessage="Upstream AI timeout"
      />,
    );

    expect(container.querySelector('[data-stage="validating"]')?.getAttribute('data-state')).toBe('done');
    expect(container.querySelector('[data-stage="uploading"]')?.getAttribute('data-state')).toBe('done');
    expect(container.querySelector('[data-stage="processing"]')?.getAttribute('data-state')).toBe('error');
    expect(container.querySelector('[data-stage="saving"]')?.getAttribute('data-state')).toBe('pending');
    expect(screen.getByText('Upstream AI timeout')).toBeInTheDocument();
  });

  it('marks uploading as failed without marking validating as failed', () => {
    const { container } = render(
      <ProcessingPipeline
        stage="error"
        failedStage="uploading"
        uploadProgress={45}
        errorMessage="Cloudinary error"
      />,
    );

    expect(container.querySelector('[data-stage="validating"]')?.getAttribute('data-state')).toBe('done');
    expect(container.querySelector('[data-stage="uploading"]')?.getAttribute('data-state')).toBe('error');
    expect(container.querySelector('[data-stage="processing"]')?.getAttribute('data-state')).toBe('pending');
  });
});

describe('Inline code rendering (no literal markdown backticks)', () => {
  it('renders PrivacyPage without literal backticks', () => {
    const { container } = render(<PrivacyPage />);
    expect(container.textContent).not.toContain('`');
    expect(screen.getByText('snapcut-temp/').tagName).toBe('CODE');
  });

  it('renders ApiDocsPage prose without literal backticks', () => {
    const { container } = render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ApiDocsPage />
      </MemoryRouter>,
    );
    expect(container.textContent).not.toContain('`');
  });
});
