'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Abre el menú de compartir del móvil (WhatsApp, correo…) o copia el enlace. */
export function ShareButton({ path, text, label, className }: {
  path: string;
  text: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (navigator.share) {
      // Cerrar el menú sin elegir nada también llega como error.
      await navigator.share({ text, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Button type="button" variant="outline" className={className ?? 'h-11'} onClick={share}>
      {copied ? <Check /> : <Share2 />}
      {copied ? 'Copiado' : label}
    </Button>
  );
}
