/**
 * A modal question (plan §3). `Modal` for anything you can walk away from; `role="alertdialog"` for
 * the ones you cannot — a destructive confirmation, a corrupt document — which also stops a click on
 * the overlay from dismissing it.
 *
 * Mantine writes `role="dialog"` after its own prop spread, so the role cannot be passed in; it is
 * set on the element once it exists. That is one line rather than rebuilding `Modal` from its parts.
 *
 * It is set from a **ref callback**, not an effect. Outside a test environment `Modal` mounts its
 * content behind a transition, so on the render where `opened` flips true the body is not in the
 * tree yet and an effect keyed on `opened` finds nothing — which is exactly the case no jsdom test
 * could see (`env="test"` turns transitions off) and every browser had.
 */
import { Box, Divider, Modal, Text } from '@mantine/core';
import { useCallback, type ReactNode } from 'react';

import { LAYERS } from '@/ui/theme';

import { useBackCloses } from './backCloses';

export interface DialogProps {
  opened: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** The row of buttons at the foot: the confirmation and the way out. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
  /** `alertdialog` is the variant that interrupts: no overlay dismissal, no Escape. */
  role?: 'dialog' | 'alertdialog';
  /**
   * One fixed box: the same width and height whatever the content (a dialog with tabs must not jump
   * when the tab changes). The height is capped to the viewport and the content scrolls inside it,
   * the footer staying put (rules 3, 22).
   */
  fixed?: boolean;
}

const FIXED_HEIGHT = 'min(46rem, calc(100dvh - 3rem))';

const SIZE = { sm: '22rem', md: '30rem', lg: '40rem', xl: '64rem', full: '100%' } as const;

/**
 * One step above a `Sheet` (`LAYERS.sheet`): a dialog is the one thing allowed to interrupt one —
 * "Save this march" is raised from inside the phone's March sheet — and it is portalled for the same
 * reason a sheet is. Both steps and the popover above them are `LAYERS` in `theme.ts`.
 */
export function Dialog({
  opened,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  role = 'dialog',
  fixed = false,
}: DialogProps) {
  const body = useCallback(
    (node: HTMLDivElement | null) => {
      if (node === null || role !== 'alertdialog') return;
      node.closest('[role="dialog"]')?.setAttribute('role', 'alertdialog');
    },
    [role],
  );

  const alert = role === 'alertdialog';
  // The phone's Back is its Escape (`backCloses.ts`): a question you can walk away from, and only that.
  useBackCloses(opened && !alert, onClose);

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={title}
      size={SIZE[size]}
      fullScreen={size === 'full'}
      radius={size === 'full' ? 0 : 'md'}
      padding="md"
      centered={size !== 'full'}
      withinPortal
      zIndex={LAYERS.dialog}
      closeOnClickOutside={!alert}
      closeOnEscape={!alert}
      withCloseButton={!alert}
      closeButtonProps={{ 'aria-label': 'Close' }}
      {...(fixed
        ? {
            styles: {
              content: { height: FIXED_HEIGHT, display: 'flex', flexDirection: 'column' as const },
              body: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' as const },
            },
          }
        : {})}
    >
      <Box
        ref={body}
        {...(fixed ? { style: { flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' } } : {})}
      >
        {description !== undefined && (
          <Text size="sm" c="dimmed" mb="sm">
            {description}
          </Text>
        )}
        {fixed ? (
          <Box data-dialog-scroll style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingInline: 2 }}>
            {children}
          </Box>
        ) : (
          children
        )}
        {footer !== undefined && (
          <Box mt={fixed ? 'sm' : 'lg'}>
            <Divider mb="sm" />
            {footer}
          </Box>
        )}
      </Box>
    </Modal>
  );
}
