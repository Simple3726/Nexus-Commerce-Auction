export const CatalogFooter = () => {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-surface-container-high px-4 sm:px-6 lg:px-8 py-12 mt-16">
      <div className="max-w-[1360px] mx-auto space-y-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Col 1: Brand & Editorial Telemetry */}
          <div className="lg:col-span-2 space-y-4">
            <div className="text-2xl font-bold text-on-surface flex items-center gap-1">
              <span>NEXUS</span>
              <span className="w-2 h-2 rounded-full bg-primary inline-block mb-1"></span>
            </div>
            <p className="text-sm text-secondary max-w-sm leading-relaxed">
              Curated marketplace and high-trust auction house for rare horology, precision audio, engineering artifacts, and bespoke collector instruments.
            </p>
            <div className="pt-2 text-xs text-secondary space-y-1">
              <p className="flex items-center gap-1.5 font-medium text-emerald-700">
                <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block"></span>
                All lots backed by the NEXUS Authenticity Guarantee
              </p>
              <p>Curated with Swiss Horological Rigor • SSL 256-bit Encrypted Escrow</p>
            </div>
          </div>

          {/* Col 2: Catalogues & Sales */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Marketplace
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="/auctions">Live Auctions</a></li>
              <li><a className="hover:text-on-surface transition-colors font-medium text-primary" href="/products">Direct Buy Products</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#private-treaty">Private Treaty Sales</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#past-lots">Past Lot Results</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#catalogues">Upcoming Catalogues</a></li>
            </ul>
          </div>

          {/* Col 3: Governance & Rules */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Governance
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="#terms">Terms & Conditions</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#privacy">Privacy Policy</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#auction-rules">Auction Rules</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#guarantee">Authenticity Guarantee</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#aml">Anti-Money Laundering</a></li>
            </ul>
          </div>

          {/* Col 4: Atelier & Support */}
          <div className="space-y-3">
            <span className="text-xs font-bold text-on-surface uppercase tracking-wider block">
              Atelier
            </span>
            <ul className="space-y-2 text-sm text-secondary">
              <li><a className="hover:text-on-surface transition-colors" href="#advisory">Consignment Advisory</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#editorial">Press & Editorial</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#concierge">Contact Concierge</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#warehouse">Bonded Warehouse WH_001</a></li>
              <li><a className="hover:text-on-surface transition-colors" href="#valuation">Valuation Protocol</a></li>
            </ul>
          </div>
        </div>

        {/* Bottom Separator & Copyright */}
        <div className="pt-8 border-t border-surface-container-high flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-secondary">
          <p>© {new Date().getFullYear()} NEXUS Auction House &amp; Curated Marketplace. All rights reserved.</p>
          <div className="flex items-center gap-6">
            <a className="hover:text-on-surface transition-colors" href="#audit">Security Audit</a>
            <a className="hover:text-on-surface transition-colors" href="#escrow">Escrow Ledger</a>
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
              System Status: Operational
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
};
