import { ShieldCheck, Target, Zap } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';

export function AboutPage() {
  return (
    <div className="container py-16 max-w-4xl space-y-14">
      <div className="text-center space-y-4">
        <Badge variant="cyan">About SnapCut AI</Badge>
        <h1 className="text-4xl sm:text-5xl font-display font-bold">
          Focused Solely on <span className="text-gradient">Fast, Private Cutouts</span>
        </h1>
        <p className="text-muted-foreground text-base sm:text-lg max-w-2xl mx-auto">
          SnapCut AI was built for sellers, designers, and developers who want instant transparent PNGs without bloated suites or permanent cloud retention of their assets.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {[
          {
            icon: Target,
            title: 'Single-Purpose Craft',
            desc: 'We intentionally skip photo editors and social feeds so every millisecond goes toward cleaner cutouts.',
          },
          {
            icon: ShieldCheck,
            title: 'Zero Permanent Storage',
            desc: 'Every uploaded and processed image carries a 24-hour TTL and is automatically purged from Cloudinary.',
          },
          {
            icon: Zap,
            title: 'Modern Serverless Stack',
            desc: 'React, Supabase, Cloudinary, n8n Cloud, and Razorpay keep reliability high and operations lean.',
          },
        ].map(({ icon: Icon, title, desc }) => (
          <Card key={title} className="glass-card-hover">
            <CardContent className="p-6 space-y-3">
              <Icon className="h-6 w-6 text-neon-cyan" />
              <h3 className="text-lg font-semibold text-foreground">{title}</h3>
              <p className="text-sm text-muted-foreground">{desc}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
