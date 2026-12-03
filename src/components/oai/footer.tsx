import { ArrowOut, Sprite } from "@/components/oai/icons";

type L = { label: string; href: string; external?: boolean };
type G = { heading: string; links: L[] };

// openai.com's footer, verbatim structure: five columns of headed link
// groups, then socials, the copyright line and a pill.
export function Footer({ admin = false, member = true }: { admin?: boolean; member?: boolean }) {
  const all: G[][] = [
    [{ heading: "Projects", links: [
      { label: "Volumes", href: "/volumes" },
      { label: "Prime", href: "/prime" },
      { label: "Flux", href: "/flux" },
      { label: "Homelab", href: "/homelab" },
    ] }],
    [{ heading: "Services", links: [
      { label: "Prime on the web", href: "https://prime.athion.me", external: true },
      { label: "Status", href: "https://status.athion.me", external: true },
      { label: "Minecraft", href: "https://minecraft.athion.me", external: true },
      { label: "Rack plan", href: "/rack" },
    ] }],
    [{ heading: "Account", links: [
      { label: "Activate a TV", href: "/activate" },
      { label: "Settings", href: "/settings" },
    ] }, ...(admin ? [{ heading: "Admin", links: [
      { label: "Access codes", href: "/invites" },
      { label: "Accounts", href: "/admin/members" },
    ] }] : [])],
    [{ heading: "Policies", links: [
      { label: "Privacy Policy", href: "/privacy" },
      { label: "Terms of Use", href: "/terms" },
    ] }],
    [{ heading: "Contact", links: [
      { label: "privacy@athion.me", href: "mailto:privacy@athion.me" },
      { label: "GitHub", href: "https://github.com/NoahSmiley", external: true },
    ] }],
  ];

  // Visitors only see what they can open: sign-in, the policies, contact.
  const columns: G[][] = member
    ? all
    : [[{ heading: "Account", links: [{ label: "Sign in", href: "/login" }, { label: "Activate a TV", href: "/activate" }] }], all[3], all[4]];

  return (
    <footer className="@container relative z-1 mt-30 mb-8">
      <div className="max-w-container mb-16 px-6 pt-12 text-nav-header @md:mb-20 @md:px-8">
        <div className="flex flex-col @md:flex-row @md:gap-6">
          {columns.map((groups, i) => (
            <div key={i} className="mt-11 flex w-full flex-col gap-11 first:mt-0 @md:mt-0 @md:gap-10">
              {groups.map((g) => (
                <div key={g.heading} className="flex flex-col justify-between">
                  <span className="text-primary-60" role="heading" aria-level={2}>
                    {g.heading}
                  </span>
                  <ul className="mt-4 flex flex-col gap-5 @md:mt-3 @md:gap-4" role="list">
                    {g.links.map((l) => (
                      <li key={l.href} role="listitem">
                        {l.external ? (
                          <a href={l.href} className="flex flex-row items-center gap-x-[0.3em] w-fit transition ease-curve-a duration-250 hover:text-primary-60" target="_blank" rel="noopener">
                            {l.label}
                            <ArrowOut width={9} />
                            <span className="sr-only">(opens in a new window)</span>
                          </a>
                        ) : (
                          <a className="transition ease-curve-a duration-250 hover:text-primary-60" href={l.href}>
                            {l.label}
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="max-w-container flex w-full flex-col items-center gap-8 px-6 @md:flex-row @md:items-center @md:justify-between @md:gap-6">
        <div className="flex justify-between gap-6 @md:w-auto @md:justify-start @md:gap-4 @lg:gap-6">
          <a href="https://github.com/NoahSmiley" className="transition ease-curve-a duration-250" target="_blank" rel="noopener noreferrer" aria-label="GitHub (opens in a new window)">
            <Sprite name="github-logo" size={16} />
            <span className="sr-only">(opens in a new window)</span>
          </a>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <span className="text-nav-header">Athion © 2026</span>
        </div>
        <div className="relative">
          <a
            href="https://status.athion.me"
            className="transition duration-short ease-curve-a rounded-[2.5rem] text-nowrap min-h-8 flex items-center justify-center gap-[0.3em] text-cta focus:outline outline-offset-2 h-[2.5rem] relative gap-3 rounded-full bg-tertiary-100 ps-[18px] z-51 bg-primary-4 text-primary-100 px-5 hover:bg-primary-12 disabled:bg-primary-4 disabled:text-primary-60 focus:bg-primary-12 focus:outline-primary-12"
          >
            <div className="relative flex gap-3 rounded-full transition-opacity duration-long">
              <div className="leading-none capitalize">
                <span className="flex-baseline flex gap-2 text-[16px] md:text-cta">
                  Status
                  <span className="text-primary-60">All services</span>
                </span>
              </div>
            </div>
          </a>
        </div>
      </div>
    </footer>
  );
}
