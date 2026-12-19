import { useRef, useState } from 'react';
import { Sparkles, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { SmartWorkflow } from '../hooks/useSmartAdd';
import { ElasticSmartAddPanel } from './ElasticSmartAddPanel';
import { ELASTIC_CONTRACT_VERSION } from '@/services/elasticSmartAddContract';

export function SmartAddAction({
  workflow,
  route,
  day,
  disabled,
}: {
  workflow: SmartWorkflow;
  route: number;
  day: number;
  disabled: boolean;
}) {
  const [mode, setMode] = useState<'plan' | 'undo' | null>(null);
  function close() {
    setMode(null);
  }
  const addButton = useRef<HTMLButtonElement>(null);
  const launcher = useRef<HTMLButtonElement | null>(null);
  function restoreFocus(event: Event) {
    event.preventDefault();
    const target = launcher.current?.isConnected ? launcher.current : addButton.current;
    target?.focus();
  }
  const [failure, setFailure] = useState('');
  const undo = workflow.undo?.routeId === route ? workflow.undo.applicationId : null;
  async function restore() {
    if (!undo || workflow.busy) return;
    setFailure('');
    try {
      if (await workflow.commit(route, undo, true)) {
        setMode(null);
      }
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Unable to restore this day. Reload the quotation.');
    }
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        className="h-8 rounded-xl bg-violet-700 text-white hover:bg-violet-800"
        ref={addButton}
        disabled={disabled || workflow.busy}
        onClick={(event) => {
          launcher.current = event.currentTarget;
          setMode('plan');
        }}
      >
        <Sparkles className="mr-2 h-4 w-4" />
        AI Smart Add
      </Button>
      {undo && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disabled || workflow.busy}
          onClick={(event) => {
            launcher.current = event.currentTarget;
            setFailure('');
            setMode('undo');
          }}
        >
          <Undo2 className="mr-1 h-4 w-4" />
          Undo Smart Add
        </Button>
      )}
      {mode === 'plan' && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !workflow.busy) close();
          }}
        >
          {workflow.elasticSmartAddV3 === ELASTIC_CONTRACT_VERSION ? (
            <DialogContent
              onPointerDownOutside={(e) => e.preventDefault()}
              onEscapeKeyDown={(e) => {
                if (document.querySelector('[data-revision]')) e.preventDefault();
              }}
              onCloseAutoFocus={restoreFocus}
              overlayClassName="z-[1100]"
              hideClose
              className="z-[1101] flex h-[100dvh] w-screen max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:rounded-none"
            >
              <ElasticSmartAddPanel
                key={workflow.plan + '/' + route}
                plan={workflow.plan}
                route={route}
                day={day}
                close={close}
                workflow={workflow}
              />
            </DialogContent>
          ) : (
            <DialogContent onCloseAutoFocus={restoreFocus} overlayClassName="z-[1100]" className="z-[1101]">
              <DialogTitle>Smart Add unavailable</DialogTitle>
              <DialogDescription>
                Refresh the quote to check access. If this continues, contact your administrator.
              </DialogDescription>
              <Button onClick={() => window.location.reload()}>Refresh</Button>
            </DialogContent>
          )}
        </Dialog>
      )}
      {mode === 'undo' && undo && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !workflow.busy) setMode(null);
          }}
        >
          <DialogContent
            onCloseAutoFocus={restoreFocus}
            overlayClassName="z-[1100]"
            className="z-[1101]"
            hideClose={workflow.busy}
          >
            <DialogTitle>Undo Smart Add from Day {day}?</DialogTitle>
            <DialogDescription>
              Restore the timeline and charges on all affected days from before the last Smart Add batch.
            </DialogDescription>
            {failure && (
              <p role="alert" className="text-sm text-red-800">
                {failure}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={workflow.busy} onClick={() => setMode(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={workflow.busy} onClick={restore}>
                {failure ? 'Retry restore' : 'Restore day'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
