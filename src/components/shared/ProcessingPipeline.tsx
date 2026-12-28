import { CheckCircle2, Circle, Loader2, XCircle } from 'lucide-react';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';

export type PipelineStage =
  | 'idle'
  | 'validating'
  | 'uploading'
  | 'processing'
  | 'saving'
  | 'completed'
  | 'error';

interface ProcessingPipelineProps {
  stage: PipelineStage;
  uploadProgress: number;
  failedStage?: PipelineStage | null;
  errorMessage?: string | null;
}

const STEPS: Array<{ key: PipelineStage; label: string; hint: string }> = [
  { key: 'validating', label: 'Validate File', hint: 'Checking format, size ≤ 10MB & dimensions' },
  { key: 'uploading', label: 'Temp Upload', hint: 'Streaming to Cloudinary 24h bucket' },
  { key: 'processing', label: 'AI Cutout', hint: 'Running n8n webhook → AI provider' },
  { key: 'saving', label: 'Finalize PNG', hint: 'Storing metadata in Supabase' },
];

const ORDER: PipelineStage[] = ['validating', 'uploading', 'processing', 'saving', 'completed'];

function getProgress(stage: PipelineStage, uploadProgress: number): number {
  if (stage === 'completed') return 100;
  if (stage === 'saving') return 90;
  if (stage === 'processing') return 70;
  if (stage === 'uploading') return 20 + Math.round(uploadProgress * 0.4);
  if (stage === 'validating') return 12;
  return 0;
}

export function ProcessingPipeline({
  stage,
  uploadProgress,
  failedStage = null,
  errorMessage,
}: ProcessingPipelineProps) {
  if (stage === 'idle') return null;

  const isErrorState = stage === 'error';
  const resolvedFailedIdx =
    isErrorState && failedStage ? ORDER.indexOf(failedStage) : -1;
  const currentIdx = isErrorState ? -1 : ORDER.indexOf(stage);
  const progressValue =
    isErrorState && failedStage
      ? getProgress(failedStage, uploadProgress)
      : getProgress(stage, uploadProgress);

  return (
    <div className="rounded-xl glass-card p-6 space-y-5 neon-border">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {stage === 'completed'
              ? 'Background removed successfully'
              : isErrorState
                ? 'Processing failed'
                : 'Processing your image...'}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isErrorState
              ? errorMessage || 'Something went wrong during processing.'
              : 'Average processing time is under 5 seconds.'}
          </p>
        </div>
        <span className="font-mono text-sm font-semibold text-neon-cyan">{progressValue}%</span>
      </div>

      <Progress value={progressValue} />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {STEPS.map((step, idx) => {
          const isDone =
            stage === 'completed' ||
            (!isErrorState && currentIdx > idx) ||
            (isErrorState && resolvedFailedIdx > idx);
          const isActive = !isErrorState && stage === step.key;
          const isError = isErrorState && resolvedFailedIdx === idx;

          return (
            <div
              key={step.key}
              data-stage={step.key}
              data-state={isDone ? 'done' : isActive ? 'active' : isError ? 'error' : 'pending'}
              className={cn(
                'rounded-lg border p-3 transition-colors',
                isDone
                  ? 'border-emerald-400/35 bg-emerald-500/10'
                  : isActive
                    ? 'border-neon-cyan/50 bg-neon-cyan/10'
                    : isError
                      ? 'border-destructive/40 bg-destructive/10'
                      : 'border-border/60 bg-neon-bg/40',
              )}
            >
              <div className="flex items-center gap-2 text-xs font-semibold">
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <Loader2 className="h-4 w-4 text-neon-cyan animate-spin shrink-0" />
                ) : isError ? (
                  <XCircle className="h-4 w-4 text-destructive shrink-0" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                )}
                <span
                  className={cn(
                    isDone
                      ? 'text-emerald-200'
                      : isActive
                        ? 'text-neon-cyan'
                        : isError
                          ? 'text-red-200'
                          : 'text-foreground',
                  )}
                >
                  {step.label}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">{step.hint}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
