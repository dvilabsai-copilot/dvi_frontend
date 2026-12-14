import { useEffect, useRef, useState } from "react";
import { Images } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hotspotService, type HotspotAiVideo } from "@/services/hotspotService";
import { findHotspotGalleryPhotos, type HotspotGalleryPhoto } from "./hotspotGalleryPhotos";

export function HotspotAiGallery({ venue, disabled, queued, onQueue, editId, currentVideoUrl, onUseVideo }: {
  venue: { name: string; city: string };
  disabled: boolean;
  queued: readonly HotspotGalleryPhoto[];
  onQueue: (photos: HotspotGalleryPhoto[]) => void;
  editId?: number;
  currentVideoUrl?: string;
  onUseVideo: (url: string) => void;
}) {
  const [photos, setPhotos] = useState<HotspotGalleryPhoto[]>();
  const [selected, setSelected] = useState<number[]>([]);
  const [status, setStatus] = useState<"loading" | "failed">();
  const active = useRef<AbortController | null>(null);
  const activeVideo = useRef<AbortController | null>(null);
  const [video, setVideo] = useState<HotspotAiVideo | null>();
  const [videoStatus, setVideoStatus] = useState<"loading" | "failed">();
  useEffect(() => () => {
    active.current?.abort();
    activeVideo.current?.abort();
  }, []);

  const available = photos?.filter(photo => !queued.some(item => item.id === photo.id));
  const chosen = available?.filter(photo => selected.includes(photo.id)) ?? [];

  async function findPhotos() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setStatus("loading");
    try {
      const photos = await findHotspotGalleryPhotos(venue.name, venue.city, controller.signal);
      if (controller.signal.aborted) return;
      setPhotos(photos);
      setStatus(undefined);
    } catch {
      if (!controller.signal.aborted) setStatus("failed");
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  async function findVideo() {
    if (activeVideo.current || video) return;
    const controller = new AbortController();
    activeVideo.current = controller;
    setVideoStatus("loading");
    try {
      const result = await hotspotService.findGalleryVideo({ name: venue.name, cityHint: venue.city }, controller.signal, editId);
      if (controller.signal.aborted) return;
      setVideo(result.video);
      setVideoStatus(result.status === "unavailable" ? "failed" : undefined);
    } catch {
      if (!controller.signal.aborted) setVideoStatus("failed");
    } finally {
      if (activeVideo.current === controller) activeVideo.current = null;
    }
  }

  return (
    <div className="space-y-3 border-t pt-3">
      {!photos?.length && (
        <Button id="hotspot-gallery-search" type="button" variant="outline" size="sm" className="gap-2" disabled={disabled || status === "loading"}
          onClick={() => { void findPhotos(); void findVideo(); }}>
          <Images className="h-4 w-4" aria-hidden="true" />
          {status === "loading" ? "Finding gallery photos…" : "Find gallery photos and video"}
        </Button>
      )}
      <div aria-live="polite">
        {status === "failed" && <p className="text-destructive">Photo search failed. Try again or upload your own images.</p>}
        {status === undefined && photos?.length === 0 && (
          <p className="text-muted-foreground">No reusable photos found for this venue. You can upload your own images.</p>
        )}
        {photos?.length && !available?.length ? <p className="text-muted-foreground">All suggested photos are queued.</p> : null}
      </div>
      <div aria-live="polite" className="space-y-2 text-sm">
        {videoStatus === "loading" && <p className="text-muted-foreground">Searching for a public video…</p>}
        {videoStatus === "failed" && <p className="text-muted-foreground">Video search is unavailable. Try again or enter a video URL manually.</p>}
        {!videoStatus && video === null && <p className="text-muted-foreground">No sourced public video found for this venue.</p>}
        {(videoStatus === "failed" || (!videoStatus && video === null)) && (
          <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => void findVideo()}>Retry video search</Button>
        )}
        {video && (
          <div className="rounded-md border p-3">
            <p className="font-medium">Review public video</p>
            <a className="break-words underline" href={video.url} target="_blank" rel="noopener noreferrer">{video.title}</a>
            <p className="text-muted-foreground">
              <a className="underline" href={video.source.url} target="_blank" rel="noopener noreferrer">Video source</a>
            </p>
            <Button className="mt-2" type="button" size="sm" disabled={disabled || currentVideoUrl === video.url}
              onClick={() => onUseVideo(video.url)}>
              {currentVideoUrl === video.url ? "Video URL applied" : currentVideoUrl ? "Replace video URL" : "Use this video"}
            </Button>
          </div>
        )}
      </div>
      {!!available?.length && (
        <fieldset disabled={disabled} className="min-w-0 space-y-2">
          <legend className="mb-2 font-medium">Review gallery photos for {venue.name}</legend>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {available.map(photo => (
              <li key={photo.id} className="overflow-hidden rounded-md border bg-background">
                <label className="block cursor-pointer">
                  <img src={photo.url} alt="" loading="lazy" className="aspect-video w-full bg-muted object-contain" />
                  <span className="flex items-start gap-2 p-2.5">
                    <input type="checkbox" checked={selected.includes(photo.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
                      onChange={event => setSelected(event.target.checked
                        ? [...selected, photo.id] : selected.filter(id => id !== photo.id))} />
                    <span className="break-words font-medium">{photo.title}</span>
                  </span>
                </label>
                <p className="break-words px-2.5 pb-2.5 text-xs text-muted-foreground">
                  {photo.creator} · <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline">{photo.license}</a>
                  {" · "}<a href={photo.sourceUrl} target="_blank" rel="noopener noreferrer" className="underline">Source</a>
                </p>
              </li>
            ))}
          </ul>
          <Button type="button" size="sm" disabled={disabled || !chosen.length} onClick={() => {
            onQueue(chosen);
            setSelected([]);
          }}>
            Add selected photos to gallery
          </Button>
        </fieldset>
      )}
    </div>
  );
}
