-- Migration 004: Update prize pool to INR 50,000 (24,000 / 16,000 / 10,000)

UPDATE event_config
SET prize_highlight = '24 HRS - 50,000/-'
WHERE id = 1;

UPDATE event_schedule
SET description = 'Top finalist live pitches, winner announcement, and 50,000/- prize handover.'
WHERE schedule_code = 'SCH-07';

UPDATE announcements
SET
  title = '24 HRS — 50,000/- PRIZE POOL BREAKDOWN PUBLISHED',
  message = '₹50,000/- total prize pool: 1st Place ₹24,000/-, 2nd Place ₹16,000/-, and 3rd Place ₹10,000/- plus cloud credits and mentorship perks.'
WHERE ann_code = 'ANN-02';
