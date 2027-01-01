const base = '/seasonal/cinematic/'
const scenes = {
  'new-year': `${base}new-year.webp`, christmas: `${base}christmas.webp`,
  valentine: `${base}valentine.webp`, easter: `${base}easter.webp`,
  ramadan: `${base}ramadan.webp`, eid: `${base}eid.webp`,
  madaraka: `${base}madaraka.webp`, jamhuri: `${base}jamhuri.webp`,
  mashujaa: '/seasonal/aberdare-forest.jpg', halloween: '/seasonal/halloween/haunted-outpost.webp',
}
export const seasonalScene = theme => theme.background || scenes[theme.id]
export const loaderThemeStyle = theme => theme ? {
  '--loader-season': theme.colours[0],
  '--loader-season-secondary': theme.colours[1] || theme.colours[0],
} : undefined
