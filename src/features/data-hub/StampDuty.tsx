import type { Locale } from '@/lib/i18n/locale';

const unavailable = {
  en: {
    title: 'Stamp duty estimate unavailable',
    body: 'We have not verified an official schedule and effective date for this calculation. No rate or estimate is shown.',
  },
  hi: {
    title: 'स्टैंप ड्यूटी का अनुमान उपलब्ध नहीं',
    body: 'इस गणना के लिए आधिकारिक दर-सूची और लागू होने की तारीख सत्यापित नहीं है। कोई दर या अनुमान नहीं दिखाया गया है।',
  },
};

export default function StampDuty({ locale }: { locale: Locale }) {
  const copy = unavailable[locale];
  return (
    <section className="tool-sheet" role="status" aria-labelledby="stamp-duty-unavailable">
      <h2 id="stamp-duty-unavailable" className="tool-sheet-title">
        {copy.title}
      </h2>
      <p className="tool-note mt-1">{copy.body}</p>
    </section>
  );
}
