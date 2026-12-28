import { Code2, Coins, KeyRound, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { CodeBlock } from '@/components/shared/CodeBlock';
import { env } from '@/lib/env';

const BASE_URL =
  env.VITE_PUBLIC_API_BASE_URL ?? 'https://YOUR_N8N_INSTANCE.app.n8n.cloud/webhook/v1/remove-bg';

const CURL_EXAMPLE = `curl -X POST "${BASE_URL}" \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: sc_live_your_api_key_here" \\
  -H "x-idempotency-key: req_2026_0001" \\
  -d '{
    "image_url": "https://res.cloudinary.com/demo/image/upload/sample.jpg",
    "output_format": "png"
  }'`;

const NODE_EXAMPLE = `import axios from 'axios';

const { data } = await axios.post(
  '${BASE_URL}',
  {
    image_url: 'https://example.com/product.jpg',
    output_format: 'png',
  },
  {
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': process.env.SNAPCUT_API_KEY,
      'x-idempotency-key': 'req_2026_0001', // optional
    },
  }
);

if (data.success) {
  console.log('Cutout URL:', data.result_url);
  console.log('Expires At:', data.expires_at);
}`;

const PYTHON_EXAMPLE = `import os, requests

response = requests.post(
    "${BASE_URL}",
    headers={
        "Content-Type": "application/json",
        "x-api-key": os.environ["SNAPCUT_API_KEY"],
        "x-idempotency-key": "req_2026_0001",  # optional
    },
    json={
        "image_url": "https://example.com/product.jpg",
        "output_format": "png",
    },
    timeout=45,
)
response.raise_for_status()
data = response.json()
print(data["result_url"])`;

const RESPONSE_EXAMPLE = `{
  "success": true,
  "upload_id": "a4e8c9d2-1234-4f6a-9876-0123456789ab",
  "result_url": "https://res.cloudinary.com/your-cloud/image/upload/v1/snapcut-temp/outputs/a4e8c9d2.png",
  "processing_time_ms": 2410,
  "ai_provider": "cloudinary_ai",
  "credits_remaining": null,
  "unlimited": true,
  "expires_at": "2026-12-23T14:30:00.000Z"
}`;

const ERROR_EXAMPLE = `{
  "success": false,
  "error": "Rate limit exceeded. Retry after cooldown.",
  "code": "rate_limit_exceeded",
  "retry_after_seconds": 42
}`;

export function ApiDocsPage() {
  return (
    <div className="container py-16 space-y-12 max-w-5xl">
      <div className="space-y-4">
        <Badge variant="cyan">
          <Code2 className="h-3.5 w-3.5" /> B2B Public REST API v1
        </Badge>
        <h1 className="text-4xl sm:text-5xl font-display font-bold">
          Developer <span className="text-gradient">API Documentation</span>
        </h1>
        <p className="text-muted-foreground max-w-2xl text-base sm:text-lg">
          Integrate SnapCut AI background removal directly into e-commerce pipelines, CMS workflows, and batch automation scripts. Available exclusively on the <strong>Pro Monthly</strong> plan.
        </p>
        <Button asChild size="sm">
          <Link to="/api-keys">
            <KeyRound className="h-4 w-4" /> Manage API Keys
          </Link>
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            icon: KeyRound,
            title: 'Header Auth',
            desc: (
              <>
                Pass your secret key in <code className="font-mono text-neon-cyan">x-api-key</code>. Only SHA-256 hashes are stored in Supabase.
              </>
            ),
          },
          {
            icon: Zap,
            title: 'Rate Limiting',
            desc: 'Default 30 req/min per API key enforced atomically in PostgreSQL (row-locked 60s window).',
          },
          {
            icon: Coins,
            title: 'Atomic Credits',
            desc: 'Usage is tracked per request. Failed AI/storage jobs are automatically refunded once via ledger idempotency.',
          },
          {
            icon: ShieldCheck,
            title: 'SSRF & 24h TTL',
            desc: 'Public HTTPS URLs only (no redirects, localhost, or private IPs). Output PNGs auto-delete after 24 hours.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <Card key={title} className="glass-card">
            <CardContent className="p-5 space-y-2">
              <Icon className="h-5 w-5 text-neon-cyan" />
              <h3 className="text-sm font-semibold text-foreground">{title}</h3>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <section className="space-y-4">
        <h2 className="text-2xl font-display font-bold">POST /v1/remove-bg</h2>
        <p className="text-sm text-muted-foreground">
          Accepts a publicly reachable, direct HTTPS image URL (no redirects) for{' '}
          <code className="font-mono text-foreground">JPG</code>,{' '}
          <code className="font-mono text-foreground">PNG</code>, or{' '}
          <code className="font-mono text-foreground">WEBP</code> images (max <strong>10 MB</strong>, max <strong>5000×5000 px</strong>) and returns a transparent PNG URL.
        </p>

        <Card className="overflow-hidden">
          <div className="divide-y divide-border/60 text-sm">
            {[
              ['x-api-key (required)', 'Your active Pro Monthly API key. Never embed in public client-side code.'],
              ['x-idempotency-key (optional)', 'Unique client key (up to 160 chars) to prevent duplicate credit deduction on retries.'],
              ['image_url (required)', 'Direct HTTPS URL (port 443, no redirects, no private/localhost IPs, max 2048 chars).'],
              ['output_format (optional)', 'Defaults to "png". Only "png" is currently supported.'],
              ['file_size_bytes (optional)', 'Declared size in bytes; rejected with HTTP 413 if greater than 10,485,760 bytes.'],
            ].map(([field, desc]) => (
              <div key={field} className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-6 p-4">
                <span className="font-mono text-xs font-semibold text-neon-cyan sm:w-56 shrink-0">{field}</span>
                <span className="text-muted-foreground">{desc}</span>
              </div>
            ))}
          </div>
        </Card>

        <Tabs defaultValue="curl">
          <TabsList>
            <TabsTrigger value="curl">cURL</TabsTrigger>
            <TabsTrigger value="node">Node.js</TabsTrigger>
            <TabsTrigger value="python">Python</TabsTrigger>
          </TabsList>
          <TabsContent value="curl">
            <CodeBlock code={CURL_EXAMPLE} language="bash" title="cURL Request" />
          </TabsContent>
          <TabsContent value="node">
            <CodeBlock code={NODE_EXAMPLE} language="javascript" title="Node.js (Axios)" />
          </TabsContent>
          <TabsContent value="python">
            <CodeBlock code={PYTHON_EXAMPLE} language="python" title="Python (requests)" />
          </TabsContent>
        </Tabs>

        <div className="grid md:grid-cols-2 gap-4">
          <CodeBlock code={RESPONSE_EXAMPLE} language="json" title="200 OK — JSON Response" />
          <CodeBlock code={ERROR_EXAMPLE} language="json" title="429 / Error — JSON Response" />
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-display font-bold">Credit & Plan Rules</h2>
        <Card className="glass-card">
          <CardContent className="p-5 text-sm text-muted-foreground space-y-2">
            <p>• Creating and calling API keys requires an active <strong>Pro Monthly</strong> subscription (enforced at both the database and workflow level).</p>
            <p>• Active Pro Monthly plans return <code className="font-mono text-foreground">&quot;unlimited&quot;: true</code> and <code className="font-mono text-foreground">&quot;credits_remaining&quot;: null</code>.</p>
            <p>• If a request fails after credit consumption (Cloudinary AI processing, cutout upload, or metadata save failure), the credit is refunded automatically once and <code className="font-mono text-foreground">&quot;refunded&quot;: true</code> is returned.</p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-display font-bold">HTTP Error Codes</h2>
        <Card className="overflow-hidden">
          <div className="divide-y divide-border/60 text-sm">
            {[
              ['400', 'Invalid JSON body, missing/unsafe image_url (HTTP, redirect, private IP), or unsupported output_format.'],
              ['401', 'Missing, malformed, invalid, or revoked x-api-key header.'],
              ['402', 'Insufficient credits or daily quota exceeded.'],
              ['403', 'Account suspended, mismatched user_id supplied in body, or no active Pro Monthly subscription.'],
              ['409', 'Duplicate x-idempotency-key request already submitted.'],
              ['413', 'Image exceeds the 10 MB maximum file size limit.'],
              ['415', 'Unsupported media type (only JPG, PNG, and WEBP are accepted).'],
              ['429', 'Rate limit exceeded for this API key (default 30 req/min) or upstream AI limit. Check retry_after_seconds.'],
              ['502', 'Upstream AI background removal provider failed or timed out. Deducted credit is refunded automatically.'],
              ['500', 'Internal processing, storage upload, or metadata persistence error. Deducted credit is refunded automatically.'],
            ].map(([code, msg]) => (
              <div key={code} className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 p-4">
                <span className="font-mono text-xs font-bold text-neon-purple w-14 shrink-0">{code}</span>
                <span className="text-muted-foreground">{msg}</span>
              </div>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}
