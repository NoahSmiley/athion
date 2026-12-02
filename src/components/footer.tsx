import { ArrowUpRight, GitHubIcon } from "@/components/site/icons";

type FooterLink = { label: string; href: string; external?: boolean };
type FooterGroup = { heading: string; links: FooterLink[] };

const columns: FooterGroup[][] = [
  [{ heading: "Projects", links: [
    { label: "Volumes", href: "/volumes" },
    { label: "Prime", href: "/prime" },
    { label: "Flux", href: "/flux" },
    { label: "Homelab", href: "/homelab" },
  ] }],
  [{ heading: "Services", links: [
    { label: "Prime on the web", href: "https://prime.athion.me", external: true },
    { label: "Minecraft", href: "https://minecraft.athion.me", external: true },
    { label: "Status", href: "https://status.athion.me", external: true },
    { label: "Rack plan", href: "/rack" },
  ] }],
  [{ heading: "Account", links: [
    { label: "Log in", href: "/login" },
    { label: "Create account", href: "/signup" },
    { label: "Activate a TV", href: "/activate" },
    { label: "Settings", href: "/settings" },
  ] }],
  [{ heading: "Policies", links: [
    { label: "Privacy", href: "/privacy" },
    { label: "Terms", href: "/terms" },
  ] }, { heading: "Contact", links: [
    { label: "privacy@athion.me", href: "mailto:privacy@athion.me" },
  ] }],
];

// openai.com's footer: quiet column headings, plain link lists, and a bottom
// row with social marks, the copyright line, and a pill on the right.
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="site-footer-columns">
        {columns.map((groups, i) => (
          <div key={i} className="site-footer-column">
            {groups.map((group) => (
              <div key={group.heading} className="site-footer-group">
                <span className="site-footer-heading">{group.heading}</span>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a href={link.href}>
                        {link.label}
                        {link.external && <ArrowUpRight />}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="site-footer-bottom">
        <div className="site-footer-social">
          <a href="https://github.com/NoahSmiley" aria-label="GitHub"><GitHubIcon /></a>
        </div>
        <span className="site-footer-copy">Athion © 2026</span>
        <a href="https://status.athion.me" className="pill pill-fill site-footer-status">
          <span className="status-dot" aria-hidden />
          Service status
        </a>
      </div>
    </footer>
  );
}
