/**
 * B-47: the dialog behind "Import battle report". A report builds a scenario; nothing reaches the account
 * until the owner applies it.
 */
import { Alert, Button, Checkbox, Group, Stack, Text } from '@mantine/core';
import { useState } from 'react';

import { applyReport, artifactPlan, REPORT_SECTIONS } from '@/report/apply';
import { matchEquipment } from '@/report/equipment';
import type { ReportSection } from '@/report/apply';
import { parseReport } from '@/report/parse';
import { selectActiveProfile, selectActiveSetup, useStore } from '@/state/store';

import { Dialog } from '../kit';

export interface ReportImportDialogProps {
  /** The file's text, or null while the dialog is closed. */
  text: string | null;
  onClose: () => void;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Text component="div" size="sm" style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
      <Text span c="dimmed" inherit>
        {label}
      </Text>
      <Text span fw={500} inherit>
        {value}
      </Text>
    </Text>
  );
}

const SECTION_LABELS: Record<ReportSection, string> = {
  target: 'Target and march type',
  captains: 'Captains',
  artifacts: 'Artifacts',
  equipment: 'Equipment',
  dragon: 'Dragon',
};

function equipmentLine(
  pieces: Parameters<typeof matchEquipment>[0],
  roster: Parameters<typeof matchEquipment>[1],
  on: readonly string[],
): string {
  const match = matchEquipment(pieces, roster, on);
  return `${String(match.entryIds.length)} of ${String(match.worn)} pieces matched, ${String(match.missing)} not found in your equipment`;
}

export function ReportImportDialog({ text, onClose }: ReportImportDialogProps) {
  const profile = useStore(selectActiveProfile);
  const active = useStore(selectActiveSetup);
  const parsed = text === null ? null : parseReport(text);
  const [off, setOff] = useState<ReadonlySet<ReportSection>>(new Set());
  const ticked = new Set(REPORT_SECTIONS.filter((section) => !off.has(section)));
  return (
    <Dialog
      opened={parsed !== null}
      onClose={onClose}
      title="Import battle report"
      description="Check what the report fought with before anything reaches your account."
      size="md"
      footer={
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
          {parsed?.ok === true && (
            <Button
              onClick={() => {
                applyReport(parsed.report, ticked);
                onClose();
              }}
            >
              Apply to my account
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
          <Stack gap={6}>
            {parsed.report.warnings.map((warning) => (
              <Alert key={warning} color="warning" variant="light">
                {warning}
              </Alert>
            ))}
            <Row label="Target" value={`${parsed.report.target.name}, level ${String(parsed.report.target.level)}`} />
            <Row
              label="Captains"
              value={parsed.report.captains.map((c) => `${c.name} ${String(c.level)}`).join(', ')}
            />
            {parsed.report.dragon !== null && profile !== undefined && (
              <Row
                label="Dragon"
                value={`Army strength ${String(profile.sources.dragon.strength.army ?? 0)} → ${String(parsed.report.dragon.armyStrength)}, army health ${String(profile.sources.dragon.health.army ?? 0)} → ${String(parsed.report.dragon.armyHealth)}`}
              />
            )}
            {profile !== undefined && (
              <Text size="sm" c="dimmed">
                {equipmentLine(parsed.report.equipment, profile.sources.equipment, active?.active.equipment ?? [])}
              </Text>
            )}
            {artifactPlan(parsed.report).unknown.map((name) => (
              <Text key={name} size="sm" c="dimmed">
                {`${name}: not in Pyrrhic’s artifact table`}
              </Text>
            ))}
            {REPORT_SECTIONS.map((section) => (
              <Checkbox
                key={section}
                label={SECTION_LABELS[section]}
                checked={ticked.has(section)}
                onChange={(event) => {
                  const next = new Set(off);
                  if (event.currentTarget.checked) next.delete(section);
                  else next.add(section);
                  setOff(next);
                }}
              />
            ))}
          </Stack>
        )}
      </Stack>
    </Dialog>
  );
}
