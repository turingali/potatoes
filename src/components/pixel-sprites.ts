/** Original 8×8-ish drawings: each character in a row is one pixel, coloured by the palette. */
type SpriteData = { rows: string[]; palette: Record<string, string> };

export const SPRITES = {
  heart: {
    rows: ['.rr..rr.', 'rwrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'],
    palette: { r: '#D9423A', w: '#FFD3CF' },
  },
  drumstick: {
    rows: ['...mmmm.', '..mmmmmm', '.mmhmmmm', '.mmmmmmd', '..mmmmd.', '.bbddd..', 'bbb.....', '.b......'],
    palette: { m: '#C8743F', h: '#F0A877', d: '#8C4A22', b: '#F2EBDD' },
  },
  leaf: {
    rows: ['.....ggg', '...ggggg', '..gghggg', '.gghgggg', '.ghgggg.', '.hggg...', 'h.......', 'h.......'],
    palette: { g: '#5B8C5A', h: '#3E6B3D' },
  },
  target: {
    rows: ['..rrrr..', '.rwwwwr.', 'rwwrrwwr', 'rwrwwrwr', 'rwrwwrwr', 'rwwrrwwr', '.rwwwwr.', '..rrrr..'],
    palette: { r: '#5A3A1D', w: '#FBF6E9' },
  },
  bolt: {
    rows: ['....yyo.', '...yyo..', '..yyo...', '.yyyyyy.', '...oyyo.', '...yyo..', '..yyo...', '.yo.....'],
    palette: { y: '#F2C230', o: '#B9851A' },
  },
  shield: {
    rows: ['ssssssss', 'sllllsss', 'sllllsss', 'sllllsss', 'ssssssss', '.sssssd.', '..sssd..', '...sd...'],
    palette: { s: '#4F7CAC', l: '#9CC0E6', d: '#34557A' },
  },
  spark: {
    rows: ['...y....', '...y....', '.y.y.y..', '..yyy...', 'yyywyyy.', '..yyy...', '.y.y.y..', '...y....'],
    palette: { y: '#F2C230', w: '#FFFFFF' },
  },
  ingot: {
    rows: ['..hhhh..', '.hbbbbd.', 'hbbbbbbd', 'dddddddd'],
    palette: {},
  },
  /** Same drawing as the app icon (scripts/make-icon.py). */
  banana: {
    rows: [
      '..............b.',
      '.............bb.',
      'tt..........oyo.',
      'oyo........oyyso',
      'oyyo......oyhyso',
      '.oyyoo..ooyhyyso',
      '.oyhyyooyyhyyso.',
      '..oyhhyyyhhyyso.',
      '..oyyyhhhhyysso.',
      '...osyyyyyyssso.',
      '....oossssssoo..',
      '......oooooo....',
    ],
    palette: { o: '#4A3212', y: '#F6C93A', h: '#FFEC96', s: '#D69E2A', b: '#7A5320', t: '#3A2A10' },
  },
  /** Push pin for notes on the Tavern board. */
  pin: {
    rows: ['..rrr..', '.rhrrr.', '.rrrrr.', '..rrr..', '...d...', '...d...', '...d...'],
    palette: { r: '#C0392B', h: '#F5B7B1', d: '#6E6A63' },
  },
  /** Dish quality star; tinted per tier (silver, gold, purple). */
  star: {
    rows: ['...s...', '..shs..', 'sssssss', '.sssss.', '..sss..', '.ss.ss.', '.s...s.'],
    palette: { s: '#E8B923', h: '#FFF1B8' },
  },
  /** Tavern sign: a mug of something foamy. */
  mug: {
    rows: [
      '.wwwww...',
      'wwwwwww..',
      'ayyyyya..',
      'ayhyyyaaa',
      'ayhyyya.a',
      'ayhyyya.a',
      'ayyyyyaaa',
      'ayyyyya..',
      '.aaaaa...',
    ],
    palette: { w: '#FFF8E7', y: '#E8A33A', h: '#F6D27A', a: '#7A5320' },
  },
  boss: {
    rows: [
      '..d....d..',
      '.dmd..dmd.',
      '.dmmmmmmd.',
      'dmmmmmmmmd',
      'dmwemmwemd',
      'dmmmmmmmmd',
      'dmdwdwdwmd',
      '.dmmmmmmd.',
      '..dddddd..',
    ],
    palette: { w: '#FFFFFF', e: '#1D1C1A' },
  },
  /** Stew pot for the import loader; sits on `fireA` / `fireB`. */
  pot: {
    rows: [
      '.kkkkkkkkkk.',
      'kllllllllllk',
      'kssssshssssk',
      'kkppgpppppkk',
      'k.ppgppppp.k',
      'kkppgpppppkk',
      '.kppppppppk.',
      '..kkkkkkkk..',
    ],
    palette: { k: '#2E2A28', l: '#8C8378', s: '#D9784A', h: '#F2A877', p: '#4A4650', g: '#77727E' },
  },
  /** Two flame frames, swapped a few times a second under the pot. */
  fireA: {
    rows: ['...y....y...', '..yoy..yoyy.', '.yoroyyoroy.', 'wwwwwwwwwwww'],
    palette: { y: '#F6D25A', o: '#E8892E', r: '#C0392B', w: '#7A5320' },
  },
  fireB: {
    rows: ['....y..y....', '.yyoy..yoy..', '.yoroyyoroy.', 'wwwwwwwwwwww'],
    palette: { y: '#F6D25A', o: '#E8892E', r: '#C0392B', w: '#7A5320' },
  },
  /** The potatoes mascot, for empty states. */
  potato: {
    rows: ['..bbbbbb..', '.bttttttb.', 'btettttetb', 'bttttttdtb', 'btmttttmtb', '.btmmmmtb.', '..bbbbbb..'],
    palette: { b: '#7A5320', t: '#D9A75F', e: '#3A2817', d: '#B98545', m: '#3A2817' },
  },
  /** Worried potato, for gentle errors. */
  potatoSad: {
    rows: ['..bbbbbb..', '.bttttttb.', 'btettttetb', 'bttttttdtb', 'bttmmmmttb', '.bmttttmb.', '..bbbbbb..'],
    palette: { b: '#7A5320', t: '#D9A75F', e: '#3A2817', d: '#B98545', m: '#3A2817' },
  },
  /** Recipe scroll, for the Recipes tab. */
  scroll: {
    rows: ['.hhhhhhhh.', 'hwwwwwwwwh', '.wllllllw.', '.wwwwwwww.', '.wlllllww.', '.wwwwwwww.', 'hwwwwwwwwh', '.hhhhhhhh.'],
    palette: { h: '#8A5A2E', w: '#FBF0D2', l: '#8A7354' },
  },
} satisfies Record<string, SpriteData>;

export type SpriteName = keyof typeof SPRITES;
