import { Icon } from './Icon';

/**
 * New chat messages on an applications list row (Jovial, 3 Dec, from Nesil's 23 Nov work; RP Admin and GSP ·
 * Admissions): a round chip with the chat icon and a red dot; the count is in its title and read out. Nothing when
 * there's nothing new. Opening the application's chat reads them, and the dot goes.
 */
export function ChatDot({ n }: { n: number }) {
  if (n <= 0) return null;
  const words = `${n} new ${n === 1 ? 'message' : 'messages'} in the chat`;
  return (
    <span className="achatdot" title={words} role="img" aria-label={words}>
      <Icon name="chat" size={20} />
      <span className="achatdot__dot" aria-hidden="true" />
    </span>
  );
}
