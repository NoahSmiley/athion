// What choosing an Athion password means, said plainly wherever one is chosen
// (docs/PASSWORD_VAULT.md, "Accepted risks").

export const RISKS = {
  never: "Athion never sees your password: this page turns it into keys before anything is sent. It is also the only key to your Flux messages.",
  weak: "A weak password, or one you use anywhere else, could be guessed from a stolen copy of Athion's database, or used by anyone who already has it.",
  reset: "If you forget it and reset it by email, your earlier Flux messages carry over only through a computer where Flux still has them; without one, they can't be read anymore.",
  fake: "If athion.me itself were ever hacked, a fake sign-in page could copy your password as you type it.",
};

/** The same in one paragraph, for the door's fine print. */
export const RISKS_SHORT =
  "Athion never sees your password, and it is the only key to your Flux messages. A weak or reused password could be guessed from a stolen copy of Athion's database, or used by anyone who has it. Reset it by email, and earlier Flux messages carry over only through a computer that still has them. And if athion.me were ever hacked, a fake sign-in page could copy it.";

/**
 * Said wherever a password is replaced (a change, a reset by email, a new setup code): Athion drops
 * the locked copy of the Flux keys it kept, which only the old password opened.
 */
export const DROPS_VAULT =
  "Every Flux computer will ask for the new password. Your earlier Flux messages carry over through a computer where Flux still has them, once you sign in there with the new password; if none has them, they can't be read anymore.";

export function PasswordRisks({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div className={className} style={style}>
      <p style={{ margin: 0 }}>{RISKS.never}</p>
      <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
        <li>{RISKS.weak}</li>
        <li>{RISKS.reset}</li>
        <li>{RISKS.fake}</li>
      </ul>
    </div>
  );
}
