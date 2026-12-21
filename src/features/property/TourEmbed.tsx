import { tourFrameAttrs } from './tourFrame';

/**
 * The tour iframe: tourFrameAttrs(url) plus title, className and allowFullScreen. A 360 Tours embed gets the tours
 * sandbox. A URL on the origin of this site gets SITE_ORIGIN_TOUR_SANDBOX. Other hosts get OTHER_TOUR_SANDBOX. Every
 * tour frame has a sandbox.
 *
 * The file name is TourEmbed.tsx, not TourFrame.tsx: on a case-insensitive disk, './TourFrame' resolves to
 * ./tourFrame.ts (plan decision D14).
 */
export function TourFrame({ url, title, className }: { url: string; title: string; className?: string }) {
  const attrs = tourFrameAttrs(url);
  return (
    <iframe
      className={className}
      src={attrs.src}
      title={title}
      allow={attrs.allow}
      referrerPolicy={attrs.referrerPolicy}
      sandbox={attrs.sandbox}
      allowFullScreen
    />
  );
}
