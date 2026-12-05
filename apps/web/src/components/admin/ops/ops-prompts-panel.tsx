'use client';

import { useState } from 'react';
import type { AiJobDto, AiStatusDto } from '@under30ss/shared';
import { hasPromptsToReplace, toAiPromptsDraft } from '@/lib/ops/apply-ai-image-prompts';
import {
  buildAttachmentList,
  buildFixItemPrompt,
  buildFullBodyPrompt,
  buildHalfBodyPrompt,
  buildShoesPrompt,
  buildWhiteBackgroundPrompt,
  promptItemLine,
  type PromptItem,
  type PromptLineOverrides,
} from '@/lib/ops/image-prompts';
import adminStyles from '../admin.module.css';
import { AdminFormField } from '../admin-form-field';
import { AdminPanel } from '../admin-panel';
import { OpsAiDraftControl, type AiDraftPlan } from './ops-ai-draft-control';
import { AI_PROMPTS_APPLIED_MESSAGE, AI_PROMPTS_CONFIRM, AI_PROMPTS_LABEL, aiReviewNote, ATTACHMENTS_TITLE, PROMPTS_PANEL_TITLE } from './ops-copy';
import { OpsPromptBlock } from './ops-prompt-block';
import { OpsPromptItemLines } from './ops-prompt-item-lines';
import styles from './ops.module.css';

interface OpsPromptsPanelProps {
  /** Items that appear in the shot (hidden items already left out). */
  items: readonly PromptItem[];
  outfitId: string;
  aiStatus: AiStatusDto | null;
}

function ItemSelect({ id, label, items, lines, value, onChange }: { id: string; label: string; items: readonly PromptItem[]; lines: PromptLineOverrides; value: string; onChange: (id: string) => void }) {
  return (
    <AdminFormField id={id} label={label}>
      {(control) => (
        <select {...control} value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Chọn món</option>
          {items.map((item) => (
            <option key={item.id} value={item.id}>
              {promptItemLine(item, lines)}
            </option>
          ))}
        </select>
      )}
    </AdminFormField>
  );
}

/** Image prompts from the SOP, filled from the saved items. Inputs are not stored. */
export function OpsPromptsPanel({ items, outfitId, aiStatus }: OpsPromptsPanelProps) {
  const [scene, setScene] = useState('');
  const [details, setDetails] = useState('');
  const [focus, setFocus] = useState('');
  const [fixId, setFixId] = useState('');
  const [fixDescription, setFixDescription] = useState('');
  const [whiteId, setWhiteId] = useState('');
  const [lines, setLines] = useState<PromptLineOverrides>({});
  const byId = (id: string) => items.find((item) => item.id === id);

  const plan = (job: AiJobDto): AiDraftPlan | null => {
    const draft = toAiPromptsDraft(job.result, items.map((item) => item.id));
    if (!draft) return null;
    return {
      notes: [...job.warnings, ...draft.reviewReasons.map(aiReviewNote)],
      replacesText: hasPromptsToReplace({ scene, details, focus, lines }),
      apply: () => {
        if (draft.inputs.scene !== undefined) setScene(draft.inputs.scene);
        if (draft.inputs.details !== undefined) setDetails(draft.inputs.details);
        if (draft.inputs.focus !== undefined) setFocus(draft.inputs.focus);
        setLines((current) => ({ ...current, ...draft.lines }));
      },
    };
  };

  return (
    <AdminPanel id="ops-prompts" title={PROMPTS_PANEL_TITLE}>
      <div className={adminStyles.stack}>
        <OpsAiDraftControl
          feature="imagePrompts"
          label={AI_PROMPTS_LABEL}
          outfitId={outfitId}
          aiStatus={aiStatus}
          appliedMessage={AI_PROMPTS_APPLIED_MESSAGE}
          confirm={AI_PROMPTS_CONFIRM}
          plan={plan}
        />
        {Object.keys(lines).length > 0 ? (
          <OpsPromptItemLines items={items} lines={lines} onChange={(id, line) => setLines((current) => ({ ...current, [id]: line }))} />
        ) : null}
        <OpsPromptBlock id="ops-prompt-full" title="Prompt 1 · Toàn thân" prompt={buildFullBodyPrompt(items, scene, lines)}>
          <AdminFormField id="ops-prompt-scene" label="Bối cảnh (Scene, tiếng Anh)">
            {(control) => <input {...control} value={scene} onChange={(e) => setScene(e.target.value)} />}
          </AdminFormField>
        </OpsPromptBlock>
        <OpsPromptBlock id="ops-prompt-half" title="Prompt 2 · Nửa thân" prompt={buildHalfBodyPrompt(details)}>
          <AdminFormField id="ops-prompt-details" label="Chi tiết cần nét (tiếng Anh)">
            {(control) => <input {...control} value={details} onChange={(e) => setDetails(e.target.value)} />}
          </AdminFormField>
        </OpsPromptBlock>
        <OpsPromptBlock id="ops-prompt-shoes" title="Prompt 3 · Cận giày" prompt={buildShoesPrompt(focus)}>
          <AdminFormField id="ops-prompt-focus" label="Tiêu điểm (tiếng Anh)">
            {(control) => <input {...control} value={focus} onChange={(e) => setFocus(e.target.value)} />}
          </AdminFormField>
        </OpsPromptBlock>
        <OpsPromptBlock id="ops-prompt-fix" title="Prompt sửa một món" prompt={buildFixItemPrompt(byId(fixId), fixDescription, lines)}>
          <ItemSelect id="ops-prompt-fix-item" label="Món cần sửa" items={items} lines={lines} value={fixId} onChange={setFixId} />
          <AdminFormField id="ops-prompt-fix-desc" label="Màu, chất liệu, kiểu dáng đúng (tiếng Anh)">
            {(control) => <input {...control} value={fixDescription} onChange={(e) => setFixDescription(e.target.value)} />}
          </AdminFormField>
        </OpsPromptBlock>
        <OpsPromptBlock id="ops-prompt-white" title="Prompt tách nền trắng" prompt={buildWhiteBackgroundPrompt(byId(whiteId), lines)}>
          <ItemSelect id="ops-prompt-white-item" label="Món cần tách" items={items} lines={lines} value={whiteId} onChange={setWhiteId} />
        </OpsPromptBlock>
        <div className={styles.promptGroup}>
          <h3 className={adminStyles.panelTitle}>{ATTACHMENTS_TITLE}</h3>
          <ul className={styles.bulletList}>
            {buildAttachmentList(items).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      </div>
    </AdminPanel>
  );
}
