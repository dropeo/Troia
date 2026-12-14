import type { PageDef } from "../pages";
import { tr } from "../i18n";

// Honest placeholder for a module that is not built yet: says which phase delivers it and which
// integration it needs, instead of showing invented numbers.
export default function Planned({ page }: { page: PageDef }) {
  return (
    <div className="card planned">
      <span className="status-pill off">{tr("Não configurado", "Not configured")}</span>
      <h2>{tr(page.pt, page.en)}</h2>
      <p className="muted">{tr(page.descPt, page.descEn)}</p>
      <p>
        {tr("Este módulo chega na fase", "This module arrives in phase")} <b>{page.phase}</b>
        {page.integration && <> · {tr("integração", "integration")}: <b>{page.integration}</b></>}.
      </p>
      <p className="muted small">
        {tr("Nenhum dado é mostrado até existir uma ligação real ou um modo de simulação identificado.",
            "No data is shown until there is a real connection or a clearly labelled simulation mode.")}
      </p>
    </div>
  );
}
