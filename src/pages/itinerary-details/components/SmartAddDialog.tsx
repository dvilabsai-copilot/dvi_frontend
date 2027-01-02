import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Loader2, RefreshCw, Sparkles, Undo2 } from 'lucide-react';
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
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [returnSearch, setReturnSearch] = useState('');
  const [createdHotspotId, setCreatedHotspotId] = useState<number>();
  const restore = (location.state as { dviSmartAddRestore?: {
    planId: number; routeId: number; searchQuery: string; hotspotName?: string; createdId?: number;
  }} | null)?.dviSmartAddRestore;
  useEffect(() => {
    if (!restore || restore.planId !== workflow.plan || restore.routeId !== route) return;
    setReturnSearch(restore.hotspotName || restore.searchQuery || '');
    setCreatedHotspotId(restore.createdId);
    setOpen(true);
    const state = { ...(location.state ?? {}) };
    delete state.dviSmartAddRestore;
    navigate(location.pathname + location.search, { replace: true, state });
  }, [restore, workflow.plan, route, location.pathname, location.search, location.state, navigate]);
  const close = () => setOpen(false);
  const addButton = useRef<HTMLButtonElement>(null);
  function restoreFocus(event: Event) {
    event.preventDefault();
    addButton.current?.focus();
  }
  return (
    <>
      <Button
        type="button"
        size="sm"
        className="h-8 rounded-xl bg-violet-700 text-white hover:bg-violet-800"
        ref={addButton}
        data-smart-add-launcher
        disabled={disabled || workflow.busy}
        onClick={() => { setReturnSearch(''); setCreatedHotspotId(undefined); setOpen(true); }}
      >
        <Sparkles className="mr-2 h-4 w-4" />
        AI Smart Add
      </Button>
      <SmartAddRestoreAction workflow={workflow} route={route} day={day} disabled={disabled} />
      {open && (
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
                initialWorkspace
                initialSearch={returnSearch}
                createdHotspotId={createdHotspotId}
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
    </>
  );
}

function SmartAddRestoreAction({ workflow, route, day, disabled, rebuild = false }: {
  workflow: SmartWorkflow;
  route: number;
  day: number;
  disabled: boolean;
  rebuild?: boolean;
}) {
  const [application, setApplication] = useState<number | null>(null);
  const [failure, setFailure] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const dayHeader = useRef<HTMLElement | null>(null);
  const undo = workflow.undo?.routeId === route ? workflow.undo.applicationId : null;
  if (!undo) return null;

  async function restore() {
    if (!application || application !== undo || disabled || workflow.busy) return;
    setFailure('');
    try {
      if (await workflow.commit(route, application, true)) setApplication(null);
    } catch (e) {
      setFailure(e instanceof Error ? e.message : 'Unable to restore this day. Reload the quotation.');
    }
  }

  return (
    <>
      <Button
        ref={trigger}
        type="button"
        size="sm"
        variant="outline"
        className={rebuild ? rebuildStyle : undefined}
        disabled={disabled || workflow.busy}
        onClick={event => {
          dayHeader.current = event.currentTarget.closest<HTMLElement>('[data-day-number]');
          setFailure('');
          setApplication(undo);
        }}
      >
        {rebuild ? <RefreshCw className="mr-2 h-4 w-4" /> : <Undo2 className="mr-1 h-4 w-4" />}
        {rebuild ? 'Rebuild Route' : 'Undo Smart Add'}
      </Button>
      {application === undo && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !workflow.busy) setApplication(null);
          }}
        >
          <DialogContent
            onCloseAutoFocus={event => {
              const target = trigger.current ?? dayHeader.current?.querySelector<HTMLButtonElement>('[data-smart-add-launcher]');
              if (target?.isConnected) {
                event.preventDefault();
                target.focus();
              }
            }}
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
              <Button type="button" variant="outline" disabled={workflow.busy} onClick={() => setApplication(null)}>
                Cancel
              </Button>
              <Button type="button" disabled={disabled || workflow.busy} onClick={restore}>
                {failure ? 'Retry restore' : 'Restore day'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

const rebuildStyle = 'h-8 border-yellow-300 bg-yellow-50 hover:bg-yellow-100';

export function RebuildRouteAction({ workflow, route, day, readOnly, rebuilding, hasSmartAddVisits, rebuild }: {
  workflow?: SmartWorkflow | null;
  route: number;
  day: number;
  readOnly: boolean;
  rebuilding: boolean;
  hasSmartAddVisits: boolean;
  rebuild?: () => void;
}) {
  if (readOnly) return null;
  if (workflow?.undo?.routeId === route) {
    return <SmartAddRestoreAction workflow={workflow} route={route} day={day} disabled={rebuilding} rebuild />;
  }
  // The legacy reset can overwrite changes that no longer have an exact Smart Add undo receipt.
  if (hasSmartAddVisits || !rebuild) return null;
  return (
    <Button type="button" size="sm" variant="outline" className={rebuildStyle}
      disabled={rebuilding || workflow?.busy} onClick={rebuild}>
      {rebuilding ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
      {rebuilding ? 'Rebuilding...' : 'Rebuild Route'}
    </Button>
  );
}
