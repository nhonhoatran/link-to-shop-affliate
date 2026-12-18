import Script from 'next/script';
import { ga4MeasurementIdSchema } from '@under30ss/shared';

export function GoogleAnalytics({ measurementId }: { measurementId: string | undefined }) {
  const id = ga4MeasurementIdSchema.safeParse(measurementId);
  if (!id.success) return null;

  // Enhanced Measurement tracks history changes without a second manual page_view.
  return (
    <>
      <Script id="ga4-init">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){window.dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', '${id.data}');
      `}</Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${id.data}`} />
    </>
  );
}
