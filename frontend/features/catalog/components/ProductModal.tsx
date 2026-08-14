'use client';

import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PaywallModal } from '@/features/account';
import {
  MirrorPane,
  PresetGallery,
  SectionHeading,
  SourceTabs,
  UploadDropzone,
  usePresetModels,
  useTryOnJob,
} from '@/features/try-on';
import { useObjectUrl } from '@/shared/hooks/useObjectUrl';
import { cn } from '@/lib/utils';
import { useProduct } from '../hooks/useProduct';
import { useProductModalStore } from '../store';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Your photo' },
];

export function ProductModal() {
  const openSlug = useProductModalStore((s) => s.openSlug);
  const close = useProductModalStore((s) => s.close);
  const { data: product } = useProduct(openSlug);
  const { data: presets } = usePresetModels();

  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);

  const { start, reset, job, isBusy, error, isOutOfCredits } = useTryOnJob();

  const personFileUrl = useObjectUrl(personFile);
  const personSrc =
    personSource === 'preset'
      ? (presets?.find((p) => p.id === presetId)?.imageUrl ?? null)
      : personFileUrl;

  const personReady = personSource === 'preset' ? Boolean(presetId) : Boolean(personFile);
  const canGenerate = Boolean(product) && personReady;

  // Clearing on close lives in the event handler, not an effect: Radix routes
  // Esc, the backdrop, and the X button all through onOpenChange.
  function handleOpenChange(open: boolean): void {
    if (open) return;
    close();
    reset();
    setPresetId(null);
    setPersonFile(null);
  }

  return (
    <Dialog open={Boolean(openSlug)} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[92vh] w-full max-w-5xl gap-0 overflow-y-auto rounded-[1.75rem] border-border bg-background p-0">
        <DialogHeader className="sr-only">
          <DialogTitle>{product?.name ?? 'Product'}</DialogTitle>
          <DialogDescription>See this piece on your own photo.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-[1.05fr_1fr]">
          <div className="flex items-center justify-center border-border p-8 md:border-r">
            <MirrorPane
              idleSrc={product?.imageUrl ?? null}
              personSrc={personSrc}
              emptyHint="Pick a photo to see it on you."
              job={job}
              isBusy={isBusy}
              error={error}
              onRetry={reset}
            />
          </div>

          <div className="space-y-8 p-8 md:py-10">
            <div className="space-y-3">
              <span className="font-mono text-[10px] uppercase tracking-[0.28em] text-muted">
                {product?.category}
              </span>
              <h2 className="font-display text-4xl leading-[1.05]">{product?.name}</h2>
              <p className="font-mono text-sm tracking-wide text-brand">${product?.price}</p>
              <p className="max-w-sm text-sm leading-relaxed text-muted">{product?.description}</p>
            </div>

            <section className="space-y-4">
              <SectionHeading step="01" title="You" done={personReady} />
              <SourceTabs options={PERSON_OPTIONS} value={personSource} onChange={setPersonSource} />
              {personSource === 'preset' ? (
                <PresetGallery selectedId={presetId} onSelect={setPresetId} />
              ) : (
                <UploadDropzone
                  label="Drop a full-body photo"
                  file={personFile}
                  onChange={setPersonFile}
                />
              )}
              <p className="text-xs leading-relaxed text-muted">
                Full body, facing the camera, plain background.
              </p>
            </section>

            <button
              type="button"
              disabled={!canGenerate || isBusy}
              onClick={() =>
                start({
                  personSource,
                  presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
                  personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
                  garmentSource: 'catalog',
                  productId: product?.id,
                })
              }
              className={cn(
                'w-full rounded-full py-4 font-mono text-[11px] uppercase tracking-[0.28em] transition-colors',
                !canGenerate || isBusy
                  ? 'cursor-not-allowed border border-border text-muted'
                  : 'bg-brand text-brand-foreground hover:opacity-90',
              )}
            >
              {isBusy ? 'Fitting…' : 'See it on me'}
            </button>
          </div>
        </div>

        <PaywallModal open={isOutOfCredits} onClose={reset} />
      </DialogContent>
    </Dialog>
  );
}
