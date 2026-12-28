import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowRight, Download, Eye, RotateCcw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/shared/PageHeader';
import { UploadDropzone } from '@/components/shared/UploadDropzone';
import { ProcessingPipeline, type PipelineStage } from '@/components/shared/ProcessingPipeline';
import { BeforeAfterSlider } from '@/components/shared/BeforeAfterSlider';
import { ConfigNoticeBanner } from '@/components/shared/ConfigNoticeBanner';
import { GuestModeNotice } from '@/components/shared/GuestModeNotice';
import { AUTH_ENABLED } from '@/lib/authMode';
import { env, integrationStatus } from '@/lib/env';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getRemainingCredits, useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { fetchAccountSnapshot } from '@/services/auth.service';
import {
  buildCloudinaryBgRemovalUrl,
  processImageWithN8n,
  recordDownload,
  triggerBrowserDownload,
  uploadToCloudinaryTemp,
  validateImageFile,
  waitForCloudinaryCutout,
} from '@/services/upload.service';
import { formatDuration } from '@/lib/utils';

interface CompletedResult {
  uploadId: string;
  originalUrl: string;
  resultUrl: string;
  filename: string;
  processingTimeMs: number;
  provider: string;
}

interface GuestUploadedResult {
  originalUrl: string;
  publicId: string;
  filename: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export function UploadWorkspacePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { session, user, credits, subscription, isAccountLoading, setAccountData } = useAuthStore();
  const { consumePendingFile } = useUiStore();
  const isGuest = !AUTH_ENABLED && !user;
  const quota = getRemainingCredits(credits, subscription);

  const [stage, setStage] = useState<PipelineStage>('idle');
  const [failedStage, setFailedStage] = useState<PipelineStage | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<CompletedResult | null>(null);
  const [guestUpload, setGuestUpload] = useState<GuestUploadedResult | null>(null);
  const [downloading, setDownloading] = useState(false);

  const handleFileAccepted = useCallback(async (file: File) => {
    // Guest Mode: validate -> upload to Cloudinary temp -> real Cloudinary AI e_background_removal
    // (zero private secrets exposed; n8n Workflow 01 remains JWT-protected for authenticated mode)
    if (isGuest) {
      setResult(null);
      setGuestUpload(null);
      setErrorMessage(null);
      setFailedStage(null);
      setUploadProgress(0);
      let activeStage: PipelineStage = 'validating';

      try {
        activeStage = 'validating';
        setStage('validating');
        const meta = await validateImageFile(file);

        if (meta.width < 64 || meta.height < 64) {
          throw new Error('Image must be at least 64×64 pixels for AI background removal.');
        }

        if (!integrationStatus.cloudinary || !env.VITE_CLOUDINARY_CLOUD_NAME) {
          setGuestUpload({
            originalUrl: URL.createObjectURL(file),
            publicId: '',
            filename: meta.filename,
            width: meta.width,
            height: meta.height,
            sizeBytes: meta.sizeBytes,
          });
          setStage('idle');
          toast.success('Image validated! Configure Cloudinary to enable live AI cutouts.');
          return;
        }

        activeStage = 'uploading';
        setStage('uploading');
        const uploaded = await uploadToCloudinaryTemp(file, (pct) => setUploadProgress(pct));

        activeStage = 'processing';
        setStage('processing');
        const cutoutUrl = buildCloudinaryBgRemovalUrl(
          env.VITE_CLOUDINARY_CLOUD_NAME,
          uploaded.public_id,
        );
        const processingTimeMs = await waitForCloudinaryCutout(cutoutUrl);

        setResult({
          uploadId: '',
          originalUrl: uploaded.secure_url,
          resultUrl: cutoutUrl,
          filename: meta.filename,
          processingTimeMs,
          provider: 'Cloudinary AI',
        });
        setStage('completed');
        toast.success(`Background removed in ${formatDuration(processingTimeMs)}!`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Background removal failed. Please retry.';
        setFailedStage(activeStage);
        setErrorMessage(msg);
        setStage('error');
        toast.error(msg);
      }
      return;
    }

    if (!session || !user) {
      toast.error('Please sign in to process images.');
      navigate('/login');
      return;
    }

    if (isAccountLoading) {
      toast.info('Loading your credit balance. Please try again in a moment.');
      return;
    }

    if (!quota.unlimited && quota.totalRemaining <= 0) {
      toast.error('You have reached your daily quota. Upgrade or buy a credit pack.');
      navigate('/billing');
      return;
    }

    setResult(null);
    setErrorMessage(null);
    setFailedStage(null);
    setUploadProgress(0);
    let activeStage: PipelineStage = 'validating';

    try {
      // Stage 1: Frontend validation (type, size, resolution)
      activeStage = 'validating';
      setStage('validating');
      const meta = await validateImageFile(file);

      // Stage 2: Direct upload to Cloudinary temporary bucket
      activeStage = 'uploading';
      setStage('uploading');
      const uploaded = await uploadToCloudinaryTemp(file, (pct) => setUploadProgress(pct));

      // Stage 3: Trigger n8n Cloud AI background removal webhook
      activeStage = 'processing';
      setStage('processing');
      const processed = await processImageWithN8n({
        accessToken: session.access_token,
        userId: user.id,
        originalUrl: uploaded.secure_url,
        originalPublicId: uploaded.public_id,
        originalFilename: meta.filename,
        fileSizeBytes: meta.sizeBytes,
        width: meta.width,
        height: meta.height,
        mimeType: meta.mimeType,
      });

      // Stage 4: Refresh user credits & upload history (non-fatal so cutout is never lost)
      activeStage = 'saving';
      setStage('saving');
      try {
        const snapshot = await fetchAccountSnapshot(user.id);
        setAccountData(snapshot);
        await queryClient.invalidateQueries({ queryKey: ['user-uploads', user.id] });
      } catch (refreshErr) {
        console.warn('Account refresh after processing failed:', refreshErr);
      }

      setResult({
        uploadId: processed.upload_id,
        originalUrl: uploaded.secure_url,
        resultUrl: processed.result_url,
        filename: meta.filename,
        processingTimeMs: processed.processing_time_ms,
        provider: processed.ai_provider,
      });
      setStage('completed');
      toast.success(`Background removed in ${formatDuration(processed.processing_time_ms)}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Processing failed. Please retry.';
      setFailedStage(activeStage);
      setErrorMessage(msg);
      setStage('error');
      toast.error(msg);
    }
  }, [isAccountLoading, isGuest, navigate, queryClient, quota.totalRemaining, quota.unlimited, session, setAccountData, user]);

  // Revoke guest blob preview URLs on change/unmount to avoid memory leaks
  useEffect(() => {
    const url = guestUpload?.originalUrl;
    return () => {
      if (url && url.startsWith('blob:')) {
        URL.revokeObjectURL(url);
      }
    };
  }, [guestUpload?.originalUrl]);

  // Automatically pick up any image dragged/pasted on the landing page
  useEffect(() => {
    if (!isGuest && (isAccountLoading || !session || !user)) return;
    const pending = consumePendingFile();
    if (pending) {
      void handleFileAccepted(pending);
    }
  }, [consumePendingFile, handleFileAccepted, isAccountLoading, isGuest, session, user]);

  const handleReset = () => {
    setStage('idle');
    setFailedStage(null);
    setResult(null);
    setGuestUpload(null);
    setErrorMessage(null);
    setUploadProgress(0);
  };

  const handleDownload = async () => {
    if (!result || downloading) return;
    setDownloading(true);
    try {
      await triggerBrowserDownload(result.resultUrl, result.filename);
      if (result.uploadId && user?.id) {
        await recordDownload(result.uploadId);
        await queryClient.invalidateQueries({ queryKey: ['user-uploads', user.id] });
      }
      toast.success('Transparent PNG downloaded');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloading(false);
    }
  };

  const isBusy =
    stage === 'validating' ||
    stage === 'uploading' ||
    stage === 'processing' ||
    stage === 'saving';

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      <PageHeader
        title="Upload Workspace"
        description="Drop an image to remove its background automatically. Files are deleted after 24 hours."
        badge={
          <Badge variant={isGuest ? 'cyan' : quota.unlimited ? 'purple' : 'cyan'}>
            {isGuest
              ? 'Guest Mode · Validation & Upload'
              : quota.unlimited
                ? 'Pro Monthly · Unlimited'
                : `${quota.totalRemaining} credits remaining`}
          </Badge>
        }
      />

      {isGuest && (
        <GuestModeNotice
          title="Guest AI Background Removal Enabled (Cloudinary AI)"
          description="Drop any JPG, PNG, or WEBP image (64×64px to 5000×5000px, max 10 MB) to remove its background live using Cloudinary's built-in AI transformation—no login or API key needed."
        />
      )}

      <ConfigNoticeBanner onlyKeys={isGuest ? ['cloudinary'] : ['cloudinary', 'n8nProcess']} />

      {!isGuest && !quota.unlimited && quota.totalRemaining <= 0 && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-sm text-red-200">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <span>You&apos;ve used all available credits for today.</span>
          </div>
          <Button asChild size="sm">
            <Link to="/billing">
              Upgrade or Buy Credits <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {!result && !guestUpload && (
        <UploadDropzone
          onFileAccepted={handleFileAccepted}
          disabled={isBusy}
        />
      )}

      {guestUpload && (
        <Card className="glass-card border-neon-cyan/40">
          <CardContent className="p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground truncate">{guestUpload.filename}</h2>
                <p className="text-xs text-muted-foreground font-mono">
                  {guestUpload.width}×{guestUpload.height}px · {(guestUpload.sizeBytes / 1024).toFixed(1)} KB
                  {guestUpload.publicId ? ` · Stored at ${guestUpload.publicId}` : ' · Local validation passed'}
                </p>
              </div>
              <Badge variant="warning">Auth Required for AI Cutout</Badge>
            </div>
            <div className="aspect-video max-h-[380px] w-full rounded-xl checkerboard border border-border/70 flex items-center justify-center overflow-hidden p-2">
              <img
                src={guestUpload.originalUrl}
                alt={guestUpload.filename}
                className="h-full w-full object-contain rounded-lg"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Your source image passed all security &amp; dimension checks
              {guestUpload.publicId ? ' and was uploaded to temporary 24-hour Cloudinary storage' : ''}.
              Configure Cloudinary to enable live AI background removal in Guest Mode.
            </p>
            <div className="flex justify-end">
              <Button variant="outline" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" /> Test Another Image
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <ProcessingPipeline
        stage={stage}
        uploadProgress={uploadProgress}
        failedStage={failedStage}
        errorMessage={errorMessage}
      />

      {stage === 'error' && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={handleReset}>
            <RotateCcw className="h-4 w-4" /> Try Another Image
          </Button>
        </div>
      )}

      {result && (
        <Card className="glass-card neon-border">
          <CardContent className="p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground truncate">{result.filename}</h2>
                <p className="text-xs text-muted-foreground">
                  Processed via {result.provider} in {formatDuration(result.processingTimeMs)} ·
                  Expires in 24h
                </p>
              </div>
              <Badge variant="success">
                <ShieldCheck className="h-3.5 w-3.5" /> Cutout Ready
              </Badge>
            </div>

            <BeforeAfterSlider
              originalUrl={result.originalUrl}
              resultUrl={result.resultUrl}
              alt={result.filename}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <Button variant="outline" onClick={handleReset}>
                <RotateCcw className="h-4 w-4" /> Remove Another
              </Button>
              <div className="flex flex-wrap gap-2.5">
                {result.uploadId && (
                  <Button asChild variant="secondary">
                    <Link to={`/preview/${result.uploadId}`}>
                      <Eye className="h-4 w-4" /> Full Preview
                    </Link>
                  </Button>
                )}
                <Button onClick={handleDownload} disabled={downloading}>
                  <Download className="h-4 w-4" /> {downloading ? 'Downloading...' : 'Download PNG'}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
