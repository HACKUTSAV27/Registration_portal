export interface PrizeConfig {
  label: string;
  amount: number;
}

export type SponsorCategory = 'Title' | 'Gold' | 'Silver' | 'Community';

export interface SponsorConfig {
  name: string;
  category: SponsorCategory;
  logo: string;
  website: string;
}

export interface ScheduleItemConfig {
  time: string;
  title: string;
  type: 'event' | 'food' | 'coding' | 'mentoring';
  mealName?: string;
}

export interface ScheduleDayConfig {
  label: string;
  date: string;
  items: ScheduleItemConfig[];
}

export interface AboutPageConfig {
  event: {
    name: string;
    dateText: string;
    tagline: string;
  };
  venue: {
    name: string;
    addressLines: string[];
    googleMapsUrl: string;
    mapPreviewEmbedUrl?: string;
  };
  prizes: {
    first: PrizeConfig;
    second: PrizeConfig;
    third: PrizeConfig;
  };
  schedule: {
    show: boolean;
    days: ScheduleDayConfig[];
  };
  sponsors: {
    show: boolean;
    categoryOrder: SponsorCategory[];
    list: SponsorConfig[];
  };
}

export const aboutPageConfig: AboutPageConfig = {
  event: {
    name: "HACKUTSAV '27",
    dateText: '19 – 20 FEBRUARY 2027 · 24-HOUR SPRINT',
    tagline:
      'Next-era collegiate hackathon uniting builders, designers, and systems engineers for 24 hours of high-velocity prototyping, live mentor reviews, and hardware/AI showcases.',
  },
  venue: {
    name: 'Sri Chandrasekharendra Saraswathi Viswa Mahavidyalaya (SCSVMV)',
    addressLines: [
      'Sri Jayendra Saraswathi Street, Enathur',
      'Kanchipuram - 631561, Tamil Nadu, India',
    ],
    googleMapsUrl: 'https://maps.app.goo.gl/finGPUSzaLfEfLVS6',
    mapPreviewEmbedUrl: 'https://www.google.com/maps?q=12.8601799,79.7303437&z=16&output=embed',
  },
  prizes: {
    first: { label: 'First Place // Grand Champion', amount: 24000 },
    second: { label: 'Second Place // Runner-Up', amount: 16000 },
    third: { label: 'Third Place // Innovation Award', amount: 10000 },
  },
  schedule: {
    show: true,
    days: [
      {
        label: 'DAY 01',
        date: '19 FEB 2027',
        items: [
          { time: '08:00 AM', title: 'Campus Entry Check-In & Badge Verification', type: 'event' },
          { time: '08:30 AM', title: 'Morning Fuel Up — Breakfast Counter Opens', type: 'food', mealName: 'Day 01 Breakfast' },
          { time: '09:30 AM', title: 'Opening Ceremony & Problem Statements Unveiled', type: 'event' },
          { time: '10:30 AM', title: '24-Hour Build Sprint Commences', type: 'coding' },
          { time: '01:00 PM', title: 'Lunch Refuel Service at Central Concourse', type: 'food', mealName: 'Day 01 Lunch' },
          { time: '04:00 PM', title: 'Checkpoint 01 — Mentor Architecture Review', type: 'mentoring' },
          { time: '05:15 PM', title: 'Evening Chai & High-Tea Snacks', type: 'food', mealName: 'Evening Snacks' },
          { time: '08:30 PM', title: 'Grand Dinner Service for All Teams', type: 'food', mealName: 'Day 01 Dinner' },
          { time: '11:30 PM', title: 'Midnight Prototype Audit & Energy Boost', type: 'food', mealName: 'Midnight Refuel' },
        ],
      },
      {
        label: 'DAY 02',
        date: '20 FEB 2027',
        items: [
          { time: '07:45 AM', title: 'Early Morning Breakfast & Espresso Deck', type: 'food', mealName: 'Day 02 Breakfast' },
          { time: '09:00 AM', title: 'Code Freeze & Final Submission Portal Lock', type: 'coding' },
          { time: '10:45 AM', title: 'Top Squad Pitch Finals & Live Jury Demos', type: 'event' },
          { time: '01:30 PM', title: 'Closing Valedictory & ₹50,000/- Bounty Awards', type: 'event' },
        ],
      },
    ],
  },
  sponsors: {
    show: true,
    categoryOrder: ['Title', 'Gold', 'Silver', 'Community'],
    list: [
      {
        name: 'NextGen Cloud Labs',
        category: 'Title',
        logo: '',
        website: 'https://hackutsav27.in',
      },
      {
        name: 'Crimson Systems India',
        category: 'Gold',
        logo: '',
        website: '',
      },
      {
        name: 'Aether DevTools',
        category: 'Gold',
        logo: '',
        website: '',
      },
      {
        name: 'Campus OSS Collective',
        category: 'Community',
        logo: '',
        website: '',
      },
    ],
  },
};
