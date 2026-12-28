import { Stories, type Story } from '@/components/stories';
import { finishWelcome } from '@/lib/welcome';

const STORIES: Story[] = [
  {
    lines: ['What’s', 'on your'],
    hand: 'plate?',
    body: 'Log what you ate, save a recipe for later, or see what everyone else is cooking.',
    art: require('@/assets/pixel-icons/banana-whole.png'),
    inset: true,
  },
  {
    lines: ['Time to', 'eat good'],
    hand: 'things!',
    body: 'Log what you eat in a few taps, and watch good days add up.',
    art: require('@/assets/pixel-icons/feast.png'),
  },
  {
    lines: ['Cook', 'straight from'],
    hand: 'reels!',
    body: 'Share a cooking reel from Instagram and we’ll turn it into a recipe.',
    art: require('@/assets/pixel-icons/reel.png'),
  },
  {
    lines: ['Pull up a chair', 'at the'],
    hand: 'Tavern!',
    body: 'Show off your dishes and see what other cooks are making.',
    art: require('@/assets/pixel-icons/mug.png'),
  },
];

/** The first thing a new person sees. */
export default function WelcomeScreen() {
  return (
    <Stories stories={STORIES} onDone={finishWelcome} doneHint="Goes to sign in" skipLabel="Skip the introduction" />
  );
}
