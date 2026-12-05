'use client';

import { useState } from 'react';
import type { AiJobDto, AiStatusDto, OpsStepKey, OutfitOpsDto, OutfitStatus } from '@under30ss/shared';
import { buildStepFacts, type FactItem } from '@/lib/ops/ops-facts';
import { buildOpsNotices, type HandoffItem } from '@/lib/ops/ops-notices';
import type { PromptItem } from '@/lib/ops/image-prompts';
import adminStyles from '../admin.module.css';
import listStyles from '../admin-list.module.css';
import { AdminPanel } from '../admin-panel';
import { FormError } from '../field-error';
import { OutfitShortLink } from '../outfit-short-link';
import { OPS_NO_NUMBER, OPS_STAGE_LABELS, OPS_STATUS_LABELS, OPS_SUMMARY_TITLE } from './ops-copy';
import { OpsAiImageCheck } from './ops-ai-image-check';
import { OpsContentForm } from './ops-content-form';
import { OpsLinkCheck } from './ops-link-check';
import { OpsLookbookTools } from './ops-lookbook-tools';
import { OpsPromptsPanel } from './ops-prompts-panel';
import { OpsStepsPanel } from './ops-steps-panel';
import styles from './ops.module.css';

export type OpsWorkspaceItem = PromptItem & HandoffItem & FactItem;

export interface OpsWorkspaceProps {
  outfit: {
    id: string;
    title: string;
    number?: number | undefined;
    status: OutfitStatus;
    /** Pixel size of the model photo (for the poster checks). */
    modelImage: { width: number; height: number };
    items: OpsWorkspaceItem[];
  };
  initialOps: OutfitOpsDto;
  /** Public origin, no trailing slash. */
  siteUrl: string;
  timeZone: string;
  /** Today (YYYY-MM-DD) in the admin time zone, computed on the server. */
  today: string;
  aiStatus: AiStatusDto | null;
  /** Last finished AI image check of the outfit. */
  initialImageCheck?: AiJobDto | null;
}

/** Holds the saved operations record so the progress, the notices and the content form stay in step. */
export function OpsWorkspace({ outfit, initialOps, siteUrl, timeZone, today, aiStatus, initialImageCheck = null }: OpsWorkspaceProps) {
  const [ops, setOps] = useState(initialOps);
  const notices = buildOpsNotices({ number: outfit.number, status: outfit.status, steps: ops.steps, metricsDueOn: ops.metricsDueOn, today });
  const shotItems = outfit.items.filter((item) => !item.hidden);
  const facts = buildStepFacts({
    status: outfit.status,
    modelImage: outfit.modelImage,
    items: outfit.items,
    content: ops.content,
    metricsDueOn: ops.metricsDueOn,
  });
  const stage: OpsStepKey | 'new' = ops.stage;

  return (
    <>
      {notices.map((notice) => (
        <FormError key={notice} tone="warning" message={notice} />
      ))}
      <AdminPanel id="ops-summary" title={OPS_SUMMARY_TITLE}>
        <div className={styles.summary}>
          <span className={`${listStyles.badge} ${outfit.status === 'published' ? listStyles.badgeOk : ''}`}>
            {OPS_STATUS_LABELS[outfit.status]}
          </span>
          <span className={`${listStyles.badge} ${stage === 'metricsReviewed' ? listStyles.badgeOk : ''}`}>{OPS_STAGE_LABELS[stage]}</span>
          {outfit.number !== undefined ? <strong>#{outfit.number}</strong> : <span className={adminStyles.hint}>{OPS_NO_NUMBER}</span>}
        </div>
        <OutfitShortLink number={outfit.number === undefined ? '' : String(outfit.number)} origin={siteUrl} />
      </AdminPanel>
      <OpsStepsPanel
        outfitId={outfit.id}
        status={outfit.status}
        ops={ops}
        timeZone={timeZone}
        onChange={setOps}
        facts={facts}
        extras={{
          lookbookChecked: <OpsLookbookTools number={outfit.number} items={outfit.items} />,
          imagesApproved: (
            <OpsAiImageCheck outfitId={outfit.id} items={shotItems} aiStatus={aiStatus} initialJob={initialImageCheck} timeZone={timeZone} />
          ),
          urlVerified: <OpsLinkCheck outfitId={outfit.id} linkCheck={ops.linkCheck} timeZone={timeZone} onChange={setOps} />,
        }}
      />
      <OpsContentForm
        outfitId={outfit.id}
        outfitTitle={outfit.title}
        number={outfit.number}
        items={outfit.items}
        ops={ops}
        siteUrl={siteUrl}
        today={today}
        aiStatus={aiStatus}
        onSaved={setOps}
      />
      <OpsPromptsPanel items={shotItems} outfitId={outfit.id} aiStatus={aiStatus} />
    </>
  );
}
