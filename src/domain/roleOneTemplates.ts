export type ReaderFormulaPart = readonly [string] | readonly ['field', string, string];
export type ReaderFormula = { title: string; parts: readonly ReaderFormulaPart[] };

export const BELIEF_FIELDS = [
  { key: 'problem',  en: 'Belief about problem', example: 'There are too many variables at play with a great cup of coffee.' },
  { key: 'self',  en: 'Belief about self', example: 'I don’t have the time or energy to learn to make great coffee.' },
  { key: 'world',  en: 'Belief about their world', example: 'My mornings are hectic enough without grinding beans.' },
  { key: 'future',  en: 'Belief about future', example: 'One day, we’ll make enough money to give Starbucks $20/day.' },
];
export const DRIVER_EXAMPLES = {
  problem: 'Tech is advancing, so home brewers must be improving.',
  self: 'I’m smarter than a barista! Surely I can master coffee-making.',
  world: 'My wife will reward me if I bring her a great cup of coffee in the AM.',
  future: 'As we make more money, we’ll have less time to go to Starbucks.',
};

export const ORIGINAL_READER_FIELDS = [
  { key: 'pain',  en: 'My pain in my own words' },
  { key: 'when',  en: 'What was happening' },
  { key: 'ago',  en: 'When I first noticed it' },
  { key: 'dur',  en: 'Duration or pattern' },
  { key: 'taken',  en: 'What I tried or used' },
  { key: 'reason',  en: 'Why I chose that action' },
  { key: 'really',  en: 'How much changing this matters to me' },
  { key: 'wantto',  en: 'The outcome I want' },
  { key: 'howmuch',  en: 'How unresolved the pain is' },
  { key: 'manifest',  en: 'How the pain shows up in my life' },
  { key: 'feel',  en: 'The feeling I described' },
  { key: 'kinda',  en: 'How strongly I believe it can be solved' },
  { key: 'area',  en: 'The area where I feel the pain' },
  { key: 'must1',  en: 'My first non-negotiable requirement' },
  { key: 'must2',  en: 'My second non-negotiable requirement' },
  { key: 'dream',  en: 'The outcome I truly wish for' },
  { key: 'ideal',  en: 'How I want the solution to work' },
  { key: 'options',  en: 'Products or solutions I am considering' },
  { key: 'o1',  en: 'First alternative' }, { key: 'l1',  en: 'What I like about the first alternative' }, { key: 'c1',  en: 'The first alternative’s drawback' },
  { key: 'o2',  en: 'Second alternative' }, { key: 'l2',  en: 'What I like about the second alternative' }, { key: 'c2',  en: 'The second alternative’s drawback' },
  { key: 'o3',  en: 'Third alternative' }, { key: 'l3',  en: 'What I like about the third alternative' }, { key: 'c3',  en: 'The third alternative’s drawback' },
  { key: 'opt',  en: 'The option I would choose' }, { key: 'who',  en: 'The person or source providing evidence' }, { key: 'what',  en: 'The proof or offer I need' }, { key: 'worry',  en: 'My remaining concern' }, { key: 'cost',  en: 'The cost or effort I must take on' },
  { key: 'kindof',  en: 'The kind of approach that failed me' }, { key: 'desire',  en: 'The desire I still want to fulfill' }, { key: 'value',  en: 'The value behind this wish' }, { key: 'goal',  en: 'The goal I expected to reach' }, { key: 'failedby',  en: 'Who or what let me down' }, { key: 'obstacle',  en: 'The obstacle I face' }, { key: 'regrets',  en: 'The regret I described' }, { key: 'certain',  en: 'What I need to be certain of' },
  { key: 'c_where',  en: 'Where and posture' }, { key: 'c_before',  en: 'What I saw or did just before' }, { key: 'c_felt',  en: 'How I felt in that moment' }, { key: 'c_device',  en: 'Device and screen' }, { key: 'c_hands',  en: 'Interaction constraints' }, { key: 'c_pressure',  en: 'Other person or constraint' },
];
export const READER_FIELD_GROUPS = [
  { title: '1. The Pain',  keys: ['pain', 'when', 'ago', 'dur', 'taken', 'reason', 'really', 'wantto', 'howmuch', 'manifest', 'feel'] },
  { title: '2. The Solution',  keys: ['kinda', 'area', 'must1', 'must2', 'dream', 'ideal'] },
  { title: '3. Alternatives & Tipping Point',  keys: ['options', 'o1', 'l1', 'c1', 'o2', 'l2', 'c2', 'o3', 'l3', 'c3'] },
  { title: '4. The Tipping Point',  keys: ['opt', 'who', 'what', 'worry', 'cost'] },
  { title: '5. Emotional Side',  keys: ['kindof', 'desire', 'value', 'goal', 'failedby', 'obstacle', 'regrets', 'certain'] },
  { title: '6. Context of Use',  keys: ['c_where', 'c_before', 'c_felt', 'c_device', 'c_hands', 'c_pressure'] },
];
export const READER_FILL_IN_TEMPLATES = [
  {
    title: '1. The Pain', 
    parts: [
      ['The pain that brought me here is'], ['field', 'pain', 'my pain in my own words'],
      ['. The last time I felt it was when'], ['field', 'when', 'what was happening'],
      ['. I first noticed it'], ['field', 'ago', 'when I first noticed it'],
      [', so I have been living with it for'], ['field', 'dur', 'duration or pattern'],
      ['. If you ask why I tried'], ['field', 'taken', 'what I tried or used'],
      ['to solve it, it was because'], ['field', 'reason', 'why I chose that action'],
      [', and I'], ['field', 'really', 'how much changing this matters to me'],
      ['want'], ['field', 'wantto', 'the outcome I want'],
      ['. Right now, I have a pain of'], ['field', 'howmuch', 'how unresolved the pain is'],
      ['(it is not solved yet!)—and it shows up as'], ['field', 'manifest', 'how the pain shows up in my life'],
      ['. I feel'], ['field', 'feel', 'the feeling I described'], ['about all of this.'],
    ],
  },
  {
    title: '2. The Solution', 
    parts: [
      ['I am'], ['field', 'kinda', 'how strongly I believe the pain can be solved'],
      ['convinced my pain (in'], ['field', 'area', 'the area where I feel the pain'],
      ['field', 'must1', 'my first non-negotiable requirement'], ['. It must also'],
      ['field', 'must2', 'my second non-negotiable requirement'],
      ['field', 'dream', 'the outcome I truly wish for'],
      ['field', 'ideal', 'how I would want the solution to work'], ['.'],
    ],
  },
  {
    title: '3. Alternatives & Tipping Point', 
    parts: [
      ['field', 'options', 'the products or solutions I am considering'], ['. What I like most about'],
      ['field', 'o1', 'the first alternative'], ['is'], ['field', 'l1', 'what I like about the first alternative'],
      ['—but'], ['field', 'c1', 'the first alternative’s drawback'], ['. What I like most about'],
      ['field', 'o2', 'the second alternative'], ['is'], ['field', 'l2', 'what I like about the second alternative'],
      ['—but'], ['field', 'c2', 'the second alternative’s drawback'], ['. What I like most about'],
      ['field', 'o3', 'the third alternative'], ['is'], ['field', 'l3', 'what I like about the third alternative'],
      ['—but'], ['field', 'c3', 'the third alternative’s drawback'],
    ],
  },
  {
    title: '4. The Tipping Point', 
    parts: [
      ['To know it is time to choose'], ['field', 'opt', 'the option I would choose'],
      [', I need'], ['field', 'who', 'the person or source providing evidence'],
      ['to give me'], ['field', 'what', 'the proof or offer I need'],
      ['. Even then, I will still worry that'], ['field', 'worry', 'my remaining concern'],
      ['and that I will have to'], ['field', 'cost', 'the cost or effort I must take on'], ['.'],
    ],
  },
  {
    title: '5. Emotional Side', 
    parts: [
      ['The approaches that have not helped me achieve'], ['field', 'kindof', 'the kind of approach I tried'],
      ['are connected to the outcome I still want:'], ['field', 'desire', 'the outcome I still want'],
      ['. This reflects a deeper value such as'], ['field', 'value', 'the value behind this wish'],
      ['field', 'goal', 'the goal I expected to reach'], ['. I tried, but was let down by'],
      ['field', 'failedby', 'who or what let me down'], ['. It is hard for me to'],
      ['field', 'obstacle', 'the obstacle I face'], [', which led to regret such as'],
      ['field', 'regrets', 'the regret I described'],
      ['field', 'certain', 'what I need to be certain of'], ['.'],
    ],
  },
  {
    title: '6. Context of Use', 
    parts: [
      ['When using the page, they were'], ['field', 'c_where', 'where and posture'],
      ['. Just before that, they saw'], ['field', 'c_before', 'what they saw before'],
      [', which made them feel'], ['field', 'c_felt', 'the momentary feeling'],
      ['. The device they used was'], ['field', 'c_device', 'the device and screen'],
      ['field', 'c_hands', 'the interaction constraints'],
      ['field', 'c_pressure', 'another person or constraint'], ['.'],
    ],
  },
];
export const ORIGINAL_OFFER_FIELDS = [
  { key: 'product',  en: 'Product or service' }, { key: 'available',  en: 'How it is available' }, { key: 'place',  en: 'Place or time' }, { key: 'price',  en: 'Price or exchange' }, { key: 'trusted',  en: 'Who they trust' }, { key: 'evidence',  en: 'Evidence seen' },
  { key: 'worries',  en: 'Concern area' }, { key: 'worry',  en: 'The specific worry' }, { key: 'exactly1',  en: 'Clarification one' }, { key: 'exactly2',  en: 'Clarification two' }, { key: 'need',  en: 'Reassurance needed' },
  { key: 'leads',  en: 'First result' }, { key: 'leadsTo',  en: 'What it enables' }, { key: 'next',  en: 'Next result' }, { key: 'final',  en: 'Final goal' }, { key: 'improve',  en: 'The most direct path' }, { key: 'give',  en: 'What it achieves' }, { key: 'finalImprove',  en: 'Concrete transformation' }, { key: 'giveMoney',  en: 'Money and commitment' },
];
export const OFFER_FIELD_GROUPS = [
  { title: '1. The Offer',  keys: ['product', 'available', 'place', 'price', 'trusted', 'evidence'] },
  { title: '2. Doubts & Clarifications',  keys: ['worries', 'worry', 'exactly1', 'exactly2', 'need'] },
  { title: '3. The Bigger Picture',  keys: ['leads', 'leadsTo', 'next', 'final', 'improve', 'give', 'finalImprove', 'giveMoney'] },
];
export const ORIGINAL_PROMISE_FIELDS = [
  { key: 'outcome',  en: 'Primary outcome' }, { key: 'makeup',  en: 'How you make up for it' }, { key: 'desire',  en: 'Heart’s desire' }, { key: 'eyes',  en: 'Whose eyes matter' }, { key: 'recourse',  en: 'Safety net or guarantee' },
  { key: 'successMetric',  en: 'Success metric' }, { key: 'consequence',  en: 'Consequence' }, { key: 'timePeriod',  en: 'Time period' },
];
export const BELIEF_EXAMPLES = {
  barrier: {
    problem: 'There are too many variables at play with a great cup of coffee.', self: 'I don’t have the time or energy to learn to make great coffee.', world: 'My mornings are hectic enough without grinding beans.', future: 'One day, we’ll make enough money to give Starbucks $20/day.',
  },
  driver: DRIVER_EXAMPLES,
};
export const ORIGINAL_READER_KEYS = ['aware', 'type', 'wants', 'why', ...ORIGINAL_READER_FIELDS.map((f) => f.key)];
export const ORIGINAL_OFFER_KEYS = ['aware', 'trade', 'get', ...ORIGINAL_OFFER_FIELDS.map((f) => f.key)];
export const ORIGINAL_PROMISE_KEYS = ORIGINAL_PROMISE_FIELDS.map((f) => f.key);
export const ORIGINAL_IDEA_KEYS = ['idea', 'feature1', 'feature2', 'other', 'storyThought', 'storyTruth', 'smashDesire', 'smashBelief', 'smashHear', 'candidateTitle'];
export const ROLE_ONE_READER_KEYS = ['desireUnfulfilled', 'goalUnachieved', 'beenFailedBy', 'matchesValues', 'pastRegrets', 'needToBelieve'];
export const ROLE_ONE_IDEA_KEYS = ['feature1', 'feature2', 'other'];
export const ROLE_ONE_PROMISE_KEYS = ['successMetric', 'consequence', 'timePeriod'];
