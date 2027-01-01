# Seasonal themes

Super admins manage this feature at `/admin/seasonal`. No moderator or finance role gains permission. Changes are recorded in the existing audit trail.

## Activation

- Automatic: enabled schedules are evaluated on the server in Africa/Nairobi. Both dates are inclusive. Higher priority wins overlaps, with theme identifier as a stable tie-breaker.
- Annual schedules use month/day, including December–January wraparound.
- Easter, Ramadan and Eid begin disabled with no dates. Set confirmed local dates each year and keep annual repetition off.
- Manual: the selected theme overrides dates and its automatic enabled switch, until Automatic or Off is selected.
- Restore default now: switches the saved configuration to Off and retains holiday customizations. It does not save unrelated unsaved form edits.

Public settings refresh every minute and when a browser tab becomes visible. Seasonal requests are optional and never participate in application startup readiness. No active event means no visual animation module or seasonal images are downloaded.

## Appearance and accessibility

Themes layer on the existing layout and preserve text, form and button colours. Canvas particles adapt to viewport, device capabilities, data-saving preferences and measured slow frames; fireworks stay inside the homepage hero or the private preview. Hidden tabs and offscreen canvases stop rendering. Reduced motion removes canvas motion and atmospheric movement. Visitors can disable all seasonal enhancements; their choice persists locally. Greetings are nonmodal, dismissible and shown once per tab session. No page access is delayed.

Preview uses unsaved settings only in the current browser. Uploaded logos/backgrounds must be PNG, JPEG or WebP up to 5 MB, use the existing durable PublicImage storage, and are public decorations. Uploads and configuration changes use existing authenticated API helpers; the backend enforces super-admin access independently of the UI.

## Deployment

Deploy backend migration `0014` before the frontend. The `seasonal_settings` table stores a single JSON configuration row; absent a row, centralized defaults apply. No existing business tables are altered. No new dependencies or external asset providers are required.

## Event motion

New Year uses rising rockets, expanding rings and trailing gold/silver bursts. Christmas uses layered white snowfall with independent depth and sway. National holidays use drifting flag-coloured ribbons and a waving flag. Halloween combines rising embers and moving fog (including on mobile). Valentine uses rotating rose petals and a drifting ribbon of light. Easter uses golden dust and slowly shifting dawn rays. Ramadan and Eid use twinkling stars, a floating crescent and a swinging lantern. All effects remain subject to individual effect toggles, intensity, visitor opt-out and reduced-motion settings.
