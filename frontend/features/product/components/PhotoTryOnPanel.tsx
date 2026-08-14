'use client';

import { useState } from 'react';
import { PaywallModal } from '@/features/account';
import {
  GuidanceList,
  PERSON_GUIDANCE,
  PresetGallery,
  SectionHeading,
  SourceTabs,
  UploadDropzone,
  usePresetModels,
} from '@/features/try-on';
import { useObjectUrl } from '@/shared/hooks/useObjectUrl';
import { cn } from '@/lib/utils';

const PERSON_OPTIONS = [
  { value: 'preset' as const, label: 'Preset' },
  { value: 'upload' as const, label: 'Your photo' },
];

export interface PhotoTryOnArgs {
  personSource: 'preset' | 'upload';
  presetModelId?: string | undefined;
  personImage?: File | undefined;
}

interface PhotoTryOnPanelProps {
  isBusy: boolean;
  /** True when the last generation failed with 402 — the account has no credits left. */
  isOutOfCredits: boolean;
  /** Dismisses the paywall / clears the failed mutation so the panel is usable again. */
  onDismissPaywall: () => void;
  /** Lets the page show the chosen photo as the "before" half of the compare. */
  onPersonSrcChange: (src: string | null) => void;
  onGenerate: (args: PhotoTryOnArgs) => void;
}

/**
 * Collects a person photo for the diffusion engine. Mirrors the modal's
 * existing flow so the two surfaces stay recognisably the same product.
 */
export function PhotoTryOnPanel({
  isBusy,
  isOutOfCredits,
  onDismissPaywall,
  onPersonSrcChange,
  onGenerate,
}: PhotoTryOnPanelProps) {
  const { data: presets } = usePresetModels();
  const [personSource, setPersonSource] = useState<'preset' | 'upload'>('preset');
  const [presetId, setPresetId] = useState<string | null>(null);
  const [personFile, setPersonFile] = useState<File | null>(null);
  const [lastSrc, setLastSrc] = useState<string | null>(null);

  const personFileUrl = useObjectUrl(personFile);
  const personSrc =
    personSource === 'preset'
      ? (presets?.find((p) => p.id === presetId)?.imageUrl ?? null)
      : personFileUrl;

  // Render-phase notification, not an effect: React 19's set-state-in-effect
  // rule is enforced, and this only fires when the derived value changes.
  if (lastSrc !== personSrc) {
    setLastSrc(personSrc);
    onPersonSrcChange(personSrc);
  }

  const personReady = personSource === 'preset' ? Boolean(presetId) : Boolean(personFile);

  return (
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

      <button
        type="button"
        disabled={!personReady || isBusy}
        onClick={() =>
          onGenerate({
            personSource,
            presetModelId: personSource === 'preset' ? (presetId ?? undefined) : undefined,
            personImage: personSource === 'upload' ? (personFile ?? undefined) : undefined,
          })
        }
        className={cn(
          'w-full rounded-full py-4 font-mono text-[11px] uppercase tracking-[0.28em] transition-colors',
          !personReady || isBusy
            ? 'cursor-not-allowed border border-border text-muted'
            : 'bg-brand text-brand-foreground hover:opacity-90',
        )}
      >
        {isBusy ? 'Fitting…' : 'See it on me'}
      </button>

      <PaywallModal open={isOutOfCredits} onClose={onDismissPaywall} />
    </section>
  );
}
