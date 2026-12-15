/**
 * B-56: where an imported battle report comes from. A URL is fetched in the browser; when the site refuses
 * (no CORS header is the usual reason) the file picker and the drop area stay in view as the way round.
 * Whatever text arrives goes to `onText`, the same path a file dropped on the March takes.
 */
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { useRef, useState } from 'react';
import type { DragEvent } from 'react';

import { Dialog } from '../kit';

export const BLOCKED = 'The site blocks this fetch. Download the file and drop it here.';

export interface ReportSourceDialogProps {
  opened: boolean;
  onText: (text: string) => void;
  onClose: () => void;
}

export function ReportSourceDialog({ opened, onText, onClose }: ReportSourceDialogProps) {
  const [url, setUrl] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  const give = (text: string): void => {
    setBlocked(false);
    onText(text);
    onClose();
  };

  const fetchUrl = (): void => {
    setBusy(true);
    setBlocked(false);
    void (async () => {
      try {
        const response = await fetch(url.trim());
        if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
        give(await response.text());
      } catch {
        setBlocked(true);
      } finally {
        setBusy(false);
      }
    })();
  };

  const onDrop = (event: DragEvent<HTMLElement>): void => {
    const file = event.dataTransfer.files[0];
    if (file === undefined) return;
    event.preventDefault();
    void file.text().then(give);
  };

  return (
    <Dialog
      opened={opened}
      onClose={onClose}
      title="Import battle report"
      description="Fetch a report from its address, or use a file you downloaded."
      size="md"
      footer={
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            Close
          </Button>
        </Group>
      }
    >
      <Stack gap="sm">
        <Group align="flex-end" gap="sm" wrap="nowrap">
          <TextInput
            label="Report URL"
            value={url}
            style={{ flex: 1 }}
            onChange={(event) => {
              setUrl(event.currentTarget.value);
            }}
          />
          <Button onClick={fetchUrl} loading={busy} disabled={url.trim() === ''}>
            Fetch
          </Button>
        </Group>
        {blocked && (
          <Alert color="warning" variant="light">
            {BLOCKED}
          </Alert>
        )}
        <Stack
          gap="xs"
          align="center"
          p="md"
          style={{
            border: '1px dashed var(--mantine-color-default-border)',
            borderRadius: 'var(--mantine-radius-sm)',
          }}
          onDragOver={(event: DragEvent<HTMLElement>) => {
            if (event.dataTransfer.types.includes('Files')) event.preventDefault();
          }}
          onDrop={onDrop}
        >
          <Text size="sm">Drop the report file here</Text>
          <Button
            variant="default"
            onClick={() => {
              picker.current?.click();
            }}
          >
            Choose a file
          </Button>
        </Stack>
        <input
          ref={picker}
          type="file"
          accept="application/json,.json"
          aria-label="Battle report file"
          style={{ display: 'none' }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void file.text().then(give);
          }}
        />
      </Stack>
    </Dialog>
  );
}
