import type { Language } from '@devbus/shared';

type Place = { bus: string; stop: string; clock: string };

/** The words of the app's own notifications (notify.* in its i18n files), for pushes. */
const texts = {
  en: {
    trip: (n: number) => `Your bus is ${n} min away`,
    tripDetail: ({ bus, stop, clock }: Place, high: boolean) =>
      `${bus}. ${stop} at about ${clock} · live, ${high ? 'high' : 'low'} confidence.`,
    late: 'Your bus is running late',
    lateDetail: ({ bus, stop, clock }: Place, n: number) =>
      `${bus}. Now at ${stop} at about ${clock}, ${n} min later than expected.`,
    weekly: (name: string, n: number) => `${name}: in ${n} min`,
    weeklyDetail: ({ stop, clock }: Place) =>
      `Scheduled at ${clock} · ${stop}. Tap to see which buses are live.`,
    onBus: 'Are you on this bus?',
    onBusDetail: (bus: string) =>
      `Your phone seems far from the others sharing ${bus}. Tap to tell us.`,
  },
  hi: {
    trip: (n: number) => `आपकी बस ${n} मिनट दूर है`,
    tripDetail: ({ bus, stop, clock }: Place, high: boolean) =>
      `${bus}। ${stop} पर करीब ${clock} बजे · लाइव, ${high ? 'भरोसेमंद' : 'कम भरोसा'}।`,
    late: 'आपकी बस देर से चल रही है',
    lateDetail: ({ bus, stop, clock }: Place, n: number) =>
      `${bus}। अब ${stop} पर करीब ${clock} बजे, ${n} मिनट देर से।`,
    weekly: (name: string, n: number) => `${name}: ${n} मिनट में`,
    weeklyDetail: ({ stop, clock }: Place) =>
      `तय समय ${clock} · ${stop}। कौन सी बसें लाइव हैं, देखने के लिए दबाएँ।`,
    onBus: 'क्या आप इसी बस में हैं?',
    onBusDetail: (bus: string) =>
      `आपका फ़ोन ${bus} शेयर कर रहे बाकी लोगों से दूर लग रहा है। बताने के लिए दबाएँ।`,
  },
} satisfies Record<Language, unknown>;

export const textsIn = (lang: string) => (lang === 'hi' ? texts.hi : texts.en);
