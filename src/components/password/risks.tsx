// What choosing an Athion password means, said plainly wherever one is chosen
// (docs/PASSWORD_VAULT.md, "Accepted risks"). `reset`: the page replaces a password
// the member can't remember, which loses their earlier Flux messages.

export const RISKS = {
  never: "Athion never sees your password: this page turns it into a key before anything is sent. It is also the only key to your Flux messages.",
  weak: "A weak password, or one you use anywhere else, could be guessed from a stolen copy of Athion's database, or used by anyone who already has it.",
  reset: "If you forget it and reset it by email, your earlier Flux messages can't be read anymore.",
  fake: "If athion.me itself were ever hacked, a fake sign-in page could copy your password as you type it.",
};

/** The same in one paragraph, for the door's fine print. */
export const RISKS_SHORT =
  "Athion never sees your password, and it is the only key to your Flux messages. A weak or reused password could be guessed from a stolen copy of Athion's database, or used by anyone who has it. Resetting it by email loses your earlier Flux messages. And if athion.me were ever hacked, a fake sign-in page could copy it.";

/** Said where a password is replaced without the old one: by email, or with a new setup code. */
export const LOSES_MESSAGES =
  "Your earlier Flux messages can't be read after this: they were locked with your old password, which Athion never had. If you remember it, sign in and change your password in Settings instead.";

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
