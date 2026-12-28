export const UPLOAD_LIMITS = {
  MAX_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10 MB
  MAX_FILE_SIZE_LABEL: '10 MB',
  MAX_DIMENSION_PX: 5000,
  AUTO_DELETE_HOURS: 24,
  HISTORY_RETENTION_DAYS: 7,
  ALLOWED_MIME_TYPES: ['image/jpeg', 'image/png', 'image/webp'] as const,
  ALLOWED_EXTENSIONS: ['.jpg', '.jpeg', '.png', '.webp'] as const,
} as const;

export const FREE_DAILY_QUOTA = 5;

export interface PricingPlan {
  id: 'free' | 'pro_monthly';
  name: string;
  tagline: string;
  priceInrPaise: number;
  priceUsdCents: number;
  interval: string;
  badge?: string;
  highlighted?: boolean;
  features: string[];
  ctaLabel: string;
}

export const PRICING_PLANS: PricingPlan[] = [
  {
    id: 'free',
    name: 'Free',
    tagline: 'Try SnapCut AI with daily cutouts and zero credit card required.',
    priceInrPaise: 0,
    priceUsdCents: 0,
    interval: 'forever',
    features: [
      '5 images processed per day',
      'Up to 10 MB & 5000x5000 resolution',
      'JPG, PNG & WEBP input support',
      'Transparent PNG downloads',
      '7-day upload & download history',
      '24-hour automatic file deletion',
    ],
    ctaLabel: 'Start Free',
  },
  {
    id: 'pro_monthly',
    name: 'Pro Monthly',
    tagline: 'Unlimited cutouts for e-commerce sellers, agencies, and product teams.',
    priceInrPaise: 99900, // ₹999/month
    priceUsdCents: 1200, // $12/month reference
    interval: 'month',
    badge: 'Most Popular',
    highlighted: true,
    features: [
      'Unlimited background removals',
      'Priority AI processing queue (< 3s avg)',
      'Full HD transparent PNG exports',
      'Full B2B Public API access',
      'Custom rate limits & usage analytics',
      'Priority email support & SLA (99.5%)',
    ],
    ctaLabel: 'Upgrade to Pro',
  },
];

export interface CreditPack {
  id: string;
  name: string;
  credits: number;
  priceInrPaise: number;
  savingsLabel?: string;
  description: string;
}

export const CREDIT_PACKS: CreditPack[] = [
  {
    id: 'pack_100',
    name: 'Starter Pack',
    credits: 100,
    priceInrPaise: 24900, // ₹249
    description: 'Great for occasional product drops and creator batches.',
  },
  {
    id: 'pack_500',
    name: 'Growth Pack',
    credits: 500,
    priceInrPaise: 89900, // ₹899
    savingsLabel: 'Save 28%',
    description: 'Built for growing catalogs and marketing teams.',
  },
  {
    id: 'pack_2000',
    name: 'Scale Pack',
    credits: 2000,
    priceInrPaise: 299900, // ₹2,999
    savingsLabel: 'Save 40%',
    description: 'Lowest per-image cost for high-volume B2B workflows.',
  },
];

export interface BlogArticle {
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  readTime: string;
  publishedAt: string;
  content: string[];
}

export const BLOG_ARTICLES: BlogArticle[] = [
  {
    slug: 'zero-permanent-storage-architecture',
    title: 'How SnapCut AI Enforces Zero Permanent Storage With 24-Hour TTL',
    excerpt:
      'A deep dive into our ephemeral Cloudinary bucket, n8n scheduled cleanup workflows, and metadata-only Supabase schema.',
    category: 'Architecture',
    readTime: '5 min read',
    publishedAt: '2026-11-18',
    content: [
      'Most image tools quietly retain customer photos indefinitely to train models or simplify CDN caching. SnapCut AI is engineered around a strict zero-permanent-storage policy: every original and cutout asset is tagged with a 24-hour expiration timestamp.',
      'When a user uploads a JPG, PNG, or WEBP image, the browser validates size (max 10 MB) and dimensions (max 5000x5000) before sending it straight to a scoped temporary Cloudinary folder (`snapcut-temp/`).',
      'Our pipeline fetches the image, runs AI background removal through Cloudinary AI (swappable with Photoroom or ClipDrop inside n8n Cloud), saves the transparent PNG back to temporary 24-hour storage, and records only metadata and the expiring URL in Supabase PostgreSQL.',
      'Every hour, an automated n8n cleanup workflow queries Supabase for records whose `expires_at` timestamp has passed, deletes both source and output public IDs from Cloudinary, and flips the upload status to `expired`.',
    ],
  },
  {
    slug: 'sub-5-second-webhook-pipelines',
    title: 'Designing Sub-5-Second Background Removal Pipelines Without a Custom Server',
    excerpt:
      'How React, direct Cloudinary uploads, and lean n8n Cloud webhooks replace fragile monolith backends.',
    category: 'Engineering',
    readTime: '6 min read',
    publishedAt: '2026-10-29',
    content: [
      'Shipping a scalable AI SaaS does not require maintaining Express or Django fleets. By offloading binary uploads to Cloudinary and orchestration to n8n Cloud, your frontend stays a static edge bundle on Vercel or Netlify.',
      'Payload validation runs on both sides: Zod enforces strict schemas in the browser, while n8n validates user IDs, quotas, and Cloudinary URL origins before incurring an AI API call.',
      'Exponential backoff retries in Axios protect users from transient network blips, while n8n error branches capture structured diagnostics straight into the Supabase `logs` table for immediate visibility inside the Admin Panel.',
    ],
  },
  {
    slug: 'razorpay-webhooks-n8n-credits',
    title: 'Bulletproof Monetization: Razorpay Orders, Signature Verification & n8n',
    excerpt:
      'Never trust client-side payment callbacks. Learn how we verify HMAC-SHA256 signatures inside n8n before unlocking credits.',
    category: 'Payments',
    readTime: '4 min read',
    publishedAt: '2026-10-12',
    content: [
      'SnapCut AI monetizes with three flexible paths: a 5/day Free tier, an unlimited Pro Monthly subscription, and one-time Credit Packs that never expire.',
      'When a customer clicks Upgrade or Buy Credits, the frontend requests a Razorpay order ID from our n8n order webhook. Only the public Razorpay Key ID ever reaches the browser.',
      'Once checkout completes, Razorpay sends a signed webhook to n8n. The workflow verifies the HMAC-SHA256 signature using your secret key and updates `transactions`, `credits`, and `subscriptions` atomically in Supabase.',
    ],
  },
];
