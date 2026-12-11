import React, { useMemo, useState } from 'react';
import { HackUtsavLogo } from '../components/HudIcons';
import { MetallicButton } from '../components/MetallicButton';
import { MetallicCard } from '../components/MetallicCard';
import {
  aboutPageConfig,
  type PrizeConfig,
  type ScheduleItemConfig,
  type SponsorCategory,
  type SponsorConfig,
} from '../config/aboutPage.config';
import '../styles/about.css';

/**
 * Public About page for HACKUTSAV '27 (route: /about).
 * All content comes from src/config/aboutPage.config.ts — edit that file, not this one.
 */

export interface AboutPageProps {
  onBackHome: () => void;
  onRegister: () => void;
}

const formatRupees = (amount: number): string =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(amount)}`;

const getInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('') || '?';

/* ---------- Local angular icons (kept here so shared HudIcons stays untouched) ---------- */

const IconTrophy: React.FC<{ size?: number; color?: string }> = ({ size = 30, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 3H17V9L15 13H9L7 9V3Z" stroke={color} strokeWidth="1.6" />
    <path d="M7 5H3V8L6 10.5M17 5H21V8L18 10.5" stroke={color} strokeWidth="1.5" />
    <path d="M12 13V17M8 21L9 17H15L16 21H8Z" stroke={color} strokeWidth="1.6" />
  </svg>
);

const IconMedal: React.FC<{ size?: number; color?: string; rank: number }> = ({
  size = 30,
  color = 'currentColor',
  rank,
}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M7 2L10 9M17 2L14 9" stroke={color} strokeWidth="1.5" />
    <polygon points="12,8 17,11 17,17 12,20 7,17 7,11" stroke={color} strokeWidth="1.6" />
    <text x="12" y="16.3" textAnchor="middle" fontSize="6.5" fontWeight="700" fill={color} fontFamily="inherit">
      {rank}
    </text>
  </svg>
);

const IconPin: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M12 21L5.5 12.5V7.5L9 3H15L18.5 7.5V12.5L12 21Z" stroke={color} strokeWidth="1.7" />
    <polygon points="12,7 14.5,8.5 14.5,11.5 12,13 9.5,11.5 9.5,8.5" stroke={color} strokeWidth="1.5" />
  </svg>
);

const IconNavigate: React.FC<{ size?: number; color?: string }> = ({ size = 16, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="3,11 21,3 13,21 11,13" stroke={color} strokeWidth="1.8" strokeLinejoin="miter" />
  </svg>
);

const IconExternal: React.FC<{ size?: number; color?: string }> = ({ size = 13, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M14 4H20V10M20 4L11 13M18 14V20H4V6H10" stroke={color} strokeWidth="1.9" />
  </svg>
);

const IconHandshake: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M2 8L6 6L12 9L18 6L22 8V14L18 16L13 19L11 18L6 15L2 14V8Z" stroke={color} strokeWidth="1.6" />
    <path d="M9 12L12 14.5L15 12" stroke={color} strokeWidth="1.5" />
  </svg>
);

const IconClock: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <polygon points="8,3 16,3 21,8 21,16 16,21 8,21 3,16 3,8" stroke={color} strokeWidth="1.7" />
    <path d="M12 7.5V12L15.5 14" stroke={color} strokeWidth="1.6" />
  </svg>
);

const IconMeal: React.FC<{ size?: number; color?: string }> = ({ size = 18, color = 'currentColor' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path d="M6 3V10M9 3V10M12 3V10M6 10H12V12L10.5 14V21H7.5V14L6 12V10Z" stroke={color} strokeWidth="1.5" />
    <path d="M18 3C16 5 15.5 8 15.5 11H18V21" stroke={color} strokeWidth="1.6" />
  </svg>
);

/* ---------- Pieces ---------- */

const SectionHeading: React.FC<{ id: string; title: string; caption?: string; icon: React.ReactNode }> = ({
  id,
  title,
  caption,
  icon,
}) => (
  <div className="hu-about-heading">
    <span className="hu-about-heading__icon">{icon}</span>
    <div>
      <h2 id={id} className="hu-about-heading__title">
        {title}
      </h2>
      {caption && <p className="hu-about-heading__caption">{caption}</p>}
    </div>
  </div>
);

const PrizeCard: React.FC<{ prize: PrizeConfig; rank: 1 | 2 | 3 }> = ({ prize, rank }) => {
  const isFirst = rank === 1;
  return (
    <MetallicCard
      featured={isFirst}
      interactive
      className={`hu-prize hu-prize--rank-${rank}`}
      style={{ padding: isFirst ? '30px 24px 28px' : '24px 22px' }}
    >
      <div className="hu-prize__body">
        <span className="hu-prize__icon">
          {isFirst ? (
            <IconTrophy size={34} color="#F3EFE8" />
          ) : (
            <IconMedal size={30} rank={rank} color={rank === 2 ? '#D8D2C5' : '#C98A5E'} />
          )}
        </span>
        <span className="hu-prize__label">{prize.label}</span>
        <span className="hu-prize__amount hu-metallic-text hu-tabular">{formatRupees(prize.amount)}</span>
      </div>
    </MetallicCard>
  );
};

const SponsorLogo: React.FC<{ sponsor: SponsorConfig; large?: boolean }> = ({ sponsor, large }) => {
  const [failed, setFailed] = useState(false);
  const showImage = sponsor.logo.trim() !== '' && !failed;

  return (
    <div className={`hu-sponsor__logo ${large ? 'hu-sponsor__logo--large' : ''}`}>
      {showImage ? (
        <img
          src={sponsor.logo}
          alt={`${sponsor.name} logo`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="hu-sponsor__initials" aria-label={`${sponsor.name} logo`}>
          {getInitials(sponsor.name)}
        </span>
      )}
    </div>
  );
};

const SponsorCard: React.FC<{ sponsor: SponsorConfig; large?: boolean }> = ({ sponsor, large }) => {
  const hasWebsite = sponsor.website.trim() !== '';
  const tierClass = `hu-tier--${sponsor.category.toLowerCase()}`;

  return (
    <MetallicCard
      interactive
      featured={large}
      className={`hu-sponsor ${large ? 'hu-sponsor--large' : ''}`}
      style={{ padding: large ? '24px' : '18px' }}
    >
      <div className="hu-sponsor__inner">
        <SponsorLogo sponsor={sponsor} large={large} />
        <div className="hu-sponsor__meta">
          <span className={`hu-tier ${tierClass}`}>{sponsor.category} sponsor</span>
          <span className="hu-sponsor__name">{sponsor.name}</span>
          {hasWebsite ? (
            <a
              className="hu-sponsor__link"
              href={sponsor.website}
              target="_blank"
              rel="noopener noreferrer"
            >
              Visit website <IconExternal />
            </a>
          ) : (
            <span className="hu-sponsor__link hu-sponsor__link--pending">Website coming soon</span>
          )}
        </div>
      </div>
    </MetallicCard>
  );
};

const ScheduleRow: React.FC<{ item: ScheduleItemConfig }> = ({ item }) => (
  <li className={`hu-sched__row hu-sched__row--${item.type}`}>
    <span className="hu-sched__time hu-tabular">{item.time}</span>
    <span className="hu-sched__dot" aria-hidden="true" />
    <span className="hu-sched__title">
      {item.title}
      {item.type === 'food' && (
        <span className="hu-sched__food-tag">
          <IconMeal size={12} color="#E5A93C" /> Food
        </span>
      )}
    </span>
  </li>
);

/* ---------- Page ---------- */

export const AboutPage: React.FC<AboutPageProps> = ({ onBackHome, onRegister }) => {
  const { event, venue, prizes, schedule, sponsors } = aboutPageConfig;
  const totalPool = prizes.first.amount + prizes.second.amount + prizes.third.amount;

  const meals = useMemo(
    () =>
      schedule.days.flatMap((day) =>
        day.items
          .filter((item) => item.type === 'food')
          .map((item) => ({ ...item, dayLabel: day.label, date: day.date }))
      ),
    [schedule]
  );

  const sponsorGroups = useMemo(() => {
    const order: SponsorCategory[] = [...sponsors.categoryOrder];
    sponsors.list.forEach((s) => {
      if (!order.includes(s.category)) order.push(s.category);
    });
    return order
      .map((category) => ({ category, items: sponsors.list.filter((s) => s.category === category) }))
      .filter((group) => group.items.length > 0);
  }, [sponsors]);

  return (
    <div className="hu-about">
      {/* Top bar */}
      <header className="hu-about__topbar">
        <button type="button" className="hu-about__brand" onClick={onBackHome} aria-label="Back to portal home">
          <HackUtsavLogo size={34} />
          <span className="hu-metallic-text">{event.name}</span>
        </button>
        <div className="hu-about__topbar-actions">
          <MetallicButton variant="ghost" size="sm" onClick={onBackHome}>
            Back to portal
          </MetallicButton>
          <MetallicButton size="sm" onClick={onRegister}>
            Register
          </MetallicButton>
        </div>
      </header>

      <main className="hu-about__main">
        {/* Intro */}
        <section className="hu-about__intro" aria-labelledby="about-title">
          <span className="hu-about__date hu-tabular">{event.dateText}</span>
          <h1 id="about-title" className="hu-about__title hu-metallic-text">
            About {event.name}
          </h1>
          <p className="hu-about__tagline">{event.tagline}</p>
        </section>

        {/* Prize money */}
        <section className="hu-about__section" aria-labelledby="prizes-title">
          <SectionHeading
            id="prizes-title"
            title="Prize money"
            caption={`${formatRupees(totalPool)} across the top three teams`}
            icon={<IconTrophy size={18} color="#E11D38" />}
          />
          <div className="hu-podium">
            <PrizeCard prize={prizes.second} rank={2} />
            <PrizeCard prize={prizes.first} rank={1} />
            <PrizeCard prize={prizes.third} rank={3} />
          </div>
        </section>

        {/* Schedule */}
        {schedule.show && schedule.days.length > 0 && (
          <section className="hu-about__section" aria-labelledby="schedule-title">
            <SectionHeading
              id="schedule-title"
              title="Event schedule"
              caption="24 hours, from registration to prize distribution"
              icon={<IconClock color="#E11D38" />}
            />
            <div className="hu-sched-days">
              {schedule.days.map((day) => (
                <MetallicCard
                  key={day.label}
                  title={day.label}
                  subtitle={day.date}
                  style={{ padding: '18px 20px' }}
                >
                  <ol className="hu-sched">
                    {day.items.map((item, index) => (
                      <ScheduleRow key={`${item.title}-${index}`} item={item} />
                    ))}
                  </ol>
                </MetallicCard>
              ))}
            </div>
          </section>
        )}

        {/* Food timings */}
        {schedule.show && meals.length > 0 && (
          <section className="hu-about__section" aria-labelledby="food-title">
            <SectionHeading
              id="food-title"
              title="Food timings"
              caption="Meals and snacks through the event"
              icon={<IconMeal color="#E11D38" />}
            />
            <div className="hu-meals">
              {meals.map((meal, index) => (
                <MetallicCard key={`${meal.title}-${index}`} interactive style={{ padding: '18px' }}>
                  <div className="hu-meal">
                    <span className="hu-meal__icon">
                      <IconMeal size={22} color="#E5A93C" />
                    </span>
                    <span className="hu-meal__name">{meal.mealName ?? meal.title}</span>
                    <span className="hu-meal__time hu-tabular">{meal.time}</span>
                    <span className="hu-meal__day">
                      {meal.dayLabel} · {meal.date}
                    </span>
                  </div>
                </MetallicCard>
              ))}
            </div>
          </section>
        )}

        {/* Venue */}
        <section className="hu-about__section" aria-labelledby="venue-title">
          <SectionHeading
            id="venue-title"
            title="Event venue"
            caption="Where the 24 hours happen"
            icon={<IconPin color="#E11D38" />}
          />
          <div className={`hu-venue ${venue.mapPreviewEmbedUrl ? '' : 'hu-venue--no-map'}`}>
            <MetallicCard featured style={{ padding: '24px' }} className="hu-venue__card">
              <div className="hu-venue__details">
                <span className="hu-venue__name hu-metallic-text">{venue.name}</span>
                <address className="hu-venue__address">
                  {venue.addressLines.map((line) => (
                    <span key={line}>{line}</span>
                  ))}
                </address>
                <a
                  className="hu-about-cta"
                  href={venue.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <IconNavigate />
                  <span>Get directions</span>
                </a>
                <span className="hu-venue__hint">Opens Google Maps in a new tab</span>
              </div>
            </MetallicCard>

            {venue.mapPreviewEmbedUrl && (
              <div className="hu-venue__map">
                <iframe
                  title={`Map showing ${venue.name}`}
                  src={venue.mapPreviewEmbedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  allowFullScreen
                />
              </div>
            )}
          </div>
        </section>

        {/* Sponsors */}
        {sponsors.show && sponsorGroups.length > 0 && (
          <section className="hu-about__section" aria-labelledby="sponsors-title">
            <SectionHeading
              id="sponsors-title"
              title="Sponsors"
              caption="The partners making HACKUTSAV possible"
              icon={<IconHandshake color="#E11D38" />}
            />
            <div className="hu-sponsor-groups">
              {sponsorGroups.map((group) => (
                <div key={group.category} className="hu-sponsor-group">
                  <h3 className="hu-sponsor-group__title">{group.category}</h3>
                  <div
                    className={`hu-sponsor-grid ${
                      group.category === 'Title' ? 'hu-sponsor-grid--title' : ''
                    }`}
                  >
                    {group.items.map((sponsor, index) => (
                      <SponsorCard
                        key={`${sponsor.name}-${index}`}
                        sponsor={sponsor}
                        large={group.category === 'Title'}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default AboutPage;
