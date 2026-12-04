// In-module action list, adapted from the story drafts. The runner maps these onto core/bus;
// they are not bus event names.
export type StoryEmit =
  | { type: 'broadcast.play'; id: string }
  | { type: 'alert.issue'; level: 'test' | 'alert' }
  | { type: 'alert.clear' }
  /** v24.42.1 the occupation cuts the power or the water for good */
  | { type: 'utility.off'; utility: 'power' | 'water' }
  /** v24.42.1 a supply crate lands near the player (red smoke; PLA patrols head for it) */
  | { type: 'airdrop.drop' }
  /** v24.42.1 drop fast-forward / wake the player, with the reason shown in the log */
  | { type: 'time.slow'; reason: string };

/** v24.47 how far the player has got: what an act-4 event waits for */
export interface StoryProgress {
  /** at least this many of 萬華's fifteen areas taken back */
  sectors?: number;
  /** at least this many of the four landmark posts (v24.46) taken back */
  posts?: number;
}

export interface StoryEvent {
  id: string;
  act: number;
  /** Narration, or for timeline events the message shown on the phone / radio card. Radio copy lives in broadcasts/. */
  text: string;
  /** Set on act-4 endings. The all-clear ending emits alert clear. */
  ending?: boolean;
  /** v24.42.1 timeline events: game minute (since day 1 00:00) at which the game plays it */
  at?: number;
  /** v24.47 act 1: seconds into the morning-commute prologue at which it plays (only while the prologue runs) */
  sec?: number;
  /** v24.47 act 4: plays once the player has got this far (instead of at a time) */
  when?: StoryProgress;
  /** v24.42.1 timeline events: who it comes from, shown above the text (📻 senders also go to the radio log).
   *  Without it the text is narration and goes to the log. */
  who?: string;
  emits: StoryEmit[];
}
