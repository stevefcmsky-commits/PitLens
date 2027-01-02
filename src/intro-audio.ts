import type {Team} from './teams'

// 2026 supplier grouping is factual. These local sound-design mixes are
// provisional hybrid-era approximations, not recordings of these five PUs.
export const introAudioProfiles={
  Ferrari:'ferrari',Mercedes:'mercedes','Red Bull Ford':'red-bull-ford',Honda:'honda',Audi:'audi'
} as const satisfies Record<Team['pu'],string>
export const introAudioStatus='illustrative' as const
export const introAudioURL=(pu:Team['pu'])=>'./intro/assembly-'+introAudioProfiles[pu]+'.m4a?v=volume-20270103'
export const introAudioReference='https://www.youtube.com/watch?v=Kv850vq4UcI'