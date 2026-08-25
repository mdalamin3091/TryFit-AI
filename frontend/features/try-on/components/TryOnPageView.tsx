'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PaywallModal } from '@/features/account';
import { useProducts } from '@/features/catalog';
import { cn } from '@/lib/utils';
import { useObjectUrl } from '@/shared/hooks/useObjectUrl';
import { usePresetModels } from '../hooks/usePresetModels';
import { useTryOnJob } from '../hooks/useTryOnJob';
import type { GarmentCategory } from '../types';
import { CategorySelect } from './CategorySelect';
import { GARMENT_GUIDANCE, GuidanceList, PERSON_GUIDANCE } from './GuidanceList';
import { MirrorPane } from './MirrorPane';
import { PresetGallery } from './PresetGallery';
import { SectionHeading } from './SectionHeading';
import { SourceTabs } from './SourceTabs';
import { UploadDropzone } from './UploadDropzone';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Your photo' },
];

const GARMENT_OPTIONS = [
  { value: 'catalog' as const, label: 'Catalog' },
  { value: 'upload' as const, label: 'Your own' },
];

export function TryOnPageView() {
  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);

  const [garmentSource, setGarmentSource] = useState<'catalog' | 'upload'>('catalog');
  const [productId, setProductId] = useState<string | null>(null);
  const [garmentFile, setGarmentFile] = useState<File | null>(null);
  const [category, setCategory] = useState<GarmentCategory | null>(null);

  const { data: allProducts } = useProducts();
  // This page is the diffusion path and nothing else. Eyewear routes to
  // face_overlay, which renders in the browser and never reaches POST /try-on —
  // so an eyewear card here could only ever produce "is not tried on with the
  // diffusion engine" after the user had already picked a photo. Filtering on
  // the engine rather than on tryOnCategory also drops any garment whose
  // merchant switched photo try-on off.
  const products = (allProducts ?? []).filter(
    (p) => p.capabilities.photo.enabled && p.capabilities.photo.engine === 'fashn_vton',
  );
  // The complement of the grid, not "photo disabled": eyewear has a photo
  // capability, it is just face_overlay rather than diffusion.
  const liveOnly = (allProducts ?? []).filter(
    (p) => p.capabilities.photo.engine !== 'fashn_vton' && p.capabilities.live.enabled,
  );
  const { data: presets } = usePresetModels();
  const { start, reset, job, isBusy, error, isOutOfCredits } = useTryOnJob();

  const personFileUrl = useObjectUrl(personFile);
  const personSrc =
    personSource === 'preset'
      ? (presets?.find((p) => p.id === presetId)?.imageUrl ?? null)
      : personFileUrl;

  const personReady = personSource === 'preset' ? Boolean(presetId) : Boolean(personFile);
  // An uploaded garment has no product row, so the category must be picked.
  const garmentReady =
    garmentSource === 'catalog' ? Boolean(productId) : Boolean(garmentFile) && Boolean(category);
  const canGenerate = personReady && garmentReady && !isBusy;

  const emptyHint = personReady ? 'Now choose a piece.' : 'Start with a photo of yourself.';

  // The rail scrolls, so whatever is still missing may be off-screen. Naming it
  // on the button turns a dead disabled control into an instruction — the
  // garment category in particular sits low and is easy to walk past.
  const missing = !personReady
    ? 'Choose your photo'
    : garmentSource === 'upload' && !garmentFile
      ? 'Add a garment photo'
      : garmentSource === 'upload' && !category
        ? 'Pick a garment type'
        : !garmentReady
          ? 'Choose a piece'
          : null;

  // On a phone the mirror sits below a long control rail, so a fitting that
  // starts off-screen would finish off-screen too. Bring it into view.
  const mirrorRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!isBusy) return;
    mirrorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [isBusy]);

  return (
    <div className="min-h-screen">
      <header className="flex items-center justify-between border-b border-border px-6 py-4 md:px-10">
        <span className="font-mono text-[10px] uppercase tracking-[0.32em] text-brand">
          Fitting Room
        </span>
        <div className="flex items-center gap-4">
          <Link
            href="/"
            className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted transition-colors hover:text-foreground"
          >
            Back to shop
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(360px,420px)_1fr]">
        {/* 109px = the global AppNav (61px) + this page's own header (48px).
            The old 61px only accounted for this page's header, from before
            AppNav landed above every route — once it did, the rail
            overhung by another 61px and pushed the CTA below the fold. */}
        <aside className="flex flex-col border-border lg:h-[calc(100vh-109px)] lg:border-r">
          <div className="flex-1 space-y-10 overflow-y-auto px-6 py-8 md:px-8">
            <section className="space-y-4">
              <SectionHeading step="01" title="You" done={personReady} />
              <SourceTabs options={PERSON_OPTIONS} value={personSource} onChange={setPersonSource} />
              {personSource === 'preset' ? (
                <PresetGallery selectedId={presetId} onSelect={setPresetId} />
              ) : (
                <>
                  <UploadDropzone
                    label="Drop a full-body photo"
                    file={personFile}
                    onChange={setPersonFile}
                  />
                  <GuidanceList label="For the best fitting" items={PERSON_GUIDANCE} />
                </>
              )}
            </section>

            <section className="space-y-4">
              <SectionHeading step="02" title="The piece" done={garmentReady} />
              <SourceTabs
                options={GARMENT_OPTIONS}
                value={garmentSource}
                onChange={setGarmentSource}
              />

              {garmentSource === 'catalog' ? (
                <div className="grid grid-cols-4 gap-2">
                  {products.map((product) => {
                    const selected = productId === product.id;
                    return (
                      <button
                        key={product.id}
                        type="button"
                        onClick={() => setProductId(product.id)}
                        aria-label={product.name}
                        aria-pressed={selected}
                        className={cn(
                          'relative aspect-[3/4] overflow-hidden rounded-lg border bg-surface transition-all',
                          selected
                            ? 'border-brand'
                            : 'border-transparent opacity-70 hover:border-border hover:opacity-100',
                        )}
                      >
                        <Image
                          src={product.imageUrl}
                          alt={product.name}
                          fill
                          sizes="120px"
                          className="object-cover"
                        />
                      </button>
                    );
                  })}
                  {/* The eyewear cards are on the storefront, so their absence
                      here reads as a missing feature unless it is named. */}
                  {liveOnly.length > 0 ? (
                    <p className="col-span-4 pt-1 font-mono text-[10px] uppercase leading-relaxed tracking-[0.18em] text-muted">
                      Eyewear tries on live —{' '}
                      <Link href="/" className="text-brand underline-offset-4 hover:underline">
                        from its product page
                      </Link>
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Garments are cropped too. A phone photo of a tee on a
                      hanger carries half a room with it, and the engine reads
                      whatever surrounds the garment as part of the garment.
                      Opens square because flat-lays are, with 3:4 and 4:3 a tap
                      away for anything shot on a body. */}
                  <UploadDropzone
                    label="Drop a garment photo"
                    file={garmentFile}
                    onChange={setGarmentFile}
                    aspect={1}
                  />
                  {/* Category first: it is required to enable the CTA, and the
                      rail scrolls. Advisory guidance can sit below the fold;
                      a required control cannot. */}
                  <CategorySelect value={category} onChange={setCategory} />
                  <GuidanceList label="For the best fitting" items={GARMENT_GUIDANCE} />
                </div>
              )}
            </section>
          </div>

          <div className="sticky bottom-0 border-t border-border bg-background/95 px-6 py-5 backdrop-blur md:px-8 lg:static lg:bg-background">
            <button
              type="button"
              // The visible label is deliberately variable — it names whatever
              // is still missing — so tests address the control by this hook
              // rather than by a name that moves.
              data-testid="generate"
              disabled={!canGenerate}
              onClick={() =>
                start({
                  personSource,
                  presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
                  personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
                  garmentSource,
                  productId: garmentSource === 'catalog' ? (productId ?? undefined) : undefined,
                  garmentImage: garmentSource === 'upload' ? (garmentFile ?? undefined) : undefined,
                  garmentCategory: garmentSource === 'upload' ? (category ?? undefined) : undefined,
                })
              }
              className={cn(
                'w-full rounded-full py-4 font-mono text-[11px] uppercase tracking-[0.28em] transition-colors',
                canGenerate
                  ? 'bg-brand text-brand-foreground hover:opacity-90'
                  : 'cursor-not-allowed border border-border text-muted',
              )}
            >
              {isBusy ? 'Fitting…' : (missing ?? 'See it on me')}
            </button>
          </div>
        </aside>

        <section
          ref={mirrorRef}
          className="flex items-center justify-center px-6 py-12 md:px-12"
        >
          <MirrorPane
            idleSrc={personSrc}
            personSrc={personSrc}
            emptyHint={emptyHint}
            job={job}
            isBusy={isBusy}
            error={error}
            onRetry={reset}
          />
        </section>
      </div>

      <PaywallModal open={isOutOfCredits} onClose={reset} />
    </div>
  );
}
