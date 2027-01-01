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

Themes layer on the existing layout and preserve text, form and button colours. Canvas particles adapt to viewport, device capabilities, data-saving preferences and measured slow frames; the live scene spans the viewport on public, member and admin routes, while private previews remain contained. A centre fade keeps reading areas quiet, and navigation, dialogs and notification controls sit above the scene. Hidden tabs and offscreen canvases stop rendering. Reduced motion removes canvas motion and atmospheric movement. Signed-out visitors can disable seasonal enhancements; their guest preference persists locally. Signed-in members follow the admin-selected theme and have no disable control; an earlier guest opt-out does not suppress their theme. Operating-system reduced-motion settings remain respected. Greetings are nonmodal, dismissible and shown once per tab session. No page access is delayed.

Preview uses unsaved settings only in the current browser. Uploaded logos/backgrounds must be PNG, JPEG or WebP up to 5 MB, use the existing durable PublicImage storage, and are public decorations. Uploads and configuration changes use existing authenticated API helpers; the backend enforces super-admin access independently of the UI.

## Deployment

Deploy backend migration `0014` before the frontend. The `seasonal_settings` table stores a single JSON configuration row; absent a row, centralized defaults apply. No existing business tables are altered. No new dependencies or external asset providers are required.

## Event motion

New Year uses slowing rocket ascents, falling gold/silver sparks and lingering smoke. Christmas uses layered white snowfall with independent depth and sway. National holidays use drifting flag-coloured ribbons and a waving flag. Halloween combines rising embers and moving fog (including on mobile). Valentine uses rotating rose petals and a drifting ribbon of light. Easter uses golden dust and slowly shifting dawn rays. Ramadan and Eid use twinkling stars, a floating crescent and a swinging lantern. All effects remain subject to individual effect toggles, intensity, visitor opt-out and reduced-motion settings.

## Persistent scenes and physical motion

The live stage is portalled to the document body at a fixed decorative layer, so opaque cards cannot hide it and route transitions cannot clip it. It stays mounted while navigating between routes and while scrolling below the homepage hero. The single canvas remains viewport-sized rather than growing to the document height. Private previews use their own bounded frame.

Fireworks use ballistic ascent and a slowing apex, spherical-shell spark projection, exact gravity/drag integration, time-based trails, fading cinders and small cached smoke sprites. Snow uses independently sized depth layers and a shared changing wind; petals flutter in perspective. Fog has independent drifting layers. No audio, external textures or new dependencies are introduced.

## Kenyan national-day art direction

These refinements affect presentation. Schedules, permissions, settings schemas, effect switches, greetings and existing account/event flows remain unchanged.

- Madaraka: warm dawn, limestone highlights, restrained oxblood and deep green edge lighting.
- Mashujaa: desaturated Aberdare forest imagery, a credited historical Kenyatta portrait (1966), photographic grain, slow layered forest mist and muted bronze reflections. The landscape is contemporary; the portrait is historical. Neither is represented as a photograph of a 1963 ceremony.
- Jamhuri: obsidian atmosphere, cooler silver reflections, quiet green depth and restrained ceremonial red highlights.

The proper Kenyan flag artwork is projected onto a shallow, tensioned fabric surface with a fixed hoist. Two travelling folds share the texture and lighting, with no whole-flag skew/stretch animation. The renderer is capped at 30 FPS and pauses offscreen or in hidden tabs; reduced motion and zero intensity produce a static fabric pose. Fine fibre grain is baked into the texture once. Existing effect switches continue to control the flag, particles, atmosphere and branding.

National particles are sparse airborne dust rather than coloured confetti. Existing primary button/text colours remain intact; national hues are introduced through hairlines, inset shadows and low-contrast lighting. The original OPS KE emblem remains unchanged, with a separate restrained metallic reflection around it.

Local image licenses, source URLs, dates and display adaptations are documented in `frontend/public/seasonal/credits.txt`. The Mashujaa seasonal controls expose an Image credits link. Forest assets load only for Mashujaa atmosphere, while flag artwork loads only when the existing logo/flag effect is enabled. Images are served locally; no runtime requests to image providers are required.

## Member entry behaviour

Successful login always opens the homepage at `/`, including when arriving from a protected page. Already authenticated visitors to the login/registration page are also returned to the homepage. The member dashboard remains available from navigation. Registration approval logic is unchanged.

## Visibility tuning across all seasons

Every theme uses a stronger scene opacity and a shared edge-to-centre visibility mask. The centre remains quieter around reading/form areas. Snow, petals, embers, stars and golden dust have clearer particle silhouettes; New Year sparks have brighter cores. Christmas lights and frost, Halloween fog, Easter dawn rays, rose lighting, and Ramadan/Eid crescents and lanterns are more visible. Global lanterns sit below the fixed navigation, with separate mobile positions to avoid the crescent. Existing schedules, intensity settings, individual effect switches and reduced-motion guards are preserved.
