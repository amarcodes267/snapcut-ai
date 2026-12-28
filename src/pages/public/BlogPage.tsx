import { useState } from 'react';
import { ArrowLeft, Calendar, Clock } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { BLOG_ARTICLES, type BlogArticle } from '@/lib/constants';

export function BlogPage() {
  const [selected, setSelected] = useState<BlogArticle | null>(null);

  if (selected) {
    return (
      <div className="container py-16 max-w-3xl space-y-8">
        <Button variant="ghost" size="sm" onClick={() => setSelected(null)}>
          <ArrowLeft className="h-4 w-4" /> Back to articles
        </Button>
        <div className="space-y-4">
          <Badge variant="cyan">{selected.category}</Badge>
          <h1 className="text-3xl sm:text-4xl font-display font-bold leading-tight">
            {selected.title}
          </h1>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> {selected.publishedAt}
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" /> {selected.readTime}
            </span>
          </div>
        </div>
        <div className="space-y-5 text-base leading-relaxed text-slate-200/90">
          {selected.content.map((para, idx) => (
            <p key={idx}>{para}</p>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container py-16 space-y-12">
      <div className="max-w-2xl mx-auto text-center space-y-3">
        <Badge variant="purple">Engineering & Product</Badge>
        <h1 className="text-4xl sm:text-5xl font-display font-bold">
          SnapCut AI <span className="text-gradient">Blog</span>
        </h1>
        <p className="text-muted-foreground">
          Notes on privacy-first media pipelines, n8n Cloud automation, and scalable SaaS engineering.
        </p>
      </div>

      <div className="grid md:grid-cols-3 gap-6">
        {BLOG_ARTICLES.map((article) => (
          <Card
            key={article.slug}
            className="glass-card-hover flex flex-col cursor-pointer"
            onClick={() => setSelected(article)}
          >
            <CardContent className="p-6 flex-1 flex flex-col space-y-3">
              <Badge variant="cyan" className="w-fit">{article.category}</Badge>
              <h2 className="text-lg font-bold text-foreground leading-snug">{article.title}</h2>
              <p className="text-sm text-muted-foreground flex-1">{article.excerpt}</p>
              <div className="pt-3 flex items-center justify-between text-xs text-muted-foreground border-t border-border/50">
                <span>{article.publishedAt}</span>
                <span>{article.readTime}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
