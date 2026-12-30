// Source pages only. Photography remains with the publishers.
export const trackPhotos:Record<string,{url:string,note:[string,string]}>={
  fer:{url:'https://it.motorsport.com/f1/news/f1-2026-test-bahrain-2-day-3-ruggito-ferrari-con-leclerc-poi-norris/10799267/',
    note:['前翼外段略微上扬，侧箱上唇向前伸。','Follow the rise of the outer wing and the projecting upper lip of the inlet.']},
  mcl:{url:'https://www.formula1.com/en/latest/article/mclaren-boss-stella-names-two-rival-teams-he-feels-are-top-of-the-list-in.3VA5vCK7kYbkvfvWeS6Xek',
    note:['前翼外段的弧度较缓，侧箱后段向内收。','Look for a shallow outer wing arch and the inward taper behind the sidepod shoulder.']},
  mer:{url:'https://www.mercedesamgf1.com/news/george-and-kimi-kick-off-first-day-of-testing-in-bahrain',
    note:['前翼中央下凹，侧箱入口下缘向后收。','Notice the dipped wing centre and the setback under the inlet.']},
  rbr:{url:'https://racingnews365.com/red-bull-unveils-aggressive-upgrade-package-for-max-verstappen-in-bahrain',
    note:['前翼外段较平，进气口上缘向前伸。','Follow the flatter outer span and the projecting upper edge of the inlet.']},
  amr:{url:'https://www.planetf1.com/news/f1-results-bahrain-pre-season-testing-2026-day-2-morning',
    note:['上唇下方有明显掏空。拆开鼻锥的照片还能看到位置较低的转向机构。','Look below the overhanging lip. Nose-off photographs also show the low steering gear.']},
  wil:{url:'https://www.williamsf1.com/articles/3af9dc00-6e7a-4a2d-9bcb-50c49605d1e4/report-bahrain-testing-w2-d2',
    note:['侧箱肩线向后下滑，前悬架上叉臂的后支点较低。','Trace the sloping sidepod shoulder and the low rear pickup of the upper wishbone.']},
  alp:{url:'https://www.formula1.com/en/latest/article/colapinto-concedes-alpine-performance-is-tricky-to-tell-despite-very-helpful.234V15Ry9tQfN2H8Gszawb',
    note:['防滚架进气口近似圆角矩形，里面有两片斜隔板。','The rounded roll-hoop opening has a pair of angled dividers.']},
  haa:{url:'https://formula1-data.com/article/2026-round-2-bahrain-f1-test-times-and-laps',
    note:['前翼主翼面为深色，红白襟翼向两端抬升。留意两侧端板的内外分色。','The red and white flaps rise above a dark mainplane. Look for contrasting faces on the endplates.']},
  vca:{url:'https://racingnews365.com/liam-lawson-shrugs-off-arvid-lindblad-f1-advantage-not-an-excuse',
    note:['黄色进气口向下收窄，前翼两侧有 HUGO 标识。','The yellow intake narrows towards its base. HUGO marks sit on either side of the front wing.']},
  aud:{url:'https://www.motorsport-magazin.com/formel1/news-297333-audi-wird-jetzt-auch-schnell-nico-huelkenberg-laesst-pace-beim-formel-1-test-aufblitzen/',
    note:['巴林版侧箱入口高而窄，开口下方向内收。','The Bahrain inlet is tall and narrow, with an undercut beneath the opening.']},
  cad:{url:'https://www.formula1.com/en/latest/article/bottas-definitely-appreciating-f1-more-after-year-out-as-he-explains.44MkH9Pu7JEaYpmIXJbjXJ',
    note:['前拉杆向下伸入车身，转向拉杆的位置明显更高。','The pullrod slopes down towards the tub, well below the steering link.']}
}
export const wheelPhotos:Record<string,string>={
  alp:'https://www.alpinef1.com/news/what-goes-into-making-a-formula-one-show-car-memento',
  haa:'https://www.gettyimages.co.nz/detail/news-photo/steering-wheel-of-esteban-ocon-tgr-haas-f1-team-haas-vf-26-news-photo/2261639191'
}
export const underSkin='https://f1i.autojournal.fr/magazine/magazine-features/decryptage-magazine-features/images-exclusives-les-secrets-techniques-des-f1-2026-reveles/'
export function suspensionSource(id:string){
  if(id==='wil')return 'https://www.auto-motor-und-sport.de/formel-1/williams-fw48-technik-details-infos/'
  if(id==='cad'||id==='haa')return 'https://motorsport.tech/formula-1/f1-team-tech-previews-2026'
  if(id==='amr')return underSkin
  return 'https://www.planetf1.com/f1-tech/push-rod-vs-pull-rod-how-f1-teams-are-shaping-2026-suspension-strategies'
}
