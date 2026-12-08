// Standalone like the status page: no main nav or footer, and the page scrolls
// (globals.css sets html/body to overflow:hidden for the main app).
export default function ChristmasLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`
        html, body { overflow-y: auto !important; height: auto !important; background: #000; }
      `}</style>
      {children}
    </>
  );
}
