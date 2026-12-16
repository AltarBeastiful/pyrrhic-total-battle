/**
 * B-47, B-59: the dialog behind "Import battle report". A report builds a scenario; nothing reaches the account
 * until the owner applies it. Only Adapt writes, so only Adapt is dressed as an action: a filled tab with a
 * pencil and one footer button. Bonuses and Battle order are dashed with an eye (design rules 22, 24).
 */
import { Alert, Button, Group, Stack, Tabs } from '@mantine/core';
import type { CSSProperties } from 'react';
import { Pencil } from 'lucide-react';
import { useState } from 'react';

import {
  appliedSections,
  applyReport,
  clearReportSteps,
  REPORT_SECTIONS,
  undoReportStep,
} from '@/report/apply';
import type { ReportSection } from '@/report/apply';
import { adaptLines } from '@/report/lines';
import { parseReport } from '@/report/parse';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { Dialog } from '../kit';
import { useMediaQuery } from '../shell/useMediaQuery';
import { ReportAdaptTab } from './ReportAdaptTab';
import { ReportBonusesTab } from './ReportBonusesTab';
import { ReportOrderTab } from './ReportOrderTab';
import { ReportReadOnlyEye } from './ReportReadOnlyEye';
import { SECTION_LABELS } from './sectionLabels';

export interface ReportImportDialogProps {
  /** The file's text, or null while the dialog is closed. */
  text: string | null;
  onClose: () => void;
}

type Step = 'adapt' | 'bonuses' | 'order';

// Four rows of one line each on a phone: the tabs share the width and never wrap.
const PHONE = '(max-width: 520px)';
// On a phone the three tabs keep a margin inside the dialog: smaller type and padding, the label may shrink.
const PHONE_TAB: CSSProperties = { fontSize: 14, paddingInline: 6, gap: 4, overflow: 'hidden' };
const PHONE_ACTION: CSSProperties = { flex: '0 0 auto' };
const TAB_BASE: CSSProperties = {
  flex: '1 1 0',
  minWidth: 0,
  justifyContent: 'center',
  fontSize: 15,
  fontWeight: 600,
};
const ACTION_TAB: CSSProperties = {
  ...TAB_BASE,
  backgroundColor: 'var(--mantine-primary-color-filled)',
  color: 'var(--mantine-color-white)',
  border: '2px solid var(--mantine-primary-color-filled)',
  opacity: 1,
};
const checkTab = (current: boolean): CSSProperties => ({
  ...TAB_BASE,
  backgroundColor: current ? 'var(--mantine-color-default-hover)' : 'transparent',
  border: '2px dashed var(--mantine-color-dimmed)',
});

export function ReportImportDialog({ text, onClose }: ReportImportDialogProps) {
  const profile = useStore(selectActiveProfile);
  const active = useStore(selectActiveSetup);
  const parsed = text === null ? null : parseReport(text);
  const [off, setOff] = useState<ReadonlySet<ReportSection>>(new Set());
  const [applied, setApplied] = useState<ReportSection[]>([]);
  const [step, setStep] = useState<Step>('adapt');
  const lastApplied = applied.at(-1);
  const changes =
    parsed?.ok === true && profile !== undefined && active !== undefined
      ? adaptLines(parsed.report, profile, active)
      : null;
  // A report that does not state the dragon has nothing to adapt there, so that section is never ticked; nor
  // is a section the account already matches (B-67): only changes are counted.
  const stated = (section: ReportSection): boolean =>
    section !== 'dragon' || (parsed?.ok === true && parsed.report.dragon !== null);
  const differs = (section: ReportSection): boolean => (changes?.[section].items.length ?? 0) > 0;
  const ticked = new Set(
    REPORT_SECTIONS.filter((section) => !off.has(section) && stated(section) && differs(section)),
  );
  const count = ticked.size;
  const adapting = step === 'adapt';
  const phone = useMediaQuery(PHONE);
  const tabStyle = (base: CSSProperties): CSSProperties => (phone ? { ...base, ...PHONE_TAB } : base);
  return (
    <Dialog
      opened={parsed !== null}
      onClose={onClose}
      title="Import battle report"
      size="xl"
      fixed
      footer={
        <Group justify="flex-end" gap="sm">
          {parsed?.ok === true && !adapting && (
            <Button
              variant="default"
              size="md"
              onClick={() => {
                setStep('adapt');
              }}
            >
              Back to Adapt
            </Button>
          )}
          {parsed?.ok !== true && (
            <Button variant="default" size="md" onClick={onClose}>
              Close
            </Button>
          )}
          {parsed?.ok === true && adapting && lastApplied !== undefined && (
            <Button
              variant="default"
              size="md"
              onClick={() => {
                undoReportStep();
                setApplied(appliedSections());
              }}
            >
              {`Undo ${SECTION_LABELS[lastApplied]}`}
            </Button>
          )}
          {parsed?.ok === true && adapting && (
            <Button
              size="md"
              disabled={count === 0}
              onClick={() => {
                clearReportSteps();
                applyReport(parsed.report, ticked);
                setApplied(appliedSections());
              }}
            >
              {`Apply ${String(count)} section${count === 1 ? '' : 's'}`}
            </Button>
          )}
        </Group>
      }
    >
      <Stack gap="sm">
        {parsed?.ok === false && (
          <Alert color="danger" variant="light">
            {parsed.reason}
          </Alert>
        )}
        {parsed?.ok === true && (
          <Tabs
            value={step}
            onChange={(value) => {
              if (value !== null) setStep(value as Step);
            }}
            variant="unstyled"
          >
            <Tabs.List grow style={{ flexWrap: 'nowrap', gap: phone ? 6 : 8, paddingInline: phone ? 2 : 0 }}>
              <Tabs.Tab
                value="adapt"
                style={phone ? { ...tabStyle(ACTION_TAB), ...PHONE_ACTION } : ACTION_TAB}
                leftSection={<Pencil size={16} aria-hidden />}
              >
                Adapt
              </Tabs.Tab>
              <Tabs.Tab
                value="bonuses"
                style={tabStyle(checkTab(step === 'bonuses'))}
                leftSection={<ReportReadOnlyEye />}
              >
                Bonuses
              </Tabs.Tab>
              <Tabs.Tab
                value="order"
                style={tabStyle(checkTab(step === 'order'))}
                leftSection={<ReportReadOnlyEye />}
              >
                Battle order
              </Tabs.Tab>
            </Tabs.List>
            <Tabs.Panel value="adapt" pt="md">
              <ReportAdaptTab
                report={parsed.report}
                ticked={ticked}
                stated={stated}
                changes={changes}
                profile={profile}
                active={active}
                onToggle={(section, on) => {
                  const next = new Set(off);
                  if (on) next.delete(section);
                  else next.add(section);
                  setOff(next);
                }}
              />
            </Tabs.Panel>
            <Tabs.Panel value="bonuses" pt="md">
              <ReportBonusesTab report={parsed.report} ticked={ticked} />
            </Tabs.Panel>
            <Tabs.Panel value="order" pt="md">
              <ReportOrderTab report={parsed.report} ticked={ticked} />
            </Tabs.Panel>
          </Tabs>
        )}
      </Stack>
    </Dialog>
  );
}
